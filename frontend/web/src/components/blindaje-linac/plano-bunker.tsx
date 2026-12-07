"use client";

import * as React from "react";
import type { DisenoLinac, ResultadoDiseno, UbicacionBarrera } from "@/lib/blindaje-linac-wizard";
import { fmt } from "@/lib/blindaje-linac-wizard";

// Plano esquemático (vista superior) del búnker. No está a escala: el grosor
// de cada muro es proporcional al espesor calculado, solo para comparar.

const COLOR = {
  primaria: "#d97706",
  franja: "#f59e0b",
  secundaria: "#64748b",
  laberinto: "#7c3aed",
  puerta: "#ef4444",
  sinDatos: "#cbd5e1",
};

type Lado = "norte" | "sur" | "este" | "oeste";

export function PlanoBunker({ diseno, resultado }: { diseno: DisenoLinac; resultado: ResultadoDiseno }) {
  const W = 700;
  const H = 430;
  const sala = { x: 250, y: 125, w: 200, h: 180 };
  const corto = (t: string) => (t.length > 22 ? t.slice(0, 21) + "…" : t);

  const info = (lado: UbicacionBarrera) => {
    const b = diseno.barreras.find((x) => x.ubicacion === lado);
    if (!b) return null;
    const p = resultado.primarias.find((x) => x.barrera.id === b.id)?.r;
    const s = resultado.secundarias.find((x) => x.barrera.id === b.id)?.r;
    const espesor = b.tipo === "primaria" ? p?.espesorCm ?? null : s?.espesorFinalCm ?? null;
    return { b, espesor, franja: b.tipo === "primaria" ? p?.anchoFranjaM ?? null : null };
  };

  const grosor = (cm: number | null) => (cm === null ? 10 : Math.max(8, Math.min(45, cm / 4)));

  const lados: Lado[] = ["norte", "sur", "este", "oeste"];
  const elementos: React.ReactNode[] = [];
  const etiquetas: React.ReactNode[] = [];

  for (const lado of lados) {
    const i = info(lado);
    const g = grosor(i?.espesor ?? null);
    const color = !i ? COLOR.sinDatos : i.b.tipo === "primaria" ? COLOR.secundaria : COLOR.secundaria;
    let rect = { x: 0, y: 0, w: 0, h: 0 };
    let franja: typeof rect | null = null;
    let tx = 0, ty = 0, anchor: "start" | "middle" | "end" = "middle";
    if (lado === "norte") {
      rect = { x: sala.x - 0, y: sala.y - g, w: sala.w, h: g };
      tx = sala.x + sala.w / 2; ty = sala.y - g - 36;
    } else if (lado === "sur") {
      rect = { x: sala.x, y: sala.y + sala.h, w: sala.w, h: g };
      tx = sala.x + sala.w / 2; ty = sala.y + sala.h + g + 16;
    } else if (lado === "este") {
      rect = { x: sala.x + sala.w, y: sala.y, w: g, h: sala.h };
      tx = sala.x + sala.w + g + 6; ty = sala.y + sala.h / 2 - 14; anchor = "start";
    } else {
      rect = { x: sala.x - g, y: sala.y, w: g, h: sala.h };
      tx = sala.x - g - 6; ty = sala.y + sala.h / 2 - 14; anchor = "end";
    }
    if (i?.b.tipo === "primaria") {
      // La franja primaria se dibuja centrada en el plano de rotación (isocentro), más gruesa.
      const extra = g * 0.8;
      const largo = 90;
      if (lado === "norte") franja = { x: sala.x + sala.w / 2 - largo / 2, y: rect.y - extra, w: largo, h: g + extra };
      if (lado === "sur") franja = { x: sala.x + sala.w / 2 - largo / 2, y: rect.y, w: largo, h: g + extra };
      if (lado === "este") franja = { x: rect.x, y: sala.y + sala.h / 2 - largo / 2, w: g + extra, h: largo };
      if (lado === "oeste") franja = { x: rect.x - extra, y: sala.y + sala.h / 2 - largo / 2, w: g + extra, h: largo };
      if (lado === "este") tx += extra;
      if (lado === "oeste") tx -= extra;
      if (lado === "norte") ty -= extra;
      if (lado === "sur") ty += extra;
    }
    elementos.push(<rect key={`m-${lado}`} {...rect} width={rect.w} height={rect.h} fill={color} opacity={0.85} />);
    if (franja) elementos.push(<rect key={`f-${lado}`} x={franja.x} y={franja.y} width={franja.w} height={franja.h} fill={COLOR.primaria} />);
    etiquetas.push(
      <text key={`t-${lado}`} x={tx} y={ty} textAnchor={anchor} fontSize="13" fill="currentColor">
        <tspan fontWeight="600">{lado.charAt(0).toUpperCase() + lado.slice(1)}</tspan>
        {i ? (
          <>
            <tspan x={tx} dy="14">{corto(i.b.recinto || "—")}</tspan>
            {i.espesor !== null && <tspan x={tx} dy="14" fontWeight="600">{fmt(i.espesor, 0)} cm</tspan>}
          </>
        ) : (
          <tspan x={tx} dy="13">sin barrera</tspan>
        )}
      </text>,
    );
  }

  // Laberinto y puerta
  const lab = diseno.laberinto;
  if (lab.tieneLaberinto && ["norte", "sur", "este", "oeste"].includes(lab.ubicacionPuerta)) {
    const l = lab.ubicacionPuerta as Lado;
    const ancho = 34;
    let muro: { x: number; y: number; w: number; h: number }, puerta: { x: number; y: number; w: number; h: number };
    if (l === "sur") {
      muro = { x: sala.x + 40, y: sala.y + sala.h - ancho - 6, w: sala.w - 40, h: 6 };
      puerta = { x: sala.x + 4, y: sala.y + sala.h, w: 32, h: 8 };
    } else if (l === "norte") {
      muro = { x: sala.x, y: sala.y + ancho, w: sala.w - 40, h: 6 };
      puerta = { x: sala.x + sala.w - 36, y: sala.y - 8, w: 32, h: 8 };
    } else if (l === "este") {
      muro = { x: sala.x + sala.w - ancho - 6, y: sala.y + 40, w: 6, h: sala.h - 40 };
      puerta = { x: sala.x + sala.w, y: sala.y + 4, w: 8, h: 32 };
    } else {
      muro = { x: sala.x + ancho, y: sala.y, w: 6, h: sala.h - 40 };
      puerta = { x: sala.x - 8, y: sala.y + sala.h - 36, w: 8, h: 32 };
    }
    elementos.push(<rect key="lab" x={muro.x} y={muro.y} width={muro.w} height={muro.h} fill={COLOR.laberinto} />);
    elementos.push(<rect key="puerta" x={puerta.x} y={puerta.y} width={puerta.w} height={puerta.h} fill={COLOR.puerta} />);
  }

  // Eje de giro del gantry
  const cx = sala.x + sala.w / 2;
  const cy = sala.y + sala.h / 2;
  const eje = diseno.general.ejeGiro === "norte_sur"
    ? { x1: cx, y1: sala.y + 14, x2: cx, y2: sala.y + sala.h - 14 }
    : { x1: sala.x + 14, y1: cy, x2: sala.x + sala.w - 14, y2: cy };

  const techo = info("techo");
  const piso = info("piso");

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full text-foreground" role="img" aria-label="Plano esquemático del búnker, vista superior">
        <rect x={sala.x} y={sala.y} width={sala.w} height={sala.h} fill="hsl(var(--muted))" stroke="hsl(var(--border))" />
        {elementos}
        <line {...eje} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
        <circle cx={cx} cy={cy} r={5} fill="hsl(var(--accent))" />
        <text x={cx + 8} y={cy - 8} fontSize="10" fill="hsl(var(--muted-foreground))">isocentro</text>
        {etiquetas}
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <Leyenda color={COLOR.primaria} texto="Franja primaria" />
        <Leyenda color={COLOR.secundaria} texto="Muro secundario" />
        <Leyenda color={COLOR.laberinto} texto="Laberinto" />
        <Leyenda color={COLOR.puerta} texto="Puerta" />
        <span>— — eje de giro del gantry</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Techo: {techo ? `${techo.b.recinto || "—"} · ${fmt(techo.espesor, 0)} cm` : "sin definir"} · Piso: {piso ? `${piso.b.recinto || "—"} · ${fmt(piso.espesor, 0)} cm` : "sin definir"}.
        Esquema sin escala: el grosor de cada muro es proporcional al espesor calculado.
      </p>
    </div>
  );
}

function Leyenda({ color, texto }: { color: string; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
      {texto}
    </span>
  );
}
