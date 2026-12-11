"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { QcTab } from "@/components/linac/qc";

export default function Page() {
  return (
    <PaginaLinac titulo="Control de calidad del acelerador" guia={{
      que: "Verificación periódica de que el acelerador sigue entregando la dosis y la geometría con que fue comisionado.",
      cuando: "Diario antes del primer paciente; semanal (MLC en IMRT); mensual y anual por el físico médico. Repita tras cada mantención que afecte al haz.",
      pasos: ["Elija el control en el plan TG‑142.", "Ingrese el valor esperado (línea base) y el obtenido.", "Revise la evaluación y guarde: si está fuera de tolerancia se crea una alerta."],
      normas: ["AAPM TG‑142 (2009) y MPPG 8.a", "OIEA TRS‑398 (dosimetría de referencia)", "OIEA SSG‑46 · DS 3/1985 MINSAL"],
    }}>
      {({ unitId, actorEmail }) => <QcTab unitId={unitId} actorEmail={actorEmail} />}
    </PaginaLinac>
  );
}
