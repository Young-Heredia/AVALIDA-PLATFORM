import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient, type Prisma } from "@prisma/client";
import { decideEventAction, interpretTransaction, processIdFromEvent, projectStateFromEvent, withFailover } from "@dpc/blockchain-sdk";
import { Interface, JsonRpcProvider, type InterfaceAbi, type Log, type LogDescription } from "ethers";

const prisma = new PrismaClient();
const abiPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../packages/blockchain-sdk/src/abi/ProfessionalCertificationPlatform.json",
);
const platformInterface = new Interface(JSON.parse(readFileSync(abiPath, "utf8")) as InterfaceAbi);

async function main() {
  const rpcUrls = [process.env.ETHEREUM_RPC_URL, process.env.ETHEREUM_RPC_FALLBACK_URL].filter((value): value is string => Boolean(value));
  const address = process.env.PLATFORM_CONTRACT_ADDRESS;
  if (rpcUrls.length === 0 || !address) {
    console.log("Sincronizador en espera: configura ETHEREUM_RPC_URL y PLATFORM_CONTRACT_ADDRESS para procesar eventos.");
    return;
  }

  const chainId = Number(process.env.ETHEREUM_CHAIN_ID || "11155111");
  const minConfirmations = Number(process.env.BLOCKCHAIN_MIN_CONFIRMATIONS || "12");
  const checkpoint = await prisma.blockchainSyncCheckpoint.upsert({
    where: { chainId_contractAddress: { chainId, contractAddress: address.toLowerCase() } },
    update: {},
    create: { chainId, contractAddress: address.toLowerCase(), lastBlock: 0 },
  });

  const head = await withFailover(
    rpcUrls.map((url) => async () => {
      const provider = new JsonRpcProvider(url);
      return provider.getBlockNumber();
    }),
  );
  const safeHead = head - (minConfirmations - 1);
  if (safeHead < 1) {
    console.log(`Aún no hay bloques con ${minConfirmations} confirmaciones. Cabeza ${head}.`);
    return;
  }

  if (checkpoint.lastBlock > 0n && checkpoint.lastBlockHash) {
    const canonicalHash = await blockHash(rpcUrls, Number(checkpoint.lastBlock));
    if (canonicalHash && canonicalHash !== checkpoint.lastBlockHash) {
      const rewindTo = checkpoint.lastBlock > BigInt(minConfirmations) ? checkpoint.lastBlock - BigInt(minConfirmations) : 0n;
      await prisma.blockchainEvent.updateMany({
        where: { chainId, blockNumber: { gt: rewindTo }, status: "APPLIED" },
        data: { status: "ORPHANED" },
      });
      await prisma.blockchainSyncCheckpoint.update({
        where: { id: checkpoint.id },
        data: { lastBlock: rewindTo, lastBlockHash: null },
      });
      console.log(`Reorganización detectada en el bloque ${checkpoint.lastBlock}. Checkpoint rebobinado a ${rewindTo}.`);
      return;
    }
  }

  const fromBlock = Number(checkpoint.lastBlock) + 1;
  if (fromBlock > safeHead) {
    await linkUnmatchedRegistrations(chainId);
    console.log(`Sin bloques confirmados nuevos. Cabeza ${head}, seguro ${safeHead}.`);
    return;
  }

  const logs = await withFailover(
    rpcUrls.map((url) => async () => {
      const provider = new JsonRpcProvider(url);
      return provider.getLogs({ address, fromBlock, toBlock: safeHead });
    }),
  );

  for (const log of logs) {
    await observe(chainId, log, head, minConfirmations);
  }

  const safeHash = await blockHash(rpcUrls, safeHead);
  await prisma.blockchainSyncCheckpoint.update({
    where: { id: checkpoint.id },
    data: { lastBlock: safeHead, lastBlockHash: safeHash },
  });
  await linkUnmatchedRegistrations(chainId);
  console.log(`Checkpoint ${safeHead}. Eventos observados: ${logs.length}. Cabeza ${head}.`);
}

async function blockHash(rpcUrls: string[], blockNumber: number): Promise<string | null> {
  return withFailover(
    rpcUrls.map((url) => async () => new JsonRpcProvider(url).getBlock(blockNumber).then((block) => block?.hash ?? null)),
  );
}

function decodedArgs(parsed: LogDescription): Record<string, string> {
  const args: Record<string, string> = {};
  parsed.fragment.inputs.forEach((input, index) => {
    const value = parsed.args[index] as unknown;
    args[input.name] = typeof value === "bigint" ? value.toString() : String(value);
  });
  return args;
}

async function observe(chainId: number, log: Log, head: number, minConfirmations: number) {
  if (log.blockNumber == null || !log.blockHash || log.index == null) return;
  const existing = await prisma.blockchainEvent.findUnique({
    where: {
      chainId_transactionHash_logIndex: {
        chainId,
        transactionHash: log.transactionHash,
        logIndex: log.index,
      },
    },
  });
  if (existing?.status === "APPLIED") return;

  let parsed: LogDescription | null = null;
  try {
    parsed = platformInterface.parseLog({ topics: [...log.topics], data: log.data });
  } catch {
    parsed = null;
  }
  const args = parsed ? decodedArgs(parsed) : {};
  const eventName = parsed?.name ?? "Unknown";

  const confirmations = head - log.blockNumber + 1;
  const action = decideEventAction({
    confirmations,
    minConfirmations,
    canonical: existing ? existing.blockHash === log.blockHash : true,
    alreadyApplied: false,
  });
  const status = action === "apply" ? "APPLIED" : action === "orphan" || action === "reconcile" ? "ORPHANED" : "WAITING_CONFIRMATIONS";
  const payload = { eventName, args, topics: [...log.topics], data: log.data } satisfies Prisma.InputJsonObject;

  await prisma.blockchainEvent.upsert({
    where: {
      chainId_transactionHash_logIndex: {
        chainId,
        transactionHash: log.transactionHash,
        logIndex: log.index,
      },
    },
    update: { status, eventName, payload, blockHash: log.blockHash, processedAt: status === "APPLIED" ? new Date() : null },
    create: {
      chainId,
      transactionHash: log.transactionHash,
      logIndex: log.index,
      blockNumber: BigInt(log.blockNumber),
      blockHash: log.blockHash,
      contractAddress: log.address.toLowerCase(),
      eventName,
      payload,
      status,
      processedAt: status === "APPLIED" ? new Date() : null,
    },
  });

  if (status === "APPLIED") {
    await applyProjection(chainId, eventName, args, log.transactionHash, confirmations);
  }

  const txStatus = interpretTransaction("SUBMITTED", {
    found: true,
    success: true,
    confirmations,
    minConfirmations,
    finalityConfirmations: Math.max(minConfirmations, 64),
    canonical: true,
  });
  await prisma.blockchainTransaction.updateMany({
    where: { chainId, transactionHash: log.transactionHash, status: { in: ["SUBMITTED", "PENDING", "INCLUDED"] } },
    data: { status: txStatus },
  });
}

async function applyProjection(
  chainId: number,
  eventName: string,
  args: Record<string, string>,
  transactionHash: string,
  confirmations: number,
) {
  const state = projectStateFromEvent(eventName, args);
  const processId = processIdFromEvent(args);
  if (!state || processId == null) return;

  const existing = await prisma.chainProcessProjection.findUnique({
    where: { chainId_chainProcessId: { chainId, chainProcessId: processId } },
  });
  if (existing) {
    await prisma.chainProcessProjection.update({
      where: { id: existing.id },
      data: { state, confirmations, lastTxHash: transactionHash },
    });
    await prisma.certificationProcess.update({
      where: { id: existing.certificationId },
      data: { status: state },
    });
    return;
  }

  if (eventName !== "HojaVidaRegistrada") return;
  await linkRegistration(chainId, processId, args, transactionHash, confirmations, state);
}

async function linkRegistration(
  chainId: number,
  processId: bigint,
  args: Record<string, string>,
  transactionHash: string,
  confirmations: number,
  state: string,
) {
  const hash = args.hashDocumento?.toLowerCase().replace(/^0x/, "");
  const applicant = args.postulante?.toLowerCase();
  if (!hash || hash.length !== 64 || !applicant) return;

  const wallet = await prisma.activeWallet.findUnique({ where: { address: applicant } });
  if (!wallet) return;

  const certification = await prisma.certificationProcess.findFirst({
    where: { applicantId: wallet.userId, chainProcessId: null, version: { sha256: hash } },
    orderBy: { createdAt: "desc" },
  });
  if (!certification) return;

  await prisma.$transaction([
    prisma.certificationProcess.update({
      where: { id: certification.id },
      data: { chainProcessId: processId, chainId, status: state },
    }),
    prisma.chainProcessProjection.create({
      data: {
        certificationId: certification.id,
        chainId,
        chainProcessId: processId,
        state,
        documentHash: `0x${hash}`,
        applicantAddress: applicant,
        confirmations,
        lastTxHash: transactionHash,
      },
    }),
  ]);
}

async function linkUnmatchedRegistrations(chainId: number) {
  const events = await prisma.blockchainEvent.findMany({
    where: { chainId, eventName: "HojaVidaRegistrada", status: "APPLIED" },
    orderBy: { blockNumber: "asc" },
    take: 200,
  });
  for (const event of events) {
    const payload = event.payload as { args?: Record<string, string> };
    const args = payload.args ?? {};
    const processId = processIdFromEvent(args);
    if (processId == null) continue;
    const linked = await prisma.chainProcessProjection.findUnique({
      where: { chainId_chainProcessId: { chainId, chainProcessId: processId } },
    });
    if (linked) continue;
    await linkRegistration(chainId, processId, args, event.transactionHash, 0, "Registrada");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
