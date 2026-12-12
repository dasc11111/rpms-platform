"use client";

import {
  COLOR_ESTADO, PLANO, PLANO_ALTO, PLANO_ANCHO, PLANO_MARGEN, PLANO_PUNTOS, PLANO_ROTULOS, aspasTrebol, rgb, type EstadoPunto, type Rect,
} from "@/lib/alta-habitacion-plano";

type PuntoPlano = { key: string; n: number; label: string; estado: EstadoPunto; detalle?: string };

const MURO = "rgb(11 43 51)";
const GRIS = "rgb(96 112 120)";
const FONDO = "rgb(243 246 247)";

/**
 * Plano de la sala de aislamiento con los puntos de medición numerados (mismo dibujo que el PDF).
 * Al hacer clic en un punto se llama a onSelect para llevar el foco a su lectura.
 */
export function PlanoHabitacion({
  puntos, activo, onSelect, className, zonaControlada, etiqueta,
}: {
  puntos: PuntoPlano[];
  /** Dibuja el contorno rojo de la zona controlada, como en el plano de arquitectura. */
  zonaControlada?: boolean;
  etiqueta?: string;
  activo?: string | null;
  onSelect?: (key: string) => void;
  className?: string;
}) {
  const rc = (r: Rect, rx = 0, extra: React.SVGProps<SVGRectElement> = {}) => (
    <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={rx} {...extra} />
  );
  const { puertaSala: ps, puertaBano: pb, bano, ventanilla: vt, ventana: vn, senal, ducha, wc, lavamanos } = PLANO;
  const rs = ps.x2 - ps.x1;
  const rb = pb.y2 - pb.y1;
  const M = PLANO_MARGEN;
  const W = PLANO_ANCHO;
  const H = PLANO_ALTO;
  const trebol = aspasTrebol(senal.x + senal.w / 2, senal.y + 6.5, 1.6, 5);
  return (
    <svg
      viewBox={`${-M.izq} ${-M.sup} ${W + M.izq + M.der} ${H + M.sup + M.inf}`}
      className={className}
      role="img"
      aria-label={etiqueta ?? "Plano de la sala de aislamiento con los puntos de medición"}
    >
      <rect x={0} y={0} width={W} height={H} fill="white" />
      {/* muros */}
      <g stroke={MURO} strokeWidth={3} strokeLinecap="square">
        <line x1={0} y1={0} x2={ps.x1} y2={0} />
        <line x1={ps.x2} y1={0} x2={W} y2={0} />
        <line x1={W} y1={0} x2={W} y2={H} />
        <line x1={0} y1={H} x2={vn.x1} y2={H} />
        <line x1={vn.x2} y1={H} x2={W} y2={H} />
        <line x1={0} y1={0} x2={0} y2={vt.y1} />
        <line x1={0} y1={vt.y2} x2={0} y2={H} />
      </g>
      <g stroke={MURO} strokeWidth={1.4}>
        <line x1={bano.x} y1={0} x2={bano.x} y2={pb.y1} />
        <line x1={bano.x} y1={pb.y2} x2={bano.x} y2={bano.h} />
        <line x1={bano.x} y1={bano.h} x2={W} y2={bano.h} />
      </g>
      {/* ventana y ventanilla de traspaso (doble línea en el vano) */}
      <g stroke={MURO} strokeWidth={0.6}>
        <line x1={vn.x1} y1={H - 1.3} x2={vn.x2} y2={H - 1.3} />
        <line x1={vn.x1} y1={H + 1.3} x2={vn.x2} y2={H + 1.3} />
        <line x1={-1.3} y1={vt.y1} x2={-1.3} y2={vt.y2} />
        <line x1={1.3} y1={vt.y1} x2={1.3} y2={vt.y2} />
      </g>
      {/* puertas con su abatimiento */}
      <g fill="none" stroke={GRIS}>
        <line x1={ps.x1} y1={0} x2={ps.x1} y2={rs} strokeWidth={1.1} />
        <path d={`M ${ps.x1} ${rs} A ${rs} ${rs} 0 0 0 ${ps.x2} 0`} strokeWidth={0.5} />
        <line x1={bano.x} y1={pb.y2} x2={bano.x + rb} y2={pb.y2} strokeWidth={1.1} />
        <path d={`M ${bano.x} ${pb.y1} A ${rb} ${rb} 0 0 1 ${bano.x + rb} ${pb.y2}`} strokeWidth={0.5} />
      </g>
      {/* artefactos y mobiliario */}
      <g fill={FONDO} stroke={GRIS} strokeWidth={0.7}>
        {rc(lavamanos, 3)}
        <ellipse cx={lavamanos.x + lavamanos.w / 2} cy={lavamanos.y + lavamanos.h / 2 + 1} rx={7} ry={8} fill="white" />
        {rc(ducha)}
        <circle cx={ducha.x + ducha.w / 2} cy={ducha.y + ducha.h - 8} r={2.2} fill="white" />
        <rect x={wc.x + 3} y={wc.y} width={wc.w - 6} height={5} />
        <ellipse cx={wc.x + wc.w / 2} cy={wc.y + 5 + (wc.h - 5) / 2} rx={wc.w / 2} ry={(wc.h - 5) / 2} fill="white" />
        {rc(PLANO.cama, 3)}
        {rc(PLANO.almohada, 2, { fill: "white" })}
        {rc(PLANO.acopio, 0, { fill: "none", strokeDasharray: "2 2" })}
      </g>
      {/* señal de zona de radiación sobre la puerta */}
      <g>
        {rc(senal, 1, { fill: "rgb(250 204 21)", stroke: GRIS, strokeWidth: 0.4 })}
        {trebol.map((pts, i) => <polygon key={i} points={pts.map((p) => p.join(",")).join(" ")} fill="rgb(190 24 93)" />)}
        <circle cx={senal.x + senal.w / 2} cy={senal.y + 6.5} r={1} fill="rgb(190 24 93)" />
        <text x={senal.x + senal.w / 2} y={senal.y + 13.4} textAnchor="middle" fontSize={2.6} fontWeight={700} fill={MURO}>RADIACIÓN</text>
      </g>
      {/* cotas */}
      <g stroke={GRIS} strokeWidth={0.4}>
        <line x1={0} y1={H + 11} x2={W} y2={H + 11} />
        <line x1={0} y1={H + 8} x2={0} y2={H + 14} />
        <line x1={W} y1={H + 8} x2={W} y2={H + 14} />
        <line x1={-12} y1={0} x2={-12} y2={H} />
        <line x1={-15} y1={0} x2={-9} y2={0} />
        <line x1={-15} y1={H} x2={-9} y2={H} />
      </g>
      <g fontSize={5.6} fill={GRIS}>
        <text x={W / 2} y={H + 19} textAnchor="middle">3,40 m</text>
        <text x={-15} y={H / 2} textAnchor="middle" transform={`rotate(-90 -15 ${H / 2})`}>3,57 m</text>
        {PLANO_ROTULOS.map((r) => (
          <text key={r.t + r.x} x={r.x} y={r.y} fontSize={r.tam ?? 6} textAnchor={r.centro ? "middle" : undefined}>{r.t}</text>
        ))}
      </g>
      {zonaControlada ? <rect x={3} y={3} width={W - 6} height={H - 6} fill="none" stroke="rgb(200 30 30)" strokeWidth={1.6} /> : null}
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
            {sel ? <circle cx={pos.x} cy={pos.y} r={10} fill="none" stroke={rgb(COLOR_ESTADO[p.estado])} strokeWidth={1.2} /> : null}
            <circle cx={pos.x} cy={pos.y} r={7} fill={rgb(COLOR_ESTADO[p.estado])} stroke="white" strokeWidth={1.2} />
            <text x={pos.x} y={pos.y + 2.6} textAnchor="middle" fontSize={7.4} fontWeight={700} fill="white">{p.n}</text>
          </g>
        );
      })}
    </svg>
  );
}
