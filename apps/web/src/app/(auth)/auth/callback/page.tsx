"use client";

export default function AuthCallbackPage() {
  return (
    <div className="mx-auto max-w-xl px-6 py-20">
      <h1 className="font-serif text-4xl">Sesión iniciada</h1>
      <p className="mt-4 text-[var(--muted)]">Si Ciudadanía Digital devolvió una sesión válida, ya puedes continuar al panel.</p>
      <a className="mt-6 inline-block rounded-full bg-primary px-4 py-2 font-semibold text-white" href="/dashboard">
        Ir al panel
      </a>
    </div>
  );
}
