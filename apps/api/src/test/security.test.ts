import { describe, expect, it } from "vitest";
import { Wallet } from "ethers";
import request from "supertest";
import { buildWalletLinkMessage } from "@dpc/blockchain-sdk";
import { loadConfig, resetConfigForTests } from "../config/env";
import { createApp } from "../app";
import { signatureControlsAddress } from "../modules/wallets/signature";

describe("configuración", () => {
  it("rechaza el proveedor simulado en producción", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        DATABASE_URL: "mysql://dpc:dpc@localhost:3306/professional_certification",
        JWT_ACCESS_SECRET: "x".repeat(32),
        JWT_REFRESH_SECRET: "y".repeat(32),
        SESSION_SECRET: "z".repeat(32),
        MOCK_IDENTITY_ENABLED: "true",
      }),
    ).toThrow(/MOCK_IDENTITY_ENABLED/);
  });
});

describe("propiedad de la billetera", () => {
  it("acepta la firma del titular y rechaza la de un tercero", async () => {
    const owner = Wallet.createRandom();
    const stranger = Wallet.createRandom();
    const message = buildWalletLinkMessage({
      domain: "localhost:3000",
      address: owner.address,
      opaqueId: "abc",
      nonce: "nonce",
      chainId: 11155111,
      issuedAt: "2026-01-01T00:00:00.000Z",
      expiration: "2026-01-01T00:10:00.000Z",
    });
    const signature = await owner.signMessage(message);
    const foreign = await stranger.signMessage(message);
    expect(signatureControlsAddress(message, signature, owner.address)).toBe(true);
    expect(signatureControlsAddress(message, foreign, owner.address)).toBe(false);
  });
});

describe("proveedores de identidad", () => {
  it("informa que el simulador está apagado y no lo presenta como Ciudadanía Digital", async () => {
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = "mysql://dpc:dpc@localhost:3306/professional_certification";
    process.env.JWT_ACCESS_SECRET = "x".repeat(32);
    process.env.JWT_REFRESH_SECRET = "y".repeat(32);
    process.env.SESSION_SECRET = "z".repeat(32);
    process.env.MOCK_IDENTITY_ENABLED = "false";
    process.env.CD_ENABLED = "false";
    process.env.APP_URL = "http://localhost:3000";
    resetConfigForTests();
    const app = createApp();
    const providers = await request(app).get("/api/v1/auth/providers");
    expect(providers.status).toBe(200);
    expect(providers.body.mock).toEqual({ enabled: false, simulated: true });
    expect(providers.body.ciudadaniaDigital.simulated).toBe(false);

    const login = await request(app)
      .post("/api/v1/auth/mock/login")
      .set("x-dpc-request", "1")
      .send({ subject: "demo", givenName: "Ana", familyName: "Prueba" });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe("MOCK_IDENTITY_DISABLED");
  });
});
