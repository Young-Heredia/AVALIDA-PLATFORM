export type EconomicScenario =
  | "satisfactoria"
  | "no_apta"
  | "fraude_todos"
  | "fraude_postulante"
  | "doble"
  | "controversia"
  | "vencimiento"
  | "cancelacion"
  | "recompensa_sin_fondos";

export interface SimulationInput {
  depositWei: bigint;
  rewardReservedWei: bigint;
  scenario: EconomicScenario;
}

export interface ParticipantPayout {
  role: "Postulante" | "Garante 1" | "Garante 2" | "Garante 3";
  depositedWei: bigint;
  receivesWei: bigint;
  penalizedWei: bigint;
}

export interface SimulationResult {
  valid: boolean;
  reason?: string;
  operationRejected: boolean;
  totalCustodyWei: bigint;
  guarantorDepositWei: bigint;
  payouts: ParticipantPayout[];
  compensationWei: bigint;
  lockedWei: bigint;
  withdrawableWei: bigint;
  additionalRequiredWei: bigint;
  additionalShortfallWei: bigint;
  contractRemainsSolvent: boolean;
}

const ROLE_NAMES = ["Postulante", "Garante 1", "Garante 2", "Garante 3"] as const;

export function parseEthToWei(value: string): bigint {
  const normalized = value.trim();
  if (!/^\d+(\.\d{1,18})?$/.test(normalized)) {
    throw new Error("El monto debe ser un número positivo con hasta 18 decimales.");
  }
  const [whole, fraction = ""] = normalized.split(".");
  const padded = `${fraction}${"0".repeat(18)}`.slice(0, 18);
  return BigInt(whole) * 10n ** 18n + BigInt(padded);
}

export function formatWei(wei: bigint, fractionDigits = 4): string {
  const negative = wei < 0n;
  const value = negative ? -wei : wei;
  const whole = value / 10n ** 18n;
  const fraction = (value % 10n ** 18n).toString().padStart(18, "0").slice(0, fractionDigits);
  return `${negative ? "-" : ""}${whole.toString()}.${fraction}`;
}

export function simulate(input: SimulationInput): SimulationResult {
  const empty = (reason: string): SimulationResult => ({
    valid: false,
    reason,
    operationRejected: true,
    totalCustodyWei: 0n,
    guarantorDepositWei: 0n,
    payouts: [],
    compensationWei: 0n,
    lockedWei: 0n,
    withdrawableWei: 0n,
    additionalRequiredWei: 0n,
    additionalShortfallWei: 0n,
    contractRemainsSolvent: true,
  });

  if (input.depositWei <= 0n || input.depositWei % 3n !== 0n) {
    return empty("X debe ser positivo y divisible exactamente entre 3 wei.");
  }
  if (input.rewardReservedWei < 0n) {
    return empty("La reserva de recompensa no puede ser negativa.");
  }

  const guarantorDepositWei = input.depositWei / 3n;
  const deposits = [input.depositWei, guarantorDepositWei, guarantorDepositWei, guarantorDepositWei];
  const totalCustodyWei = deposits.reduce((sum, value) => sum + value, 0n);
  const scenario = input.scenario === "recompensa_sin_fondos" ? "doble" : input.scenario;
  const reserved = input.scenario === "recompensa_sin_fondos" ? 0n : input.rewardReservedWei;

  const payouts: ParticipantPayout[] = ROLE_NAMES.map((role, index) => ({
    role,
    depositedWei: deposits[index],
    receivesWei: 0n,
    penalizedWei: 0n,
  }));

  let compensationWei = 0n;
  let lockedWei = totalCustodyWei;
  let operationRejected = false;
  let additionalRequiredWei = 0n;
  let additionalShortfallWei = 0n;
  let reason: string | undefined;

  const releaseDeposits = () => {
    for (const payout of payouts) payout.receivesWei = payout.depositedWei;
    lockedWei = 0n;
  };

  if (scenario === "satisfactoria" || scenario === "no_apta" || scenario === "vencimiento" || scenario === "cancelacion") {
    releaseDeposits();
    reason = "Se devuelve el capital depositado. El contratante no recibe garantías.";
  } else if (scenario === "fraude_todos") {
    for (const payout of payouts) payout.penalizedWei = payout.depositedWei;
    compensationWei = totalCustodyWei;
    lockedWei = 0n;
    reason = "La penalización de cada responsable es su propio depósito y va al fondo de compensación.";
  } else if (scenario === "fraude_postulante") {
    payouts[0].penalizedWei = payouts[0].depositedWei;
    compensationWei = payouts[0].depositedWei;
    for (const payout of payouts.slice(1)) payout.receivesWei = payout.depositedWei;
    lockedWei = 0n;
    reason = "Solo el postulante es responsable. Los garantes recuperan su aval.";
  } else if (scenario === "controversia") {
    reason = "Los fondos siguen bloqueados hasta una resolución autorizada.";
  } else if (scenario === "doble") {
    additionalRequiredWei = totalCustodyWei;
    if (reserved < additionalRequiredWei) {
      operationRejected = true;
      additionalShortfallWei = additionalRequiredWei - reserved;
      reason = "El contrato rechaza la devolución doble: la reserva de este proceso no alcanza.";
    } else {
      for (const payout of payouts) payout.receivesWei = payout.depositedWei * 2n;
      lockedWei = 0n;
      reason = "La recompensa sale de una reserva previa de este proceso, no del capital de otros.";
    }
  }

  const withdrawableWei = payouts.reduce((sum, payout) => sum + payout.receivesWei, 0n);
  const accounted = lockedWei + withdrawableWei + compensationWei;
  const rewardConsumed = scenario === "doble" && !operationRejected ? additionalRequiredWei : 0n;

  return {
    valid: true,
    reason,
    operationRejected,
    totalCustodyWei,
    guarantorDepositWei,
    payouts,
    compensationWei,
    lockedWei,
    withdrawableWei,
    additionalRequiredWei,
    additionalShortfallWei,
    contractRemainsSolvent: operationRejected || accounted === totalCustodyWei + rewardConsumed,
  };
}
