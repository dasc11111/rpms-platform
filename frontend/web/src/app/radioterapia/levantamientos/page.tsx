"use client";

import { PaginaInstalacion } from "@/components/radioterapia/rt-contexto";
import { SurveysTab } from "@/components/radioterapia/radioterapia-app";

export default function Page() {
  return (
    <PaginaInstalacion titulo="Levantamientos radiométricos" guia={{
      que: "Medición de tasa de dosis en los puntos de interés alrededor del búnker para comprobar que el blindaje cumple el diseño.",
      cuando: "Al recibir el búnker, tras cambios de equipo, energía, carga de trabajo o uso de áreas vecinas, y periódicamente según el plan de PR.",
      pasos: ["Use el mismo punto que el diseño de blindaje (A, B, laberinto, puerta…).", "Mida con el haz a máxima tasa y campo máximo, gantry hacia la barrera.", "Compare con la meta de diseño: 0,1 mSv/sem (controlada) o 0,02 mSv/sem (no controlada)."],
      normas: ["NCRP 151 §6 (levantamiento)", "OIEA SRS 47", "Instrumento con calibración vigente"],
    }}>
      {({ facilityId, actorEmail }) => <SurveysTab facilityId={facilityId} actorEmail={actorEmail} />}
    </PaginaInstalacion>
  );
}
