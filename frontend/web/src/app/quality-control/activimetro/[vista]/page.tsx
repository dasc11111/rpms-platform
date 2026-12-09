import { notFound } from "next/navigation";
import { ActivimetroApp } from "@/components/activimetro/activimetro-app";
import { VISTAS_ACTIVIMETRO, type VistaActivimetro } from "@/lib/activimetro-tecdoc";

export const dynamic = "force-dynamic";

export default async function ActivimetroVistaPage({ params }: { params: Promise<{ vista: string }> }) {
  const { vista } = await params;
  if (vista === "panel" || !VISTAS_ACTIVIMETRO.includes(vista as VistaActivimetro)) notFound();
  return <ActivimetroApp vista={vista as VistaActivimetro} />;
}
