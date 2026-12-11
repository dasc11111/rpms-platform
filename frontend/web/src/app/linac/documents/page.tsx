"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { DocumentsTab } from "@/components/linac/linac-app";
import { ModulePdfPanel } from "@/components/ui/module-pdf-panel";

export default function Page() {
  return (
    <PaginaLinac titulo="Documentos" guia={{
      que: "Manuales, protocolos, procedimientos e informes del acelerador y del servicio, con búsqueda por contenido.",
      normas: ["OIEA SSG‑46 §3 (sistema de gestión documental)"],
    }}>
      {({ unitId, actorEmail }) => (
        <div className="space-y-4">
          <DocumentsTab unitId={unitId} actorEmail={actorEmail} />
          <ModulePdfPanel module="radioterapia" ownerType="module" title="Documentos generales del servicio de Radioterapia" />
        </div>
      )}
    </PaginaLinac>
  );
}
