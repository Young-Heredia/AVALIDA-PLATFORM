"use client";

import { FormEvent, useState } from "react";
import { api } from "@/lib/api/client";

export function CurriculumEditor() {
  const [title, setTitle] = useState("Ingeniería de sistemas");
  const [headline, setHeadline] = useState("Desarrollo de software distribuido");
  const [summary, setSummary] = useState("Experiencia en APIs, bases de datos y aplicaciones web.");
  const [skill, setSkill] = useState("TypeScript");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function publish(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api("/profiles/me", {
        method: "PATCH",
        body: JSON.stringify({
          headline,
          summary,
          country: "Bolivia",
          skills: [{ category: "Software", name: skill, level: "Avanzado", years: 2 }],
        }),
      });
      const curriculum = await api<{ id: string }>("/curriculums", {
        method: "POST",
        body: JSON.stringify({ title }),
      });
      const version = await api<{ sha256: string; versionNumber: number }>(`/curriculums/${curriculum.id}/versions`, { method: "POST" });
      setResult(`Versión ${version.versionNumber}. SHA-256 ${version.sha256}. Este hash todavía no está confirmado en Ethereum.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo versionar.");
    }
  }

  return (
    <form onSubmit={publish} className="max-w-2xl space-y-4">
      <label className="block text-sm">
        Título profesional
        <input className="mt-1 w-full rounded-2xl border px-3 py-2" value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className="block text-sm">
        Titular
        <input className="mt-1 w-full rounded-2xl border px-3 py-2" value={headline} onChange={(event) => setHeadline(event.target.value)} />
      </label>
      <label className="block text-sm">
        Presentación
        <textarea className="mt-1 w-full rounded-2xl border px-3 py-2" rows={4} value={summary} onChange={(event) => setSummary(event.target.value)} />
      </label>
      <label className="block text-sm">
        Competencia
        <input className="mt-1 w-full rounded-2xl border px-3 py-2" value={skill} onChange={(event) => setSkill(event.target.value)} />
      </label>
      <button className="rounded-full bg-primary px-4 py-2 font-semibold text-white" type="submit">
        Congelar versión y calcular SHA-256
      </button>
      {result ? <p className="text-sm">{result}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </form>
  );
}
