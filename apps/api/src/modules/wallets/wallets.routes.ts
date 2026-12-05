import { randomBytes } from "node:crypto";
import { Router } from "express";
import { isAddress } from "ethers";
import { z } from "zod";
import { buildWalletLinkMessage } from "@dpc/blockchain-sdk";
import { getConfig } from "../../config/env";
import { AppError } from "../../core/errors/app-error";
import { prisma } from "../../infrastructure/database/prisma";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/auth";
import { opaqueIdFor } from "../auth/auth.service";
import { signatureControlsAddress } from "./signature";

export const walletsRouter = Router();

walletsRouter.use(requireAuth);

walletsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const wallets = await prisma.wallet.findMany({
      where: { userId: req.user!.sub },
      orderBy: { linkedAt: "desc" },
    });
    res.json({ items: wallets });
  }),
);

walletsRouter.post(
  "/challenge",
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        address: z.string().refine((value) => isAddress(value), "Dirección Ethereum inválida."),
        chainId: z.number().int(),
      })
      .parse(req.body);
    const config = getConfig();
    if (body.chainId !== config.ETHEREUM_CHAIN_ID) {
      throw new AppError(409, "WRONG_CHAIN", "La billetera debe estar en la red configurada.");
    }
    const nonce = randomBytes(16).toString("hex");
    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + 10 * 60 * 1000);
    const message = buildWalletLinkMessage({
      domain: new URL(config.APP_URL).host,
      address: body.address,
      opaqueId: opaqueIdFor(req.user!.sub),
      nonce,
      chainId: body.chainId,
      issuedAt: issuedAt.toISOString(),
      expiration: expiresAt.toISOString(),
    });
    const challenge = await prisma.walletChallenge.create({
      data: {
        userId: req.user!.sub,
        address: body.address.toLowerCase(),
        chainId: body.chainId,
        nonce,
        message,
        expiresAt,
      },
    });
    res.status(201).json({ challengeId: challenge.id, message, expiresAt });
  }),
);

walletsRouter.post(
  "/verify",
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        challengeId: z.string().min(1),
        address: z.string().refine((value) => isAddress(value), "Dirección Ethereum inválida."),
        signature: z.string().min(1),
      })
      .parse(req.body);

    const challenge = await prisma.walletChallenge.findFirst({
      where: { id: body.challengeId, userId: req.user!.sub },
    });
    if (!challenge || challenge.usedAt || challenge.expiresAt.getTime() < Date.now()) {
      throw new AppError(400, "CHALLENGE_INVALID", "El desafío no es válido o ya fue utilizado.");
    }
    if (challenge.address !== body.address.toLowerCase()) {
      throw new AppError(400, "ADDRESS_MISMATCH", "La dirección no coincide con el desafío.");
    }
    if (!signatureControlsAddress(challenge.message, body.signature, body.address)) {
      await prisma.securityEvent.create({
        data: {
          userId: req.user!.sub,
          type: "WALLET_SIGNATURE_REJECTED",
          severity: "warning",
          message: "La firma no demuestra control de la dirección declarada.",
        },
      });
      throw new AppError(401, "WALLET_OWNERSHIP_REJECTED", "La firma no corresponde a la billetera declarada.");
    }

    const address = body.address.toLowerCase();
    const linked = await prisma.$transaction(async (tx) => {
      const consumed = await tx.walletChallenge.updateMany({
        where: { id: challenge.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) throw new AppError(409, "CHALLENGE_CONSUMED", "El desafío ya fue utilizado.");

      const taken = await tx.activeWallet.findUnique({ where: { address } });
      if (taken && taken.userId !== req.user!.sub) {
        throw new AppError(409, "WALLET_ALREADY_LINKED", "Esa billetera ya está vinculada a otra identidad.");
      }

      await tx.wallet.updateMany({
        where: { userId: req.user!.sub, status: "ACTIVE" },
        data: { status: "REVOKED", revokedAt: new Date() },
      });
      await tx.activeWallet.deleteMany({ where: { userId: req.user!.sub } });

      const wallet = await tx.wallet.create({
        data: { userId: req.user!.sub, address, chainId: challenge.chainId, status: "ACTIVE" },
      });
      await tx.activeWallet.create({
        data: { address, userId: req.user!.sub, walletId: wallet.id, chainId: challenge.chainId },
      });
      await tx.auditLog.create({
        data: {
          userId: req.user!.sub,
          action: "WALLET_LINKED",
          entityType: "Wallet",
          entityId: wallet.id,
          metadata: { address, chainId: challenge.chainId },
        },
      });
      return wallet;
    });

    res.status(201).json({ wallet: linked });
  }),
);

walletsRouter.post(
  "/:id/revoke",
  asyncHandler(async (req, res) => {
    const wallet = await prisma.wallet.findFirst({ where: { id: req.params.id, userId: req.user!.sub } });
    if (!wallet) throw new AppError(404, "WALLET_NOT_FOUND", "No se encontró la billetera.");
    await prisma.$transaction([
      prisma.wallet.update({ where: { id: wallet.id }, data: { status: "REVOKED", revokedAt: new Date() } }),
      prisma.activeWallet.deleteMany({ where: { walletId: wallet.id } }),
      prisma.auditLog.create({
        data: { userId: req.user!.sub, action: "WALLET_REVOKED", entityType: "Wallet", entityId: wallet.id },
      }),
    ]);
    res.json({ revoked: true });
  }),
);
