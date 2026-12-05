import Link from "next/link";
import { ThemeToggle } from "./testnet-banner";

const links = [
  ["Cómo funciona", "/how-it-works"],
  ["Profesionales", "/professionals"],
  ["Seguridad", "/security"],
  ["Verificación", "/verification"],
];

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--bg)]/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Link href="/" className="font-serif text-2xl tracking-tight">
          Avalida
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-[var(--muted)] md:flex">
          {links.map(([label, href]) => (
            <Link key={href} href={href} className="hover:text-[var(--ink)]">
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link href="/login" className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white">
            Ingresar
          </Link>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-[var(--line)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-8 text-sm text-[var(--muted)] md:flex-row md:justify-between">
        <p>Avalida. Universidad del Valle — Sistemas Distribuidos, Práctica 6.</p>
        <div className="flex gap-4">
          <a href="/terms">Términos</a>
          <a href="/privacy">Privacidad</a>
          <a href="/about">Proyecto</a>
        </div>
      </div>
    </footer>
  );
}
