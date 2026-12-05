"use client";

import { FormEvent, useEffect, useState } from "react";
import { API_URL, api } from "@/lib/api/client";

interface Providers {
  ciudadaniaDigital: { enabled: boolean; configured: boolean; simulated: boolean };
  mock: { enabled: boolean; simulated: boolean };
}

export function LoginPanel() {
  const [providers, setProviders] = useState<Providers | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState("ana.prueba");
  const [givenName, setGivenName] = useState("Ana");
  const [familyName, setFamilyName] = useState("Quispe");

  useEffect(() => {
    api<Providers>("/auth/providers")
      .then(setProviders)
      .catch((reason: Error) => setError(reason.message));
  }, []);

  async function mockLogin(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api("/auth/mock/login", {
        method: "POST",
        body: JSON.stringify({ subject, givenName, familyName, email: `${subject}@example.test` }),
      });
      window.location.href = "/dashboard";
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo ingresar.");
    }
  }

  return (
    <div className="mx-auto grid min-h-[70vh] max-w-5xl items-center gap-10 px-6 py-16 md:grid-cols-2">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Acceso</p>
        <h1 className="mt-3 font-serif text-5xl">Entra con tu identidad, no con una contraseña de la plataforma.</h1>
        <p className="mt-4 text-[var(--muted)]">
          Ciudadanía Digital autentica a la persona. Después vincularás una billetera con una firma que no transfiere fondos.
        </p>
      </div>
      <div className="rounded-3xl border border-[var(--line)] bg-[var(--bg-elevated)] p-6 shadow-card">
        <a
          href={`${API_URL}/auth/ciudadania-digital`}
          aria-disabled={!providers?.ciudadaniaDigital.configured}
          className={`block rounded-2xl px-4 py-3 text-center font-semibold text-white ${providers?.ciudadaniaDigital.configured ? "bg-primary" : "pointer-events-none bg-slate-400"}`}
        >
          Iniciar sesión con Ciudadanía Digital
        </a>
        {!providers?.ciudadaniaDigital.configured ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            El adaptador oficial está listo, pero faltan client ID y emisor en el entorno. No se muestra un proveedor falso.
          </p>
        ) : null}
        {providers?.mock.enabled ? (
          <form onSubmit={mockLogin} className="mt-6 space-y-3 border-t border-[var(--line)] pt-6">
            <p className="rounded-2xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Entorno simulado. Esta identidad no es Ciudadanía Digital y queda marcada como prueba.
            </p>
            <input className="w-full rounded-2xl border px-3 py-2" value={subject} onChange={(event) => setSubject(event.target.value)} aria-label="Sujeto de prueba" />
            <div className="grid grid-cols-2 gap-3">
              <input className="rounded-2xl border px-3 py-2" value={givenName} onChange={(event) => setGivenName(event.target.value)} aria-label="Nombre" />
              <input className="rounded-2xl border px-3 py-2" value={familyName} onChange={(event) => setFamilyName(event.target.value)} aria-label="Apellido" />
            </div>
            <button className="w-full rounded-2xl border border-amber-600 px-4 py-3 font-semibold text-amber-800" type="submit">
              Entrar con identidad simulada
            </button>
          </form>
        ) : (
          <p className="mt-4 text-sm text-[var(--muted)]">El proveedor simulado está apagado.</p>
        )}
        {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
      </div>
    </div>
  );
}
