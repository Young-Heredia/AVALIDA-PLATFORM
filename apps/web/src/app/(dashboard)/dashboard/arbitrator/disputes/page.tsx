import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Casos asignados" description="El árbitro indica responsables. El monto es el depósito, no una cifra libre." endpoint="/disputes" />;
}
