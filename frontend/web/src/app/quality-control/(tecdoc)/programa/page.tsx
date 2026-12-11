import { Suspense } from "react";
import { ProgramaQC } from "@/components/qc-tecdoc/programa";
import { Cargando } from "@/components/qc-tecdoc/comun";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <ProgramaQC />
    </Suspense>
  );
}
