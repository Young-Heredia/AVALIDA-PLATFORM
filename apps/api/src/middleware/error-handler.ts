import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "../core/errors/app-error";
import { logger } from "../infrastructure/logging/logger";

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction) {
  if (error instanceof AppError) {
    res.status(error.status).json({
      code: error.code,
      message: error.message,
      correlationId: req.correlationId,
      details: error.details,
    });
    return;
  }
  if (error instanceof ZodError) {
    res.status(422).json({
      code: "VALIDATION_ERROR",
      message: "La solicitud no cumple el formato esperado.",
      correlationId: req.correlationId,
      details: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    res.status(409).json({
      code: "CONFLICT",
      message: "El registro entra en conflicto con una restricción única.",
      correlationId: req.correlationId,
    });
    return;
  }
  logger.error({ err: error, correlationId: req.correlationId }, "unhandled error");
  res.status(500).json({
    code: "INTERNAL_ERROR",
    message: "Ocurrió un error interno.",
    correlationId: req.correlationId,
  });
}
