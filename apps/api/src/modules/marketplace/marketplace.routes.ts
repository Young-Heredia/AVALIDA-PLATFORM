import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../infrastructure/database/prisma";
import { asyncHandler } from "../../middleware/async-handler";

export const marketplaceRouter = Router();

marketplaceRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = z
      .object({
        q: z.string().max(80).optional(),
        skill: z.string().max(80).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(50).default(12),
      })
      .parse(req.query);

    const where = {
      projection: { is: { state: "Certificada" } },
      ...(query.q
        ? { version: { curriculum: { title: { contains: query.q } } } }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.certificationProcess.count({ where }),
      prisma.certificationProcess.findMany({
        where,
        include: {
          projection: true,
          version: { include: { curriculum: true } },
          applicant: { include: { profile: { include: { skills: { include: { skill: true } } } } } },
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const filtered = query.skill
      ? items.filter((item) =>
          item.applicant.profile?.skills.some((entry) => entry.skill.name.toLowerCase().includes(query.skill!.toLowerCase())),
        )
      : items;

    res.json({
      page: query.page,
      pageSize: query.pageSize,
      total,
      items: filtered.map((item) => ({
        id: item.id,
        title: item.version.curriculum.title,
        version: item.version.versionNumber,
        sha256: item.version.sha256,
        chainState: item.projection?.state,
        chainProcessId: item.chainProcessId?.toString() ?? null,
        professional: {
          id: item.applicant.id,
          displayName: item.applicant.displayName,
          headline: item.applicant.profile?.headline,
          city: item.applicant.profile?.city,
          skills: item.applicant.profile?.skills.map((entry) => entry.skill.name) ?? [],
        },
      })),
    });
  }),
);

marketplaceRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const item = await prisma.certificationProcess.findFirst({
      where: { id: req.params.id, projection: { is: { state: "Certificada" } } },
      include: {
        projection: true,
        version: true,
        applicant: { include: { profile: { include: { skills: { include: { skill: true } }, education: true, experiences: true } } } },
      },
    });
    if (!item) {
      res.status(404).json({ code: "PROFESSIONAL_NOT_FOUND", message: "El profesional no tiene una certificación confirmada." });
      return;
    }
    res.json({
      id: item.id,
      snapshot: item.version.canonicalJson,
      sha256: item.version.sha256,
      chain: item.projection,
      professional: {
        displayName: item.applicant.displayName,
        headline: item.applicant.profile?.headline,
      },
    });
  }),
);
