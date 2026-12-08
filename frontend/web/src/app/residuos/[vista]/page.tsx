import { notFound } from "next/navigation";
import { ResiduosApp } from "@/components/residuos/residuos-app";
import { VISTAS_RESIDUOS, type VistaResiduos } from "@/lib/residuos-decaimiento";

export const dynamic = "force-dynamic";

export default async function ResiduosVistaPage({ params }: { params: Promise<{ vista: string }> }) {
  const { vista } = await params;
  if (!VISTAS_RESIDUOS.includes(vista as VistaResiduos)) notFound();
  return <ResiduosApp vista={vista as VistaResiduos} />;
}
