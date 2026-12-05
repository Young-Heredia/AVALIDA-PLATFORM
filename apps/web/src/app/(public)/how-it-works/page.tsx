import { EconomicSimulator } from "@/features/guarantees/simulator";

export default function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-14">
      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Proceso</p>
      <h1 className="mt-3 max-w-3xl font-serif text-5xl">De la identidad verificada a la liquidación.</h1>
      <ol className="mt-8 grid gap-4 md:grid-cols-3">
        {[
          "El postulante publica una versión inmutable de su hoja de vida y deposita X.",
          "Tres personas distintas firman las competencias que respaldan y depositan X/3.",
          "La empresa contrata. Si no evalúa a tiempo, cualquiera puede pedir la devolución.",
        ].map((text, index) => (
          <li key={text} className="rounded-3xl border border-[var(--line)] p-5">
            <span className="font-semibold text-primary">{index + 1}</span>
            <p className="mt-3 text-[var(--muted)]">{text}</p>
          </li>
        ))}
      </ol>
      <div className="mt-10">
        <EconomicSimulator />
      </div>
    </div>
  );
}
