"use client";

import { SeccionRt } from "@/components/radioterapia/rt-contexto";
import { ProgramaNs06 } from "@/components/nuclear-medicine/ns06/programa";

export default function Page() {
  return (
    <SeccionRt titulo="Cumplimiento NS‑06.0 · Laboratorio de alta radiotoxicidad" guia={{
      que: "Cada exigencia de la norma de seguridad CCHEN NS‑06.0 en una matriz: si se cumple, con qué evidencia y dónde se gestiona en RPMS. Lo que el sistema ya sabe se evalúa solo.",
      cuando: "Revise la matriz antes de cada inspección CCHEN, al renovar la autorización y cuando cambie la estructura, el flujo de material, la carga de trabajo o el inventario (§1.3.1.8).",
      pasos: ["Atienda primero las «Brechas que impiden cumplir».", "En los requisitos documentales registre la evidencia y adjunte el PDF: el sistema avisa cuando vence la revisión.", "Los requisitos ↻ se actualizan solos con verificaciones, recepciones, egresos, dosimetría, instrumentos y residuos."],
      normas: ["CCHEN NS‑06.0 (REX DISNR 051/2021)", "DS 3/1985 · DS 133/1984 · DS 12/1985", "OIEA SRS 63 · SSR‑6 · ICRP 57"],
    }}>
      <ProgramaNs06 />
    </SeccionRt>
  );
}
