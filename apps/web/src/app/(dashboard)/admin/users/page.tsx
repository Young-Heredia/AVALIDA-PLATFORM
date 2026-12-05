import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Usuarios" description="Identidades, roles y billeteras activas." endpoint="/admin/users" />;
}
