const fs = require("fs");
const path = require("path");

const root = path.join("apps", "web", "src", "app");
const pages = [
  ["(dashboard)/dashboard/profile/page.tsx", "Perfil profesional", "Los datos de contacto no entran en el hash que se publica.", "/profiles/me"],
  ["(dashboard)/dashboard/settings/page.tsx", "Configuración", "Preferencias de la cuenta. Las reglas económicas no se cambian aquí.", ""],
  ["(dashboard)/dashboard/security/page.tsx", "Seguridad", "Sesiones, firmas rechazadas y cierre de sesión.", ""],
  ["(dashboard)/dashboard/notifications/page.tsx", "Avisos", "Invitaciones, contrataciones y evaluaciones.", "/notifications"],
  ["(dashboard)/dashboard/applicant/guarantors/page.tsx", "Garantes", "Cada proceso admite tres personas distintas, nunca al propio postulante.", ""],
  ["(dashboard)/dashboard/applicant/certifications/page.tsx", "Certificaciones", "La interfaz no marca una certificación como confirmada antes del evento de la cadena.", "/guarantees"],
  ["(dashboard)/dashboard/applicant/guarantees/page.tsx", "Garantías", "Saldos proyectados. El saldo retirable lo determina el contrato.", "/guarantees"],
  ["(dashboard)/dashboard/applicant/transactions/page.tsx", "Transacciones", "Un hash enviado por MetaMask queda en estado enviado, no confirmado.", "/blockchain/transactions"],
  ["(dashboard)/dashboard/applicant/hiring/page.tsx", "Contrataciones recibidas", "Aceptar una solicitud no mueve los fondos.", "/hiring"],
  ["(dashboard)/dashboard/applicant/evaluations/page.tsx", "Evaluaciones", "Un resultado negativo sin fraude devuelve el depósito.", "/hiring"],
  ["(dashboard)/dashboard/applicant/disputes/page.tsx", "Impugnaciones", "Durante la controversia las garantías siguen bloqueadas.", "/disputes"],
  ["(dashboard)/dashboard/guarantor/invitations/page.tsx", "Invitaciones", "Puedes aceptar o rechazar. El depósito se firma después en la cadena.", "/guarantors/invitations"],
  ["(dashboard)/dashboard/guarantor/endorsements/page.tsx", "Avales", "La declaración EIP-712 queda atada al proceso, la versión, el contrato y la red.", ""],
  ["(dashboard)/dashboard/guarantor/guarantees/page.tsx", "Garantías del garante", "Cada aval deposita exactamente X/3.", "/guarantees"],
  ["(dashboard)/dashboard/guarantor/disputes/page.tsx", "Controversias del garante", "Un garante no responsable recupera su depósito.", "/disputes"],
  ["(dashboard)/dashboard/guarantor/transactions/page.tsx", "Transacciones del garante", "Retiros mediante pull payment, una sola vez.", "/blockchain/transactions"],
  ["(dashboard)/dashboard/employer/professionals/page.tsx", "Directorio privado", "La búsqueda pública solo incluye certificaciones confirmadas.", ""],
  ["(dashboard)/dashboard/employer/company/page.tsx", "Empresa", "El perfil empresarial no recibe penalizaciones.", ""],
  ["(dashboard)/dashboard/employer/hiring/page.tsx", "Contrataciones", "Iniciar una evaluación registra el plazo. No autoriza a quedarse con la garantía.", "/hiring"],
  ["(dashboard)/dashboard/employer/evaluations/page.tsx", "Evaluaciones de la empresa", "Denunciar fraude abre una controversia. No ejecuta la penalización.", ""],
  ["(dashboard)/dashboard/employer/disputes/page.tsx", "Controversias de la empresa", "El contratante no es beneficiario del fondo de compensación.", "/disputes"],
  ["(dashboard)/dashboard/arbitrator/disputes/page.tsx", "Casos asignados", "El árbitro indica responsables. El monto es el depósito, no una cifra libre.", "/disputes"],
  ["(dashboard)/dashboard/arbitrator/resolutions/page.tsx", "Resoluciones", "La resolución off-chain autoriza la transacción. No transfiere Ether por sí misma.", ""],
  ["(dashboard)/dashboard/arbitrator/history/page.tsx", "Historial de arbitraje", "Las resoluciones quedan asociadas al hash de la decisión.", ""],
  ["(dashboard)/admin/page.tsx", "Administración", "Contadores leídos de MySQL. No incluyen fondos inventados.", "/admin/dashboard"],
  ["(dashboard)/admin/users/page.tsx", "Usuarios", "Identidades, roles y billeteras activas.", "/admin/users"],
  ["(dashboard)/admin/audit/page.tsx", "Auditoría", "Altas de sesión, vínculos de billetera y operaciones sensibles.", "/admin/audit"],
  ["(dashboard)/admin/blockchain/page.tsx", "Sincronización", "Checkpoints, eventos pendientes y proveedores RPC.", "/admin/blockchain/status"],
];

for (const [file, title, description, endpoint] of pages) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const endpointProp = endpoint ? ` endpoint="${endpoint}"` : "";
  const source = `import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="${title}" description="${description}"${endpointProp} />;
}
`;
  fs.writeFileSync(target, source);
}

console.log(`pages ${pages.length}`);
