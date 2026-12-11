"use client";

import { PaginaInstalacion } from "@/components/radioterapia/rt-contexto";
import { IncidentesTab } from "@/components/radioterapia/incidentes";

export default function Page() {
  return (
    <PaginaInstalacion titulo="Incidentes y cuasi incidentes" guia={{
      que: "Registro único de eventos del servicio (antes había dos listas separadas: la del LINAC y la del SIGR). Incluye cuasi incidentes, que son la mejor fuente de aprendizaje.",
      cuando: "En cuanto se detecta el evento; la investigación avanza por etapas hasta el cierre con acciones.",
      pasos: ["Registre qué pasó, a quién y la dosis estimada.", "Clasifique la severidad e investigue la causa raíz (5 porqués o Ishikawa).", "Derive las acciones correctivas a CAPA y cierre cuando estén verificadas."],
      normas: ["OIEA SAFRON / ROSEIS", "OIEA SSG‑46 §6 · GSR Part 3 ¶3.180", "DS 3/1985: notificar a la autoridad los eventos con sobreexposición"],
    }}>
      {({ facilityId, actorEmail }) => <IncidentesTab facilityId={facilityId} actorEmail={actorEmail} />}
    </PaginaInstalacion>
  );
}
