import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Administración" description="Contadores leídos de MySQL. No incluyen fondos inventados." endpoint="/admin/dashboard" />;
}
