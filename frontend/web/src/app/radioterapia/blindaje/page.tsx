"use client";

import { PaginaInstalacion } from "@/components/radioterapia/rt-contexto";
import { BunkersTab } from "@/components/radioterapia/radioterapia-app";
import { DisenosBlindaje } from "@/components/radioterapia/disenos-blindaje";

export default function Page() {
  return (
    <PaginaInstalacion titulo="Búnker y blindaje" guia={{
      que: "Búnkeres del servicio con sus barreras (material y espesor) y el vínculo con el cálculo de blindaje del módulo Blindaje.",
      cuando: "Al diseñar o modificar un búnker y al cambiar equipo, energía o carga de trabajo.",
      pasos: ["Calcule el blindaje en el asistente LINAC (NCRP 151).", "Registre aquí el búnker construido y sus barreras.", "Verifique con un levantamiento radiométrico."],
      normas: ["NCRP 151 (2005)", "OIEA SRS 47"],
    }}>
      {({ facilityId, actorEmail }) => (
        <div className="space-y-4">
          <DisenosBlindaje />
          <BunkersTab facilityId={facilityId} actorEmail={actorEmail} />
        </div>
      )}
    </PaginaInstalacion>
  );
}
