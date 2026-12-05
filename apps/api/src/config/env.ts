import { z } from "zod";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().default(8080),
    APP_URL: z.string().default("http://localhost:3000"),
    DATABASE_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    SESSION_SECRET: z.string().min(32),
    CD_ENABLED: z.enum(["true", "false"]).default("false"),
    CD_CLIENT_ID: z.string().default(""),
    CD_CLIENT_SECRET: z.string().default(""),
    CD_ISSUER_URL: z.string().default(""),
    CD_AUTHORIZATION_URL: z.string().default(""),
    CD_TOKEN_URL: z.string().default(""),
    CD_USERINFO_URL: z.string().default(""),
    CD_JWKS_URL: z.string().default(""),
    CD_REDIRECT_URI: z.string().default("http://localhost:8080/api/v1/auth/ciudadania-digital/callback"),
    CD_SCOPES: z.string().default("openid profile nombre email"),
    CD_APPROVAL_URL: z.string().default(""),
    CD_NOTIFIER_URL: z.string().default(""),
    MOCK_IDENTITY_ENABLED: z.enum(["true", "false"]).default("false"),
    IDENTITY_HASH_PEPPER: z.string().default(""),
    ETHEREUM_CHAIN_ID: z.coerce.number().default(11155111),
    ETHEREUM_RPC_URL: z.string().default(""),
    ETHEREUM_RPC_FALLBACK_URL: z.string().default(""),
    BLOCKCHAIN_MIN_CONFIRMATIONS: z.coerce.number().default(12),
    PLATFORM_CONTRACT_ADDRESS: z.string().default(""),
    IDENTITY_REGISTRY_ADDRESS: z.string().default(""),
    STORAGE_PATH: z.string().default("./storage"),
    LOG_LEVEL: z.string().default("info"),
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV === "production" && value.MOCK_IDENTITY_ENABLED === "true") {
      ctx.addIssue({
        code: "custom",
        path: ["MOCK_IDENTITY_ENABLED"],
        message: "MOCK_IDENTITY_ENABLED no puede estar activo en producción.",
      });
    }
  });

export type AppConfig = z.infer<typeof schema>;

let cached: AppConfig | undefined;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Configuración inválida. ${details}`);
  }
  return parsed.data;
}

export function getConfig(): AppConfig {
  if (!cached) cached = loadConfig();
  return cached;
}

export function resetConfigForTests(): void {
  cached = undefined;
}
