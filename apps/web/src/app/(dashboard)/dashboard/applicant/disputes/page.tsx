import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Impugnaciones" description="Durante la controversia las garantías siguen bloqueadas." endpoint="/disputes" />;
}
