import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Garantías" description="Saldos proyectados. El saldo retirable lo determina el contrato." endpoint="/guarantees" />;
}
