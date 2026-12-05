import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Controversias de la empresa" description="El contratante no es beneficiario del fondo de compensación." endpoint="/disputes" />;
}
