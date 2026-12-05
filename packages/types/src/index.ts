export const ROLES = [
  "APPLICANT",
  "GUARANTOR",
  "EMPLOYER",
  "ARBITRATOR",
  "PLATFORM_ADMIN",
  "SUPER_ADMIN",
  "AUDITOR",
  "SYSTEM",
] as const;

export type Role = (typeof ROLES)[number];

export const CURRICULUM_STATES = [
  "Registrada",
  "GarantiaDepositada",
  "PendienteAvales",
  "Certificada",
  "Contratada",
  "EnEvaluacion",
  "EnControversia",
  "Aprobada",
  "NoApta",
  "Fraudulenta",
  "Liquidada",
  "Cancelada",
] as const;

export type CurriculumChainState = (typeof CURRICULUM_STATES)[number];

export const TX_STATUSES = [
  "CREATED",
  "SUBMITTED",
  "PENDING",
  "INCLUDED",
  "CONFIRMED",
  "FINALIZED",
  "FAILED",
  "REVERTED",
  "DROPPED",
  "REPLACED",
  "ORPHANED",
] as const;

export type TransactionStatus = (typeof TX_STATUSES)[number];

export interface ApiErrorBody {
  code: string;
  message: string;
  correlationId?: string;
  details?: unknown;
}
