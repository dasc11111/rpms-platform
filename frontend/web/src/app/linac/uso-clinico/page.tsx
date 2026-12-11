"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { ClinicalTab } from "@/components/linac/linac-app";

export default function Page() {
  return (
    <PaginaLinac titulo="Uso clínico" guia={{
      que: "Técnicas y carga de trabajo del acelerador (pacientes, fracciones, IMRT/VMAT/SBRT). Es el dato W que usa el cálculo de blindaje.",
      cuando: "Mensual, o cuando cambie la técnica o la carga de trabajo.",
      normas: ["NCRP 151 (carga de trabajo W, factor IMRT)"],
    }}>
      {({ unitId, actorEmail }) => <ClinicalTab unitId={unitId} actorEmail={actorEmail} />}
    </PaginaLinac>
  );
}
