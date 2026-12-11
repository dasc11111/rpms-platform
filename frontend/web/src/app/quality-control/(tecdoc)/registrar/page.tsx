import { Suspense } from "react";
import { RegistrarQC } from "@/components/qc-tecdoc/registrar";
import { Cargando } from "@/components/qc-tecdoc/comun";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <RegistrarQC />
    </Suspense>
  );
}
