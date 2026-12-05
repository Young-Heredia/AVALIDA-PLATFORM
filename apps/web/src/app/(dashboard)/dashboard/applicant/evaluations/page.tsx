import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Evaluaciones" description="Un resultado negativo sin fraude devuelve el depósito." endpoint="/hiring" />;
}
