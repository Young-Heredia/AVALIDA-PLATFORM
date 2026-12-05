"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";

interface Professional {
  id: string;
  title: string;
  sha256: string;
  chainState: string | null;
  professional: { displayName: string; headline?: string | null; city?: string | null; skills: string[] };
}

export function ProfessionalDirectory() {
  const [items, setItems] = useState<Professional[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skill, setSkill] = useState("");

  useEffect(() => {
    const query = skill ? `?skill=${encodeURIComponent(skill)}` : "";
    api<{ items: Professional[] }>(`/professionals${query}`)
      .then((result) => setItems(result.items))
      .catch((reason: Error) => {
        setItems([]);
        setError(reason.message);
      });
  }, [skill]);

  return (
    <div className="mx-auto max-w-6xl px-6 py-14">
      <h1 className="font-serif text-5xl">Profesionales con certificación confirmada</h1>
      <p className="mt-3 max-w-2xl text-[var(--muted)]">
        El directorio solo muestra procesos cuyo estado Certificada proviene de la proyección de eventos. Un borrador no aparece como avalado.
      </p>
      <input
        className="mt-6 w-full max-w-md rounded-2xl border border-[var(--line)] bg-transparent px-4 py-3"
        placeholder="Filtrar por competencia"
        value={skill}
        onChange={(event) => setSkill(event.target.value)}
      />
      {error ? <p className="mt-4 text-sm text-[var(--muted)]">No se pudo consultar el directorio: {error}</p> : null}
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {items?.length === 0 ? (
          <article className="rounded-3xl border border-dashed border-[var(--line)] p-6 text-[var(--muted)]">
            Todavía no hay certificaciones confirmadas en la cadena. Los perfiles locales no se publican antes de ese registro.
          </article>
        ) : null}
        {items?.map((item) => (
          <Link key={item.id} href={`/professionals/${item.id}`} className="rounded-3xl border border-[var(--line)] p-5 hover:border-primary">
            <p className="text-sm text-primary">{item.chainState}</p>
            <h2 className="mt-2 font-serif text-3xl">{item.professional.displayName}</h2>
            <p className="text-[var(--muted)]">{item.title}</p>
            <p className="mt-3 text-sm">{item.professional.skills.join(" · ") || "Sin competencias públicas"}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
