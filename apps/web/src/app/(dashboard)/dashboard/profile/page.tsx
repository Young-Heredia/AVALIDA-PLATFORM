import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Perfil profesional" description="Los datos de contacto no entran en el hash que se publica." endpoint="/profiles/me" />;
}
