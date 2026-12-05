import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Transacciones del garante" description="Retiros mediante pull payment, una sola vez." endpoint="/blockchain/transactions" />;
}
