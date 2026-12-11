"use client";

import { PaginaInstalacion } from "@/components/radioterapia/rt-contexto";
import { AccionesTab } from "@/components/radioterapia/acciones";

export default function Page() {
  return (
    <PaginaInstalacion titulo="Acciones correctivas y preventivas (CAPA)" guia={{
      que: "Seguimiento de las acciones que nacen de incidentes, auditorías, riesgos o controles fuera de tolerancia.",
      cuando: "Cada acción tiene responsable y plazo; el panel avisa cuando vence.",
      pasos: ["Indique el origen y la causa.", "Defina la acción, responsable y plazo.", "Cierre solo después de verificar la eficacia."],
      normas: ["OIEA SSG‑46 §6 · ISO 9001 §10.2"],
    }}>
      {({ facilityId, actorEmail }) => <AccionesTab facilityId={facilityId} actorEmail={actorEmail} />}
    </PaginaInstalacion>
  );
}
