"use client";

import { NORMAS, type Fuente, type EstadoRequisito } from "@/lib/rt-pr";

export const ESTADO_UI: Record<EstadoRequisito, { label: string; cls: string }> = {
  cumple: { label: "Cumple", cls: "bg-success/10 text-success border-success/30" },
  parcial: { label: "Parcial", cls: "bg-warning/10 text-warning border-warning/30" },
  no_cumple: { label: "No cumple", cls: "bg-danger/10 text-danger border-danger/30" },
  no_aplica: { label: "No aplica", cls: "bg-muted text-muted-foreground border-border" },
  sin_evaluar: { label: "Sin evaluar", cls: "bg-muted text-muted-foreground border-border" },
};

export function Chip({ estado }: { estado: EstadoRequisito }) {
  const e = ESTADO_UI[estado];
  return <span className={"inline-flex whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium " + e.cls}>{e.label}</span>;
}

/** Cita normativa: las chilenas (vinculantes) en color de acento; ARN y ARPANSA como referencia. */
export function Citas({ fuentes }: { fuentes: Fuente[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {fuentes.map((f, i) => {
        const n = NORMAS[f.norma];
        return (
          <span key={i} title={`${n.titulo} (${n.pais}${n.vinculante ? ", obligatoria" : ", referencia"})`}
            className={"whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] " + (n.vinculante ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground")}>
            {n.corta}{f.ref ? ` ${f.ref}` : ""}
          </span>
        );
      })}
    </span>
  );
}

export const inputCls = "w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent";
export const labelCls = "block text-xs font-medium text-muted-foreground";
export const btnPrim = "inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
export const btnSec = "inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";
export const fechaCl = (s: string | null | undefined) => (s ? String(s).slice(0, 10).split("-").reverse().join("-") : "—");
