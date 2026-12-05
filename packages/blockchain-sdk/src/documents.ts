export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalize(entry)}`).join(",")}}`;
}

export async function sha256Hex(content: string): Promise<string> {
  const encoded = new TextEncoder().encode(content);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export interface WalletLinkMessageInput {
  domain: string;
  address: string;
  opaqueId: string;
  nonce: string;
  chainId: number;
  issuedAt: string;
  expiration: string;
}

export function buildWalletLinkMessage(input: WalletLinkMessageInput): string {
  return [
    `${input.domain} solicita vincular esta billetera a tu identidad verificada.`,
    "",
    `Dirección: ${input.address}`,
    `Identidad opaca: ${input.opaqueId}`,
    `Nonce: ${input.nonce}`,
    `Cadena: ${input.chainId}`,
    `Emitido: ${input.issuedAt}`,
    `Expira: ${input.expiration}`,
    "Propósito: Demostrar control de la billetera. Esta firma no autoriza una transferencia.",
  ].join("\n");
}
