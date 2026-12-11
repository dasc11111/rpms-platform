"use client";

import { SeccionRt } from "@/components/radioterapia/rt-contexto";
import { LevantamientoPR } from "@/components/radioterapia/pr/levantamiento-pr";

export default function Page() {
  return (
    <SeccionRt titulo="Levantamiento radiométrico del búnker" guia={{
      que: "Mide la tasa de dosis fuera de cada barrera y la convierte en dosis anual con la carga de trabajo, el factor de uso y la ocupación, para comprobar que el blindaje construido cumple la memoria de cálculo.",
      cuando: "Antes de la primera autorización de operación (aviso a CCHEN con 10 días), después de cualquier modificación del búnker, del equipo o del uso de áreas vecinas, y en forma periódica.",
      pasos: ["Mida con la máxima tasa y el mayor campo, gantry hacia cada barrera.", "Reste el fondo; el sistema calcula µSv/semana y mSv/año por punto.", "Descargue el informe PDF con el contenido a–g de la norma y guárdelo firmado por el OPR."],
      normas: ["CCHEN NS‑04.0 §3.3 y §1.2.1 (5 / 1 mSv/año)", "CCHEN NS‑02.0 §6 (W, U, T)", "Referencia: ARN AR 8.2.2 §11 · NCRP 151"],
    }}>
      <LevantamientoPR />
    </SeccionRt>
  );
}
