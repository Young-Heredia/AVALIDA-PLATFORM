import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Auditoría" description="Altas de sesión, vínculos de billetera y operaciones sensibles." endpoint="/admin/audit" />;
}
