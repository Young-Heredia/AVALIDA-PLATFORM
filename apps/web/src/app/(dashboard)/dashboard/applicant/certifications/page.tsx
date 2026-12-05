import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Certificaciones" description="La interfaz no marca una certificación como confirmada antes del evento de la cadena." endpoint="/guarantees" />;
}
