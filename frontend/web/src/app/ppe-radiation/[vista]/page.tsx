import { notFound } from "next/navigation";
import { EppApp } from "@/components/epp/epp-app";
import { VISTAS_EPP, type VistaEpp } from "@/lib/epp-radiologico";

export const dynamic = "force-dynamic";

export default async function EppVistaPage({ params }: { params: Promise<{ vista: string }> }) {
  const { vista } = await params;
  if (!VISTAS_EPP.includes(vista as VistaEpp) || vista === "dashboard") notFound();
  return <EppApp vista={vista as VistaEpp} />;
}
