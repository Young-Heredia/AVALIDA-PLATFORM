"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";

interface SessionUser {
  displayName: string;
  simulated: boolean;
  roles: string[];
  wallet: { address: string; chainId: number } | null;
  identities: Array<{ provider: string; simulated: boolean }>;
}

export default function DashboardHome() {
  const [user, setUser] = useState<SessionUser | null>(null);
  useEffect(() => {
    api<SessionUser>("/auth/me").then(setUser).catch(() => setUser(null));
  }, []);

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card title="Identidad" value={user?.identities[0]?.provider ?? "Sin sesión"} note={user?.simulated ? "Simulada" : "Proveedor federado"} />
      <Card title="Billetera" value={user?.wallet ? "Vinculada" : "Pendiente"} note={user?.wallet?.address ?? "Firma el desafío para vincularla"} />
      <Card title="Roles" value={user?.roles.join(", ") || "—"} note="Un mismo ciudadano puede actuar en distintos procesos." />
    </div>
  );
}

function Card({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <article className="rounded-3xl border border-[var(--line)] p-5">
      <p className="text-sm text-[var(--muted)]">{title}</p>
      <p className="mt-2 font-serif text-3xl">{value}</p>
      <p className="mt-2 text-sm text-[var(--muted)]">{note}</p>
    </article>
  );
}
