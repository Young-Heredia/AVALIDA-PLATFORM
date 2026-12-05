import { Router } from "express";
import { z } from "zod";
import { AppError } from "../../core/errors/app-error";
import { prisma } from "../../infrastructure/database/prisma";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth, requireRoles } from "../../middleware/auth";

export const hiringRouter = Router();
export const evaluationsRouter = Router();
export const disputesRouter = Router();

hiringRouter.use(requireAuth);
evaluationsRouter.use(requireAuth);
disputesRouter.use(requireAuth);

hiringRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const items = await prisma.hiringProcess.findMany({
      where: {
        OR: [{ employerId: req.user!.sub }, { certification: { applicantId: req.user!.sub } }],
      },
      include: { evaluations: true, certification: { include: { projection: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ items });
  }),
);

hiringRouter.post(
  "/",
  requireRoles("EMPLOYER"),
  asyncHandler(async (req, res) => {
    const body = z.object({ certificationId: z.string(), evaluationDays: z.number().int().min(1).max(180) }).parse(req.body);
    const certification = await prisma.certificationProcess.findUnique({
      where: { id: body.certificationId },
      include: { projection: true, hiring: true },
    });
    if (!certification) throw new AppError(404, "CERTIFICATION_NOT_FOUND", "La certificación no existe.");
    if (certification.applicantId === req.user!.sub) {
      throw new AppError(409, "CONFLICT_OF_INTEREST", "No puedes contratar tu propia certificación.");
    }
    if (certification.projection?.state !== "Certificada") {
      throw new AppError(409, "NOT_CERTIFIED_ON_CHAIN", "La publicación certificada todavía no está confirmada en Ethereum.");
    }
    if (certification.hiring.some((item) => item.status === "ACCEPTED" || item.status === "REQUESTED")) {
      throw new AppError(409, "ACTIVE_HIRING", "Esta garantía ya tiene una contratación abierta.");
    }
    const hiring = await prisma.hiringProcess.create({
      data: {
        certificationId: certification.id,
        employerId: req.user!.sub,
        chainProcessId: certification.chainProcessId,
        status: "REQUESTED",
        evaluationEndsAt: new Date(Date.now() + body.evaluationDays * 24 * 60 * 60 * 1000),
      },
    });
    await prisma.notification.create({
      data: {
        userId: certification.applicantId,
        type: "HIRING_REQUEST",
        title: "Solicitud de contratación",
        body: "Una empresa quiere iniciar una evaluación sobre tu certificación.",
      },
    });
    res.status(201).json(hiring);
  }),
);

hiringRouter.post(
  "/:id/accept",
  asyncHandler(async (req, res) => {
    const hiring = await ownedByApplicant(req.params.id, req.user!.sub);
    const updated = await prisma.hiringProcess.update({ where: { id: hiring.id }, data: { status: "ACCEPTED" } });
    res.json(updated);
  }),
);

hiringRouter.post(
  "/:id/cancel",
  asyncHandler(async (req, res) => {
    const hiring = await prisma.hiringProcess.findUnique({ where: { id: req.params.id }, include: { certification: true } });
    if (!hiring) throw new AppError(404, "HIRING_NOT_FOUND", "La contratación no existe.");
    const allowed = hiring.employerId === req.user!.sub || hiring.certification.applicantId === req.user!.sub;
    if (!allowed) throw new AppError(403, "FORBIDDEN", "No puedes cancelar esta contratación.");
    const updated = await prisma.hiringProcess.update({ where: { id: hiring.id }, data: { status: "CANCELLED" } });
    res.json({ ...updated, chainNote: "La devolución económica se ejecuta en el contrato, no en esta solicitud." });
  }),
);

hiringRouter.post(
  "/:id/evaluations",
  requireRoles("EMPLOYER"),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        outcome: z.enum(["SATISFACTORY", "NOT_SUITABLE", "FRAUD_ALLEGED"]),
        summary: z.string().min(3).max(4000),
      })
      .parse(req.body);
    const hiring = await prisma.hiringProcess.findFirst({ where: { id: req.params.id, employerId: req.user!.sub } });
    if (!hiring || hiring.status !== "ACCEPTED") {
      throw new AppError(409, "HIRING_NOT_ACTIVE", "La contratación no está aceptada.");
    }
    const evaluation = await prisma.professionalEvaluation.create({
      data: {
        hiringId: hiring.id,
        evaluatorId: req.user!.sub,
        outcome: body.outcome,
        summary: body.summary,
      },
    });
    if (body.outcome === "FRAUD_ALLEGED") {
      await prisma.dispute.create({
        data: {
          evaluationId: evaluation.id,
          openerId: req.user!.sub,
          reason: body.summary,
          status: "OPEN",
        },
      });
    }
    res.status(201).json({
      evaluation,
      economicEffect: "Ningún resultado de esta API mueve Ether. La liquidación la ejecuta el contrato según su máquina de estados.",
    });
  }),
);

evaluationsRouter.post(
  "/:id/challenge",
  asyncHandler(async (req, res) => {
    const body = z.object({ reason: z.string().min(3).max(4000) }).parse(req.body);
    const evaluation = await prisma.professionalEvaluation.findUnique({
      where: { id: req.params.id },
      include: { hiring: { include: { certification: true } }, dispute: true },
    });
    if (!evaluation) throw new AppError(404, "EVALUATION_NOT_FOUND", "La evaluación no existe.");
    if (evaluation.hiring.certification.applicantId !== req.user!.sub) {
      throw new AppError(403, "FORBIDDEN", "Solo el postulante puede impugnar desde este endpoint.");
    }
    if (evaluation.dispute) throw new AppError(409, "DISPUTE_EXISTS", "Ya existe una controversia.");
    const dispute = await prisma.dispute.create({
      data: { evaluationId: evaluation.id, openerId: req.user!.sub, reason: body.reason },
    });
    res.status(201).json(dispute);
  }),
);

disputesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const items = await prisma.dispute.findMany({
      where: {
        OR: [
          { openerId: req.user!.sub },
          { arbitratorId: req.user!.sub },
          { evaluation: { hiring: { certification: { applicantId: req.user!.sub } } } },
          { evaluation: { evaluatorId: req.user!.sub } },
        ],
      },
      include: { resolution: true },
      orderBy: { createdAt: "desc" },
    });
    res.json({ items });
  }),
);

disputesRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const dispute = await prisma.dispute.findUnique({
      where: { id: req.params.id },
      include: { evidence: true, resolution: true, evaluation: true },
    });
    if (!dispute) throw new AppError(404, "DISPUTE_NOT_FOUND", "La controversia no existe.");
    res.json(dispute);
  }),
);

disputesRouter.post(
  "/:id/evidence",
  asyncHandler(async (req, res) => {
    const body = z.object({ description: z.string().min(1).max(1000), sha256: z.string().regex(/^[a-f0-9]{64}$/) }).parse(req.body);
    const evidence = await prisma.disputeEvidence.create({
      data: {
        disputeId: req.params.id,
        description: body.description,
        sha256: body.sha256,
        storageKey: `evidence/${req.params.id}/${body.sha256}`,
      },
    });
    res.status(201).json(evidence);
  }),
);

disputesRouter.post(
  "/:id/resolve",
  requireRoles("ARBITRATOR"),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        outcome: z.enum(["Aprobada", "NoApta", "Fraudulenta", "Cancelada"]),
        liabilityMask: z.number().int().min(0).max(15),
        resolutionHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
        rationale: z.string().min(3).max(4000),
      })
      .parse(req.body);
    if (body.outcome === "Fraudulenta" && body.liabilityMask === 0) {
      throw new AppError(422, "LIABILITY_REQUIRED", "El fraude demostrado debe indicar responsables.");
    }
    if (body.outcome !== "Fraudulenta" && body.liabilityMask !== 0) {
      throw new AppError(422, "LIABILITY_NOT_ALLOWED", "No se asigna responsabilidad si la resolución no es fraudulenta.");
    }
    const dispute = await prisma.dispute.findUnique({ where: { id: req.params.id } });
    if (!dispute) throw new AppError(404, "DISPUTE_NOT_FOUND", "La controversia no existe.");
    if (dispute.openerId === req.user!.sub) throw new AppError(409, "CONFLICT_OF_INTEREST", "No puedes resolver una controversia propia.");
    const resolution = await prisma.disputeResolutionRecord.create({
      data: {
        disputeId: dispute.id,
        outcome: body.outcome,
        liabilityMask: body.liabilityMask,
        resolutionHash: body.resolutionHash,
        rationale: body.rationale,
      },
    });
    await prisma.dispute.update({
      where: { id: dispute.id },
      data: { status: "RESOLVED", arbitratorId: req.user!.sub },
    });
    res.status(201).json({
      resolution,
      chainNote: "Esta resolución autoriza la llamada on-chain. No transfiere Ether por sí misma.",
    });
  }),
);

async function ownedByApplicant(id: string, userId: string) {
  const hiring = await prisma.hiringProcess.findFirst({
    where: { id, certification: { applicantId: userId } },
  });
  if (!hiring) throw new AppError(404, "HIRING_NOT_FOUND", "La contratación no existe.");
  return hiring;
}
