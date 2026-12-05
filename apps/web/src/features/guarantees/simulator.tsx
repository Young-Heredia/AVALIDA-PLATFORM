"use client";

import { useMemo, useState } from "react";
import { formatWei, parseEthToWei, simulate, type EconomicScenario } from "@dpc/blockchain-sdk";

const scenarios: Array<{ id: EconomicScenario; label: string }> = [
  { id: "satisfactoria", label: "Contratación satisfactoria" },
  { id: "no_apta", label: "No apto, sin fraude" },
  { id: "fraude_todos", label: "Fraude de todos los participantes" },
  { id: "fraude_postulante", label: "Fraude solo del postulante" },
  { id: "doble", label: "Devolución del doble" },
  { id: "controversia", label: "Evaluación en controversia" },
  { id: "vencimiento", label: "Vencimiento sin evaluación" },
  { id: "recompensa_sin_fondos", label: "Recompensa sin financiamiento" },
];

export function EconomicSimulator() {
  const [deposit, setDeposit] = useState("0.3");
  const [reward, setReward] = useState("0.6");
  const [scenario, setScenario] = useState<EconomicScenario>("satisfactoria");

  const result = useMemo(() => {
    try {
      return simulate({
        depositWei: parseEthToWei(deposit),
        rewardReservedWei: parseEthToWei(reward || "0"),
        scenario,
      });
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Monto inválido" };
    }
  }, [deposit, reward, scenario]);

  if ("error" in result) {
    return <p className="text-red-600">{result.error}</p>;
  }
  if (!result.valid) {
    return (
      <section className="rounded-3xl border border-red-200 bg-red-50 p-6 text-red-800">
        <h2 className="font-serif text-3xl">Simulador de garantías</h2>
        <DepositFields deposit={deposit} reward={reward} scenario={scenario} onDeposit={setDeposit} onReward={setReward} onScenario={setScenario} />
        <p className="mt-4">{result.reason}</p>
      </section>
    );
  }

  const shares = [
    { label: "Postulante", value: 50 },
    { label: "Garante 1", value: 16.7 },
    { label: "Garante 2", value: 16.7 },
    { label: "Garante 3", value: 16.7 },
  ];

  return (
    <section className="rounded-3xl border border-[var(--line)] bg-[var(--bg-elevated)] p-6 shadow-card">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Modelo económico</p>
          <h2 className="font-serif text-4xl">Simulador de garantías</h2>
        </div>
        <p className="max-w-sm text-sm text-[var(--muted)]">Los montos se calculan en wei. El contrato no crea Ether.</p>
      </div>
      <DepositFields deposit={deposit} reward={reward} scenario={scenario} onDeposit={setDeposit} onReward={setReward} onScenario={setScenario} />
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Metric label="Depósito X" value={`${deposit} ETH`} />
        <Metric label="Aval X/3" value={`${formatWei(result.guarantorDepositWei)} ETH`} />
        <Metric label="Custodia 2X" value={`${formatWei(result.totalCustodyWei)} ETH`} />
      </div>
      <div className="mt-6 flex h-4 overflow-hidden rounded-full bg-slate-100">
        <div className="bg-primary" style={{ width: "50%" }} />
        <div className="bg-sky-400" style={{ width: "16.666%" }} />
        <div className="bg-violet-500" style={{ width: "16.666%" }} />
        <div className="bg-emerald-500" style={{ width: "16.666%" }} />
      </div>
      <div className="mt-3 grid grid-cols-4 text-xs text-[var(--muted)]">
        {shares.map((share) => (
          <span key={share.label}>
            {share.label}
            <br />
            {share.value}%
          </span>
        ))}
      </div>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-[var(--muted)]">
            <tr>
              <th className="py-2">Beneficiario</th>
              <th>Depositó</th>
              <th>Recibe</th>
              <th>Penalización</th>
            </tr>
          </thead>
          <tbody>
            {result.payouts.map((payout) => (
              <tr key={payout.role} className="border-t border-[var(--line)]">
                <td className="py-3 font-medium">{payout.role}</td>
                <td>{formatWei(payout.depositedWei)}</td>
                <td>{formatWei(payout.receivesWei)}</td>
                <td>{formatWei(payout.penalizedWei)}</td>
              </tr>
            ))}
            <tr className="border-t border-[var(--line)]">
              <td className="py-3">Fondo de compensación</td>
              <td />
              <td>{formatWei(result.compensationWei)}</td>
              <td />
            </tr>
            <tr className="border-t border-[var(--line)]">
              <td className="py-3">Fondos bloqueados</td>
              <td />
              <td>{formatWei(result.lockedWei)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-[var(--muted)]">{result.reason}</p>
      {result.operationRejected ? (
        <p className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Operación rechazada. Faltan {formatWei(result.additionalShortfallWei)} ETH de reserva para este proceso. El capital permanece bloqueado y el contrato sigue solvente.
        </p>
      ) : null}
    </section>
  );
}

function DepositFields(props: {
  deposit: string;
  reward: string;
  scenario: EconomicScenario;
  onDeposit: (value: string) => void;
  onReward: (value: string) => void;
  onScenario: (value: EconomicScenario) => void;
}) {
  return (
    <div className="mt-6 grid gap-4 md:grid-cols-3">
      <label className="text-sm">
        Depósito del postulante (X ETH)
        <input className="mt-1 w-full rounded-2xl border border-[var(--line)] bg-transparent px-3 py-2" value={props.deposit} onChange={(event) => props.onDeposit(event.target.value)} />
      </label>
      <label className="text-sm">
        Reserva de recompensa (ETH)
        <input className="mt-1 w-full rounded-2xl border border-[var(--line)] bg-transparent px-3 py-2" value={props.reward} onChange={(event) => props.onReward(event.target.value)} />
      </label>
      <label className="text-sm">
        Resultado
        <select
          className="mt-1 w-full rounded-2xl border border-[var(--line)] bg-transparent px-3 py-2"
          value={props.scenario}
          onChange={(event) => props.onScenario(event.target.value as EconomicScenario)}
        >
          {scenarios.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-4 py-3 dark:bg-slate-900">
      <p className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}
