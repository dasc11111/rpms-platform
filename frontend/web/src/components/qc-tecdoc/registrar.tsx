"use client";

/**
 * Registro guiado de un control: equipo → prueba → medición con evaluación en
 * vivo, esquema del montaje, procedimiento paso a paso y evidencia PDF con
 * vista previa antes de guardar.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import {
  ArrowLeft, Check, CheckCircle2, ChevronRight, ExternalLink, FileText, Info, Paperclip, Plus, Save, X, BookOpen,
} from "lucide-react";
import {
  pruebasDeTipo, prueba as buscarPrueba, evaluar, contexto, frecuenciaEfectiva, plazo, tipoEquipo, referenciaA, toleranciasEfectivas,
  FRECUENCIAS, ORDEN_FRECUENCIAS, ESTADOS, fmt, n,
  type EquipoQC, type Prueba, type Valores, type Campo, type Evaluacion,
} from "@/lib/qc-tecdoc";
import { useDatosQC, ChipEstado, ChipPlazo, fechaCl, Cargando, ErrorCarga } from "./comun";
import { DiagramaPrueba } from "./diagramas";
import { LocalPdfPreview, isPdfFile, uploadPdfDocs } from "@/components/ui/pdf-docs";
import { inputCls } from "@/components/residuos/residuos-formularios";

export function RegistrarQC() {
  const sp = useSearchParams();
  const router = useRouter();
  const { datos, error, cargando, cargar } = useDatosQC("limite=1");
  const eqId = Number(sp.get("equipo")) || null;
  const codigo = sp.get("prueba");

  const ir = (q: Record<string, string | number | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v != null) u.set(k, String(v));
    router.push(`/quality-control/registrar${u.toString() ? "?" + u : ""}`);
  };

  if (!datos && cargando) return <Cargando />;
  if (error || !datos) return <ErrorCarga error={error ?? "Sin datos"} reintentar={cargar} />;

  const enServicio = datos.equipos.filter((e) => e.estado === "en_servicio");
  const eq = datos.equipos.find((e) => e.id === eqId) ?? (enServicio.length === 1 && !eqId ? enServicio[0] : null);
  const p = eq && codigo ? buscarPrueba(codigo) : null;
  const paso = !eq ? 1 : !p ? 2 : 3;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 md:px-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Registrar control de calidad</h1>
        <ol className="mt-3 flex flex-wrap items-center gap-2 text-sm" aria-label="Pasos">
          {["Equipo", "Prueba", "Medición y resultado"].map((t, i) => {
            const k = i + 1;
            const hecho = paso > k;
            const clic = hecho ? () => (k === 1 ? ir({}) : ir({ equipo: eq!.id })) : undefined;
            return (
              <li key={t} className="flex items-center gap-2">
                <button type="button" disabled={!clic} onClick={clic}
                  className={clsx("flex items-center gap-2 rounded-full border px-3 py-1",
                    paso === k ? "border-primary bg-primary text-primary-foreground" : hecho ? "border-primary/40 bg-primary/5 text-primary hover:bg-primary/10" : "border-border text-muted-foreground")}>
                  <span className={clsx("flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold", paso === k ? "bg-white/20" : hecho ? "bg-primary text-primary-foreground" : "bg-muted")}>
                    {hecho ? <Check className="h-3 w-3" /> : k}
                  </span>
                  {t}{hecho && k === 1 ? `: ${eq!.nombre}` : hecho && k === 2 ? `: ${p!.nombre}` : ""}
                </button>
                {k < 3 ? <ChevronRight className="h-4 w-4 text-muted-foreground" /> : null}
              </li>
            );
          })}
        </ol>
      </div>

      {paso === 1 ? <ElegirEquipo equipos={enServicio} onElegir={(e) => ir({ equipo: e.id })} /> : null}
      {paso === 2 && eq ? <ElegirPrueba eq={eq} datos={datos} onElegir={(pr) => (pr.externo ? router.push(pr.externo.href) : ir({ equipo: eq.id, prueba: pr.codigo }))} /> : null}
      {paso === 3 && eq && p ? (
        <FormularioControl key={`${eq.id}-${p.codigo}`} eq={eq} p={p} hoy={datos.hoy}
          onOtro={() => ir({ equipo: eq.id })} onGuardado={cargar} />
      ) : null}
    </div>
  );
}

function ElegirEquipo({ equipos, onElegir }: { equipos: EquipoQC[]; onElegir: (e: EquipoQC) => void }) {
  if (!equipos.length) return (
    <div className="rounded-lg border border-dashed border-border bg-surface p-8 text-center">
      <p className="text-sm font-medium">No hay equipos en servicio.</p>
      <Link href="/quality-control/equipos" className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"><Plus className="h-4 w-4" />Agregar equipo</Link>
    </div>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {equipos.map((e) => {
        const t = tipoEquipo(e.tipo);
        return (
          <button key={e.id} onClick={() => onElegir(e)} className="group rounded-lg border border-border bg-surface p-4 text-left hover:border-primary hover:shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-primary">{t?.corto}</p>
            <p className="mt-1 text-base font-semibold text-foreground">{e.nombre}</p>
            <p className="text-xs text-muted-foreground">{[e.marca, e.modelo, e.serie && `N° ${e.serie}`, e.ubicacion].filter(Boolean).join(" · ") || t?.capitulo}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">Elegir <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></span>
          </button>
        );
      })}
    </div>
  );
}

function ElegirPrueba({ eq, datos, onElegir }: { eq: EquipoQC; datos: { hoy: string; ultimos: Record<number, { prueba: string; fecha: string; estado: import("@/lib/qc-tecdoc").Estado }[]> }; onElegir: (p: Prueba) => void }) {
  const ult = datos.ultimos[eq.id] ?? [];
  const lista = pruebasDeTipo(eq.tipo).map((p) => {
    const f = frecuenciaEfectiva(p, eq);
    const u = ult.find((x) => x.prueba === p.codigo) ?? null;
    return { p, f, u, pl: plazo(f, u?.fecha ?? null, datos.hoy) };
  });
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Las pruebas que tocan (pendientes de hoy o vencidas) aparecen resaltadas. Las marcadas «crítica» dejan el equipo no apto si no cumplen.</p>
      {ORDEN_FRECUENCIAS.map((fr) => {
        const items = lista.filter((x) => x.f === fr);
        if (!items.length) return null;
        return (
          <section key={fr}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{FRECUENCIAS[fr].label} <span className="font-normal normal-case">· {FRECUENCIAS[fr].nota}</span></h2>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {items.map(({ p, u, pl }) => {
                const toca = pl.estado !== "al_dia";
                return (
                  <button key={p.codigo} onClick={() => onElegir(p)}
                    className={clsx("flex items-start gap-3 rounded-lg border bg-surface p-3 text-left hover:border-primary",
                      toca ? "border-warning/50 ring-1 ring-warning/20" : "border-border")}>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">{p.nombre}
                        {p.bloqueante ? <span className="ml-1.5 rounded bg-danger/10 px-1 align-middle text-[10px] font-medium text-danger">crítica</span> : null}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">TECDOC {p.seccion} · último {fechaCl(u?.fecha)}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <ChipPlazo estado={pl.estado} />
                        {u ? <ChipEstado estado={u.estado} /> : null}
                        {p.externo ? <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><ExternalLink className="h-3 w-3" />módulo del activímetro</span> : null}
                      </div>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ───────────── Formulario ───────────── */

function valoresIniciales(p: Prueba, eq: EquipoQC, fecha: string): { v: Valores; notas: Record<string, string> } {
  const v: Valores = {};
  const notas: Record<string, string> = {};
  for (const c of p.campos) {
    if (c.tipo === "num" && c.ref) {
      const r = referenciaA(eq, c.ref, fecha);
      if (r) { v[c.key] = String(Number(r.valor.toFixed(4))); notas[c.key] = r.nota ?? "Valor de referencia del equipo."; }
    }
    if (c.tipo === "serie") v[c.key] = Array(c.n).fill("");
    if (c.tipo === "check") v[c.key] = {};
  }
  if (p.codigo === "act_reproducibilidad") {
    const a = contexto(p, eq, fecha).actividadFuente;
    if (a) { v.esperada = a.toFixed(3); notas.esperada = `Fuente ${eq.fuente?.nuclido} de ${fmt(eq.fuente?.actividad_mbq ?? null, 2)} MBq al ${fechaCl(eq.fuente?.fecha)}, decaída a la fecha del control.`; }
  }
  if (p.codigo.endsWith("_pico") || p.codigo === "gc_pha") v.energia = p.codigo === "gc_pha" ? "140.5" : p.codigo === "sc_pico" ? "364" : "662";
  return { v, notas };
}

function FormularioControl({ eq, p, hoy, onOtro, onGuardado }: { eq: EquipoQC; p: Prueba; hoy: string; onOtro: () => void; onGuardado: () => void }) {
  const [fecha, setFecha] = React.useState(hoy);
  const [hora, setHora] = React.useState(() => new Date().toTimeString().slice(0, 5));
  const [operador, setOperador] = React.useState("");
  const ini = React.useMemo(() => valoresIniciales(p, eq, hoy), [p, eq, hoy]);
  const [v, setV] = React.useState<Valores>(ini.v);
  const [obs, setObs] = React.useState("");
  const [accion, setAccion] = React.useState("");
  const [base, setBase] = React.useState(false);
  const [pdf, setPdf] = React.useState<File | null>(null);
  const [guardando, setGuardando] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [hecho, setHecho] = React.useState<{ estado: Evaluacion; id: number; pdfError?: string } | null>(null);

  const r = React.useMemo(() => evaluar(p, v, eq, fecha), [p, v, eq, fecha]);
  const tol = toleranciasEfectivas(p, eq);
  const lb = p.lineaBase ? p.lineaBase.valor(v, r) : null;
  const set = (k: string, x: unknown) => setV((o) => ({ ...o, [k]: x }));

  async function guardar() {
    setGuardando(true); setErr(null);
    try {
      const res = await fetch("/api/qc-tecdoc", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          equipo_id: eq.id, prueba: p.codigo, fecha, hora, operador, valores: v, observaciones: obs, accion,
          nuevas_referencias: base && p.lineaBase && lb != null ? { [p.lineaBase.ref]: lb } : undefined,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "No se pudo guardar");
      let pdfError: string | undefined;
      if (pdf) {
        try { await uploadPdfDocs({ module: "qc-tecdoc", ownerType: "registro", ownerId: String(j.registro.id), files: [pdf], description: `Evidencia ${p.nombre}` }); }
        catch (e) { pdfError = (e as Error).message; }
      }
      setHecho({ estado: j.registro.resultado, id: j.registro.id, pdfError });
      onGuardado();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  if (hecho) {
    const e = hecho.estado;
    return (
      <div className="mx-auto max-w-2xl rounded-lg border border-border bg-surface p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
        <p className="mt-2 text-lg font-semibold">Control guardado</p>
        <p className="text-sm text-muted-foreground">{p.nombre} · {eq.nombre} · {fechaCl(fecha)}</p>
        <div className="mt-3 flex justify-center"><ChipEstado estado={e.estado} className="text-sm" /></div>
        <ul className="mx-auto mt-3 max-w-md space-y-1 text-left text-sm">
          {e.chequeos.map((c, i) => <li key={i} className="flex gap-2"><span className={clsx("mt-1.5 h-2 w-2 shrink-0 rounded-full", ESTADOS[c.estado].punto)} /><span><span className="font-medium">{c.label}:</span> {c.detalle}</span></li>)}
        </ul>
        {hecho.pdfError ? <p className="mt-3 text-sm text-danger">El control se guardó, pero el PDF no se pudo subir: {hecho.pdfError}</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button onClick={onOtro} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Plus className="h-4 w-4" />Otro control de este equipo</button>
          <Link href={`/quality-control/historial?equipo=${eq.id}&prueba=${p.codigo}`} className="rounded-md border border-border px-4 py-2 text-sm hover:bg-muted">Ver tendencia</Link>
          <Link href="/quality-control" className="rounded-md border border-border px-4 py-2 text-sm hover:bg-muted">Volver al panel</Link>
        </div>
      </div>
    );
  }

  const falla = r.estado === "no_cumple" || r.estado === "advertencia";

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-4">
        <section className="rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-primary">{eq.nombre} · TECDOC {p.seccion} · {FRECUENCIAS[frecuenciaEfectiva(p, eq)].label}</p>
              <h2 className="mt-0.5 text-lg font-semibold text-foreground">{p.nombre}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{p.objetivo}</p>
            </div>
            <button onClick={onOtro} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted"><ArrowLeft className="h-3.5 w-3.5" />Otra prueba</button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Etiqueta label="Fecha"><input type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} className={inputCls} /></Etiqueta>
            <Etiqueta label="Hora"><input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={inputCls} /></Etiqueta>
            <Etiqueta label="Realizado por"><input value={operador} onChange={(e) => setOperador(e.target.value)} placeholder="Nombre (opcional)" className={inputCls} /></Etiqueta>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-surface p-4">
          <h3 className="mb-3 text-sm font-semibold">Mediciones</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {p.campos.map((c) => <CampoMedicion key={c.key} c={c} valor={v[c.key]} nota={ini.notas[c.key]} onChange={(x) => set(c.key, x)} />)}
          </div>
          {p.lineaBase ? (
            <label className={clsx("mt-4 flex items-start gap-2 rounded-md border p-3 text-sm", base ? "border-primary/40 bg-primary/5" : "border-border")}>
              <input type="checkbox" checked={base} disabled={lb == null} onChange={(e) => setBase(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" />
              <span>
                <span className="font-medium">Guardar como línea base del equipo</span>
                <span className="block text-xs text-muted-foreground">
                  {p.lineaBase.label}{lb != null ? `: ${fmt(lb, 3)}` : " (completa la medición)"}. Úsalo en la prueba de aceptación/referencia o tras una reparación o recalibración.
                </span>
              </span>
            </label>
          ) : null}
        </section>

        <section className="rounded-lg border border-border bg-surface p-4">
          <h3 className="mb-3 text-sm font-semibold">Observaciones y evidencia</h3>
          <div className="grid gap-3">
            <Etiqueta label="Observaciones"><textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} className={inputCls} placeholder="Condiciones, fuente usada, número de serie del fantoma…" /></Etiqueta>
            {falla ? (
              <Etiqueta label="Acción correctiva" ayuda="Obligatoria documentarla cuando el control no cumple o debe investigarse.">
                <textarea value={accion} onChange={(e) => setAccion(e.target.value)} rows={2} className={clsx(inputCls, "border-warning/60")} placeholder="Ej.: se reajustó la ventana, se repitió y cumplió; se avisó al servicio técnico…" />
              </Etiqueta>
            ) : null}
            <EvidenciaPdf archivo={pdf} onArchivo={setPdf} />
          </div>
        </section>

        {err ? <p className="rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">{err}</p> : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {falla && !accion.trim() ? <span className="text-xs text-warning">Describe la acción correctiva antes de guardar.</span> : null}
          <button onClick={guardar} disabled={guardando || r.estado === "incompleto" && !obs.trim() || (falla && !accion.trim())}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            <Save className="h-4 w-4" />{guardando ? "Guardando…" : "Guardar control"}
          </button>
        </div>
        {r.estado === "incompleto" ? <p className="text-right text-xs text-muted-foreground">Con datos incompletos solo se puede guardar si explicas el motivo en observaciones.</p> : null}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <ResultadoVivo r={r} />
        <Guia p={p} tol={tol} />
      </aside>
    </div>
  );
}

function Etiqueta({ label, ayuda, children }: { label: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-foreground">{label}</span>
      {children}
      {ayuda ? <span className="mt-1 block text-xs text-muted-foreground">{ayuda}</span> : null}
    </label>
  );
}

function CampoMedicion({ c, valor, nota, onChange }: { c: Campo; valor: unknown; nota?: string; onChange: (x: unknown) => void }) {
  const unidad = "unidad" in c && c.unidad ? <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{c.unidad}</span> : null;
  const ayuda = [c.ayuda, nota].filter(Boolean).join(" ");
  if (c.tipo === "num") return (
    <Etiqueta label={`${c.label}${c.opcional ? " (opcional)" : ""}`} ayuda={ayuda || undefined}>
      <div className="relative">
        <input inputMode="decimal" value={String(valor ?? "")} onChange={(e) => onChange(e.target.value)} className={clsx(inputCls, "pr-16")} />
        {unidad}
      </div>
    </Etiqueta>
  );
  if (c.tipo === "texto") return (
    <Etiqueta label={`${c.label}${c.opcional ? " (opcional)" : ""}`} ayuda={c.ayuda}>
      <input value={String(valor ?? "")} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    </Etiqueta>
  );
  if (c.tipo === "opcion") return (
    <fieldset className="text-sm">
      <legend className="mb-1 font-medium text-foreground">{c.label}</legend>
      <div className="flex gap-2">
        {c.opciones.map((o) => (
          <button type="button" key={o} onClick={() => onChange(o)} aria-pressed={valor === o}
            className={clsx("min-w-16 rounded-md border px-3 py-2 text-sm font-medium", valor === o ? (o === "si" ? "border-success bg-success-subtle text-success" : "border-danger bg-danger-subtle text-danger") : "border-border hover:bg-muted")}>
            {o === "si" ? "Sí" : o === "no" ? "No" : o}
          </button>
        ))}
      </div>
    </fieldset>
  );
  if (c.tipo === "serie") {
    const arr = Array.isArray(valor) ? (valor as string[]) : [];
    const valid = arr.map(n).filter((x) => x != null).length;
    return (
      <div className="text-sm sm:col-span-2">
        <p className="mb-1 font-medium text-foreground">{c.label}{c.unidad ? <span className="font-normal text-muted-foreground"> ({c.unidad})</span> : null} <span className="text-xs font-normal text-muted-foreground">· {valid} de {c.n}</span></p>
        <div className={clsx("grid gap-2", c.n > 4 ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-4")}>
          {Array.from({ length: c.n }).map((_, i) => (
            <input key={i} inputMode="decimal" aria-label={`${c.label} ${i + 1}`} placeholder={String(i + 1)} value={arr[i] ?? ""}
              onChange={(e) => { const a = [...arr]; while (a.length < c.n) a.push(""); a[i] = e.target.value; onChange(a); }}
              onPaste={(e) => {
                const t = e.clipboardData.getData("text");
                const parts = t.split(/[\s;\t]+/).filter(Boolean);
                if (parts.length > 1) { e.preventDefault(); const a = [...arr]; while (a.length < c.n) a.push(""); parts.slice(0, c.n - i).forEach((x, j) => (a[i + j] = x)); onChange(a); }
              }}
              className={inputCls} />
          ))}
        </div>
        {c.n > 4 ? <p className="mt-1 text-xs text-muted-foreground">Puedes pegar los {c.n} valores de una vez desde una planilla.</p> : null}
      </div>
    );
  }
  // check
  const marc = (valor as Record<string, string>) ?? {};
  return (
    <div className="text-sm sm:col-span-2">
      <div className="mb-1 flex items-center justify-between">
        <p className="font-medium text-foreground">{c.label}</p>
        <button type="button" onClick={() => onChange(Object.fromEntries(c.items.map((i) => [i, "si"])))} className="text-xs font-medium text-primary hover:underline">Marcar todo conforme</button>
      </div>
      <ul className="divide-y divide-border rounded-md border border-border">
        {c.items.map((it) => (
          <li key={it} className="flex items-center gap-3 px-3 py-2">
            <span className="flex-1">{it}</span>
            {(["si", "no"] as const).map((o) => (
              <button type="button" key={o} onClick={() => onChange({ ...marc, [it]: o })} aria-pressed={marc[it] === o}
                className={clsx("rounded px-2.5 py-1 text-xs font-medium", marc[it] === o ? (o === "si" ? "bg-success text-white" : "bg-danger text-white") : "border border-border hover:bg-muted")}>
                {o === "si" ? "Conforme" : "Observación"}
              </button>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EvidenciaPdf({ archivo, onArchivo }: { archivo: File | null; onArchivo: (f: File | null) => void }) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [err, setErr] = React.useState<string | null>(null);
  return (
    <div className="text-sm">
      <p className="mb-1 font-medium">Evidencia (PDF del informe de la consola, opcional)</p>
      {archivo ? (
        <div className="space-y-2 rounded-md border border-border p-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" /><span className="flex-1 truncate">{archivo.name}</span>
            <span className="text-xs text-muted-foreground">Vista previa: revisa que sea el documento correcto</span>
            <button onClick={() => onArchivo(null)} className="rounded p-1 hover:bg-muted" aria-label="Quitar"><X className="h-4 w-4" /></button>
          </div>
          <LocalPdfPreview file={archivo} height="40vh" />
        </div>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-border px-3 py-4 text-muted-foreground hover:border-primary hover:text-primary">
          <Paperclip className="h-4 w-4" />Adjuntar PDF (verás la vista previa antes de guardar)
        </button>
      )}
      <input ref={ref} type="file" accept="application/pdf,.pdf" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; if (!isPdfFile(f)) { setErr("Solo PDF."); return; } setErr(null); onArchivo(f); }} />
      {err ? <p className="mt-1 text-xs text-danger">{err}</p> : null}
    </div>
  );
}

function ResultadoVivo({ r }: { r: Evaluacion }) {
  const e = ESTADOS[r.estado];
  return (
    <section className={clsx("rounded-lg border p-4", r.estado === "cumple" ? "border-success/40 bg-success-subtle/40" : r.estado === "no_cumple" ? "border-danger/40 bg-danger-subtle/40" : r.estado === "advertencia" ? "border-warning/40 bg-warning-subtle/40" : "border-border bg-surface")} aria-live="polite">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resultado en vivo</p>
        <ChipEstado estado={r.estado} />
      </div>
      <p className="mt-1 text-lg font-semibold text-foreground">{e.label}</p>
      {r.derivados.length ? (
        <dl className="mt-2 grid grid-cols-2 gap-2">
          {r.derivados.map((d, i) => (
            <div key={i} className="rounded-md bg-surface/80 px-2.5 py-1.5">
              <dt className="text-[11px] text-muted-foreground">{d.label}</dt>
              <dd className="tabular-nums text-sm font-semibold">{fmt(d.valor, d.dec ?? 2)} <span className="text-xs font-normal text-muted-foreground">{d.unidad}</span></dd>
            </div>
          ))}
        </dl>
      ) : null}
      <ul className="mt-3 space-y-1.5 text-sm">
        {r.chequeos.map((c, i) => (
          <li key={i} className="flex gap-2"><span className={clsx("mt-1.5 h-2 w-2 shrink-0 rounded-full", ESTADOS[c.estado].punto)} /><span><span className="font-medium">{c.label}:</span> {c.detalle}</span></li>
        ))}
      </ul>
    </section>
  );
}

export function Guia({ p, tol, compacta }: { p: Prueba; tol: Record<string, number>; compacta?: boolean }) {
  return (
    <section className="rounded-lg border border-border bg-surface">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <BookOpen className="h-4 w-4 text-primary" /><h3 className="text-sm font-semibold">Cómo se hace</h3>
        <Link href={`/quality-control/programa?prueba=${p.codigo}`} className="ml-auto text-xs font-medium text-primary hover:underline">Procedimiento (POE)</Link>
      </div>
      <div className="space-y-3 p-4 text-sm">
        <DiagramaPrueba tipo={p.diagrama} className="w-full rounded-md border border-border" />
        {!compacta ? (
          <>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Material</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{p.materiales.map((m) => <li key={m}>{m}</li>)}</ul>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pasos</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5">{p.pasos.map((m) => <li key={m}>{m}</li>)}</ol>
            </div>
          </>
        ) : null}
        <div className="rounded-md bg-muted/50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Criterio de aceptación</p>
          <p className="mt-1">{p.criterio}</p>
          {Object.keys(p.tolerancias).length ? (
            <ul className="mt-2 space-y-1">
              {Object.entries(p.tolerancias).map(([k, t]) => (
                <li key={k} className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span>{t.label}: <span className="font-semibold tabular-nums">{fmt(tol[k] ?? t.valor, 2)} {t.unidad}</span></span>
                  <span className={clsx("rounded px-1.5 py-0.5 text-[10px] font-medium", t.fuente === "TECDOC‑602" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{t.fuente}</span>
                  {tol[k] != null && tol[k] !== t.valor ? <span className="text-[10px] text-muted-foreground">(ajustado en el equipo; por defecto {t.valor})</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {Object.values(p.tolerancias).some((t) => t.fuente !== "TECDOC‑602") ? (
            <p className="mt-2 flex gap-1.5 text-[11px] text-muted-foreground"><Info className="mt-px h-3 w-3 shrink-0" />Los límites «Fabricante» o «Criterio local» se ajustan en Equipos y líneas base con la especificación de tu equipo.</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
