import { Article } from "@/components/layout/article";

export default function PrivacyPage() {
  return (
    <Article title="Privacidad">
      <p>No se solicitan ni almacenan las credenciales de Ciudadanía Digital. El identificador estable es el sujeto entregado por el proveedor, no el correo.</p>
      <p>El número de documento, si el ciudadano lo autoriza, no se guarda en claro ni se publica en la cadena. Solo puede conservarse un hash con un secreto de servidor.</p>
    </Article>
  );
}
