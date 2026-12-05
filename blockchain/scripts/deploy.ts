import { ethers, network } from "hardhat";
import fs from "fs";
import path from "path";

async function main() {
  const [admin] = await ethers.getSigners();
  const configuredFund = process.env.COMPENSATION_FUND_ADDRESS;
  if (network.name === "sepolia" && !configuredFund) {
    throw new Error(
      "En Sepolia debes definir COMPENSATION_FUND_ADDRESS. No se usa la cuenta desplegadora como fondo.",
    );
  }

  const fund = configuredFund || admin.address;
  if (fund.toLowerCase() === admin.address.toLowerCase()) {
    console.warn(
      "Aviso: el fondo de compensación es la cuenta admin. Aceptable solo en red local. No puede retirar capital en custodia.",
    );
  }

  const registry = await ethers.deployContract("VerifiedIdentityRegistry", [admin.address]);
  await registry.waitForDeployment();

  const windowSeconds = 3 * 24 * 60 * 60;
  const platform = await ethers.deployContract("ProfessionalCertificationPlatform", [
    await registry.getAddress(),
    admin.address,
    fund,
    windowSeconds,
  ]);
  await platform.waitForDeployment();

  const deployment = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    admin: admin.address,
    compensationFund: fund,
    identityRegistry: await registry.getAddress(),
    platform: await platform.getAddress(),
    deployedAt: new Date().toISOString(),
  };

  const directory = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, `${network.name}.json`);
  fs.writeFileSync(file, JSON.stringify(deployment, null, 2));
  console.log(JSON.stringify(deployment, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
