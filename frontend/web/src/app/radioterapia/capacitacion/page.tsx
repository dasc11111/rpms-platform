"use client";

import Link from "next/link";
import { PaginaInstalacion } from "@/components/radioterapia/rt-contexto";
import { TrainingTab } from "@/components/radioterapia/radioterapia-app";

export default function Page() {
  return (
    <PaginaInstalacion titulo="Capacitación y competencias" guia={{
      que: "Formación específica del personal de radioterapia (equipo, emergencias, nuevas técnicas) y evaluación de competencias.",
      cuando: "Al ingresar, al incorporar una técnica o equipo nuevo y en el reentrenamiento periódico.",
      normas: ["OIEA SSG‑46 §4 · GSR Part 3 ¶3.76", "DS 3/1985 (licencia de operación del personal)"],
    }}>
      {({ facilityId, actorEmail }) => (
        <div className="space-y-3">
          <p className="rounded-md border border-border bg-surface px-3 py-2 text-xs text-muted-foreground">
            Las capacitaciones generales de protección radiológica del hospital están en{" "}
            <Link href="/training" className="font-medium text-accent hover:underline">Capacitación</Link>; aquí se registra la formación propia del servicio.
          </p>
          <TrainingTab facilityId={facilityId} actorEmail={actorEmail} />
        </div>
      )}
    </PaginaInstalacion>
  );
}
