"use client";

import { SeccionRt } from "@/components/radioterapia/rt-contexto";
import { VerificacionPR } from "@/components/radioterapia/pr/verificacion-pr";

export default function Page() {
  return (
    <SeccionRt titulo="Verificación de barreras de seguridad" guia={{
      que: "Lista de verificación de enclavamientos, paradas de emergencia, señales, CCTV, intercomunicador y monitores de área. Decide si el equipo está apto para tratar.",
      cuando: "Diaria antes del primer paciente; mensual; anual y siempre después de una mantención mayor o cambio de software.",
      pasos: ["Elija el tipo de verificación (la mensual incluye la diaria).", "Pruebe cada ítem como indica «cómo» y marque el resultado.", "Si una barrera crítica falla, el equipo queda «No apto» hasta repararla y repetir la verificación."],
      normas: ["CCHEN NS‑04.0 §2.1–2.2 (barreras y sistema de control)", "DS 18/2015 B.5.2–B.6 · NT N°51 Tabla 3", "ARN AR 8.2.2 §13–24"],
    }}>
      <VerificacionPR />
    </SeccionRt>
  );
}
