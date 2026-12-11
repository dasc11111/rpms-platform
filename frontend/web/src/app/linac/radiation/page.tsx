"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { RadiationTab } from "@/components/linac/radiation";

export default function Page() {
  return (
    <PaginaLinac titulo="Vigilancia radiológica del acelerador" guia={{
      que: "Mediciones de radiación de fuga, tasa de dosis en áreas vecinas, activación y vigilancia del personal asociadas al equipo.",
      cuando: "Al aceptar el equipo, tras cambios en el búnker o en la carga de trabajo, y de forma periódica según el plan de PR.",
      pasos: ["Elija el tipo de medición y el punto.", "Registre el valor, la unidad y el instrumento calibrado.", "Compare con el nivel de referencia: se marca en rojo si se supera."],
      normas: ["NCRP 151 (diseño y verificación)", "IEC 60601‑2‑1 (fuga)", "DS 3/1985 · OIEA GSR Part 3"],
    }}>
      {({ unitId, actorEmail }) => <RadiationTab unitId={unitId} actorEmail={actorEmail} />}
    </PaginaLinac>
  );
}
