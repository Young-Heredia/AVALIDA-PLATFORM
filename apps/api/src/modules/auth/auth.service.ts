import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Response } from "express";
import jwt from "jsonwebtoken";
import { Prisma } from "@prisma/client";
import { getConfig } from "../../config/env";
import { AppError } from "../../core/errors/app-error";
import { prisma } from "../../infrastructure/database/prisma";
import type { FederatedIdentity } from "../../infrastructure/identity-provider/types";
import type { AccessTokenPayload } from "../../middleware/auth";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function cookieBase() {
  const config = getConfig();
  return {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}

export function setSessionCookies(res: Response, accessToken: string, refreshToken: string) {
  const base = cookieBase();
  res.cookie("dpc_access", accessToken, { ...base, maxAge: ACCESS_TTL_SECONDS * 1000 });
  res.cookie("dpc_refresh", refreshToken, { ...base, maxAge: REFRESH_TTL_SECONDS * 1000 });
}

export function clearSessionCookies(res: Response) {
  const base = cookieBase();
  res.clearCookie("dpc_access", base);
  res.clearCookie("dpc_refresh", base);
}

async function defaultRoles(simulated: boolean): Promise<string[]> {
  const codes = ["APPLICANT", "GUARANTOR", "EMPLOYER"];
  if (simulated) codes.push("APPLICANT");
  const roles = await prisma.role.findMany({ where: { code: { in: ["APPLICANT", "GUARANTOR", "EMPLOYER"] } } });
  return roles.map((role) => role.id);
}

export async function upsertFederatedUser(identity: FederatedIdentity) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.userIdentity.findUnique({
      where: {
        provider_issuer_subject: {
          provider: identity.provider,
          issuer: identity.issuer,
          subject: identity.subject,
        },
      },
      include: { user: { include: { roles: { include: { role: true } } } } },
    });

    if (existing) {
      const user = await tx.user.update({
        where: { id: existing.userId },
        data: {
          displayName: identity.displayName,
          email: identity.email,
          simulated: identity.simulated,
        },
      });
      await tx.userIdentity.update({
        where: { id: existing.id },
        data: {
          email: identity.email,
          givenName: identity.givenName,
          familyName: identity.familyName,
          documentHash: identity.documentHash,
          simulated: identity.simulated,
        },
      });
      return user;
    }

    const roleIds = await defaultRoles(identity.simulated);
    return tx.user.create({
      data: {
        displayName: identity.displayName,
        email: identity.email,
        simulated: identity.simulated,
        identities: {
          create: {
            provider: identity.provider,
            issuer: identity.issuer,
            subject: identity.subject,
            simulated: identity.simulated,
            email: identity.email,
            givenName: identity.givenName,
            familyName: identity.familyName,
            documentHash: identity.documentHash,
          },
        },
        roles: { create: roleIds.map((roleId) => ({ roleId })) },
        profile: { create: { country: "Bolivia" } },
      },
    });
  });
}

export async function openSession(userId: string, userAgent?: string, ipAddress?: string) {
  const config = getConfig();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { roles: { include: { role: true } } },
  });
  if (!user || user.status !== "ACTIVE") {
    throw new AppError(403, "ACCOUNT_UNAVAILABLE", "La cuenta no está activa.");
  }
  const roles = user.roles.map((item) => item.role.code);
  const refreshToken = randomBytes(32).toString("base64url");
  const session = await prisma.userSession.create({
    data: {
      userId,
      refreshTokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
      userAgent,
      ipAddress,
    },
  });
  const accessPayload: AccessTokenPayload = { sub: userId, roles, simulated: user.simulated };
  const accessToken = jwt.sign(accessPayload, config.JWT_ACCESS_SECRET, { expiresIn: ACCESS_TTL_SECONDS });
  const signedRefresh = jwt.sign({ sub: userId, sid: session.id, jti: randomUUID() }, config.JWT_REFRESH_SECRET, {
    expiresIn: REFRESH_TTL_SECONDS,
  });
  return { accessToken, refreshToken: `${signedRefresh}.${refreshToken}`, roles, simulated: user.simulated };
}

export async function rotateSession(refreshCookie: string | undefined) {
  if (!refreshCookie) throw new AppError(401, "UNAUTHENTICATED", "No hay sesión para renovar.");
  const [signed, secret] = splitRefresh(refreshCookie);
  const config = getConfig();
  let payload: { sub?: string; sid?: string };
  try {
    payload = jwt.verify(signed, config.JWT_REFRESH_SECRET) as { sub?: string; sid?: string };
  } catch {
    throw new AppError(401, "UNAUTHENTICATED", "La sesión expiró.");
  }
  if (!payload.sid || !payload.sub) throw new AppError(401, "UNAUTHENTICATED", "La sesión no es válida.");
  const session = await prisma.userSession.findUnique({ where: { id: payload.sid } });
  if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) {
    throw new AppError(401, "UNAUTHENTICATED", "La sesión fue revocada.");
  }
  if (session.refreshTokenHash !== hashToken(secret) || session.userId !== payload.sub) {
    await prisma.userSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    throw new AppError(401, "REFRESH_REUSE", "Se detectó reutilización de la sesión y fue revocada.");
  }
  await prisma.userSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
  return openSession(session.userId);
}

function splitRefresh(value: string): [string, string] {
  const index = value.lastIndexOf(".");
  if (index <= 0) throw new AppError(401, "UNAUTHENTICATED", "La sesión no es válida.");
  return [value.slice(0, index), value.slice(index + 1)];
}

export async function revokeSession(refreshCookie: string | undefined) {
  if (!refreshCookie) return;
  try {
    const [signed] = splitRefresh(refreshCookie);
    const payload = jwt.verify(signed, getConfig().JWT_REFRESH_SECRET) as { sid?: string };
    if (payload.sid) {
      await prisma.userSession.updateMany({
        where: { id: payload.sid, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  } catch {
    return;
  }
}

export async function getSessionUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      roles: { include: { role: true } },
      identities: true,
      activeWallet: true,
      profile: true,
    },
  });
  if (!user) throw new AppError(404, "USER_NOT_FOUND", "El usuario no existe.");
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    simulated: user.simulated,
    status: user.status,
    roles: user.roles.map((item) => item.role.code),
    identities: user.identities.map((identity) => ({
      provider: identity.provider,
      issuer: identity.issuer,
      subject: identity.subject,
      simulated: identity.simulated,
    })),
    wallet: user.activeWallet
      ? { address: user.activeWallet.address, chainId: user.activeWallet.chainId }
      : null,
    profile: user.profile,
  };
}

export function opaqueIdFor(userId: string): string {
  return createHash("sha256").update(`dpc-opaque:${getConfig().SESSION_SECRET}:${userId}`).digest("hex");
}

export const decimal = (value: string) => new Prisma.Decimal(value);
