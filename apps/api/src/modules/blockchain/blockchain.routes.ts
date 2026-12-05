import { Router } from "express";
import { z } from "zod";
import { simulate, parseEthToWei } from "@dpc/blockchain-sdk";
import { getConfig } from "../../config/env";
import { prisma } from "../../infrastructure/database/prisma";
import { AppError } from "../../core/errors/app-error";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/auth";

export const blockchainRouter = Router();
export const guaranteesRouter = Router();
export const economyRouter = Router();

economyRouter.get(
  "/simulate",
  asyncHandler(async (req, res) => {
    const query = z
      .object({
        depositEth: z.string(),
        rewardEth: z.string().default("0"),
        scenario: z.enum([
          "satisfactoria",
          "no_apta",
          "fraude_todos",
          "fraude_postulante",
          "doble",
          "controversia",
          "vencimiento",
          "cancelacion",
          "recompensa_sin_fondos",
        ]),
      })
      .parse(req.query);
    const result = simulate({
      depositWei: parseEthToWei(query.depositEth),
      rewardReservedWei: parseEthToWei(query.rewardEth),
      scenario: query.scenario,
    });
    res.json(serialize(result));
  }),
);

blockchainRouter.get("/networks", (_req, res) => {
  const config = getConfig();
  res.json({
    chainId: config.ETHEREUM_CHAIN_ID,
    rpcConfigured: Boolean(config.ETHEREUM_RPC_URL),
    fallbackConfigured: Boolean(config.ETHEREUM_RPC_FALLBACK_URL),
    minConfirmations: config.BLOCKCHAIN_MIN_CONFIRMATIONS,
    contracts: {
      platform: config.PLATFORM_CONTRACT_ADDRESS || null,
      identityRegistry: config.IDENTITY_REGISTRY_ADDRESS || null,
    },
  });
});

blockchainRouter.get(
  "/transactions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const items = await prisma.blockchainTransaction.findMany({
      where: { userId: req.user!.sub },
      orderBy: { submittedAt: "desc" },
      take: 50,
    });
    res.json({ items });
  }),
);

blockchainRouter.post(
  "/transactions/track",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        transactionHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
        fromAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
        toAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
        purpose: z.string().min(3).max(80),
      })
      .parse(req.body);
    const config = getConfig();
    const item = await prisma.blockchainTransaction.upsert({
      where: { chainId_transactionHash: { chainId: config.ETHEREUM_CHAIN_ID, transactionHash: body.transactionHash } },
      update: { purpose: body.purpose },
      create: {
        chainId: config.ETHEREUM_CHAIN_ID,
        transactionHash: body.transactionHash,
        fromAddress: body.fromAddress,
        toAddress: body.toAddress,
        purpose: body.purpose,
        status: "SUBMITTED",
        userId: req.user!.sub,
      },
    });
    res.status(202).json({
      ...item,
      note: "El hash solo indica que la transacción fue enviada. El estado confirmado lo asigna el sincronizador después del recibo.",
    });
  }),
);

guaranteesRouter.use(requireAuth);
guaranteesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const items = await prisma.certificationProcess.findMany({
      where: {
        OR: [{ applicantId: req.user!.sub }, { invitations: { some: { inviteeId: req.user!.sub, status: "ACCEPTED" } } }],
      },
      include: { projection: true },
      orderBy: { createdAt: "desc" },
    });
    res.json({
      items: items.map((item) => ({
        id: item.id,
        depositWei: item.depositWei.toFixed(0),
        offChainStatus: item.status,
        chainState: item.projection?.state ?? null,
        chainProcessId: item.chainProcessId?.toString() ?? null,
      })),
    });
  }),
);

function serialize(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, serialize(entry)]));
  }
  return value;
}
