import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Controversias del garante" description="Un garante no responsable recupera su depósito." endpoint="/disputes" />;
}
