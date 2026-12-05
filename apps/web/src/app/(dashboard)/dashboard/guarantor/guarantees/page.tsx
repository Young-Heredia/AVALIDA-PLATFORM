import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Garantías del garante" description="Cada aval deposita exactamente X/3." endpoint="/guarantees" />;
}
