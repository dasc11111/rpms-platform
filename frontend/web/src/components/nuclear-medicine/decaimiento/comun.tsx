"use client";

/** Piezas compartidas por la calculadora, la curva medida y el histórico. */
import * as React from "react";
import { clsx } from "clsx";

/** Colores de los gráficos (validados con el validador de paleta de dataviz, superficie blanca). */
export const COLOR = {
  medida: "#008c99",   // teal: puntos medidos y curva ajustada
  teorica: "#6a4ce2",  // violeta: curva teórica (T½ nominal), además en trazo discontinuo
  /** Orden fijo para comparar semanas superpuestas (nunca se recicla). */
  categorias: ["#257de0", "#f47230", "#00b894", "#f2a600"],
  grilla: "hsl(var(--border))",
  eje: "hsl(var(--muted-foreground))",
};

/** Color de la semana i en la comparación (máximo 4 a la vez; no se reciclan colores). */
export const colorCategoria = (i: number): string => COLOR.categorias[Math.min(i, COLOR.categorias.length - 1)]!;

export function Seccion({ titulo, descripcion, accion, children, className }: {
  titulo: string; descripcion?: React.ReactNode; accion?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={clsx("rounded-lg border border-border bg-surface", className)}>
      <header className="flex flex-wrap items-end justify-between gap-2 border-b border-border px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">{titulo}</h2>
          {descripcion ? <p className="text-xs text-muted-foreground">{descripcion}</p> : null}
        </div>
        {accion}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Segmentado<T extends string>({ valor, opciones, onChange, etiqueta, tamano = "md" }: {
  valor: T; opciones: { id: T; label: string }[]; onChange: (v: T) => void; etiqueta: string; tamano?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="inline-flex flex-wrap rounded-md border border-border bg-muted p-0.5">
      {opciones.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={valor === o.id} onClick={() => onChange(o.id)}
          className={clsx("rounded font-medium transition-colors", tamano === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
            valor === o.id ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Dato({ label, valor, detalle }: { label: string; valor: React.ReactNode; detalle?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/70 py-2 last:border-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-right text-sm font-medium tabular-nums">
        {valor}
        {detalle ? <span className="block text-xs font-normal text-muted-foreground">{detalle}</span> : null}
      </dd>
    </div>
  );
}

/** Estado de una desviación: color de estado + icono + texto (nunca solo color). */
export function EstadoChip({ estado }: { estado: "ok" | "alerta" | "fuera" | "sin-datos" }) {
  const m = {
    ok: { cls: "bg-success-subtle text-success", txt: "✓ Dentro de tolerancia" },
    alerta: { cls: "bg-warning-subtle text-warning", txt: "! Revisar" },
    fuera: { cls: "bg-danger-subtle text-danger", txt: "✕ Fuera de tolerancia" },
    "sin-datos": { cls: "bg-muted text-muted-foreground", txt: "Sin mediciones" },
  }[estado];
  return <span className={clsx("inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", m.cls)}>{m.txt}</span>;
}

/** Leyenda HTML: marca + nombre en tinta de texto. */
export function Leyenda({ items }: { items: { color: string; label: string; tipo?: "linea" | "discontinua" | "punto" | "banda" }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <svg width="18" height="10" aria-hidden>
            {i.tipo === "punto" ? <circle cx="9" cy="5" r="4" fill={i.color} stroke="#fff" strokeWidth="1.5" />
              : i.tipo === "banda" ? <rect x="1" y="1" width="16" height="8" rx="2" fill={i.color} opacity="0.14" />
              : <line x1="1" x2="17" y1="5" y2="5" stroke={i.color} strokeWidth="2" strokeDasharray={i.tipo === "discontinua" ? "4 3" : undefined} />}
          </svg>
          <span className="text-foreground">{i.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** Tooltip con estilo del sistema para recharts. */
export function CajaTooltip({ titulo, filas }: { titulo: string; filas: { color?: string; label: string; valor: string }[] }) {
  return (
    <div className="min-w-[180px] rounded-md border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-foreground">{titulo}</p>
      {filas.map((f) => (
        <p key={f.label} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            {f.color ? <span className="inline-block h-2 w-2 rounded-full" style={{ background: f.color }} /> : null}
            {f.label}
          </span>
          <span className="font-medium tabular-nums text-foreground">{f.valor}</span>
        </p>
      ))}
    </div>
  );
}

/** "2026-12-10T08:30" en hora local para un input datetime-local. */
export function ahoraLocal(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function isoALocal(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? ahoraLocal(new Date(t)) : "";
}

/** Valor de un input datetime-local (hora local) → ISO UTC. */
export function localAIso(v: string): string | null {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export function fechaHora(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "—";
  return new Date(t).toLocaleString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function numOrNull(s: string): number | null {
  if (s.trim() === "") return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
