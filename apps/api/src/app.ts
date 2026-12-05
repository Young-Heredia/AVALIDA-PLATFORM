import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { getConfig } from "./config/env";
import { requestContext, requireMutationHeader } from "./middleware/request-context";
import { errorHandler } from "./middleware/error-handler";
import { prisma } from "./infrastructure/database/prisma";
import { authRouter } from "./modules/auth/auth.routes";
import { walletsRouter } from "./modules/wallets/wallets.routes";
import { profilesRouter } from "./modules/profiles/profiles.routes";
import { curriculumsRouter } from "./modules/curriculums/curriculums.routes";
import { certificationsRouter, guarantorsRouter } from "./modules/certifications/certifications.routes";
import { disputesRouter, evaluationsRouter, hiringRouter } from "./modules/hiring/hiring.routes";
import { marketplaceRouter } from "./modules/marketplace/marketplace.routes";
import { blockchainRouter, economyRouter, guaranteesRouter } from "./modules/blockchain/blockchain.routes";
import { adminRouter, notificationsRouter } from "./modules/admin/admin.routes";
import { assertApprovalConfigured, assertNotifierConfigured } from "./infrastructure/identity-provider/ciudadania-digital";

export function createApp() {
  const config = getConfig();
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({ origin: config.APP_URL, credentials: true }));
  app.use(express.json({ limit: "3mb" }));
  app.use(cookieParser());
  app.use(requestContext);
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.get("/health", async (_req, res) => {
    let database: "up" | "down" = "down";
    try {
      await prisma.$queryRaw`SELECT 1`;
      database = "up";
    } catch {
      database = "down";
    }
    res.status(database === "up" ? 200 : 503).json({
      status: database === "up" ? "ok" : "degraded",
      database,
      chainId: config.ETHEREUM_CHAIN_ID,
    });
  });

  const api = express.Router();
  api.use(requireMutationHeader);
  api.use("/auth", authRouter);
  api.use("/wallets", walletsRouter);
  api.use("/profiles", profilesRouter);
  api.use("/curriculums", curriculumsRouter);
  api.use("/certifications", certificationsRouter);
  api.use("/guarantors", guarantorsRouter);
  api.use("/hiring", hiringRouter);
  api.use("/evaluations", evaluationsRouter);
  api.use("/disputes", disputesRouter);
  api.use("/professionals", marketplaceRouter);
  api.use("/blockchain", blockchainRouter);
  api.use("/economy", economyRouter);
  api.use("/guarantees", guaranteesRouter);
  api.use("/notifications", notificationsRouter);
  api.use("/admin", adminRouter);
  api.get("/integrations/approval", (_req, res, next) => {
    try {
      assertApprovalConfigured();
      res.json({ configured: true });
    } catch (error) {
      next(error);
    }
  });
  api.get("/integrations/notifier", (_req, res, next) => {
    try {
      assertNotifierConfigured();
      res.json({ configured: true });
    } catch (error) {
      next(error);
    }
  });
  app.use("/api/v1", api);
  app.use(errorHandler);
  return app;
}
