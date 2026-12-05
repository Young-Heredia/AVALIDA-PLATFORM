import { Article } from "@/components/layout/article";

export default function AboutPage() {
  return (
    <Article title="El proyecto">
      <p>
        Avalida es la práctica 6 de Sistemas Distribuidos de la Universidad del Valle. Modela una contratación donde la identidad la aporta Ciudadanía Digital y la custodia económica la ejecuta un contrato en Ethereum.
      </p>
      <p>La plataforma no es completamente descentralizada: el proveedor de identidad, la API, MySQL y los árbitros son componentes centralizados. Ethereum es la fuente de verdad de las garantías.</p>
    </Article>
  );
}
