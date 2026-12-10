"use client";

import { COLOR_ESTADO, PLANO, PLANO_ALTO, PLANO_ANCHO, PLANO_PUNTOS, rgb, type EstadoPunto } from "@/lib/alta-habitacion-plano";

type PuntoPlano = { key: string; n: number; label: string; estado: EstadoPunto; detalle?: string };

/**
 * Croquis de la habitación con los puntos de medición numerados (mismo dibujo que el PDF).
 * Al hacer clic en un punto se llama a onSelect para llevar el foco a su lectura.
 */
export function PlanoHabitacion({
  puntos, activo, onSelect, className,
}: {
  puntos: PuntoPlano[];
  activo?: string | null;
  onSelect?: (key: string) => void;
  className?: string;
}) {
  const r = (x: { x: number; y: number; w: number; h: number }, rx = 0, extra: React.SVGProps<SVGRectElement> = {}) => (
    <rect x={x.x} y={x.y} width={x.w} height={x.h} rx={rx} {...extra} />
  );
  const { puertaSala: ps, puertaBano: pb, bano } = PLANO;
  const rs = ps.x2 - ps.x1;
  const rb = pb.x2 - pb.x1;
  return (
    <svg viewBox={`-4 -4 ${PLANO_ANCHO + 8} ${PLANO_ALTO + 14}`} className={className} role="img" aria-label="Croquis de la habitación con los puntos de medición">
      <rect x={0} y={0} width={PLANO_ANCHO} height={PLANO_ALTO} fill="white" stroke="rgb(11 43 51)" strokeWidth={2.4} />
      {/* muros del baño */}
      <g stroke="rgb(11 43 51)" strokeWidth={1.4}>
        <line x1={bano.x} y1={0} x2={bano.x} y2={bano.h} />
        <line x1={bano.x} y1={bano.h} x2={pb.x1} y2={bano.h} />
        <line x1={pb.x2} y1={bano.h} x2={PLANO_ANCHO} y2={bano.h} />
      </g>
      {/* vano de la puerta de acceso y abatimientos */}
      <line x1={ps.x1} y1={PLANO_ALTO} x2={ps.x2} y2={PLANO_ALTO} stroke="white" strokeWidth={3.4} />
      <g fill="none" stroke="rgb(96 112 120)">
        <line x1={ps.x1} y1={PLANO_ALTO} x2={ps.x1} y2={PLANO_ALTO - rs} strokeWidth={0.9} />
        <path d={`M ${ps.x1} ${PLANO_ALTO - rs} A ${rs} ${rs} 0 0 1 ${ps.x2} ${PLANO_ALTO}`} strokeWidth={0.5} />
        <line x1={pb.x2} y1={bano.h} x2={pb.x2} y2={bano.h + rb} strokeWidth={0.9} />
        <path d={`M ${pb.x2} ${bano.h + rb} A ${rb} ${rb} 0 0 1 ${pb.x1} ${bano.h}`} strokeWidth={0.5} />
      </g>
      <g fill="rgb(243 246 247)" stroke="rgb(96 112 120)" strokeWidth={0.7}>
        {r(PLANO.cama, 3)}
        {r(PLANO.almohada, 2, { fill: "white" })}
        {r(PLANO.velador)}
        {r(PLANO.lavamanos, 4)}
        {r(PLANO.wc, 6)}
        {r(PLANO.acopio, 0, { fill: "none", strokeDasharray: "2 2" })}
      </g>
      <g fontSize={6} fill="rgb(96 112 120)">
        <text x={bano.x + 4} y={bano.h - 4}>Baño</text>
        <text x={PLANO.cama.x + 34} y={PLANO.cama.y + 23}>Cama</text>
        <text x={PLANO.acopio.x + 2} y={PLANO.acopio.y - 2}>Acopio de bolsas</text>
        <text x={ps.x1 + 2} y={PLANO_ALTO + 8}>Acceso</text>
      </g>
      {puntos.map((p) => {
        const pos = PLANO_PUNTOS[p.key];
        if (!pos) return null;
        const sel = activo === p.key;
        return (
          <g
            key={p.key}
            onClick={() => onSelect?.(p.key)}
            className={onSelect ? "cursor-pointer" : undefined}
            role={onSelect ? "button" : undefined}
            aria-label={`Punto ${p.n}: ${p.label}${p.detalle ? `, ${p.detalle}` : ""}`}
          >
            <title>{`${p.n}. ${p.label}${p.detalle ? ` · ${p.detalle}` : ""}`}</title>
            {sel ? <circle cx={pos.x} cy={pos.y} r={9.5} fill="none" stroke={rgb(COLOR_ESTADO[p.estado])} strokeWidth={1.2} /> : null}
            <circle cx={pos.x} cy={pos.y} r={6.6} fill={rgb(COLOR_ESTADO[p.estado])} stroke="white" strokeWidth={1.2} />
            <text x={pos.x} y={pos.y + 2.4} textAnchor="middle" fontSize={7} fontWeight={700} fill="white">{p.n}</text>
          </g>
        );
      })}
    </svg>
  );
}
