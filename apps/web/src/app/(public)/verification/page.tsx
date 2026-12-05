import { Article } from "@/components/layout/article";

export default function VerificationPage() {
  return (
    <Article title="Verificación documental">
      <p>Cada versión genera un JSON canónico con las claves ordenadas. SHA-256 se calcula sobre esos bytes. El contrato guarda el hash como bytes32, no el documento.</p>
      <p>Una certificación solo se muestra como confirmada cuando la proyección de eventos alcanza el estado Certificada.</p>
    </Article>
  );
}
