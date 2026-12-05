"use client";

import { useEffect, useState } from "react";

export function TestnetBanner() {
  return (
    <div className="bg-amber-500 px-4 py-2 text-center text-sm font-semibold text-amber-950">
      Red de pruebas. No envíes Ether con valor económico real. Sepolia o Hardhat solamente.
    </div>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const stored = window.localStorage.getItem("avalida-theme");
    const enabled = stored === "dark";
    setDark(enabled);
    document.documentElement.classList.toggle("dark", enabled);
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    window.localStorage.setItem("avalida-theme", next ? "dark" : "light");
  }

  return (
    <button type="button" onClick={toggle} className="rounded-full border border-line px-3 py-1 text-sm text-[var(--muted)]">
      {dark ? "Claro" : "Oscuro"}
    </button>
  );
}
