import { randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { getConfig } from "../../config/env";
import { AppError } from "../../core/errors/app-error";
import { prisma } from "../../infrastructure/database/prisma";
import {
  assertCiudadaniaConfigured,
  authorizationRedirect,
  createPkce,
  exchangeCode,
  identityFromAccessToken,
} from "../../infrastructure/identity-provider/ciudadania-digital";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/auth";
import {
  clearSessionCookies,
  getSessionUser,
  openSession,
  revokeSession,
  rotateSession,
  setSessionCookies,
  upsertFederatedUser,
} from "./auth.service";

export const authRouter = Router();

const mockSchema = z.object({
  subject: z.string().min(3).max(120),
  givenName: z.string().min(1).max(80),
  familyName: z.string().min(1).max(80),
  email: z.string().email().optional(),
});

authRouter.get(
  "/providers",
  asyncHandler(async (_req, res) => {
    const config = getConfig();
    let ciudadaniaConfigured = false;
    try {
      assertCiudadaniaConfigured();
      ciudadaniaConfigured = true;
    } catch {
      ciudadaniaConfigured = false;
    }
    res.json({
      ciudadaniaDigital: {
        enabled: config.CD_ENABLED === "true",
        configured: ciudadaniaConfigured,
        simulated: false,
      },
      mock: {
        enabled: config.MOCK_IDENTITY_ENABLED === "true",
        simulated: true,
      },
    });
  }),
);

authRouter.get(
  "/ciudadania-digital",
  asyncHandler(async (req, res) => {
    assertCiudadaniaConfigured();
    const state = randomBytes(24).toString("base64url");
    const nonce = randomBytes(24).toString("base64url");
    const pkce = createPkce();
    await prisma.oAuthTransaction.create({
      data: {
        state,
        nonce,
        codeVerifier: pkce.verifier,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    const url = await authorizationRedirect(state, nonce, pkce.challenge);
    res.redirect(url);
  }),
);

authRouter.get(
  "/ciudadania-digital/callback",
  asyncHandler(async (req, res) => {
    const parsed = z
      .object({ code: z.string().min(1), state: z.string().min(1) })
      .safeParse({ code: req.query.code, state: req.query.state });
    if (!parsed.success) throw new AppError(400, "OAUTH_RESPONSE_INVALID", "La respuesta de autenticación está incompleta.");

    const transaction = await prisma.oAuthTransaction.findUnique({ where: { state: parsed.data.state } });
    if (!transaction || transaction.consumedAt || transaction.expiresAt.getTime() < Date.now()) {
      throw new AppError(400, "OAUTH_STATE_INVALID", "El parámetro state no es válido o ya fue utilizado.");
    }
    await prisma.oAuthTransaction.update({ where: { id: transaction.id }, data: { consumedAt: new Date() } });

    const token = await exchangeCode(parsed.data.code, transaction.codeVerifier);
    const identity = await identityFromAccessToken(token.accessToken, token.idToken);
    const user = await upsertFederatedUser(identity);
    const session = await openSession(user.id, req.header("user-agent"), req.ip);
    setSessionCookies(res, session.accessToken, session.refreshToken);
    await prisma.auditLog.create({
      data: { userId: user.id, action: "LOGIN", entityType: "User", entityId: user.id, metadata: { provider: "ciudadania-digital" } },
    });
    res.redirect(`${getConfig().APP_URL}/auth/callback`);
  }),
);

authRouter.post(
  "/mock/login",
  asyncHandler(async (req, res) => {
    if (getConfig().MOCK_IDENTITY_ENABLED !== "true") {
      throw new AppError(403, "MOCK_IDENTITY_DISABLED", "El proveedor simulado está deshabilitado.");
    }
    const body = mockSchema.parse(req.body);
    const user = await upsertFederatedUser({
      provider: "mock",
      issuer: "https://identity.local/mock",
      subject: body.subject,
      simulated: true,
      email: body.email,
      givenName: body.givenName,
      familyName: body.familyName,
      displayName: `${body.givenName} ${body.familyName}`,
    });
    const session = await openSession(user.id, req.header("user-agent"), req.ip);
    setSessionCookies(res, session.accessToken, session.refreshToken);
    res.status(201).json({
      simulated: true,
      user: await getSessionUser(user.id),
    });
  }),
);

authRouter.post(
  "/refresh",
  asyncHandler(async (req, res) => {
    const cookie = typeof req.cookies?.dpc_refresh === "string" ? req.cookies.dpc_refresh : undefined;
    const session = await rotateSession(cookie);
    setSessionCookies(res, session.accessToken, session.refreshToken);
    res.json({ refreshed: true });
  }),
);

authRouter.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const cookie = typeof req.cookies?.dpc_refresh === "string" ? req.cookies.dpc_refresh : undefined;
    await revokeSession(cookie);
    clearSessionCookies(res);
    res.json({ loggedOut: true });
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getSessionUser(req.user!.sub));
  }),
);
