"use client";

import * as React from "react";
import { clsx } from "clsx";

const inputCls =
  "h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

export function CampoNumero({
  etiqueta, valor, onCambio, unidad, ayuda, min, paso, className,
}: {
  etiqueta: string;
  valor: number | null;
  onCambio: (v: number | null) => void;
  unidad?: string;
  ayuda?: string;
  min?: number;
  paso?: number | "any";
  className?: string;
}) {
  const [texto, setTexto] = React.useState(valor === null || valor === undefined ? "" : String(valor));
  React.useEffect(() => {
    const actual = texto.trim() === "" ? null : Number(texto.replace(",", "."));
    if (actual !== valor) setTexto(valor === null || valor === undefined ? "" : String(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return (
    <label className={clsx("block text-sm", className)}>
      <span className="mb-1 block font-medium text-foreground">{etiqueta}</span>
      <div className="flex items-center gap-2">
        <input
          type="text"
          inputMode="decimal"
          className={inputCls}
          value={texto}
          min={min}
          step={paso}
          onChange={(e) => {
            setTexto(e.target.value);
            const t = e.target.value.trim().replace(",", ".");
            if (t === "") return onCambio(null);
            const n = Number(t);
            if (Number.isFinite(n)) onCambio(n);
          }}
        />
        {unidad && <span className="shrink-0 text-xs text-muted-foreground">{unidad}</span>}
      </div>
      {ayuda && <span className="mt-1 block text-xs text-muted-foreground">{ayuda}</span>}
    </label>
  );
}

export function CampoTexto({
  etiqueta, valor, onCambio, placeholder, className,
}: {
  etiqueta: string;
  valor: string;
  onCambio: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={clsx("block text-sm", className)}>
      <span className="mb-1 block font-medium text-foreground">{etiqueta}</span>
      <input className={inputCls} value={valor} placeholder={placeholder} onChange={(e) => onCambio(e.target.value)} />
    </label>
  );
}

export function CampoSelect<T extends string | number>({
  etiqueta, valor, opciones, onCambio, className, vacio,
}: {
  etiqueta?: string;
  valor: T | null;
  opciones: { valor: T; etiqueta: string }[];
  onCambio: (v: T) => void;
  className?: string;
  vacio?: string;
}) {
  return (
    <label className={clsx("block text-sm", className)}>
      {etiqueta && <span className="mb-1 block font-medium text-foreground">{etiqueta}</span>}
      <select
        className={inputCls}
        value={valor === null ? "" : String(valor)}
        onChange={(e) => {
          const o = opciones.find((x) => String(x.valor) === e.target.value);
          if (o) onCambio(o.valor);
        }}
      >
        {valor === null && <option value="">{vacio || "Elegir…"}</option>}
        {opciones.map((o) => (
          <option key={String(o.valor)} value={String(o.valor)}>{o.etiqueta}</option>
        ))}
      </select>
    </label>
  );
}

export function Casilla({ etiqueta, valor, onCambio }: { etiqueta: string; valor: boolean; onCambio: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--accent))]" checked={valor} onChange={(e) => onCambio(e.target.checked)} />
      <span>{etiqueta}</span>
    </label>
  );
}

/** Recuadro "Qué hacer ahora" al inicio de cada paso. */
export function QueHacer({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border-l-4 border-accent bg-accent-subtle px-4 py-3 text-sm">
      <span className="font-semibold">Qué hacer ahora: </span>
      {children}
    </div>
  );
}

/** Fórmula destacada en monoespaciado. */
export function Formula({ children }: { children: React.ReactNode }) {
  return <div className="my-2 rounded-md bg-muted px-3 py-2 font-mono text-sm">{children}</div>;
}

/** Resultado con estado explícito (texto + color, nunca solo color). */
export function Resultado({ estado, children }: { estado: "ok" | "alerta" | "error" | "info"; children: React.ReactNode }) {
  const cls = {
    ok: "border-success bg-success-subtle",
    alerta: "border-warning bg-warning-subtle",
    error: "border-danger bg-danger-subtle",
    info: "border-info bg-info-subtle",
  }[estado];
  const icono = { ok: "✓", alerta: "⚠", error: "✗", info: "ℹ" }[estado];
  return (
    <div className={clsx("rounded-md border px-3 py-2 text-sm", cls)}>
      <span className="mr-1 font-semibold">{icono}</span>
      {children}
    </div>
  );
}

export function Nota({ children }: { children: React.ReactNode }) {
  return <p className="text-xs leading-relaxed text-muted-foreground">{children}</p>;
}
