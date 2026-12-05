import Link from "next/link";

export default function OnboardingPage() {
  return (
    <div className="mx-auto max-w-xl px-6 py-16">
      <h1 className="font-serif text-4xl">Completa tu acceso</h1>
      <p className="mt-4 text-[var(--muted)]">Después de autenticarte, vincula la billetera que usarás para las garantías.</p>
      <Link className="mt-6 inline-block font-semibold text-primary" href="/onboarding/wallet">
        Vincular billetera
      </Link>
    </div>
  );
}
