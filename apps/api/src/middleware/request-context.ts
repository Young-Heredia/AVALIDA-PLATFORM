import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { getConfig } from "../config/env";
import { AppError } from "../core/errors/app-error";

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header("x-correlation-id");
  req.correlationId = incoming && incoming.length < 80 ? incoming : randomUUID();
  res.setHeader("x-correlation-id", req.correlationId);
  next();
}

export function requireMutationHeader(req: Request, _res: Response, next: NextFunction) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    next();
    return;
  }
  if (req.header("x-dpc-request") !== "1") {
    next(new AppError(403, "CSRF_HEADER_REQUIRED", "Falta el encabezado de la aplicación."));
    return;
  }
  next();
}

export function securityHeadersEnabled(): boolean {
  return getConfig().NODE_ENV === "production";
}
