import { Router } from "express";
import { prisma } from "../../infrastructure/database/prisma";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth, requireRoles } from "../../middleware/auth";

export const notificationsRouter = Router();
export const adminRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const items = await prisma.notification.findMany({
      where: { userId: req.user!.sub },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.json({ items });
  }),
);

notificationsRouter.post(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const result = await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.sub, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ updated: result.count });
  }),
);

adminRouter.use(requireAuth, requireRoles("PLATFORM_ADMIN", "AUDITOR", "SUPER_ADMIN"));

adminRouter.get(
  "/dashboard",
  asyncHandler(async (_req, res) => {
    const [users, identities, wallets, curriculums, certifications, transactions, disputes, events] = await Promise.all([
      prisma.user.count(),
      prisma.userIdentity.count(),
      prisma.activeWallet.count(),
      prisma.curriculumVersion.count(),
      prisma.chainProcessProjection.count({ where: { state: "Certificada" } }),
      prisma.blockchainTransaction.groupBy({ by: ["status"], _count: true }),
      prisma.dispute.count({ where: { status: { not: "RESOLVED" } } }),
      prisma.securityEvent.count(),
    ]);
    res.json({ users, identities, wallets, curriculums, certifications, transactions, openDisputes: disputes, securityEvents: events });
  }),
);

adminRouter.get(
  "/users",
  asyncHandler(async (_req, res) => {
    const items = await prisma.user.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      include: { roles: { include: { role: true } }, identities: true, activeWallet: true },
    });
    res.json({
      items: items.map((user) => ({
        id: user.id,
        displayName: user.displayName,
        simulated: user.simulated,
        status: user.status,
        roles: user.roles.map((item) => item.role.code),
        providers: user.identities.map((identity) => identity.provider),
        wallet: user.activeWallet?.address ?? null,
      })),
    });
  }),
);

adminRouter.get(
  "/audit",
  asyncHandler(async (_req, res) => {
    const items = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    res.json({ items });
  }),
);

adminRouter.get(
  "/blockchain/status",
  asyncHandler(async (_req, res) => {
    const checkpoints = await prisma.blockchainSyncCheckpoint.findMany();
    const pending = await prisma.blockchainEvent.count({ where: { status: { in: ["OBSERVED", "WAITING_CONFIRMATIONS", "RECONCILE", "FAILED"] } } });
    res.json({ checkpoints, pendingEvents: pending });
  }),
);

adminRouter.get(
  "/security/events",
  asyncHandler(async (_req, res) => {
    const items = await prisma.securityEvent.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    res.json({ items });
  }),
);
