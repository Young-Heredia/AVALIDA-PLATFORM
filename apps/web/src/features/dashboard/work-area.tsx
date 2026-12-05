"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";

export function WorkArea({
  title,
  description,
  endpoint,
}: {
  title: string;
  description: string;
  endpoint?: string;
}) {
  const [body, setBody] = useState<string>("Esta vista todavía no consulta datos.");

  useEffect(() => {
    if (!endpoint) return;
    api<unknown>(endpoint)
      .then((result) => setBody(JSON.stringify(result, null, 2)))
      .catch((error: Error) => setBody(error.message));
  }, [endpoint]);

  return (
    <section className="max-w-3xl">
      <h2 className="font-serif text-4xl">{title}</h2>
      <p className="mt-3 text-[var(--muted)]">{description}</p>
      {endpoint ? <pre className="mt-6 overflow-auto rounded-3xl bg-slate-950 p-4 text-xs text-slate-100">{body}</pre> : null}
    </section>
  );
}
