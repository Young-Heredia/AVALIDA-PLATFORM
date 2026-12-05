import { WorkArea } from "@/features/dashboard/work-area";

export default function Page() {
  return <WorkArea title="Invitaciones" description="Puedes aceptar o rechazar. El depósito se firma después en la cadena." endpoint="/guarantors/invitations" />;
}
