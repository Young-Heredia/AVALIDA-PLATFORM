import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Transacciones" description="Un hash enviado por MetaMask queda en estado enviado, no confirmado." endpoint="/blockchain/transactions" />;
}
