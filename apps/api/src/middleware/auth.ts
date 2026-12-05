import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { getConfig } from "../config/env";
import { AppError } from "../core/errors/app-error";

export interface AccessTokenPayload {
  sub: string;
  roles: string[];
  simulated: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
      correlationId?: string;
    }
  }
}

export function readAccessToken(req: Request): string | undefined {
  const header = req.header("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7);
  const cookie = req.cookies?.dpc_access;
  return typeof cookie === "string" ? cookie : undefined;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readAccessToken(req);
  if (!token) {
    next(new AppError(401, "UNAUTHENTICATED", "Debes iniciar sesión."));
    return;
  }
  try {
    const payload = jwt.verify(token, getConfig().JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (!payload.sub || !Array.isArray(payload.roles)) {
      throw new Error("payload incompleto");
    }
    req.user = payload;
    next();
  } catch {
    next(new AppError(401, "UNAUTHENTICATED", "La sesión no es válida."));
  }
}

export function requireRoles(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(new AppError(401, "UNAUTHENTICATED", "Debes iniciar sesión."));
      return;
    }
    const allowed = req.user.roles.includes("SUPER_ADMIN") || roles.some((role) => req.user?.roles.includes(role));
    if (!allowed) {
      next(new AppError(403, "FORBIDDEN", "No tienes permiso para esta operación."));
      return;
    }
    next();
  };
}
