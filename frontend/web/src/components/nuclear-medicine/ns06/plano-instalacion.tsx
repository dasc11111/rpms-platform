"use client";

/**
 * Plano del Laboratorio de Alta Radiotoxicidad del HHHA con la zona controlada,
 * la señalética y el vínculo de cada recinto con las dependencias exigidas por
 * NS‑06.0 §2.1.1. Cada recinto se colorea con la última verificación y con el
 * peor punto del levantamiento a 30 cm.
 */
import * as React from "react";
import { DEPENDENCIAS, ZONA_UI, type Semaforo } from "@/lib/mn-ns06";
import { FUERA_DEL_PLANO, MARCO_PLANO, SALAS_HHHA, SENALES_PLANO, ZONAS_CONTROLADAS_PLANO, type SalaPlano } from "@/lib/mn-ns06-plano";

export type EstadoDep = "ok" | "falla" | "bloquea" | "sin_dato";

export const ESTADO_DEP_UI: Record<EstadoDep, { fill: string; label: string }> = {
  ok: { fill: "#15803d", label: "Conforme" },
  falla: { fill: "#b45309", label: "Con observaciones" },
  bloquea: { fill: "#b91c1c", label: "Impide operar" },
  sin_dato: { fill: "#b8c4ca", label: "Sin verificar" },
};
const SEM_COLOR: Record<Semaforo, string> = { verde: "#15803d", amarillo: "#b45309", rojo: "#b91c1c" };
const CTRL = ZONA_UI.controlada;
const NEUTRO = { relleno: "#ffffff", borde: "#9aa9b0" };

function envolver(texto: string, maxChars: number, max = 3): string[] {
  const out: string[] = [];
  let linea = "";
  for (const p of texto.split(" ")) {
    if ((linea + " " + p).trim().length > maxChars && linea) { out.push(linea); linea = p; } else linea = (linea + " " + p).trim();
  }
  if (linea) out.push(linea);
  return out.slice(0, max);
}

/** Trébol de radiación (ISO 361) centrado en (x, y). */
function Trebol({ x, y, r = 16 }: { x: number; y: number; r?: number }) {
  const hoja = (a: number) => {
    const a1 = ((a - 30) * Math.PI) / 180, a2 = ((a + 30) * Math.PI) / 180, ri = r * 0.3, re = r;
    return `M ${x + ri * Math.cos(a1)} ${y + ri * Math.sin(a1)} L ${x + re * Math.cos(a1)} ${y + re * Math.sin(a1)} A ${re} ${re} 0 0 1 ${x + re * Math.cos(a2)} ${y + re * Math.sin(a2)} L ${x + ri * Math.cos(a2)} ${y + ri * Math.sin(a2)} A ${ri} ${ri} 0 0 0 ${x + ri * Math.cos(a1)} ${y + ri * Math.sin(a1)} Z`;
  };
  return (
    <g pointerEvents="none">
      <rect x={x - r - 6} y={y - r - 6} width={2 * r + 12} height={2 * r + 12} rx="4" fill="#f5e663" stroke="#c9b800" />
      {[-90, 30, 150].map((a) => <path key={a} d={hoja(a)} fill="#c2185b" />)}
      <circle cx={x} cy={y} r={r * 0.2} fill="#c2185b" />
    </g>
  );
}

export function PlanoInstalacion({ estados = {}, mediciones = {}, seleccion, onSelect, compacto }: {
  estados?: Record<string, EstadoDep>;
  mediciones?: Record<string, { anualMsv: number; semaforo: Semaforo; n: number }>;
  seleccion?: string | null; onSelect?: (dep: string | null) => void; compacto?: boolean;
}) {
  const uid = React.useId().replace(/:/g, "");
  const [hover, setHover] = React.useState<SalaPlano | null>(null);
  const M = MARCO_PLANO;
  const orden = [...SALAS_HHHA].sort((a, b) => Number(!!a.interior) - Number(!!b.interior));
  const fuera = Object.keys(FUERA_DEL_PLANO);

  return (
    <figure className="w-full">
      <div className="relative">
        <svg viewBox={`${M.x - 6} ${M.y - 6} ${M.w + 12} ${M.h + 12}`} className={"mx-auto h-auto w-full select-none " + (compacto ? "max-h-[440px]" : "max-h-[720px]")} role="img" aria-labelledby={`${uid}-t`}>
          <title id={`${uid}-t`}>Plano del Laboratorio de Alta Radiotoxicidad, Medicina Nuclear HHHA, con zona controlada y recintos exigidos por NS‑06.0</title>
          <defs>
            <pattern id={`${uid}-rayas`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="10" stroke={CTRL.borde} strokeOpacity="0.09" strokeWidth="5" /></pattern>
          </defs>
          <rect x={M.x} y={M.y} width={M.w} height={M.h} fill="#fbfcfc" stroke="#162228" strokeWidth="6" />

          {orden.map((s) => {
            const w = s.x2 - s.x1, h = s.y2 - s.y1;
            const dep = s.dep ? DEPENDENCIAS.find((d) => d.id === s.dep) : undefined;
            const est = s.dep ? estados[s.dep] ?? "sin_dato" : null;
            const sel = !!s.dep && seleccion === s.dep;
            const atenuada = !!seleccion && !sel;
            const c = s.controlada ? CTRL : NEUTRO;
            const fs = compacto ? 24 : 20;
            const cx = s.lx ?? s.x1 + w / 2, cy = s.ly ?? s.y1 + h / 2;
            const ancho = s.lx ? Math.min(s.x2 - s.lx, s.lx - s.x1) * 2 - 20 : w - 16;
            const lineas = s.sinRotulo ? [] : envolver(s.nombre, Math.max(5, Math.floor(ancho / (fs * 0.56))), h < 110 ? 2 : 3);
            const clic = !!(onSelect && s.dep);
            return (
              <g key={s.id} opacity={atenuada ? 0.45 : 1}
                role={clic ? "button" : undefined} tabIndex={clic ? 0 : undefined}
                aria-label={clic ? `${s.nombre}: ${dep?.letra}) ${dep?.nombre}${est ? `, ${ESTADO_DEP_UI[est].label}` : ""}` : undefined}
                aria-pressed={clic ? sel : undefined}
                onClick={() => clic && onSelect!(sel ? null : s.dep!)}
                onKeyDown={(e) => { if (clic && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onSelect!(sel ? null : s.dep!); } }}
                onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover((x) => (x?.id === s.id ? null : x))}
                className={clic ? "cursor-pointer outline-none [&:focus-visible>rect:first-child]:stroke-[5]" : undefined}>
                <rect x={s.x1} y={s.y1} width={w} height={h} fill={s.interior ? "#ffffff" : c.relleno}
                  stroke={est === "bloquea" ? "#b91c1c" : sel ? "#007481" : "#5d7480"} strokeWidth={sel ? 5 : est === "bloquea" ? 4 : 1.6} />
                {s.controlada && !s.interior ? <rect x={s.x1} y={s.y1} width={w} height={h} fill={`url(#${uid}-rayas)`} pointerEvents="none" /> : null}
                {lineas.map((l, i) => (
                  <text key={i} x={cx} y={cy - ((lineas.length - 1) * (fs + 3)) / 2 + i * (fs + 3) - (s.m2 ? 6 : 0)} textAnchor="middle" fontSize={fs} fontWeight="600" fill={s.controlada ? "#4a1a56" : "#33454d"}>{l}</text>
                ))}
                {s.m2 && !s.sinRotulo && h > 70 ? (
                  <text x={cx} y={cy + ((lineas.length + 1) * (fs + 3)) / 2 - 4} textAnchor="middle" fontSize={fs - 3} fill="#5d7480">{s.m2.toLocaleString("es-CL")} m²</text>
                ) : null}
                {dep && !s.interior ? (
                  <g>
                    <circle cx={s.x1 + 20} cy={s.y1 + 20} r="13" fill={s.confirmado ? "#007481" : "#ffffff"} stroke="#007481" strokeWidth="2" strokeDasharray={s.confirmado ? undefined : "4 3"} />
                    <text x={s.x1 + 20} y={s.y1 + 25} textAnchor="middle" fontSize="14" fontWeight="700" fill={s.confirmado ? "#ffffff" : "#007481"}>{dep.letra}</text>
                  </g>
                ) : null}
                {dep && s.interior ? <text x={s.x2 - 6} y={s.y1 + 16} textAnchor="end" fontSize="13" fontWeight="700" fill="#007481">{dep.letra}</text> : null}
                {est && !s.interior ? <circle cx={s.x2 - 18} cy={s.y1 + 18} r="9" fill={ESTADO_DEP_UI[est].fill} stroke="#fff" strokeWidth="2.5" /> : null}
                {s.dep && mediciones[s.dep] && !s.interior && w >= 130 ? (
                  <g>
                    <rect x={s.x2 - 128} y={(s.ly != null && s.ly < (s.y1 + s.y2) / 2 ? s.y1 + 34 : s.y2 - 38)} width="120" height="28" rx="14" fill="#fff" stroke={SEM_COLOR[mediciones[s.dep]!.semaforo]} strokeWidth="2" />
                    <text x={s.x2 - 68} y={(s.ly != null && s.ly < (s.y1 + s.y2) / 2 ? s.y1 + 54 : s.y2 - 18)} textAnchor="middle" fontSize="16" fontWeight="700" fill={SEM_COLOR[mediciones[s.dep]!.semaforo]}>
                      {mediciones[s.dep]!.anualMsv.toLocaleString("es-CL", { maximumFractionDigits: 2 })} mSv/a
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}

          {ZONAS_CONTROLADAS_PLANO.map((z, i) => (
            <rect key={i} x={z.x1} y={z.y1} width={z.x2 - z.x1} height={z.y2 - z.y1} fill="none" stroke={CTRL.borde} strokeWidth="4" pointerEvents="none" />
          ))}
          {!compacto ? SENALES_PLANO.map((p, i) => <Trebol key={i} x={p.x} y={p.y} r={13} />) : null}
        </svg>
        {hover && !compacto ? (
          <div className="pointer-events-none absolute left-2 top-2 max-w-[280px] rounded-md border border-border bg-surface/95 px-3 py-2 text-xs shadow-sm">
            <p className="font-semibold text-foreground">{hover.nombre}{hover.m2 ? ` · ${hover.m2.toLocaleString("es-CL")} m²` : ""}</p>
            <p className="text-muted-foreground">{hover.controlada ? "Zona controlada" : "Fuera de la zona controlada en el plano"}</p>
            {hover.dep ? <p className="mt-0.5 text-foreground">NS‑06.0 §2.1.1 {DEPENDENCIAS.find((d) => d.id === hover.dep)?.letra}) {DEPENDENCIAS.find((d) => d.id === hover.dep)?.nombre}{hover.confirmado ? "" : " (vínculo propuesto, confirmar)"}</p> : null}
            {hover.nota ? <p className="mt-0.5 text-muted-foreground">{hover.nota}</p> : null}
          </div>
        ) : null}
      </div>
      <figcaption className="mt-2 space-y-1.5 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border-2" style={{ borderColor: CTRL.borde, background: CTRL.relleno }} />Zona controlada (según plano)</span>
          <span className="inline-flex items-center gap-1.5"><span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[9px] font-bold text-white">b</span>Dependencia §2.1.1 identificada</span>
          {SALAS_HHHA.some((x) => x.dep && !x.confirmado) && (
            <span className="inline-flex items-center gap-1.5"><span className="flex h-4 w-4 items-center justify-center rounded-full border border-dashed border-accent text-[9px] font-bold text-accent">a</span>Vínculo propuesto, confirmar</span>
          )}
          {(Object.keys(ESTADO_DEP_UI) as EstadoDep[]).map((e) => (
            <span key={e} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: ESTADO_DEP_UI[e].fill }} />{ESTADO_DEP_UI[e].label}</span>
          ))}
        </div>
        {!compacto ? (
          <div className="flex flex-wrap items-center gap-2">
            <span>Exigidos por la norma y no visibles en este plano:</span>
            {fuera.map((id) => {
              const d = DEPENDENCIAS.find((x) => x.id === id)!;
              const est = estados[id] ?? "sin_dato";
              const sel = seleccion === id;
              return (
                <button key={id} type="button" onClick={() => onSelect?.(sel ? null : id)} title={FUERA_DEL_PLANO[id]}
                  className={"inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 " + (sel ? "border-accent text-foreground" : "border-dashed border-border hover:text-foreground")}>
                  <span className="h-2 w-2 rounded-full" style={{ background: ESTADO_DEP_UI[est].fill }} />{d.letra}) {d.nombre}
                </button>
              );
            })}
          </div>
        ) : null}
        <p>Plano de arquitectura del servicio (HHHA). La zona supervisada no está clasificada en el plano.</p>
      </figcaption>
    </figure>
  );
}
