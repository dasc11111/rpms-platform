"use client";

import { SeccionRt } from "@/components/radioterapia/rt-contexto";
import { ProgramaPR } from "@/components/radioterapia/pr/programa-pr";

export default function Page() {
  return (
    <SeccionRt titulo="Programa de protección radiológica" guia={{
      que: "Todos los requisitos de protección radiológica del búnker y del acelerador en una matriz: qué exige cada norma, si se cumple y con qué evidencia. Lo que el sistema ya sabe se evalúa solo.",
      cuando: "Revise la matriz antes de cada inspección CCHEN, al renovar la autorización y cada vez que cambie el equipo, la carga de trabajo o el uso de las áreas vecinas.",
      pasos: ["Atienda primero las «Brechas que impiden cumplir».", "En los requisitos documentales registre fecha y evidencia: el sistema avisa cuando vence la revisión.", "Los requisitos ↻ se actualizan solos con verificaciones, levantamientos, dosimetría, instrumentos y simulacros."],
      normas: ["CCHEN NS‑04.0 (2018) · NS‑02.0", "DS 18/2015 · NT N°51 · REX DISNR 034/2017", "Referencia: ARN AR 8.2.2 · ARPANSA RPS 14.3"],
    }}>
      <ProgramaPR />
    </SeccionRt>
  );
}
