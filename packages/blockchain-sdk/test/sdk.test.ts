import { describe, expect, it } from "vitest";
import {
  decideEventAction,
  formatWei,
  interpretTransaction,
  parseEthToWei,
  sha256Hex,
  canonicalize,
  simulate,
  withFailover,
  projectStateFromEvent,
} from "../src";

describe("economía", () => {
  const deposit = parseEthToWei("0.3");

  it("exige divisibilidad exacta en wei", () => {
    expect(parseEthToWei("0.3") % 3n).toBe(0n);
    expect(simulate({ depositWei: parseEthToWei("0.1"), rewardReservedWei: 0n, scenario: "satisfactoria" }).valid).toBe(false);
  });

  it("devuelve el capital en una contratación satisfactoria", () => {
    const result = simulate({ depositWei: deposit, rewardReservedWei: 0n, scenario: "satisfactoria" });
    expect(result.totalCustodyWei).toBe(parseEthToWei("0.6"));
    expect(result.payouts.map((item) => formatWei(item.receivesWei))).toEqual(["0.3000", "0.1000", "0.1000", "0.1000"]);
    expect(result.compensationWei).toBe(0n);
    expect(result.contractRemainsSolvent).toBe(true);
  });

  it("rechaza el doble sin reserva y no declara insolvente al contrato", () => {
    const result = simulate({ depositWei: deposit, rewardReservedWei: 0n, scenario: "doble" });
    expect(result.operationRejected).toBe(true);
    expect(result.lockedWei).toBe(parseEthToWei("0.6"));
    expect(result.additionalShortfallWei).toBe(parseEthToWei("0.6"));
    expect(result.contractRemainsSolvent).toBe(true);
  });

  it("paga el doble solo con la reserva de ese proceso", () => {
    const result = simulate({
      depositWei: deposit,
      rewardReservedWei: parseEthToWei("0.6"),
      scenario: "doble",
    });
    expect(result.operationRejected).toBe(false);
    expect(result.payouts[0].receivesWei).toBe(parseEthToWei("0.6"));
    expect(result.payouts[1].receivesWei).toBe(parseEthToWei("0.2"));
    expect(result.contractRemainsSolvent).toBe(true);
  });

  it("envía el fraude al fondo y no al contratante", () => {
    const result = simulate({ depositWei: deposit, rewardReservedWei: 0n, scenario: "fraude_todos" });
    expect(result.compensationWei).toBe(parseEthToWei("0.6"));
    expect(result.withdrawableWei).toBe(0n);
  });
});

describe("sincronización", () => {
  it("no confirma una transacción solo porque existe el hash", () => {
    const status = interpretTransaction("SUBMITTED", {
      found: false,
      confirmations: 0,
      minConfirmations: 12,
      finalityConfirmations: 64,
    });
    expect(status).toBe("PENDING");
  });

  it("confirma recién con recibo exitoso y las confirmaciones mínimas", () => {
    const status = interpretTransaction("PENDING", {
      found: true,
      success: true,
      confirmations: 12,
      minConfirmations: 12,
      finalityConfirmations: 64,
      canonical: true,
    });
    expect(status).toBe("CONFIRMED");
  });

  it("marca una reorganización de un evento ya aplicado", () => {
    expect(
      decideEventAction({ confirmations: 20, minConfirmations: 12, canonical: false, alreadyApplied: true }),
    ).toBe("reconcile");
  });

  it("continúa con el proveedor de respaldo cuando el primario falla", async () => {
    const value = await withFailover([
      async () => {
        throw new Error("primary down");
      },
      async () => "fallback",
    ]);
    expect(value).toBe("fallback");
  });
});

describe("proyección de estados", () => {
  it("no trata el depósito como certificación", () => {
    expect(projectStateFromEvent("DepositoGarantia", { id: "1" })).toBe("GarantiaDepositada");
    expect(projectStateFromEvent("CertificationCompleted", { id: "1" })).toBe("Certificada");
  });

  it("deja la contratación en evaluación y el fraude presunto en controversia", () => {
    expect(projectStateFromEvent("ProfesionalContratado", { id: 4n })).toBe("Contratada");
    expect(projectStateFromEvent("HiringStarted", { id: 4n })).toBe("EnEvaluacion");
    expect(projectStateFromEvent("EvaluationSubmitted", { resultado: 2 })).toBe("EnControversia");
    expect(projectStateFromEvent("DisputeResolved", { resolucion: "2" })).toBe("Fraudulenta");
    expect(projectStateFromEvent("SettlementCompleted", { id: "9" })).toBe("Liquidada");
  });

  it("ignora eventos que no cambian el proceso", () => {
    expect(projectStateFromEvent("RewardFunded", { monto: "1" })).toBeNull();
    expect(projectStateFromEvent("FundsWithdrawn", {})).toBeNull();
  });
});

describe("integridad documental", () => {
  it("produce el mismo hash para objetos con las claves en distinto orden", async () => {
    const left = await sha256Hex(canonicalize({ b: 1, a: { d: true, c: "x" } }));
    const right = await sha256Hex(canonicalize({ a: { c: "x", d: true }, b: 1 }));
    expect(left).toBe(right);
    expect(left).toHaveLength(64);
  });
});
