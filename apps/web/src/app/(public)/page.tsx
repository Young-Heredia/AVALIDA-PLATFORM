import Link from "next/link";
import { Fingerprint, Scale, ShieldCheck, Wallet } from "lucide-react";

const steps = [
  ["Identidad", "El ciudadano se autentica con Ciudadanía Digital. La plataforma no pide esa contraseña."],
  ["Billetera", "Firma un desafío de un solo uso para demostrar que controla su dirección de Ethereum."],
  ["Huella", "La hoja de vida se congela, se resume en JSON canónico y se registra su SHA-256."],
  ["Garantías", "El postulante deposita X y cada garante X/3. El contrato custodia 2X."],
];

export default function HomePage() {
  return (
    <div>
      <section className="grid-fade border-b border-[var(--line)]">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:grid-cols-[1.3fr_0.7fr] md:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary">Confianza verificable</p>
            <h1 className="mt-4 max-w-3xl font-serif text-5xl leading-tight md:text-6xl">
              Hojas de vida con identidad, tres avales y garantías que nadie puede retirar por su cuenta.
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-[var(--muted)]">
              Avalida separa los datos personales, que permanecen fuera de la cadena, de los hashes, depósitos y liquidaciones que Ethereum custodia.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/professionals" className="rounded-full bg-ink px-5 py-3 font-semibold text-white dark:bg-white dark:text-slate-950">
                Buscar profesionales
              </Link>
              <Link href="/how-it-works" className="rounded-full border border-[var(--line)] px-5 py-3 font-semibold">
                Ver el simulador
              </Link>
            </div>
          </div>
          <div className="rounded-3xl border border-[var(--line)] bg-[var(--bg-elevated)] p-6 shadow-card">
            <p className="text-sm text-[var(--muted)]">Custodia de un proceso</p>
            <p className="mt-2 font-serif text-5xl">2X</p>
            <p className="mt-2 text-sm text-[var(--muted)]">X del postulante + X/3 de cada uno de los tres garantes.</p>
            <div className="mt-6 space-y-3 text-sm">
              <Row icon={<Fingerprint size={18} />} title="Ciudadanía Digital" text="Identifica a la persona." />
              <Row icon={<Wallet size={18} />} title="MetaMask" text="Demuestra control de la clave." />
              <Row icon={<ShieldCheck size={18} />} title="Contrato" text="Bloquea y liquida según reglas públicas." />
              <Row icon={<Scale size={18} />} title="Árbitro" text="Resuelve hechos. No fija montos arbitrarios." />
            </div>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-6 py-16 md:grid-cols-4">
        {steps.map(([title, text], index) => (
          <article key={title} className="rounded-3xl border border-[var(--line)] p-5">
            <p className="text-sm text-primary">0{index + 1}</p>
            <h2 className="mt-3 font-serif text-2xl">{title}</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">{text}</p>
          </article>
        ))}
      </section>
    </div>
  );
}

function Row({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex gap-3">
      <span className="mt-1 text-primary">{icon}</span>
      <p>
        <span className="font-semibold">{title}. </span>
        <span className="text-[var(--muted)]">{text}</span>
      </p>
    </div>
  );
}
