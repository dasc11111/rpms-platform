"use client";

/** Piezas compartidas del módulo de control de calidad TECDOC‑602. */
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { ShieldCheck } from "lucide-react";
import {
  ESTADOS, PLAZOS, APTITUD, type EquipoQC, type Estado, type EstadoPlazo, type Aptitud, type UltimoControl,
} from "@/lib/qc-tecdoc";
import type { RegistroQC } from "@/lib/qc-tecdoc-db";

export const QC_TABS = [
  { href: "/quality-control", label: "Panel" },
  { href: "/quality-control/registrar", label: "Registrar control" },
  { href: "/quality-control/historial", label: "Historial y tendencias" },
  { href: "/quality-control/equipos", label: "Equipos y líneas base" },
  { href: "/quality-control/programa", label: "Programa y procedimientos" },
];

export function QcNav() {
  const path = usePathname() ?? "";
  return (
    <div className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-[1400px] items-center gap-4 overflow-x-auto px-4 md:px-6">
        <span className="flex shrink-0 items-center gap-1.5 py-3 text-sm font-semibold text-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" /> Control de calidad
          <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">OIEA TECDOC‑602</span>
        </span>
        <nav className="flex gap-1" aria-label="Secciones de control de calidad">
          {QC_TABS.map((t) => {
            const on = t.href === "/quality-control" ? path === t.href : path.startsWith(t.href);
            return (
              <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
                className={clsx("shrink-0 border-b-2 px-3 py-3 text-sm transition-colors",
                  on ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                {t.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export interface DatosQC { hoy: string; equipos: EquipoQC[]; ultimos: Record<number, UltimoControl[]>; registros: RegistroQC[] }

export function useDatosQC(params = "") {
  const [datos, setDatos] = React.useState<DatosQC | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [cargando, setCargando] = React.useState(true);
  const cargar = React.useCallback(async () => {
    setCargando(true);
    try {
      const r = await fetch(`/api/qc-tecdoc${params ? "?" + params : ""}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Error al cargar");
      setDatos(j);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, [params]);
  React.useEffect(() => { cargar(); }, [cargar]);
  return { datos, error, cargando, cargar };
}

export function ChipEstado({ estado, className }: { estado: Estado; className?: string }) {
  const e = ESTADOS[estado];
  return <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", e.chip, className)}>
    <span className={clsx("h-1.5 w-1.5 rounded-full", e.punto)} />{e.corto}
  </span>;
}

export function ChipPlazo({ estado }: { estado: EstadoPlazo }) {
  return <span className={clsx("whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium", PLAZOS[estado].chip)}>{PLAZOS[estado].label}</span>;
}

export function ChipAptitud({ a, grande }: { a: Aptitud; grande?: boolean }) {
  return <span className={clsx("inline-flex items-center rounded-md border font-semibold", APTITUD[a].cls, grande ? "px-2.5 py-1 text-sm" : "px-2 py-0.5 text-xs")}>{APTITUD[a].label}</span>;
}

export const fechaCl = (s: string | null | undefined) => (s ? s.slice(0, 10).split("-").reverse().join("-") : "—");

export function Cargando() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-4 px-4 py-5 md:px-6" aria-busy="true">
      <div className="h-7 w-80 animate-pulse rounded bg-muted" />
      <div className="grid gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />)}</div>
      <div className="h-64 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}

export function ErrorCarga({ error, reintentar }: { error: string; reintentar: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-10 text-center">
      <p className="text-sm text-danger">{error}</p>
      <button onClick={reintentar} className="mt-3 rounded-md border border-border bg-surface px-3 py-1.5 text-sm hover:bg-muted">Reintentar</button>
    </div>
  );
}

export function Seccion({ titulo, extra, children, className }: { titulo: React.ReactNode; extra?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={clsx("rounded-lg border border-border bg-surface", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <h2 className="text-sm font-semibold text-foreground">{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}
