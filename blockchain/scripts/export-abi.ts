import fs from "fs";
import path from "path";

const contracts = ["ProfessionalCertificationPlatform", "VerifiedIdentityRegistry"];
const root = path.join(__dirname, "..", "..");
const targets = [
  path.join(root, "packages", "blockchain-sdk", "src", "abi"),
  path.join(root, "apps", "web", "src", "lib", "blockchain", "abi"),
];

for (const name of contracts) {
  const artifactPath = path.join(
    __dirname,
    "..",
    "artifacts",
    "contracts",
    `${name}.sol`,
    `${name}.json`,
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8")) as { abi: unknown };
  for (const target of targets) {
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, `${name}.json`), JSON.stringify(artifact.abi, null, 2));
  }
}

console.log("ABI exportados.");
