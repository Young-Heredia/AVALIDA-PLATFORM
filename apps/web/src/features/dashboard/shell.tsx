"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api/client";

interface SessionUser {
  displayName: string;
  simulated: boolean;
  roles: string[];
  wallet: { address: string; chainId: number } | null;
}

const navigation = [
  ["/dashboard", "Inicio"],
  ["/dashboard/profile", "Perfil"],
  ["/dashboard/wallet", "Billetera"],
  ["/dashboard/applicant/curriculums", "Hojas de vida"],
  ["/dashboard/applicant/guarantors", "Garantes"],
  ["/dashboard/applicant/guarantees", "Garantías"],
  ["/dashboard/guarantor/invitations", "Invitaciones"],
  ["/dashboard/employer/professionals", "Buscar"],
  ["/dashboard/employer/hiring", "Contrataciones"],
  ["/dashboard/arbitrator/disputes", "Controversias"],
  ["/dashboard/notifications", "Avisos"],
  ["/admin", "Administración"],
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<SessionUser>("/auth/me")
      .then(setUser)
      .catch((reason: Error) => setError(reason.message));
  }, []);

  return (
    <div className="mx-auto grid min-h-screen max-w-7xl md:grid-cols-[240px_1fr]">
      <aside className="border-r border-[var(--line)] px-4 py-6">
        <Link href="/" className="font-serif text-2xl">
          Avalida
        </Link>
        <nav className="mt-8 flex flex-col gap-1 text-sm">
          {navigation.map(([href, label]) => (
            <Link key={href} href={href} className={`rounded-xl px-3 py-2 ${pathname === href ? "bg-primary text-white" : "text-[var(--muted)]"}`}>
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <section className="px-6 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="text-sm text-[var(--muted)]">{user ? user.roles.join(" · ") : "Sesión"}</p>
            <h1 className="font-serif text-3xl">{user?.displayName ?? "Panel"}</h1>
          </div>
          {user?.simulated ? <span className="rounded-full bg-amber-100 px-3 py-1 text-sm text-amber-900">Identidad simulada</span> : null}
        </div>
        {error ? <p className="mb-4 text-sm text-red-600">{error}. Inicia sesión para continuar.</p> : null}
        {children}
      </section>
    </div>
  );
}
