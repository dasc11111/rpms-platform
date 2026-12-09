"use client";

/**
 * Identidad visual de los trimestres de dosimetría.
 *
 * - <Dosimetro>          ilustración SVG de un dosímetro personal (tipo TLD/OSL con pinza)
 *                        en el color del trimestre.
 * - <TrimestreBadge>     chip con el código y, opcionalmente, el año y los meses.
 * - <TrimestreSelector>  filtro de trimestre con las cuatro tarjetas de dosímetro.
 * - <TrimestreLeyenda>   leyenda de colores para gráficos y tablas.
 *
 * Los colores salen de lib/trimestres.ts, para que todo el módulo use los mismos.
 */

import { useId } from "react";
import { TRIMESTRES, TRIMESTRE_LIST, parseTrimestre, type Trimestre } from "@/lib/trimestres";

/* ───────────────────────────── Dosímetro SVG ───────────────────────────── */

export function Dosimetro({
  q,
  size = 56,
  year,
  className,
  title,
  muted = false,
}: {
  q: Trimestre | number | string | null | undefined;
  /** Alto en px; el ancho se calcula (proporción 60:84). */
  size?: number;
  year?: number | string | null;
  className?: string;
  title?: string;
  /** Versión apagada (trimestre sin datos). */
  muted?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const t = TRIMESTRES[parseTrimestre(q) ?? 1];
  const fill = muted ? "#CBD5DC" : t.fill;
  const edge = muted ? "#9AA8B2" : t.strong;
  const label = muted ? "#5B6B76" : t.onFill;
  const w = Math.round((size * 60) / 84);
  const accessible = title ?? `Dosímetro ${t.codigo} (${t.color.toLowerCase()}, ${t.mesesLargo.toLowerCase()})`;

  return (
    <svg
      width={w}
      height={size}
      viewBox="0 0 60 84"
      role="img"
      aria-label={accessible}
      className={className}
      style={{ flexShrink: 0, overflow: "visible" }}
    >
      <title>{accessible}</title>
      <defs>
        <linearGradient id={`clip-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E6EBEF" />
          <stop offset="0.55" stopColor="#AEB9C2" />
          <stop offset="1" stopColor="#7E8B96" />
        </linearGradient>
        <linearGradient id={`sheen-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.42" />
          <stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.10" />
        </linearGradient>
        <linearGradient id={`win-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EEF2F5" />
        </linearGradient>
        <radialGradient id={`chip-${uid}`} cx="0.35" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* sombra de apoyo */}
      <ellipse cx="30" cy="82.2" rx="22" ry="1.8" fill="#0B2B33" opacity="0.12" />

      {/* pinza metálica */}
      <rect x="17" y="0.8" width="26" height="16" rx="3.5" fill={`url(#clip-${uid})`} stroke="#6F7C87" strokeWidth="0.8" />
      <rect x="23" y="4.4" width="14" height="3.2" rx="1.6" fill="#55626C" />
      <rect x="20" y="11" width="20" height="1.2" rx="0.6" fill="#FFFFFF" opacity="0.55" />

      {/* carcasa */}
      <rect x="3.5" y="10.5" width="53" height="70" rx="10" fill={fill} stroke={edge} strokeWidth="1.3" />
      <rect x="3.5" y="10.5" width="53" height="70" rx="10" fill={`url(#sheen-${uid})`} />
      {/* bisel interior */}
      <rect x="6.5" y="13.5" width="47" height="64" rx="7.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="0.9" />

      {/* ventana del detector */}
      <rect x="10" y="18" width="40" height="34" rx="5.5" fill={`url(#win-${uid})`} stroke="#0B2B33" strokeOpacity="0.14" strokeWidth="0.8" />
      {/* tres filtros (abierto, Al, Cu/Pb) sobre los elementos sensibles */}
      {[
        { cx: 19.5, f: "#E3E9EE", s: "#9DAAB4" },
        { cx: 30, f: "#C3CDD5", s: "#8693A0" },
        { cx: 40.5, f: muted ? "#A9B4BD" : "#B98A64", s: muted ? "#7F8B95" : "#8A5E3D" },
      ].map((c) => (
        <g key={c.cx}>
          <circle cx={c.cx} cy="29.5" r="4.6" fill={c.f} stroke={c.s} strokeWidth="0.8" />
          <circle cx={c.cx} cy="29.5" r="4.6" fill={`url(#chip-${uid})`} />
        </g>
      ))}
      {/* código de barras del laboratorio */}
      <g fill="#2B3A44">
        {[0, 2.2, 3.6, 6.2, 7.4, 9.8, 12.4, 13.6, 15.8, 18.6, 19.8, 22.2, 24.4, 25.6, 28].map((x, i) => (
          <rect key={x} x={13 + x} y="39.5" width={i % 3 === 0 ? 1.4 : 0.8} height="7" />
        ))}
      </g>
      {/* trébol de radiación pequeño */}
      <g transform="translate(46.2 43)" fill={muted ? "#7F8B95" : t.strong}>
        <circle r="0.8" />
        {[0, 120, 240].map((a) => (
          <path key={a} transform={`rotate(${a})`} d="M-1.65 -2.858 A3.3 3.3 0 0 1 1.65 -2.858 L0.65 -1.126 A1.3 1.3 0 0 0 -0.65 -1.126 Z" />
        ))}
      </g>

      {/* código del trimestre */}
      <text
        x="30"
        y={year ? "67.5" : "71"}
        textAnchor="middle"
        fontFamily="var(--font-inter), Inter, system-ui, sans-serif"
        fontWeight="800"
        fontSize="17"
        letterSpacing="0.5"
        fill={label}
      >
        {t.codigo}
      </text>
      {year ? (
        <text
          x="30"
          y="76.5"
          textAnchor="middle"
          fontFamily="var(--font-inter), Inter, system-ui, sans-serif"
          fontWeight="600"
          fontSize="7"
          letterSpacing="0.6"
          fill={label}
          opacity="0.9"
        >
          {year}
        </text>
      ) : null}
    </svg>
  );
}

/* ───────────────────────────── Chip / badge ───────────────────────────── */

export function TrimestreBadge({
  q,
  year,
  variant = "soft",
  meses = false,
  icon = true,
  className = "",
}: {
  q: Trimestre | number | string | null | undefined;
  year?: number | string | null;
  variant?: "soft" | "solid";
  /** Agrega "Ene–Mar", etc. */
  meses?: boolean;
  /** Muestra la miniatura del dosímetro. */
  icon?: boolean;
  className?: string;
}) {
  const n = parseTrimestre(q);
  if (!n) return <span className="text-xs text-muted-foreground">{q == null || q === "" ? "—" : String(q)}</span>;
  const t = TRIMESTRES[n];
  const solid = variant === "solid";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-xs font-semibold leading-none whitespace-nowrap ${className}`}
      style={{
        background: solid ? (n === 3 ? t.fill : t.strong) : t.soft,
        color: solid ? (n === 3 ? t.onFill : "#FFFFFF") : t.ink,
        borderColor: solid ? (n === 3 ? t.border : t.strong) : t.border,
      }}
      title={`${t.codigo}: ${t.mesesLargo.toLowerCase()}`}
    >
      {icon && <MiniDosimetro q={n} onSolid={solid} />}
      <span>
        {t.codigo}
        {year ? ` ${year}` : ""}
      </span>
      {meses && <span className="font-normal opacity-80">{t.meses}</span>}
    </span>
  );
}

/** Miniatura de 10×14 px para chips y celdas. */
function MiniDosimetro({ q, onSolid }: { q: Trimestre; onSolid?: boolean }) {
  const t = TRIMESTRES[q];
  return (
    <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect x="3" y="0.3" width="4" height="2.6" rx="0.7" fill="#8E9AA5" />
      <rect
        x="0.6"
        y="1.8"
        width="8.8"
        height="11.8"
        rx="2"
        fill={t.fill}
        stroke={onSolid && q !== 3 ? "#FFFFFF" : t.strong}
        strokeOpacity={onSolid && q !== 3 ? 0.7 : 1}
        strokeWidth="0.8"
      />
      <rect x="2" y="3.5" width="6" height="4.4" rx="0.9" fill="#FFFFFF" opacity="0.92" />
    </svg>
  );
}

/* ───────────────────────────── Selector ───────────────────────────── */

export function TrimestreSelector({
  value,
  onChange,
  disponibles,
  year,
  todos = true,
  conteos,
  compact = false,
  className = "",
}: {
  value: number | string | null | undefined;
  onChange: (q: Trimestre | null) => void;
  /** Trimestres con datos; los demás se muestran apagados. */
  disponibles?: number[];
  year?: number | string | null;
  /** Incluye la opción "Todos". */
  todos?: boolean;
  /** Número a mostrar bajo cada trimestre (p. ej. lecturas). */
  conteos?: Partial<Record<number, number>>;
  /** Versión de una línea para barras de filtros. */
  compact?: boolean;
  className?: string;
}) {
  const sel = parseTrimestre(value);
  if (compact) {
    return (
      <div role="radiogroup" aria-label="Trimestre" className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
        {todos && (
          <button
            type="button"
            role="radio"
            aria-checked={sel == null}
            onClick={() => onChange(null)}
            className={`h-8 rounded-lg border px-2.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              sel == null ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:bg-muted/60"
            }`}
          >
            Todos
          </button>
        )}
        {TRIMESTRE_LIST.map((t) => {
          const activo = sel === t.q;
          const sinDatos = disponibles ? !disponibles.includes(t.q) : false;
          return (
            <button
              key={t.q}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => onChange(activo && todos ? null : t.q)}
              title={`${t.codigo}: ${t.mesesLargo.toLowerCase()}${sinDatos ? " (sin datos)" : ""}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{
                background: activo ? (t.q === 3 ? t.fill : t.strong) : t.soft,
                color: activo ? (t.q === 3 ? t.onFill : "#FFFFFF") : t.ink,
                borderColor: activo ? (t.q === 3 ? t.border : t.strong) : t.border,
                opacity: sinDatos && !activo ? 0.5 : 1,
              }}
            >
              <MiniDosimetro q={t.q} onSolid={activo} />
              {t.codigo}
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div role="radiogroup" aria-label="Trimestre" className={`flex flex-wrap items-stretch gap-2 ${className}`}>
      {todos && (
        <button
          type="button"
          role="radio"
          aria-checked={sel == null}
          onClick={() => onChange(null)}
          className={`flex min-w-[64px] flex-col items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            sel == null ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-background text-muted-foreground hover:bg-muted/60"
          }`}
        >
          <span className="flex -space-x-2" aria-hidden="true">
            {TRIMESTRE_LIST.map((t) => (
              <span key={t.q} className="block h-4 w-3 rounded-[3px] border" style={{ background: t.fill, borderColor: sel == null ? "#FFFFFF" : t.strong }} />
            ))}
          </span>
          Todos
        </button>
      )}
      {TRIMESTRE_LIST.map((t) => {
        const activo = sel === t.q;
        const sinDatos = disponibles ? !disponibles.includes(t.q) : false;
        const n = conteos?.[t.q];
        return (
          <button
            key={t.q}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => onChange(activo && todos ? null : t.q)}
            title={sinDatos ? `${t.codigo}: sin datos` : `${t.codigo}: ${t.mesesLargo.toLowerCase()}`}
            className="group flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{
              background: activo ? t.soft : "hsl(var(--background))",
              borderColor: activo ? t.strong : "hsl(var(--border))",
              boxShadow: activo ? `0 0 0 1px ${t.strong} inset` : undefined,
              opacity: sinDatos && !activo ? 0.6 : 1,
            }}
          >
            <Dosimetro q={t.q} size={40} muted={sinDatos} />
            <span className="leading-tight">
              <span className="block text-sm font-bold" style={{ color: sinDatos ? undefined : t.ink }}>
                {t.codigo}
                {year && year !== "all" ? <span className="font-medium opacity-70"> {year}</span> : null}
              </span>
              <span className="block text-[11px] text-muted-foreground">{t.meses}</span>
              {n != null && (
                <span className="block text-[11px] font-semibold tabular-nums" style={{ color: t.ink }}>
                  {n.toLocaleString("es-CL")}
                </span>
              )}
              {sinDatos && n == null && <span className="block text-[11px] text-muted-foreground">sin datos</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ───────────────────────────── Leyenda ───────────────────────────── */

export function TrimestreLeyenda({ className = "", dosimetros = false }: { className?: string; dosimetros?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground ${className}`}>
      {TRIMESTRE_LIST.map((t) =>
        dosimetros ? (
          <span key={t.q} className="inline-flex items-center gap-1.5">
            <Dosimetro q={t.q} size={26} />
            <span>
              <span className="font-semibold" style={{ color: t.ink }}>{t.codigo}</span> {t.meses}
            </span>
          </span>
        ) : (
          <span key={t.q} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm border" style={{ background: t.fill, borderColor: t.strong }} />
            <span className="font-semibold" style={{ color: t.ink }}>{t.codigo}</span>
            <span>{t.meses}</span>
          </span>
        ),
      )}
    </div>
  );
}

/** Encabezado de columna T1…T4 coloreado para tablas anuales. */
export function TrimestreTh({ q, className = "" }: { q: Trimestre; className?: string }) {
  const t = TRIMESTRES[q];
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} title={t.mesesLargo}>
      <span className="inline-block h-2.5 w-2.5 rounded-sm border" style={{ background: t.fill, borderColor: t.strong }} />
      <span style={{ color: t.ink }}>{t.codigo}</span>
    </span>
  );
}

/**
 * Etiqueta del eje X para gráficos recharts: dibuja el código del trimestre
 * en un rótulo de su color. Acepta valores como "T3-2026", "2026-3T" o 3.
 */
export function TrimestreTick(props: { x?: number; y?: number; payload?: { value?: unknown } }) {
  const { x = 0, y = 0, payload } = props;
  const raw = payload?.value;
  const n = parseTrimestre(raw);
  const txt = String(raw ?? "");
  const anio = txt.match(/\d{4}/)?.[0] ?? (txt.match(/\b(\d{2})\s*$/)?.[1] ? `20${txt.match(/\b(\d{2})\s*$/)![1]}` : undefined);
  if (!n) {
    return (
      <text x={x} y={y + 12} textAnchor="middle" fontSize={11} fill="hsl(var(--muted-foreground))">
        {String(raw ?? "")}
      </text>
    );
  }
  const t = TRIMESTRES[n];
  return (
    <g transform={`translate(${x},${y + 4})`}>
      <rect x={-14} y={0} width={28} height={15} rx={4} fill={n === 3 ? t.fill : t.strong} stroke={n === 3 ? t.border : t.strong} />
      <text x={0} y={11} textAnchor="middle" fontSize={10} fontWeight={700} fill={n === 3 ? t.onFill : "#FFFFFF"}>
        {t.codigo}
      </text>
      {anio && (
        <text x={0} y={27} textAnchor="middle" fontSize={10} fill="hsl(var(--muted-foreground))">
          {anio}
        </text>
      )}
    </g>
  );
}

/** Chip para etiquetas de período en texto libre ("T1-2026", "1T 2026", …). */
export function PeriodoBadge({ label, className = "" }: { label: string | null | undefined; className?: string }) {
  const q = parseTrimestre(label);
  if (!q) return <span className={`text-muted-foreground ${className}`}>{label || "—"}</span>;
  const year = String(label ?? "").match(/\d{4}/)?.[0] ?? null;
  return <TrimestreBadge q={q} year={year} className={className} />;
}
