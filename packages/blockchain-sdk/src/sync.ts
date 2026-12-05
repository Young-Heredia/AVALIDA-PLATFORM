export type SyncAction = "wait" | "apply" | "skip" | "orphan" | "reconcile";

export function decideEventAction(input: {
  confirmations: number;
  minConfirmations: number;
  canonical: boolean;
  alreadyApplied: boolean;
}): SyncAction {
  if (!input.canonical && input.alreadyApplied) return "reconcile";
  if (!input.canonical) return "orphan";
  if (input.alreadyApplied) return "skip";
  if (input.confirmations < input.minConfirmations) return "wait";
  return "apply";
}

export async function withFailover<T>(operations: Array<() => Promise<T>>): Promise<T> {
  let lastError: unknown;
  for (const operation of operations) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Ningún proveedor RPC respondió.");
}

export const TRANSACTION_STATUSES = [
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

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export interface ReceiptObservation {
  found: boolean;
  success?: boolean;
  confirmations: number;
  minConfirmations: number;
  finalityConfirmations: number;
  dropped?: boolean;
  replaced?: boolean;
  canonical?: boolean;
}

/**
 * Un hash devuelto por la billetera nunca confirma la transacción.
 * Hace falta un recibo, el estado de ejecución y las confirmaciones configuradas.
 */
export function interpretTransaction(current: TransactionStatus, observation: ReceiptObservation): TransactionStatus {
  if (observation.replaced) return "REPLACED";
  if (observation.dropped) return "DROPPED";
  if (observation.canonical === false && (current === "CONFIRMED" || current === "INCLUDED" || current === "FINALIZED")) {
    return "ORPHANED";
  }
  if (!observation.found) {
    if (current === "CREATED") return "SUBMITTED";
    return current === "CONFIRMED" || current === "FINALIZED" ? current : "PENDING";
  }
  if (observation.success === false) return "REVERTED";
  if (observation.confirmations <= 0) return "INCLUDED";
  if (observation.confirmations < observation.minConfirmations) return "INCLUDED";
  if (observation.confirmations >= observation.finalityConfirmations) return "FINALIZED";
  return "CONFIRMED";
}
