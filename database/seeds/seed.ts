import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const roles = [
  ["APPLICANT", "Publica hojas de vida y deposita la garantía inicial."],
  ["GUARANTOR", "Avalá competencias y deposita X/3."],
  ["EMPLOYER", "Busca, contrata y evalúa profesionales."],
  ["ARBITRATOR", "Resuelve controversias sin fijar montos libres."],
  ["PLATFORM_ADMIN", "Opera la plataforma sin custodiar garantías."],
  ["SUPER_ADMIN", "Administra roles y configuración no financiera."],
  ["AUDITOR", "Consulta auditoría y proyecciones."],
  ["SYSTEM", "Procesos internos de sincronización."],
];

async function main() {
  for (const [code, description] of roles) {
    await prisma.role.upsert({
      where: { code },
      update: { description },
      create: { code, description },
    });
  }
  console.log("Catálogo de roles actualizado. No se crearon ciudadanos ni billeteras.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
