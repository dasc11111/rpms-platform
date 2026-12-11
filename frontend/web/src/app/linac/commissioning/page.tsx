"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { CommissioningTab } from "@/components/linac/commissioning";

export default function Page() {
  return (
    <PaginaLinac titulo="2 · Comisionamiento" guia={{
      que: "Medición de todos los datos dosimétricos que necesita el sistema de planificación (TPS) para modelar el haz.",
      cuando: "Después de la aceptación y antes del primer tratamiento; se repite parcialmente si cambia el haz o el TPS.",
      pasos: ["Defina el plan de mediciones por energía y modalidad.", "Cargue los conjuntos de datos (PDD, perfiles, factores).", "Valide el modelo del TPS contra mediciones independientes."],
      normas: ["AAPM TG‑106 (datos de haz)", "OIEA TRS‑430 (TPS) · TECDOC‑1583", "AAPM MPPG 5.a"],
    }}>
      {({ unitId, unit, actorEmail }) => <CommissioningTab unitId={unitId} unit={unit} actorEmail={actorEmail} />}
    </PaginaLinac>
  );
}
