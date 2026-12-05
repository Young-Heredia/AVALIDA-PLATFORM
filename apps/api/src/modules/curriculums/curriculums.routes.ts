import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import { z } from "zod";
import { canonicalize, sha256Hex } from "@dpc/blockchain-sdk";
import { getConfig } from "../../config/env";
import { AppError } from "../../core/errors/app-error";
import { prisma } from "../../infrastructure/database/prisma";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/auth";
import { toPublicSnapshot } from "../profiles/profiles.routes";

export const curriculumsRouter = Router();

curriculumsRouter.use(requireAuth);

curriculumsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const items = await prisma.curriculum.findMany({
      where: { ownerId: req.user!.sub },
      include: { versions: { orderBy: { versionNumber: "desc" } } },
      orderBy: { updatedAt: "desc" },
    });
    res.json({ items });
  }),
);

curriculumsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = z.object({ title: z.string().min(3).max(160) }).parse(req.body);
    const curriculum = await prisma.curriculum.create({ data: { ownerId: req.user!.sub, title: body.title } });
    res.status(201).json(curriculum);
  }),
);

curriculumsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const curriculum = await ownedCurriculum(req.params.id, req.user!.sub);
    res.json(curriculum);
  }),
);

curriculumsRouter.post(
  "/:id/versions",
  asyncHandler(async (req, res) => {
    const curriculum = await ownedCurriculum(req.params.id, req.user!.sub);
    const profile = await prisma.professionalProfile.findUnique({
      where: { userId: req.user!.sub },
      include: { education: true, experiences: true, skills: { include: { skill: true } }, languages: true, certificates: true },
    });
    if (!profile) throw new AppError(404, "PROFILE_NOT_FOUND", "Completa el perfil antes de versionar la hoja de vida.");
    const snapshot = toPublicSnapshot(profile, curriculum.title);
    const canonical = canonicalize(snapshot);
    const sha256 = await sha256Hex(canonical);
    const last = curriculum.versions[0];
    if (last && last.sha256 === sha256) {
      throw new AppError(409, "VERSION_UNCHANGED", "La hoja de vida no cambió respecto de la última versión.");
    }
    const version = await prisma.curriculumVersion.create({
      data: {
        curriculumId: curriculum.id,
        versionNumber: (last?.versionNumber ?? 0) + 1,
        canonicalJson: snapshot,
        sha256,
      },
    });
    res.status(201).json({ ...version, canonical, note: "Los avales anteriores no aplican a esta versión." });
  }),
);

curriculumsRouter.post(
  "/:id/verify",
  asyncHandler(async (req, res) => {
    const body = z.object({ versionId: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/) }).parse(req.body);
    const curriculum = await ownedCurriculum(req.params.id, req.user!.sub);
    const version = curriculum.versions.find((item) => item.id === body.versionId);
    if (!version) throw new AppError(404, "VERSION_NOT_FOUND", "La versión no existe.");
    const recomputed = await sha256Hex(canonicalize(version.canonicalJson));
    res.json({
      matchesStored: recomputed === version.sha256,
      matchesProvided: recomputed === body.sha256,
      sha256: recomputed,
    });
  }),
);

curriculumsRouter.post(
  "/:id/documents",
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        versionId: z.string(),
        fileName: z.string().min(1).max(180),
        mimeType: z.enum(["application/pdf", "application/json"]),
        contentBase64: z.string().min(1).max(3_000_000),
      })
      .parse(req.body);
    const curriculum = await ownedCurriculum(req.params.id, req.user!.sub);
    const version = curriculum.versions.find((item) => item.id === body.versionId);
    if (!version) throw new AppError(404, "VERSION_NOT_FOUND", "La versión no existe.");
    const bytes = Buffer.from(body.contentBase64, "base64");
    if (bytes.length === 0 || bytes.length > 2_000_000) {
      throw new AppError(413, "FILE_TOO_LARGE", "El documento debe pesar entre 1 byte y 2 MB.");
    }
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const storageKey = `${randomUUID()}${body.mimeType === "application/pdf" ? ".pdf" : ".json"}`;
    const directory = path.resolve(getConfig().STORAGE_PATH);
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, storageKey), bytes);
    const document = await prisma.curriculumDocument.create({
      data: {
        versionId: version.id,
        fileName: path.basename(body.fileName),
        storageKey,
        mimeType: body.mimeType,
        sizeBytes: bytes.length,
        sha256,
      },
    });
    res.status(201).json(document);
  }),
);

async function ownedCurriculum(id: string, ownerId: string) {
  const curriculum = await prisma.curriculum.findFirst({
    where: { id, ownerId },
    include: { versions: { orderBy: { versionNumber: "desc" }, include: { documents: true } } },
  });
  if (!curriculum) throw new AppError(404, "CURRICULUM_NOT_FOUND", "No se encontró la hoja de vida.");
  return curriculum;
}
