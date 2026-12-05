const ESTADOS = [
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

const RESOLUCIONES = ["Aprobada", "NoApta", "Fraudulenta", "Cancelada"] as const;

export type ChainProcessState = (typeof ESTADOS)[number];

function asIndex(value: unknown): number | null {
  if (typeof value === "bigint" || typeof value === "number") {
    return Number.isInteger(Number(value)) ? Number(value) : null;
  }
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return null;
}

/**
 * Traduce un evento del contrato al estado que queda después de esa transacción.
 * Devuelve null cuando el evento no cambia la máquina de estados del proceso.
 * Ethereum sigue siendo la fuente de verdad: esto solo nombra la proyección.
 */
export function projectStateFromEvent(eventName: string, args: Record<string, unknown>): ChainProcessState | null {
  switch (eventName) {
    case "HojaVidaRegistrada":
      return "Registrada";
    case "DepositoGarantia":
      return "GarantiaDepositada";
    case "GuarantorInvited":
      return "PendienteAvales";
    case "CertificationCompleted":
      return "Certificada";
    case "ProfesionalContratado":
      return "Contratada";
    case "HiringStarted":
      return "EnEvaluacion";
    case "EvaluationSubmitted": {
      const resultado = asIndex(args.resultado);
      if (resultado === 0) return "Aprobada";
      if (resultado === 1) return "NoApta";
      if (resultado === 2) return "EnControversia";
      return null;
    }
    case "EvaluationChallenged":
      return "EnControversia";
    case "DisputeResolved": {
      const resolucion = asIndex(args.resolucion);
      if (resolucion == null) return null;
      return RESOLUCIONES[resolucion] ?? null;
    }
    case "SettlementCompleted":
    case "ProcessExpired":
      return "Liquidada";
    case "ProcesoCancelado":
      return "Cancelada";
    default:
      return null;
  }
}

export function processIdFromEvent(args: Record<string, unknown>): bigint | null {
  const id = args.id;
  if (typeof id === "bigint") return id;
  if (typeof id === "number" && Number.isInteger(id) && id >= 0) return BigInt(id);
  if (typeof id === "string" && /^\d+$/.test(id)) return BigInt(id);
  return null;
}
