import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Sincronización" description="Checkpoints, eventos pendientes y proveedores RPC." endpoint="/admin/blockchain/status" />;
}
