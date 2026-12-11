"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { AcceptanceTestingTab } from "@/components/linac/acceptance-testing";

export default function Page() {
  return (
    <PaginaLinac titulo="1 · Pruebas de aceptación" guia={{
      que: "Comprobación, junto al fabricante, de que el equipo instalado cumple las especificaciones del contrato antes de recibirlo.",
      cuando: "Una vez, al instalar el equipo o tras un cambio mayor (p. ej. reemplazo de guía de ondas o del MLC).",
      pasos: ["Cargue el protocolo de aceptación del fabricante.", "Registre cada prueba con su resultado y evidencia.", "Firme el acta: recién entonces se inicia el comisionamiento."],
      normas: ["IEC 60976 / IEC 977", "OIEA TRS‑430 §9", "AAPM TG‑45 / MPPG 8.a"],
    }}>
      {({ unitId, unit, actorEmail }) => <AcceptanceTestingTab unitId={unitId} unit={unit} actorEmail={actorEmail} />}
    </PaginaLinac>
  );
}
