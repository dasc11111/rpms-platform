"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { BeamDataTab } from "@/components/linac/beamdata";

export default function Page() {
  return (
    <PaginaLinac titulo="3 · Datos de haz" guia={{
      que: "Curvas y factores medidos en el comisionamiento (PDD, TPR, perfiles, factores de salida) que describen cada haz.",
      cuando: "Se cargan en el comisionamiento; se consultan al validar el TPS y al investigar desviaciones del CC.",
      pasos: ["Elija energía y tipo de dato.", "Cargue la tabla o el archivo exportado del tanque de agua.", "Revise el gráfico y apruebe como línea base si corresponde."],
      normas: ["AAPM TG‑106 · TG‑74 (factores de dispersión)", "OIEA TRS‑398"],
    }}>
      {({ unitId, unit, actorEmail }) => <BeamDataTab unitId={unitId} unit={unit} actorEmail={actorEmail} />}
    </PaginaLinac>
  );
}
