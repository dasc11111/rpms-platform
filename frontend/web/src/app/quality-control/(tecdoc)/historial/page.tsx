import { Suspense } from "react";
import { HistorialQC } from "@/components/qc-tecdoc/historial";
import { Cargando } from "@/components/qc-tecdoc/comun";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <HistorialQC />
    </Suspense>
  );
}
