"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import { ExternalLink, Pencil, Plus } from "lucide-react";
import {
  TIPOS_EQUIPO, NUCLIDOS_REF, FRECUENCIAS, ORDEN_FRECUENCIAS, pruebasDeTipo, tipoEquipo, referenciaA, fmt, isoDeDia,
  type EquipoQC, type TipoEquipo, type Frecuencia,
} from "@/lib/qc-tecdoc";
import { useDatosQC, Cargando, ErrorCarga, fechaCl } from "./comun";
import { Dialogo, inputCls } from "@/components/residuos/residuos-formularios";
import { PdfConVistaPrevia } from "./pdf-vista-previa";

/** Líneas base que usa cada tipo de equipo (desde los campos con `ref` y las pruebas con lineaBase). */
export function refsDeTipo(tipo: string): { key: string; label: string; unidad: string }[] {
  const out = new Map<string, { key: string; label: string; unidad: string }>();
  for (const p of pruebasDeTipo(tipo)) {
    for (const c of p.campos) if (c.tipo === "num" && c.ref && !out.has(c.ref)) out.set(c.ref, { key: c.ref, label: c.label.replace(/ \(corregida a hoy\)/, ""), unidad: c.unidad ?? "" });
  }
  return [...out.values()];
}

const ESTADO_EQ: Record<EquipoQC["estado"], string> = { en_servicio: "En servicio", fuera_servicio: "Fuera de servicio", baja: "Dado de baja" };

export function EquiposQC() {
  const sp = useSearchParams();
  const { datos, error, cargando, cargar } = useDatosQC("limite=1&baja=1");
  const [editar, setEditar] = React.useState<Partial<EquipoQC> | null>(null);
  const nuevo = sp.get("nuevo");
  React.useEffect(() => {
    if (nuevo && TIPOS_EQUIPO.some((t) => t.id === nuevo)) setEditar({ tipo: nuevo as TipoEquipo, estado: "en_servicio" });
  }, [nuevo]);

  if (!datos && cargando) return <Cargando />;
  if (error || !datos) return <ErrorCarga error={error ?? "Sin datos"} reintentar={cargar} />;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Equipos y líneas base</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Cada equipo guarda su fuente de referencia, sus valores de línea base (de la prueba de aceptación o referencia) y, si su
            fabricante especifica límites distintos, sus propias tolerancias y frecuencias.
          </p>
        </div>
        <button onClick={() => setEditar({ tipo: "gammacamara", estado: "en_servicio" })} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
          <Plus className="h-4 w-4" />Agregar equipo
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {datos.equipos.map((e) => <Tarjeta key={e.id} e={e} hoy={datos.hoy} onEditar={() => setEditar(e)} />)}
      </div>

      {editar ? <FormEquipo inicial={editar} onClose={() => setEditar(null)} onGuardado={() => { setEditar(null); cargar(); }} /> : null}
    </div>
  );
}

function Tarjeta({ e, hoy, onEditar }: { e: EquipoQC; hoy: string; onEditar: () => void }) {
  const t = tipoEquipo(e.tipo);
  const refs = refsDeTipo(e.tipo);
  const ajustes = Object.keys(e.tolerancias).length + Object.keys(e.frecuencias).length;
  return (
    <section className="rounded-lg border border-border bg-surface">
      <div className="flex items-start gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-primary">{t?.corto} · {t?.capitulo}</p>
          <p className="text-base font-semibold text-foreground">{e.nombre}</p>
          <p className="text-xs text-muted-foreground">{[e.marca, e.modelo, e.serie && `N° serie ${e.serie}`, e.ubicacion].filter(Boolean).join(" · ") || "Sin marca/modelo registrados"}</p>
        </div>
        <span className={clsx("rounded px-2 py-0.5 text-xs font-medium", e.estado === "en_servicio" ? "bg-success-subtle text-success" : "bg-muted text-muted-foreground")}>{ESTADO_EQ[e.estado]}</span>
        <button onClick={onEditar} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted"><Pencil className="h-3.5 w-3.5" />Editar</button>
      </div>
      <div className="grid gap-4 p-4 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Fuente de referencia</p>
          {e.fuente?.nuclido && e.fuente.actividad_mbq ? (
            <p className="mt-1">{e.fuente.nuclido} · {fmt(e.fuente.actividad_mbq, 2)} MBq al {fechaCl(e.fuente.fecha)}</p>
          ) : <p className="mt-1 text-muted-foreground">Sin registrar{t ? ` (habitual: ${t.fuenteRef})` : ""}.</p>}
          {ajustes ? <p className="mt-2 text-xs text-muted-foreground">{ajustes} ajuste(s) de tolerancia/frecuencia del fabricante.</p> : null}
          {e.activimetro_id ? (
            <Link href="/quality-control/activimetro" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Ficha y controles Anexo QA 08 del activímetro <ExternalLink className="h-3 w-3" /></Link>
          ) : null}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Líneas base</p>
          {refs.length ? (
            <dl className="mt-1 space-y-0.5">
              {refs.map((r) => {
                const v = referenciaA(e, r.key, hoy);
                const dia = e.referencias[`${r.key}_dia`];
                return (
                  <div key={r.key} className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">{r.label}</dt>
                    <dd className="tabular-nums">{v ? `${fmt(e.referencias[r.key], 2)} ${r.unidad}` : <span className="text-warning">pendiente</span>}{dia ? <span className="ml-1 text-[11px] text-muted-foreground">({fechaCl(isoDeDia(dia))})</span> : null}</dd>
                  </div>
                );
              })}
            </dl>
          ) : <p className="mt-1 text-muted-foreground">Este equipo no usa líneas base numéricas.</p>}
        </div>
      </div>
      <div className="border-t border-border p-4">
        <PdfConVistaPrevia module="qc-tecdoc" ownerType="equipo" ownerId={String(e.id)} titulo="Documentos del equipo (aceptación, manual, certificado de la fuente)"
          vacio="Sube el informe de aceptación, el manual de QC del fabricante o el certificado de la fuente: verás la vista previa antes de confirmar." alto="45vh" />
      </div>
    </section>
  );
}

function FormEquipo({ inicial, onClose, onGuardado }: { inicial: Partial<EquipoQC>; onClose: () => void; onGuardado: () => void }) {
  const [f, setF] = React.useState<Partial<EquipoQC>>({ referencias: {}, tolerancias: {}, frecuencias: {}, ...inicial });
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const tipo = (f.tipo ?? "gammacamara") as TipoEquipo;
  const t = tipoEquipo(tipo);
  const pruebas = pruebasDeTipo(tipo).filter((p) => !p.externo);
  const set = <K extends keyof EquipoQC>(k: K, v: EquipoQC[K] | undefined) => setF((o) => ({ ...o, [k]: v }));
  const numOrUndef = (s: string) => { const x = Number(s.replace(",", ".")); return s.trim() && Number.isFinite(x) ? x : undefined; };

  async function guardar() {
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/qc-tecdoc/equipos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, nombre: f.nombre ?? "" }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "No se pudo guardar");
      onGuardado();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Dialogo titulo={f.id ? `Editar ${f.nombre}` : "Agregar equipo"} subtitulo={t?.capitulo} onClose={onClose} ancho="max-w-3xl"
      pie={<>
        {err ? <span className="mr-auto text-sm text-danger">{err}</span> : null}
        <button onClick={onClose} className="rounded-md border border-border px-3.5 py-2 text-sm hover:bg-muted">Cancelar</button>
        <button onClick={guardar} disabled={busy} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Guardando…" : "Guardar"}</button>
      </>}>
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <L label="Tipo de equipo">
            <select value={tipo} disabled={!!f.activimetro_id} onChange={(e) => set("tipo", e.target.value as TipoEquipo)} className={inputCls}>
              {TIPOS_EQUIPO.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
          </L>
          <L label="Nombre en el servicio"><input value={f.nombre ?? ""} onChange={(e) => set("nombre", e.target.value)} placeholder="Ej.: Gammacámara sala 1" className={inputCls} /></L>
          <L label="Marca"><input value={f.marca ?? ""} onChange={(e) => set("marca", e.target.value)} className={inputCls} /></L>
          <L label="Modelo"><input value={f.modelo ?? ""} onChange={(e) => set("modelo", e.target.value)} className={inputCls} /></L>
          <L label="N° de serie"><input value={f.serie ?? ""} onChange={(e) => set("serie", e.target.value)} className={inputCls} /></L>
          <L label="Ubicación / sala"><input value={f.ubicacion ?? ""} onChange={(e) => set("ubicacion", e.target.value)} className={inputCls} /></L>
          <L label="Estado">
            <select value={f.estado ?? "en_servicio"} onChange={(e) => set("estado", e.target.value as EquipoQC["estado"])} className={inputCls}>
              {Object.entries(ESTADO_EQ).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </L>
        </div>
        {t ? <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{t.descripcion}</p> : null}

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Fuente de referencia (para corregir por decaimiento)</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <L label="Radionúclido">
              <select value={f.fuente?.nuclido ?? ""} onChange={(e) => set("fuente", { ...(f.fuente ?? {}), nuclido: e.target.value || undefined })} className={inputCls}>
                <option value="">—</option>{NUCLIDOS_REF.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
            </L>
            <L label="Actividad certificada (MBq)"><input inputMode="decimal" value={f.fuente?.actividad_mbq ?? ""} onChange={(e) => set("fuente", { ...(f.fuente ?? {}), actividad_mbq: numOrUndef(e.target.value) })} className={inputCls} /></L>
            <L label="Fecha del certificado"><input type="date" value={f.fuente?.fecha ?? ""} onChange={(e) => set("fuente", { ...(f.fuente ?? {}), fecha: e.target.value || undefined })} className={inputCls} /></L>
          </div>
        </fieldset>

        {refsDeTipo(tipo).length ? (
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Líneas base</legend>
            <p className="mb-2 text-xs text-muted-foreground">También se fijan desde el registro de un control con «Guardar como línea base».</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {refsDeTipo(tipo).map((r) => (
                <L key={r.key} label={`${r.label}${r.unidad ? ` (${r.unidad})` : ""}`}>
                  <input inputMode="decimal" value={f.referencias?.[r.key] ?? ""} onChange={(e) => {
                    const refs = { ...(f.referencias ?? {}) };
                    const v = numOrUndef(e.target.value);
                    if (v == null) delete refs[r.key]; else refs[r.key] = v;
                    set("referencias", refs);
                  }} className={inputCls} />
                </L>
              ))}
            </div>
          </fieldset>
        ) : null}

        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Tolerancias y frecuencias de este equipo</legend>
          <p className="mb-2 text-xs text-muted-foreground">Déjalo en blanco para usar el valor por defecto. Usa la especificación del fabricante cuando sea más estricta. Los límites con fuente TECDOC‑602 no deberían relajarse.</p>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-[620px] text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="px-3 py-2 font-medium">Prueba</th><th className="px-2 py-2 font-medium">Frecuencia</th><th className="px-2 py-2 font-medium">Límites</th></tr></thead>
              <tbody className="divide-y divide-border">
                {pruebas.map((p) => (
                  <tr key={p.codigo}>
                    <td className="px-3 py-2">{p.nombre}<span className="block text-[11px] text-muted-foreground">TECDOC {p.seccion}</span></td>
                    <td className="px-2 py-2">
                      <select value={f.frecuencias?.[p.codigo] ?? ""} onChange={(e) => {
                        const fr = { ...(f.frecuencias ?? {}) };
                        if (e.target.value) fr[p.codigo] = e.target.value as Frecuencia; else delete fr[p.codigo];
                        set("frecuencias", fr);
                      }} className={clsx(inputCls, "py-1")}>
                        <option value="">{FRECUENCIAS[p.frecuencia].label} (defecto)</option>
                        {ORDEN_FRECUENCIAS.filter((x) => x !== p.frecuencia).map((x) => <option key={x} value={x}>{FRECUENCIAS[x].label}</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-2">
                      {Object.keys(p.tolerancias).length ? (
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(p.tolerancias).map(([k, tl]) => (
                            <label key={k} className="flex items-center gap-1 text-xs" title={`${tl.label} · ${tl.fuente}`}>
                              <span className="max-w-28 truncate text-muted-foreground">{tl.label}</span>
                              <input inputMode="decimal" placeholder={String(tl.valor)} value={f.tolerancias?.[p.codigo]?.[k] ?? ""}
                                onChange={(e) => {
                                  const all = { ...(f.tolerancias ?? {}) };
                                  const one = { ...(all[p.codigo] ?? {}) };
                                  const v = numOrUndef(e.target.value);
                                  if (v == null) delete one[k]; else one[k] = v;
                                  if (Object.keys(one).length) all[p.codigo] = one; else delete all[p.codigo];
                                  set("tolerancias", all);
                                }} className="w-16 rounded border border-input bg-surface px-1.5 py-1 text-xs tabular-nums" />
                              <span className="text-muted-foreground">{tl.unidad}</span>
                            </label>
                          ))}
                        </div>
                      ) : <span className="text-xs text-muted-foreground">Sin límite numérico</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </fieldset>

        <L label="Notas"><textarea value={f.notas ?? ""} onChange={(e) => set("notas", e.target.value)} rows={2} className={inputCls} /></L>
      </div>
    </Dialogo>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
