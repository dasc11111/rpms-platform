"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { BaselineTab } from "@/components/linac/baseline";

export default function Page() {
  return (
    <PaginaLinac titulo="4 · Línea base oficial" guia={{
      que: "Valores de referencia aprobados y versionados contra los que se compara cada control de calidad.",
      cuando: "Al terminar el comisionamiento y cada vez que una recalibración o reparación cambie justificadamente el haz.",
      pasos: ["Revise el conjunto de datos de comisionamiento.", "Apruebe la versión (queda bloqueada y trazable).", "El CC usa automáticamente la versión vigente."],
      normas: ["AAPM TG‑142 §II.B", "OIEA TRS‑430"],
    }}>
      {({ unitId }) => <BaselineTab unitId={unitId} />}
    </PaginaLinac>
  );
}
