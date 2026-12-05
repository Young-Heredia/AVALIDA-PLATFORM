"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api/client";

export default function ProfessionalDetailPage() {
  const params = useParams<{ id: string }>();
  const [message, setMessage] = useState("Cargando la certificación confirmada…");

  useEffect(() => {
    api<{ professional: { displayName: string }; sha256: string }>(`/professionals/${params.id}`)
      .then((item) => setMessage(`${item.professional.displayName}. Huella ${item.sha256}.`))
      .catch((error: Error) => setMessage(error.message));
  }, [params.id]);

  return (
    <div className="mx-auto max-w-3xl px-6 py-14">
      <h1 className="font-serif text-5xl">Perfil certificado</h1>
      <p className="mt-4 text-[var(--muted)]">{message}</p>
    </div>
  );
}
