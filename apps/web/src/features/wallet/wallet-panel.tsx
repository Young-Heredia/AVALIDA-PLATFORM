"use client";

import { FormEvent, useState } from "react";
import { SEPOLIA_CHAIN_ID } from "@dpc/config";
import { api } from "@/lib/api/client";

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

function ethereumProvider(): EthereumProvider | null {
  if (typeof window === "undefined") return null;
  return (window as Window & { ethereum?: EthereumProvider }).ethereum ?? null;
}

export function WalletPanel() {
  const [address, setAddress] = useState<string | null>(null);
  const [status, setStatus] = useState("MetaMask no conectado.");
  const [error, setError] = useState<string | null>(null);

  async function connect(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const provider = ethereumProvider();
    if (!provider) {
      setError("No se detectó MetaMask en este navegador.");
      return;
    }
    const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
    const selected = accounts[0];
    if (!selected) {
      setError("No se autorizó ninguna cuenta.");
      return;
    }
    try {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: `0x${SEPOLIA_CHAIN_ID.toString(16)}` }],
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo cambiar a Sepolia.");
      return;
    }
    setAddress(selected);
    setStatus("Cuenta conectada. Falta firmar el desafío.");
    try {
      const challenge = await api<{ challengeId: string; message: string }>("/wallets/challenge", {
        method: "POST",
        body: JSON.stringify({ address: selected, chainId: SEPOLIA_CHAIN_ID }),
      });
      const signature = (await provider.request({
        method: "personal_sign",
        params: [challenge.message, selected],
      })) as string;
      await api("/wallets/verify", {
        method: "POST",
        body: JSON.stringify({ challengeId: challenge.challengeId, address: selected, signature }),
      });
      setStatus("Billetera vinculada a la identidad de esta sesión.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo vincular la billetera.");
    }
  }

  return (
    <form onSubmit={connect} className="rounded-3xl border border-[var(--line)] p-6">
      <h2 className="font-serif text-3xl">Vincular MetaMask</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">
        La firma demuestra control de la dirección. No autoriza transferencias ni revela la clave.
      </p>
      <p className="mt-4 text-sm">{address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "Sin cuenta"}</p>
      <p className="mt-2 text-sm text-[var(--muted)]">{status}</p>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      <button className="mt-5 rounded-full bg-primary px-4 py-2 font-semibold text-white" type="submit">
        Firmar vínculo
      </button>
    </form>
  );
}
