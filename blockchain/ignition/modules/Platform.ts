import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const WINDOW = 3 * 24 * 60 * 60;

export default buildModule("PlatformModule", (m) => {
  const admin = m.getAccount(0);
  const compensationFund = m.getParameter("compensationFund", admin);
  const registry = m.contract("VerifiedIdentityRegistry", [admin]);
  const platform = m.contract("ProfessionalCertificationPlatform", [registry, admin, compensationFund, WINDOW]);
  return { registry, platform };
});
