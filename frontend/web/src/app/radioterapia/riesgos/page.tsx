"use client";

import { PaginaInstalacion } from "@/components/radioterapia/rt-contexto";
import { RiesgosTab } from "@/components/radioterapia/riesgos";

export default function Page() {
  return (
    <PaginaInstalacion titulo="Matriz de riesgos" guia={{
      que: "Análisis prospectivo de qué puede fallar en el proceso de tratamiento, con probabilidad × severidad y controles existentes.",
      cuando: "Al iniciar una técnica nueva, tras un incidente y en la revisión anual del programa.",
      pasos: ["Describa el modo de falla y su consecuencia.", "Puntúe probabilidad y severidad (1 a 5).", "Asigne una acción a los riesgos ≥ 15 y revise su efecto."],
      normas: ["AAPM TG‑100 (FMEA)", "OIEA SAFRON · Matriz de riesgo FORO Iberoamericano (SEVRRA)"],
    }}>
      {({ facilityId, actorEmail }) => <RiesgosTab facilityId={facilityId} actorEmail={actorEmail} />}
    </PaginaInstalacion>
  );
}
