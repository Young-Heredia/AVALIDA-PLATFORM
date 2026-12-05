import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Contrataciones recibidas" description="Aceptar una solicitud no mueve los fondos." endpoint="/hiring" />;
}
