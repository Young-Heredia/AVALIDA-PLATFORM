import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "../../core/errors/app-error";
import { prisma } from "../../infrastructure/database/prisma";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/auth";

export const certificationsRouter = Router();
export const guarantorsRouter = Router();

certificationsRouter.use(requireAuth);
guarantorsRouter.use(requireAuth);

const weiSchema = z.string().regex(/^[1-9]\d*$/);

certificationsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = z.object({ curriculumVersionId: z.string(), depositWei: weiSchema }).parse(req.body);
    if (BigInt(body.depositWei) % 3n !== 0n) {
      throw new AppError(422, "DEPOSIT_NOT_DIVISIBLE", "X debe ser divisible exactamente entre 3 wei.");
    }
    const wallet = await prisma.activeWallet.findUnique({ where: { userId: req.user!.sub } });
    if (!wallet) throw new AppError(409, "WALLET_REQUIRED", "Vincula una billetera antes de abrir la certificación.");
    const version = await prisma.curriculumVersion.findFirst({
      where: { id: body.curriculumVersionId, curriculum: { ownerId: req.user!.sub } },
    });
    if (!version) throw new AppError(404, "VERSION_NOT_FOUND", "La versión no pertenece al postulante.");

    const process = await prisma.certificationProcess.create({
      data: {
        applicantId: req.user!.sub,
        curriculumVersionId: version.id,
        depositWei: new Prisma.Decimal(body.depositWei),
        status: "AWAITING_CHAIN",
      },
    });
    res.status(201).json({
      ...process,
      depositWei: process.depositWei.toFixed(0),
      chainAuthority: "El depósito y los avales solo quedan confirmados cuando el contrato emite los eventos.",
    });
  }),
);

certificationsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const process = await prisma.certificationProcess.findUnique({
      where: { id: req.params.id },
      include: { invitations: true, declarations: true, projection: true, version: true },
    });
    if (!process) throw new AppError(404, "CERTIFICATION_NOT_FOUND", "El proceso no existe.");
    const participant = process.applicantId === req.user!.sub || process.invitations.some((item) => item.inviteeId === req.user!.sub);
    if (!participant && !req.user!.roles.includes("AUDITOR") && !req.user!.roles.includes("PLATFORM_ADMIN")) {
      throw new AppError(403, "FORBIDDEN", "No participas en este proceso.");
    }
    res.json({ ...process, depositWei: process.depositWei.toFixed(0) });
  }),
);

certificationsRouter.post(
  "/:id/invitations",
  asyncHandler(async (req, res) => {
    const body = z.object({ inviteeId: z.string() }).parse(req.body);
    const process = await prisma.certificationProcess.findFirst({
      where: { id: req.params.id, applicantId: req.user!.sub },
      include: { invitations: true },
    });
    if (!process) throw new AppError(404, "CERTIFICATION_NOT_FOUND", "El proceso no existe.");
    if (body.inviteeId === req.user!.sub) throw new AppError(409, "SELF_GUARANTEE", "No puedes avalar tu propia hoja de vida.");
    if (process.invitations.length >= 3) throw new AppError(409, "GUARANTOR_LIMIT", "El proceso admite exactamente tres garantes.");
    const invitee = await prisma.user.findUnique({ where: { id: body.inviteeId }, include: { activeWallet: true, identities: true } });
    if (!invitee || invitee.identities.length === 0) {
      throw new AppError(404, "GUARANTOR_NOT_FOUND", "El garante debe tener una identidad autenticada.");
    }
    if (!invitee.activeWallet) throw new AppError(409, "GUARANTOR_WALLET_REQUIRED", "El garante todavía no vinculó su billetera.");
    const sameIdentity = await prisma.userIdentity.findFirst({
      where: {
        userId: invitee.id,
        OR: (await prisma.userIdentity.findMany({ where: { userId: req.user!.sub } })).map((identity) => ({
          provider: identity.provider,
          issuer: identity.issuer,
          subject: identity.subject,
        })),
      },
    });
    if (sameIdentity) throw new AppError(409, "SELF_GUARANTEE", "La identidad del garante coincide con la del postulante.");

    const invitation = await prisma.guarantorInvitation.create({
      data: {
        processId: process.id,
        inviterId: req.user!.sub,
        inviteeId: invitee.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    await prisma.notification.create({
      data: {
        userId: invitee.id,
        type: "GUARANTOR_INVITATION",
        title: "Invitación para avalar una hoja de vida",
        body: "Un postulante te invitó a revisar su hoja de vida y constituir una garantía.",
      },
    });
    res.status(201).json(invitation);
  }),
);

guarantorsRouter.get(
  "/invitations",
  asyncHandler(async (req, res) => {
    const items = await prisma.guarantorInvitation.findMany({
      where: { inviteeId: req.user!.sub },
      include: { process: { include: { version: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ items });
  }),
);

guarantorsRouter.post(
  "/invitations/:id/accept",
  asyncHandler(async (req, res) => respond(req.params.id, req.user!.sub, "ACCEPTED", res)),
);

guarantorsRouter.post(
  "/invitations/:id/reject",
  asyncHandler(async (req, res) => respond(req.params.id, req.user!.sub, "REJECTED", res)),
);

async function respond(id: string, userId: string, status: "ACCEPTED" | "REJECTED", res: import("express").Response) {
  const invitation = await prisma.guarantorInvitation.findFirst({ where: { id, inviteeId: userId } });
  if (!invitation) throw new AppError(404, "INVITATION_NOT_FOUND", "La invitación no existe.");
  if (invitation.status !== "PENDING") throw new AppError(409, "INVITATION_CLOSED", "La invitación ya fue respondida.");
  if (invitation.expiresAt.getTime() < Date.now()) {
    await prisma.guarantorInvitation.update({ where: { id }, data: { status: "EXPIRED" } });
    throw new AppError(409, "INVITATION_EXPIRED", "La invitación venció.");
  }
  const updated = await prisma.guarantorInvitation.update({
    where: { id },
    data: { status, respondedAt: new Date() },
  });
  res.json(updated);
}
