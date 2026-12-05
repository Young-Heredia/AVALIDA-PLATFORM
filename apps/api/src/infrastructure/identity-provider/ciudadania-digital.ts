import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getConfig } from "../../config/env";
import { AppError } from "../../core/errors/app-error";
import type { DiscoveryDocument, FederatedIdentity } from "./types";

const discoveryCache = new Map<string, DiscoveryDocument>();

function requiredSettings(): { missing: string[]; issuer: string; clientId: string } {
  const config = getConfig();
  const missing: string[] = [];
  if (config.CD_ENABLED !== "true") missing.push("CD_ENABLED=true");
  if (!config.CD_CLIENT_ID) missing.push("CD_CLIENT_ID");
  if (!config.CD_ISSUER_URL && !config.CD_AUTHORIZATION_URL) missing.push("CD_ISSUER_URL");
  return { missing, issuer: config.CD_ISSUER_URL, clientId: config.CD_CLIENT_ID };
}

export function assertCiudadaniaConfigured(): void {
  const { missing } = requiredSettings();
  if (missing.length > 0) {
    throw new AppError(
      503,
      "CIUDADANIA_DIGITAL_NOT_CONFIGURED",
      "Ciudadanía Digital está preparada, pero faltan credenciales o endpoints oficiales.",
      { missing },
    );
  }
}

export async function discover(): Promise<DiscoveryDocument> {
  assertCiudadaniaConfigured();
  const config = getConfig();
  if (config.CD_AUTHORIZATION_URL && config.CD_TOKEN_URL && config.CD_USERINFO_URL) {
    return {
      issuer: config.CD_ISSUER_URL,
      authorization_endpoint: config.CD_AUTHORIZATION_URL,
      token_endpoint: config.CD_TOKEN_URL,
      userinfo_endpoint: config.CD_USERINFO_URL,
      jwks_uri: config.CD_JWKS_URL || undefined,
    };
  }

  const cached = discoveryCache.get(config.CD_ISSUER_URL);
  if (cached) return cached;

  const response = await fetch(`${config.CD_ISSUER_URL.replace(/\/$/, "")}/.well-known/openid-configuration`);
  if (!response.ok) {
    throw new AppError(502, "CIUDADANIA_DIGITAL_DISCOVERY_FAILED", "No se pudo leer el discovery OpenID del emisor configurado.");
  }
  const document = (await response.json()) as DiscoveryDocument;
  if (!document.authorization_endpoint || !document.token_endpoint || !document.userinfo_endpoint) {
    throw new AppError(502, "CIUDADANIA_DIGITAL_DISCOVERY_FAILED", "El discovery no incluye los endpoints de autorización, token y usuario.");
  }
  discoveryCache.set(config.CD_ISSUER_URL, document);
  return document;
}

export function createPkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export async function authorizationRedirect(state: string, nonce: string, challenge: string): Promise<string> {
  const config = getConfig();
  const document = await discover();
  const url = new URL(document.authorization_endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.CD_CLIENT_ID);
  url.searchParams.set("redirect_uri", config.CD_REDIRECT_URI);
  url.searchParams.set("scope", config.CD_SCOPES);
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function exchangeCode(code: string, verifier: string): Promise<{ accessToken: string; idToken?: string }> {
  const config = getConfig();
  const document = await discover();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: config.CD_REDIRECT_URI,
    client_id: config.CD_CLIENT_ID,
    code_verifier: verifier,
  });
  if (config.CD_CLIENT_SECRET) body.set("client_secret", config.CD_CLIENT_SECRET);

  const response = await fetch(document.token_endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) {
    throw new AppError(401, "CIUDADANIA_DIGITAL_TOKEN_REJECTED", "Ciudadanía Digital rechazó el intercambio del código.");
  }
  const token = (await response.json()) as { access_token?: string; id_token?: string };
  if (!token.access_token) {
    throw new AppError(401, "CIUDADANIA_DIGITAL_TOKEN_REJECTED", "La respuesta no incluye access_token.");
  }
  return { accessToken: token.access_token, idToken: token.id_token };
}

function text(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export async function identityFromAccessToken(accessToken: string, idToken?: string): Promise<FederatedIdentity> {
  const config = getConfig();
  const document = await discover();
  if (idToken && document.jwks_uri) {
    const jwks = createRemoteJWKSet(new URL(document.jwks_uri));
    await jwtVerify(idToken, jwks, {
      issuer: document.issuer || config.CD_ISSUER_URL,
      audience: config.CD_CLIENT_ID,
    });
  }

  const response = await fetch(document.userinfo_endpoint, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new AppError(401, "CIUDADANIA_DIGITAL_USERINFO_REJECTED", "No se pudieron leer los atributos autorizados.");
  }
  const claims = (await response.json()) as Record<string, unknown>;
  const subject = text(claims, "sub");
  if (!subject) {
    throw new AppError(401, "CIUDADANIA_DIGITAL_SUBJECT_MISSING", "La identidad no incluye el sujeto estable.");
  }

  const givenName = text(claims, "nombres") ?? text(claims, "nombre");
  const familyName = [text(claims, "primer_apellido"), text(claims, "segundo_apellido")].filter(Boolean).join(" ");
  const displayName = [givenName, familyName].filter(Boolean).join(" ") || "Ciudadano digital";
  let documentHash: string | undefined;
  const documentNumber = text(claims, "numero_documento");
  if (documentNumber && config.IDENTITY_HASH_PEPPER) {
    documentHash = createHash("sha256").update(`${config.IDENTITY_HASH_PEPPER}:${documentNumber}`).digest("hex");
  }

  return {
    provider: "ciudadania-digital",
    issuer: document.issuer || config.CD_ISSUER_URL,
    subject,
    simulated: false,
    email: text(claims, "email"),
    givenName,
    familyName: familyName || undefined,
    displayName,
    documentHash,
  };
}

export function assertApprovalConfigured(): void {
  if (!getConfig().CD_APPROVAL_URL) {
    throw new AppError(
      503,
      "DOCUMENT_APPROVAL_NOT_CONFIGURED",
      "El adaptador del Aprobador espera CD_APPROVAL_URL. No se inventó un endpoint de AGETIC.",
    );
  }
}

export function assertNotifierConfigured(): void {
  if (!getConfig().CD_NOTIFIER_URL) {
    throw new AppError(
      503,
      "NOTIFIER_NOT_CONFIGURED",
      "El adaptador del Notificador espera CD_NOTIFIER_URL. No se inventó un endpoint de AGETIC.",
    );
  }
}
