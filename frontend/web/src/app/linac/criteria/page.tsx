"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { ScienceTab } from "@/components/linac/science";

export default function Page() {
  return (
    <PaginaLinac titulo="Criterios y tolerancias" guia={{
      que: "Tolerancias y niveles de acción propios del servicio, con su fuente bibliográfica y quién los aprobó.",
      cuando: "Al iniciar el programa de CC y cuando cambie la técnica (p. ej. al incorporar SBRT o VMAT).",
      pasos: ["Proponga el criterio citando la fuente (Chile, OIEA, AAPM, fabricante).", "El físico médico lo valida y queda activo.", "Las desviaciones se deciden aquí (repetir, mantención, suspender)."],
      normas: ["Jerarquía: normativa chilena → OIEA → IEC → AAPM → fabricante"],
    }}>
      {({ unitId, actorEmail }) => <ScienceTab unitId={unitId} actorEmail={actorEmail} />}
    </PaginaLinac>
  );
}
