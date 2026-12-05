import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "../../core/errors/app-error";
import { prisma } from "../../infrastructure/database/prisma";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/auth";

export const profilesRouter = Router();

const profileSchema = z.object({
  headline: z.string().max(160).optional(),
  summary: z.string().max(4000).optional(),
  country: z.string().max(80).optional(),
  department: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  publicContact: z.string().max(160).optional(),
  salaryExpectation: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
  salaryCurrency: z.string().max(8).optional(),
  availability: z.string().max(80).optional(),
  workMode: z.string().max(40).optional(),
  education: z
    .array(
      z.object({
        institution: z.string().min(1).max(160),
        degree: z.string().min(1).max(160),
        field: z.string().max(160).optional(),
        status: z.string().min(1).max(40),
      }),
    )
    .max(20)
    .optional(),
  experiences: z
    .array(
      z.object({
        company: z.string().min(1).max(160),
        role: z.string().min(1).max(160),
        description: z.string().max(2000).optional(),
      }),
    )
    .max(30)
    .optional(),
  skills: z
    .array(
      z.object({
        category: z.string().min(1).max(80),
        name: z.string().min(1).max(80),
        level: z.string().min(1).max(40),
        years: z.number().int().min(0).max(60).default(0),
      }),
    )
    .max(40)
    .optional(),
  languages: z.array(z.object({ language: z.string().min(1).max(40), level: z.string().min(1).max(40) })).max(15).optional(),
});

async function loadProfile(userId: string) {
  const profile = await prisma.professionalProfile.findUnique({
    where: { userId },
    include: { education: true, experiences: true, skills: { include: { skill: true } }, languages: true, certificates: true },
  });
  if (!profile) throw new AppError(404, "PROFILE_NOT_FOUND", "El perfil profesional no existe.");
  return profile;
}

profilesRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await loadProfile(req.user!.sub));
  }),
);

profilesRouter.patch(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = profileSchema.parse(req.body);
    const profile = await loadProfile(req.user!.sub);
    await prisma.$transaction(async (tx) => {
      await tx.professionalProfile.update({
        where: { id: profile.id },
        data: {
          headline: body.headline,
          summary: body.summary,
          country: body.country,
          department: body.department,
          city: body.city,
          publicContact: body.publicContact,
          salaryExpectation: body.salaryExpectation ? new Prisma.Decimal(body.salaryExpectation) : undefined,
          salaryCurrency: body.salaryCurrency,
          availability: body.availability,
          workMode: body.workMode,
        },
      });
      if (body.education) {
        await tx.education.deleteMany({ where: { profileId: profile.id } });
        await tx.education.createMany({ data: body.education.map((item) => ({ ...item, profileId: profile.id })) });
      }
      if (body.experiences) {
        await tx.workExperience.deleteMany({ where: { profileId: profile.id } });
        await tx.workExperience.createMany({ data: body.experiences.map((item) => ({ ...item, profileId: profile.id })) });
      }
      if (body.languages) {
        await tx.languageSkill.deleteMany({ where: { profileId: profile.id } });
        await tx.languageSkill.createMany({ data: body.languages.map((item) => ({ ...item, profileId: profile.id })) });
      }
      if (body.skills) {
        await tx.professionalSkill.deleteMany({ where: { profileId: profile.id } });
        for (const item of body.skills) {
          const skill = await tx.skill.upsert({
            where: { category_name: { category: item.category, name: item.name } },
            update: {},
            create: { category: item.category, name: item.name },
          });
          await tx.professionalSkill.create({
            data: { profileId: profile.id, skillId: skill.id, level: item.level, years: item.years },
          });
        }
      }
    });
    res.json(await loadProfile(req.user!.sub));
  }),
);

export function toPublicSnapshot(profile: Awaited<ReturnType<typeof loadProfile>>, title: string) {
  return {
    title,
    headline: profile.headline,
    summary: profile.summary,
    location: { country: profile.country, department: profile.department, city: profile.city },
    education: profile.education.map((item) => ({
      institution: item.institution,
      degree: item.degree,
      field: item.field,
      status: item.status,
    })),
    experiences: profile.experiences.map((item) => ({
      company: item.company,
      role: item.role,
      description: item.description,
    })),
    skills: profile.skills.map((item) => ({
      category: item.skill.category,
      name: item.skill.name,
      level: item.level,
      years: item.years,
    })),
    languages: profile.languages.map((item) => ({ language: item.language, level: item.level })),
    salaryExpectation: profile.salaryExpectation?.toString() ?? null,
    salaryCurrency: profile.salaryCurrency,
    availability: profile.availability,
    workMode: profile.workMode,
  };
}
