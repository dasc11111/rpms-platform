import { redirect } from "next/navigation";

// El panel de transporte ahora es la pantalla principal del ítem.
export default function TransportDashboardRedirect() {
  redirect("/transport");
}
