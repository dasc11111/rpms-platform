import { redirect } from "next/navigation";
import { TransportDashboard } from "@/components/transport/transport-dashboard";

export const dynamic = "force-dynamic";

export default async function TransportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Enlaces antiguos (QR de guías, alertas) apuntaban a /transport?shipment=…
  const sp = await searchParams;
  const shipment = typeof sp.shipment === "string" ? sp.shipment : null;
  if (shipment) redirect(`/transport/envios?shipment=${encodeURIComponent(shipment)}`);
  return <TransportDashboard />;
}
