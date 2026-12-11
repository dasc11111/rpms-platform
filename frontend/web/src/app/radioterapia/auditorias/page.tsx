"use client";

import { PaginaInstalacion } from "@/components/radioterapia/rt-contexto";
import { AuditoriasTab } from "@/components/radioterapia/auditorias";

export default function Page() {
  return (
    <PaginaInstalacion titulo="Auditorías" guia={{
      que: "Auditorías internas, externas (QUATRO, CCHEN, SEREMI) y sus hallazgos, con lista de verificación.",
      cuando: "Interna al menos una vez al año; externa según el programa nacional y la autoridad.",
      pasos: ["Planifique alcance y equipo auditor.", "Responda la lista de verificación y registre hallazgos.", "Genere el informe y derive los hallazgos a CAPA."],
      normas: ["OIEA QUATRO (2007)", "OIEA SSG‑46 §6"],
    }}>
      {({ facilityId, actorEmail }) => <AuditoriasTab facilityId={facilityId} actorEmail={actorEmail} />}
    </PaginaInstalacion>
  );
}
