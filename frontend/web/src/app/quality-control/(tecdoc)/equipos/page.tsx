import { Suspense } from "react";
import { EquiposQC } from "@/components/qc-tecdoc/equipos";
import { Cargando } from "@/components/qc-tecdoc/comun";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <EquiposQC />
    </Suspense>
  );
}
