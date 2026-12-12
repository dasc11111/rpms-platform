"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Download, FileText, Loader2, Save, X } from "lucide-react";
import { NORMAS, ZONA_UI, type EstadoRequisito, type Fuente, type Semaforo, type Zona } from "@/lib/mn-ns06";
import { uploadPdfDocs } from "@/components/ui/pdf-docs";

export const MODULO_PDF = "mn-ns06";

export const ESTADO_UI: Record<EstadoRequisito, { label: string; cls: string; punto: string }> = {
  cumple: { label: "Cumple", cls: "bg-success/10 text-success border-success/30", punto: "bg-success" },
  parcial: { label: "Parcial", cls: "bg-warning/10 text-warning border-warning/30", punto: "bg-warning" },
  no_cumple: { label: "No cumple", cls: "bg-danger/10 text-danger border-danger/30", punto: "bg-danger" },
  no_aplica: { label: "No aplica", cls: "bg-muted text-muted-foreground border-border", punto: "bg-muted-foreground/40" },
  sin_evaluar: { label: "Sin evaluar", cls: "bg-surface text-muted-foreground border-dashed border-border", punto: "bg-border" },
};

export function Chip({ estado }: { estado: EstadoRequisito }) {
  const e = ESTADO_UI[estado];
  return <span className={"inline-flex whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium " + e.cls}>{e.label}</span>;
}

export const SEMAFORO_UI: Record<Semaforo, { cls: string; label: string }> = {
  verde: { cls: "bg-success/10 text-success border-success/30", label: "Bajo control" },
  amarillo: { cls: "bg-warning/10 text-warning border-warning/30", label: "Sobre 50 % del diseño" },
  rojo: { cls: "bg-danger/10 text-danger border-danger/30", label: "Supera el diseño" },
};

/** Cita normativa: las chilenas (vinculantes) en color de acento; las de referencia en gris. */
export function Citas({ fuentes }: { fuentes: Fuente[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {fuentes.map((f, i) => {
        const n = NORMAS[f.norma];
        return (
          <span key={i} title={`${n.titulo}${n.vinculante ? " (obligatoria)" : " (referencia)"}`}
            className={"whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] " + (n.vinculante ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground")}>
            {n.corta}{f.ref ? ` ${f.ref}` : ""}
          </span>
        );
      })}
    </span>
  );
}

export function ZonaChip({ zona }: { zona: Zona }) {
  const z = ZONA_UI[zona];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium" style={{ borderColor: z.borde, color: z.borde, background: z.relleno }}>
      <span className="h-2 w-2 rounded-sm" style={{ background: z.borde }} /> {z.label}
    </span>
  );
}

export const inputCls = "w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent";
export const labelCls = "block text-xs font-medium text-muted-foreground";
export const btnPrim = "inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
export const btnSec = "inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";
export const tarjeta = "rounded-lg border border-border bg-surface";

export const fcl = (s: string | null | undefined) => (s ? String(s).slice(0, 10).split("-").reverse().join("-") : "—");
export const fhcl = (s: string | null | undefined) => {
  if (!s) return "—";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? String(s) : d.toLocaleString("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
export const num = (v: number | null | undefined, d = 2) => (v != null && Number.isFinite(v) ? v.toLocaleString("es-CL", { maximumFractionDigits: d }) : "—");
/** Acepta coma decimal. Vacío → null. */
export const leer = (s: string): number | null => { const t = s.trim().replace(",", "."); if (!t) return null; const v = Number(t); return Number.isFinite(v) ? v : null; };
/** "YYYY-MM-DDTHH:mm" en hora de Chile, para inputs datetime-local. */
export function ahoraLocal(): string {
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date());
  return p.replace(" ", "T");
}
/** datetime-local (hora de Chile) → ISO con desfase, para guardar sin ambigüedad. */
export function localAIso(v: string): string {
  if (!v) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toISOString();
}

export function Campo({ label, children, ayuda, className }: { label: string; children: React.ReactNode; ayuda?: string; className?: string }) {
  return (
    <label className={"block " + (className ?? "")}>
      <span className={labelCls}>{label}</span>
      <span className="mt-1 block">{children}</span>
      {ayuda ? <span className="mt-0.5 block text-[11px] text-muted-foreground">{ayuda}</span> : null}
    </label>
  );
}

export function Aviso({ tono = "info", children }: { tono?: "info" | "ok" | "warn" | "error"; children: React.ReactNode }) {
  const c = { info: "border-info/30 bg-info/5 text-foreground", ok: "border-success/30 bg-success/5 text-foreground", warn: "border-warning/40 bg-warning/5 text-foreground", error: "border-danger/30 bg-danger/5 text-danger" }[tono];
  return <div className={"rounded-md border px-3 py-2 text-sm " + c}>{children}</div>;
}

export function Enlaces({ enlaces }: { enlaces?: { href: string; label: string }[] }) {
  if (!enlaces?.length) return null;
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      {enlaces.map((e) => <Link key={e.href + e.label} href={e.href} className="text-xs text-accent underline-offset-2 hover:underline">{e.label}</Link>)}
    </span>
  );
}

/**
 * Botón que genera un PDF en el navegador y lo muestra SIEMPRE en vista previa
 * antes de descargarlo o guardar una copia en el registro (module_pdfs).
 */
export function BotonPdf({ generar, nombre, etiqueta = "Vista previa PDF", guardarEn, actor, className, disabled }: {
  generar: () => Promise<Blob>; nombre: string; etiqueta?: string; className?: string; disabled?: boolean;
  guardarEn?: { ownerType: string; ownerId: string; descripcion?: string } | null; actor?: string | null;
}) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [blob, setBlob] = React.useState<Blob | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [estado, setEstado] = React.useState<"" | "guardando" | "guardado" | string>("");
  React.useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  React.useEffect(() => {
    if (!url) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  const abrir = async () => {
    setBusy(true); setEstado("");
    try { const b = await generar(); setBlob(b); setUrl(URL.createObjectURL(b)); } catch (e) { setEstado(e instanceof Error ? e.message : "No se pudo generar el PDF."); } finally { setBusy(false); }
  };
  const cerrar = () => { if (url) URL.revokeObjectURL(url); setUrl(null); setBlob(null); };
  const guardar = async () => {
    if (!blob || !guardarEn) return;
    setEstado("guardando");
    try {
      await uploadPdfDocs({ module: MODULO_PDF, ownerType: guardarEn.ownerType, ownerId: guardarEn.ownerId, files: [new File([blob], nombre, { type: "application/pdf" })], description: guardarEn.descripcion, uploadedBy: actor ?? undefined });
      setEstado("guardado");
    } catch (e) { setEstado(e instanceof Error ? e.message : "No se pudo guardar."); }
  };
  return (
    <>
      <button type="button" onClick={abrir} disabled={busy || disabled} className={className ?? btnSec}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} {etiqueta}
      </button>
      {estado && !url ? <span className="text-xs text-danger">{estado}</span> : null}
      {url ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onClick={cerrar}>
          <div role="dialog" aria-label={nombre} className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-background shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <FileText size={16} className="shrink-0 text-accent" />
                <span className="truncate text-sm font-medium">{nombre}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {guardarEn ? (
                  <button type="button" onClick={guardar} disabled={estado === "guardando" || estado === "guardado"} className={btnSec + " !py-1 text-xs"}>
                    {estado === "guardando" ? <Loader2 size={13} className="animate-spin" /> : estado === "guardado" ? <Check size={13} /> : <Save size={13} />}
                    {estado === "guardado" ? "Copia guardada en el registro" : "Guardar copia en el registro"}
                  </button>
                ) : null}
                <a href={url} download={nombre} className={btnPrim + " !py-1 text-xs"}><Download size={13} /> Descargar</a>
                <button onClick={cerrar} className="rounded p-1.5 hover:bg-muted" title="Cerrar (Esc)"><X size={16} /></button>
              </div>
            </div>
            {estado && estado !== "guardando" && estado !== "guardado" ? <p className="bg-danger/5 px-4 py-1.5 text-xs text-danger">{estado}</p> : null}
            <div className="flex-1 bg-muted p-2"><iframe src={url} title={nombre} className="h-full w-full rounded bg-white" /></div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Barra de progreso fina con marcas de 50 % y 100 % del límite de diseño. */
export function BarraFraccion({ fraccion, titulo }: { fraccion: number; titulo?: string }) {
  const f = Math.max(0, fraccion);
  const ancho = Math.min(100, (f / 1.5) * 100);
  const c = f > 1 ? "bg-danger" : f > 0.5 ? "bg-warning" : "bg-success";
  return (
    <div className="relative h-2 w-full rounded-full bg-muted" title={titulo}>
      <div className={"h-2 rounded-full " + c} style={{ width: `${ancho}%` }} />
      <span className="absolute top-[-2px] h-3 w-px bg-foreground/30" style={{ left: `${(0.5 / 1.5) * 100}%` }} />
      <span className="absolute top-[-3px] h-3.5 w-0.5 bg-foreground/60" style={{ left: `${(1 / 1.5) * 100}%` }} />
    </div>
  );
}

export async function api<T = Record<string, unknown>>(url: string, init?: RequestInit): Promise<T & { ok: boolean; error?: string }> {
  try {
    const r = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    return await r.json();
  } catch { return { ok: false, error: "Sin conexión con el servidor." } as T & { ok: boolean; error?: string }; }
}
