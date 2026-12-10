"use client";

/**
 * Curva de decaimiento medida: el usuario registra cada día la actividad de su
 * generador o fuente (p. ej. Mo‑99). Junto a la curva teórica (T½ nominal) se
 * dibuja la curva ajustada a sus mediciones, que se recalcula con cada punto,
 * y se informa la desviación % medida vs esperada por punto y global.
 */
import * as React from "react";
import Link from "next/link";
import { clsx } from "clsx";
import {
  ResponsiveContainer, ComposedChart, Line, Area, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ReferenceDot, BarChart, Bar, Cell,
} from "recharts";
import { CheckCircle2, Download, Plus, Pencil, Trash2, Lock, Unlock, Save, Activity, TrendingDown, Target, Gauge, History, Info } from "lucide-react";
import {
  ISOTOPOS, UNIDADES_ACTIVIDAD, isotopo, tMediaHoras, analizarSerie, lunesDe, fmt, fmtPct, fmtTiempo, semanaIso,
  type UnidadActividad, type Analisis,
} from "@/lib/decaimiento";
import type { Serie } from "@/lib/decaimiento-db";
import { Dialogo, Campo, inputCls, BotonPrimario, BotonSecundario } from "@/components/residuos/residuos-formularios";
import { Seccion, Segmentado, EstadoChip, Leyenda, CajaTooltip, COLOR, ahoraLocal, isoALocal, localAIso, fechaHora, numOrNull } from "./comun";
import { useSeries, enviar } from "./datos";

const labelAct = (u: UnidadActividad) => UNIDADES_ACTIVIDAD.find((x) => x.id === u)?.label ?? u;

export function nombreSerie(s: Serie): string {
  const { semana, anio } = semanaIso(s.semana_inicio);
  return `${s.isotopo} · semana ${semana}/${anio}${s.generador ? ` · ${s.generador}` : ""}${s.lote ? ` (${s.lote})` : ""}`;
}

export function CurvaMedida() {
  const { series, error, cargar } = useSeries();
  const [sel, setSel] = React.useState<number | null>(null);
  const [editar, setEditar] = React.useState<Serie | "nueva" | null>(null);
  const [aviso, setAviso] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!series) return;
    const q = typeof window !== "undefined" ? Number(new URLSearchParams(window.location.search).get("serie")) : 0;
    setSel((actual) => (actual && series.some((s) => s.id === actual) ? actual : series.find((s) => s.id === q)?.id ?? series[0]?.id ?? null));
  }, [series]);

  const serie = series?.find((s) => s.id === sel) ?? null;
  const analisis = React.useMemo(() => (serie ? analizarSerie(serie, serie.mediciones) : null), [serie]);

  const accion = async (p: Promise<{ ok: boolean; error?: string; id?: number }>, tras?: (id?: number) => void) => {
    const r = await p;
    if (!r.ok) { setAviso(r.error ?? "No se pudo guardar."); return false; }
    setAviso(null);
    await cargar();
    tras?.(r.id);
    return true;
  };

  if (!series) return <p className="py-16 text-center text-sm text-muted-foreground">Cargando curvas…</p>;

  return (
    <div className="space-y-5">
      {error ? <p role="alert" className="rounded-md border border-danger/30 bg-danger-subtle px-4 py-2 text-sm text-danger">{error}</p> : null}
      {aviso ? <p role="alert" className="rounded-md border border-danger/30 bg-danger-subtle px-4 py-2 text-sm text-danger">{aviso}</p> : null}

      {/* Barra de selección */}
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-[260px] flex-1 text-sm sm:max-w-md">
          <span className="mb-1 block font-medium">Semana registrada</span>
          <select className={inputCls} value={sel ?? ""} onChange={(e) => setSel(Number(e.target.value) || null)} disabled={!series.length}>
            {!series.length ? <option value="">Aún no hay semanas registradas</option> : null}
            {series.map((s) => <option key={s.id} value={s.id}>{nombreSerie(s)} — {s.mediciones.length} med.{s.estado === "cerrada" ? " · cerrada" : ""}</option>)}
          </select>
        </label>
        <BotonPrimario type="button" onClick={() => setEditar("nueva")}><Plus className="h-4 w-4" /> Nueva semana</BotonPrimario>
        <Link href="/nuclear-medicine/decaimiento/historico" className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3.5 py-2 text-sm font-medium hover:bg-muted">
          <History className="h-4 w-4" /> Comparar semanas
        </Link>
      </div>

      {!serie ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-14 text-center">
          <Activity className="mx-auto h-8 w-8 text-accent" />
          <p className="mt-3 font-semibold">Registre su primera semana</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Cree una semana con la actividad de referencia del certificado (p. ej. del generador de Mo‑99) y anote cada día la actividad que mide en el activímetro.
            La curva se ajusta con cada medición.
          </p>
          <BotonPrimario type="button" className="mt-4" onClick={() => setEditar("nueva")}><Plus className="h-4 w-4" /> Nueva semana</BotonPrimario>
        </div>
      ) : (
        <>
          <CabeceraSerie serie={serie}
            onEditar={() => setEditar(serie)}
            onEstado={() => accion(enviar("POST", { id: serie.id, serie: { ...serie, estado: serie.estado === "cerrada" ? "abierta" : "cerrada" } }))}
            onEliminar={() => { if (window.confirm(`¿Eliminar la ${nombreSerie(serie)} y sus ${serie.mediciones.length} mediciones?`)) void accion(enviar("DELETE", undefined, `serie=${serie.id}`), () => setSel(null)); }} />
          {analisis ? <CurvasLadoALado serie={serie} a={analisis} /> : null}
          {serie.estado === "abierta" ? (
            <NuevaMedicion serie={serie} onGuardar={(m) => accion(enviar("POST", { serie_id: serie.id, medicion: m }))} />
          ) : (
            <p className="flex items-center gap-2 rounded-md border border-border bg-muted/60 px-4 py-2.5 text-sm text-muted-foreground">
              <Lock className="h-4 w-4" /> Semana cerrada. Reábrala para agregar o quitar mediciones.
            </p>
          )}

          {analisis ? <Indicadores serie={serie} a={analisis} /> : null}
          {analisis ? <GraficoDesviacion serie={serie} a={analisis} /> : null}
          {analisis ? <TablaMediciones serie={serie} a={analisis}
            onEliminar={(id) => { if (window.confirm("¿Quitar esta medición?")) void accion(enviar("DELETE", undefined, `medicion=${id}`)); }} /> : null}
        </>
      )}

      {editar ? (
        <DialogoSerie serie={editar === "nueva" ? null : editar} onClose={() => setEditar(null)}
          onGuardar={async (datos) => {
            const id = editar === "nueva" ? null : editar.id;
            const ok = await accion(enviar("POST", { id, serie: datos }), (nuevo) => { if (nuevo) setSel(nuevo); });
            if (ok) setEditar(null);
          }} />
      ) : null}
    </div>
  );
}

/** Planilla Excel de la semana: datos de referencia, cada medición con su desviación y el resumen del ajuste. */
async function descargarRegistro(serie: Serie) {
  const XLSX = await import("xlsx");
  const a = analizarSerie(serie, serie.mediciones);
  const u = labelAct(serie.unidad);
  const { semana, anio } = semanaIso(serie.semana_inicio);
  const cabecera = [
    ["Registro de curva de decaimiento medida — Medicina Nuclear"],
    [],
    ["Radioisótopo", `${isotopo(serie.isotopo)?.nombre ?? serie.isotopo} (${serie.isotopo})`],
    ["Semana", `${semana}/${anio} (desde ${serie.semana_inicio.split("-").reverse().join("-")})`],
    ["Generador / fuente", serie.generador ?? ""], ["Lote / N° de serie", serie.lote ?? ""], ["Activímetro", serie.equipo ?? ""],
    [`Actividad de referencia (${u})`, serie.a0], ["Fecha y hora de referencia", fechaHora(serie.fecha_ref)],
    ["T½ nominal (h)", serie.t_media_h], ["Tolerancia (± %)", serie.tolerancia], ["Estado de la semana", serie.estado],
    [],
    ["Fecha y hora", "t desde referencia (h)", `Medida (${u})`, `Esperada (${u})`, `Ajustada (${u})`, "Desviación (%)", "Estado", "Nota"],
    ...a.puntos.map((p) => [fechaHora(p.fecha_hora), +p.tH.toFixed(3), p.actividad, +p.esperada.toPrecision(6), p.ajustada == null ? "" : +p.ajustada.toPrecision(6), +p.desviacion.toFixed(3),
      p.estado === "ok" ? "Dentro de tolerancia" : p.estado === "alerta" ? "Revisar" : "Fuera de tolerancia", p.nota ?? ""]),
    [],
    ["T½ efectiva (h)", a.ajuste && Number.isFinite(a.ajuste.tMediaH) ? +a.ajuste.tMediaH.toFixed(3) : "—"],
    ["Diferencia T½ vs nominal (%)", a.difTMedia == null ? "—" : +a.difTMedia.toFixed(3)],
    ["R² del ajuste", a.ajuste?.r2 == null ? "—" : +a.ajuste.r2.toFixed(5)],
    ["Desviación media (%)", a.desvMedia == null ? "—" : +a.desvMedia.toFixed(3)],
    ["Desviación máxima (%)", a.desvMaxAbs == null ? "—" : +a.desvMaxAbs.toFixed(3)],
    ["Generado", fechaHora(new Date().toISOString())],
  ];
  const hoja = XLSX.utils.aoa_to_sheet(cabecera);
  hoja["!cols"] = [{ wch: 30 }, { wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 22 }, { wch: 30 }];
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Registro");
  XLSX.writeFile(libro, `registro-decaimiento-${serie.isotopo}-S${semana}-${anio}.xlsx`);
}

function CabeceraSerie({ serie, onEditar, onEstado, onEliminar }: { serie: Serie; onEditar: () => void; onEstado: () => void; onEliminar: () => void }) {
  const iso = isotopo(serie.isotopo);
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-surface px-5 py-4">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {iso?.nombre ?? serie.isotopo}
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-medium text-muted-foreground">{serie.isotopo}</span>
          <span className={clsx("rounded-full px-2 py-0.5 text-xs font-semibold", serie.estado === "cerrada" ? "bg-muted text-muted-foreground" : "bg-accent-subtle text-accent")}>
            {serie.estado === "cerrada" ? "Cerrada" : "En curso"}
          </span>
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Referencia: <b className="font-medium text-foreground tabular-nums">{fmt(serie.a0)} {labelAct(serie.unidad)}</b> el {fechaHora(serie.fecha_ref)}
          {serie.generador ? <> · Generador {serie.generador}</> : null}{serie.lote ? <> · Lote {serie.lote}</> : null}
          {serie.equipo ? <> · Activímetro {serie.equipo}</> : null} · Tolerancia ±{fmt(serie.tolerancia)} %
        </p>
        {serie.notas ? <p className="mt-1 text-xs text-muted-foreground">{serie.notas}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <BotonSecundario type="button" onClick={() => void descargarRegistro(serie)} disabled={!serie.mediciones.length}><Download className="h-4 w-4" /> Descargar registro</BotonSecundario>
        <BotonSecundario type="button" onClick={onEditar}><Pencil className="h-4 w-4" /> Editar</BotonSecundario>
        <BotonSecundario type="button" onClick={onEstado}>{serie.estado === "cerrada" ? <><Unlock className="h-4 w-4" /> Reabrir</> : <><Lock className="h-4 w-4" /> Cerrar semana</>}</BotonSecundario>
        <BotonSecundario type="button" onClick={onEliminar} aria-label="Eliminar semana" className="text-danger"><Trash2 className="h-4 w-4" /></BotonSecundario>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, titulo, valor, detalle, tono }: { icon: React.ElementType; titulo: string; valor: string; detalle?: React.ReactNode; tono?: "ok" | "alerta" | "fuera" }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{titulo}</span>
        <Icon className={clsx("h-5 w-5", tono === "fuera" ? "text-danger" : tono === "alerta" ? "text-warning" : "text-accent")} aria-hidden />
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight">{valor}</p>
      {detalle ? <div className="mt-1 text-xs text-muted-foreground">{detalle}</div> : null}
    </div>
  );
}

function Indicadores({ serie, a }: { serie: Serie; a: Analisis }) {
  const tEf = a.ajuste && Number.isFinite(a.ajuste.tMediaH) && a.ajuste.tMediaH > 0 ? a.ajuste.tMediaH : null;
  const tolTm = serie.tolerancia;
  const estTm = a.difTMedia == null ? undefined : Math.abs(a.difTMedia) <= tolTm ? "ok" : Math.abs(a.difTMedia) <= 2 * tolTm ? "alerta" : "fuera";
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi icon={TrendingDown} titulo="T½ efectiva (ajuste)" valor={tEf ? fmtTiempo(tEf, "h") : "—"} tono={estTm}
        detalle={tEf ? <>Nominal {fmtTiempo(serie.t_media_h, "h")} · diferencia <b className="text-foreground">{fmtPct(a.difTMedia)}</b></> : "Se necesita al menos 2 mediciones para ajustar la curva."} />
      <Kpi icon={Target} titulo="Desviación media" valor={fmtPct(a.desvMedia)} tono={a.desvMedia == null ? undefined : a.estado === "sin-datos" ? undefined : Math.abs(a.desvMedia) <= serie.tolerancia ? "ok" : "alerta"}
        detalle={<>Medida vs esperada · RMS {a.rms == null ? "—" : `${fmt(a.rms, 3)} %`}</>} />
      <Kpi icon={Gauge} titulo="Desviación máxima" valor={a.desvMaxAbs == null ? "—" : `${fmt(a.desvMaxAbs, 3)} %`} tono={a.estado === "sin-datos" ? undefined : a.estado}
        detalle={<EstadoChip estado={a.estado} />} />
      <Kpi icon={Activity} titulo="Mediciones" valor={`${a.puntos.length}`}
        detalle={a.ajuste?.r2 != null ? <>Ajuste exponencial R² = <b className="text-foreground">{fmt(a.ajuste.r2, 5)}</b></> : "Objetivo: 1 por día durante la semana"} />
    </div>
  );
}

function NuevaMedicion({ serie, onGuardar }: { serie: Serie; onGuardar: (m: { fecha_hora: string; actividad: number; nota: string | null }) => Promise<boolean> }) {
  const [fecha, setFecha] = React.useState(ahoraLocal());
  const [act, setAct] = React.useState("");
  const [nota, setNota] = React.useState("");
  const [guardando, setGuardando] = React.useState(false);
  const [guardado, setGuardado] = React.useState<string | null>(null);
  const fIso = localAIso(fecha);
  const v = numOrNull(act);
  const esperada = fIso ? serie.a0 * Math.exp((-Math.LN2 / serie.t_media_h) * ((Date.parse(fIso) - Date.parse(serie.fecha_ref)) / 3_600_000)) : null;
  const dev = v && esperada ? ((v - esperada) / esperada) * 100 : null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fIso || !v || v <= 0) return;
    setGuardando(true);
    const ok = await onGuardar({ fecha_hora: fIso, actividad: v, nota: nota.trim() || null });
    setGuardando(false);
    if (ok) {
      setGuardado(`Registro guardado: ${fmt(v)} ${labelAct(serie.unidad)} el ${fechaHora(fIso)}${dev != null ? ` (desviación ${fmtPct(dev)})` : ""}.`);
      setAct(""); setNota(""); setFecha(ahoraLocal());
    }
  };
  return (
    <form onSubmit={submit} onChange={() => setGuardado(null)} className="rounded-lg border border-accent/40 bg-accent-subtle/40 px-5 py-4">
      <p className="mb-3 text-sm font-semibold">Registrar medición del día</p>
      <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]">
        <Campo label="Fecha y hora de medición">
          <input type="datetime-local" required className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </Campo>
        <Campo label={`Actividad medida (${labelAct(serie.unidad)})`}>
          <input required inputMode="decimal" className={inputCls} value={act} onChange={(e) => setAct(e.target.value)} placeholder="0" />
        </Campo>
        <Campo label="Nota (opcional)">
          <input className={inputCls} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. después de elución" maxLength={500} />
        </Campo>
        <BotonPrimario type="submit" disabled={guardando || !v || !fIso}><Save className="h-4 w-4" /> {guardando ? "Guardando…" : "Guardar registro"}</BotonPrimario>
      </div>
      {guardado ? (
        <p role="status" className="mt-3 flex items-center gap-2 rounded-md border border-success/30 bg-success-subtle px-3 py-2 text-sm font-medium text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {guardado} Queda en la base de datos de RPMS.
        </p>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
        Esperada a esa hora: <b className="tabular-nums text-foreground">{esperada ? `${fmt(esperada)} ${labelAct(serie.unidad)}` : "—"}</b>
        {dev != null ? <> · desviación <b className={clsx("tabular-nums", Math.abs(dev) <= serie.tolerancia ? "text-success" : Math.abs(dev) <= 2 * serie.tolerancia ? "text-warning" : "text-danger")}>{fmtPct(dev)}</b></> : null}
      </p>
    </form>
  );
}

/** Dominio y marcas compartidos por los dos gráficos, para que se comparen a simple vista. */
function useEscalaComun(serie: Serie, a: Analisis, escala: "lineal" | "log") {
  return React.useMemo(() => {
    const tol = serie.tolerancia / 100;
    const lT = Math.LN2 / serie.t_media_h;
    const ultimo = a.puntos.length ? a.puntos[a.puntos.length - 1]!.tH : 0;
    const finD = Math.max(7, Math.ceil((ultimo / 24) * 1.08));
    const curva = Array.from({ length: 85 }, (_, i) => {
      const d = (finD * i) / 84, h = d * 24;
      const teo = serie.a0 * Math.exp(-lT * h);
      const aj = a.ajuste ? a.ajuste.a0 * Math.exp(-a.ajuste.lambdaH * h) : null;
      return {
        d, teo,
        banda: [teo * (1 - tol), teo * (1 + tol)] as [number, number],
        // Ajuste: continuo dentro del rango medido y proyectado (discontinuo) fuera de él.
        aj: aj != null && h <= ultimo + 1e-9 ? aj : null,
        proy: aj != null && h >= ultimo - (finD * 24) / 84 ? aj : null,
      };
    });
    const puntos = a.puntos.map((p) => ({ d: p.tH / 24, med: p.actividad, p }));
    const valores = [...curva.flatMap((c) => [c.banda[0], c.banda[1], c.aj ?? c.teo, c.proy ?? c.teo]), ...puntos.map((p) => p.med)].filter((v) => v > 0);
    const lo = Math.min(...valores) * 0.9, hi = Math.max(...valores) * 1.08;
    let ticksY: number[] | undefined;
    if (escala === "log") {
      ticksY = [];
      for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
        for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= lo && v <= hi) ticksY.push(v); }
      }
      if (ticksY.length < 2) ticksY = undefined;
    }
    const pasoY = 10 ** Math.floor(Math.log10(hi)) / 2;
    const dominioY: [number, number] = escala === "log" ? [lo, hi] : [0, Math.ceil(hi / pasoY) * pasoY];
    if (escala === "lineal") ticksY = Array.from({ length: Math.round(dominioY[1] / pasoY) + 1 }, (_, i) => i * pasoY);
    // Múltiplos de T½ dentro del rango (1 T½, 2 T½, …).
    const vidas = Array.from({ length: 12 }, (_, k) => (k + 1) * serie.t_media_h / 24).filter((d) => d <= finD);
    return { curva, puntos, finD, dominioY, ticksY, vidas, ultimo };
  }, [serie, a, escala]);
}

/** Se llama como función (no como componente): recharts solo reconoce sus hijos directos. */
function ejesComunes({ finD, dominioY, ticksY, escala }: { finD: number; dominioY: [number, number]; ticksY?: number[]; escala: "lineal" | "log" }) {
  return [
    <CartesianGrid key="grilla" stroke={COLOR.grilla} vertical={false} />,
    <XAxis key="x" dataKey="d" type="number" domain={[0, finD]} ticks={Array.from({ length: finD + 1 }, (_, i) => i)} tick={{ fontSize: 11, fill: COLOR.eje }}
      axisLine={{ stroke: COLOR.grilla }} tickLine={false} label={{ value: "Días desde la referencia", position: "insideBottom", offset: -10, fontSize: 11, fill: COLOR.eje }} />,
    <YAxis key="y" scale={escala === "log" ? "log" : "auto"} domain={dominioY} allowDataOverflow ticks={ticksY}
      tick={{ fontSize: 11, fill: COLOR.eje }} tickFormatter={(v) => fmt(v, 3)} width={60} axisLine={false} tickLine={false} />,
  ];
}

/** Curva física del isótopo (T½ nominal) junto a la curva medida, con los mismos ejes. */
function CurvasLadoALado({ serie, a }: { serie: Serie; a: Analisis }) {
  const [escala, setEscala] = React.useState<"lineal" | "log">("lineal");
  const u = labelAct(serie.unidad);
  const e = useEscalaComun(serie, a, escala);
  const ahoraD = (Date.now() - Date.parse(serie.fecha_ref)) / 86_400_000;
  const ahoraVisible = serie.estado === "abierta" && ahoraD >= 0 && ahoraD <= e.finD;
  const aAhora = serie.a0 * Math.exp((-Math.LN2 / serie.t_media_h) * ahoraD * 24);
  const iso = isotopo(serie.isotopo);
  const margen = { top: 22, right: 20, left: 4, bottom: 18 };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Ambos gráficos usan los mismos ejes: actividad ({u}) por día desde la referencia.</p>
        <Segmentado tamano="sm" etiqueta="Escala del eje Y" valor={escala} onChange={setEscala} opciones={[{ id: "lineal", label: "Lineal" }, { id: "log", label: "Logarítmica" }]} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {/* ── Curva física ── */}
        <Seccion titulo={`Curva física del ${iso?.nombre ?? serie.isotopo}`}
          descripcion={<>A = A₀·e<sup>−λt</sup> con T½ nominal {fmtTiempo(serie.t_media_h, "h")} · A₀ = {fmt(serie.a0)} {u} el {fechaHora(serie.fecha_ref)}</>}>
          <Leyenda items={[
            { color: COLOR.teorica, label: "Decaimiento físico", tipo: "linea" },
            { color: COLOR.teorica, label: `Tolerancia ±${fmt(serie.tolerancia)} %`, tipo: "banda" },
          ]} />
          <div className="mt-3 h-80">
            <ResponsiveContainer>
              <ComposedChart data={e.curva} margin={margen}>
                {ejesComunes({ finD: e.finD, dominioY: e.dominioY, ticksY: e.ticksY, escala })}
                {e.vidas.map((d, k) => (
                  <ReferenceLine key={d} x={d} stroke={COLOR.eje} strokeOpacity={0.5} strokeDasharray="2 4"
                    label={{ value: k === 0 ? "1 T½" : `${k + 1} T½`, position: "top", fontSize: 10, fill: COLOR.eje }} />
                ))}
                <Tooltip cursor={{ stroke: COLOR.eje, strokeWidth: 1 }} content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pl = payload[0]!.payload as { d: number; teo: number };
                  return <CajaTooltip titulo={`Día ${fmt(pl.d, 3)} (${fmtTiempo(pl.d * 24, "h")})`} filas={[
                    { color: COLOR.teorica, label: "Actividad física", valor: `${fmt(pl.teo)} ${u}` },
                    { label: "Fracción restante", valor: `${fmt((100 * pl.teo) / serie.a0, 4)} %` },
                  ]} />;
                }} />
                <Area dataKey="banda" stroke="none" fill={COLOR.teorica} fillOpacity={0.1} isAnimationActive={false} activeDot={false} />
                <Line dataKey="teo" stroke={COLOR.teorica} strokeWidth={2} dot={false} isAnimationActive={false} activeDot={{ r: 4, fill: COLOR.teorica, stroke: "#fff", strokeWidth: 2 }} />
                {ahoraVisible ? (
                  <ReferenceDot x={ahoraD} y={aAhora} r={5} fill={COLOR.teorica} stroke="#fff" strokeWidth={2}
                    label={{ value: `Ahora: ${fmt(aAhora)} ${u}`, position: "right", fontSize: 11, fill: "hsl(var(--foreground))" }} />
                ) : null}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Seccion>

        {/* ── Curva medida ── */}
        <Seccion titulo="Curva medida (sus mediciones)"
          descripcion={a.ajuste
            ? <>Ajuste exponencial de {a.puntos.length} mediciones · T½ efectiva {fmtTiempo(a.ajuste.tMediaH, "h")} ({fmtPct(a.difTMedia)} vs física){a.ajuste.r2 != null ? <> · R² {fmt(a.ajuste.r2, 4)}</> : null}</>
            : a.puntos.length === 1 ? "1 medición: la curva se ajusta desde la segunda." : "Aún sin mediciones: la curva aparece al registrar la primera."}>
          <Leyenda items={[
            { color: COLOR.medida, label: "Medición", tipo: "punto" },
            { color: COLOR.medida, label: "Curva ajustada", tipo: "linea" },
            { color: COLOR.medida, label: "Proyección", tipo: "discontinua" },
            { color: COLOR.teorica, label: "Física (referencia)", tipo: "discontinua" },
          ]} />
          <div className="mt-3 h-80">
            <ResponsiveContainer>
              <ComposedChart data={e.curva} margin={margen}>
                {ejesComunes({ finD: e.finD, dominioY: e.dominioY, ticksY: e.ticksY, escala })}
                <Tooltip cursor={{ stroke: COLOR.eje, strokeWidth: 1 }} content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pl = payload[0]!.payload as { d: number; teo: number; aj: number | null; proy: number | null; p?: (typeof a.puntos)[number] };
                  if (pl.p) {
                    return <CajaTooltip titulo={`Medición · ${fechaHora(pl.p.fecha_hora)}`} filas={[
                      { color: COLOR.medida, label: "Medida", valor: `${fmt(pl.p.actividad)} ${u}` },
                      { color: COLOR.teorica, label: "Física esperada", valor: `${fmt(pl.p.esperada)} ${u}` },
                      { label: "Desviación", valor: fmtPct(pl.p.desviacion) },
                    ]} />;
                  }
                  const aj = pl.aj ?? pl.proy;
                  return <CajaTooltip titulo={`Día ${fmt(pl.d, 3)} (${fmtTiempo(pl.d * 24, "h")})`} filas={[
                    ...(aj != null ? [{ color: COLOR.medida, label: pl.aj != null ? "Curva ajustada" : "Proyección", valor: `${fmt(aj)} ${u}` }] : []),
                    { color: COLOR.teorica, label: "Física", valor: `${fmt(pl.teo)} ${u}` },
                    ...(aj != null ? [{ label: "Diferencia", valor: fmtPct(((aj - pl.teo) / pl.teo) * 100) }] : []),
                  ]} />;
                }} />
                <Line dataKey="teo" stroke={COLOR.teorica} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="5 4" dot={false} isAnimationActive={false} activeDot={false} />
                {a.ajuste ? <Line dataKey="proy" stroke={COLOR.medida} strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} activeDot={false} connectNulls={false} /> : null}
                {a.ajuste ? <Line dataKey="aj" stroke={COLOR.medida} strokeWidth={2.5} dot={false} isAnimationActive={false} activeDot={false} connectNulls={false} /> : null}
                <Scatter data={e.puntos} dataKey="med" fill={COLOR.medida} isAnimationActive={false} shape={(props: { cx?: number; cy?: number }) => (
                  <circle cx={props.cx} cy={props.cy} r={5.5} fill={COLOR.medida} stroke="#fff" strokeWidth={2} />
                )} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Seccion>
      </div>
    </div>
  );
}

/** Desviación % por medición, con las bandas de tolerancia. */
function GraficoDesviacion({ serie, a }: { serie: Serie; a: Analisis }) {
  const datos = a.puntos.map((p, i) => ({ i, etiqueta: new Date(p.fecha_hora).toLocaleDateString("es-CL", { weekday: "short", day: "2-digit" }), dev: p.desviacion, p }));
  const tol = serie.tolerancia;
  const max = Math.ceil((Math.max(tol * 2, ...datos.map((d) => Math.abs(d.dev))) * 1.1) / tol) * tol;
  const ticks = Array.from({ length: Math.round((2 * max) / tol) + 1 }, (_, i) => -max + i * tol);
  const color = (e: string) => (e === "ok" ? "hsl(var(--success))" : e === "alerta" ? "hsl(var(--warning))" : "hsl(var(--danger))");
  return (
    <Seccion titulo="Desviación medida vs esperada" descripcion={`% por medición. Banda verde: ±${fmt(serie.tolerancia)} %; revisar hasta ±${fmt(serie.tolerancia * 2)} %.`}>
      {!datos.length ? (
        <p className="flex h-40 items-center justify-center text-sm text-muted-foreground">Sin mediciones todavía.</p>
      ) : (
        <div className="h-64">
          <ResponsiveContainer>
            <BarChart data={datos} margin={{ top: 10, right: 8, left: 0, bottom: 4 }} barCategoryGap="30%">
              <CartesianGrid stroke={COLOR.grilla} vertical={false} />
              <XAxis dataKey="etiqueta" tick={{ fontSize: 11, fill: COLOR.eje }} axisLine={{ stroke: COLOR.grilla }} tickLine={false} />
              <YAxis domain={[-max, max]} ticks={ticks.length <= 13 ? ticks : undefined} tickFormatter={(v) => `${fmt(v, 2)} %`} tick={{ fontSize: 11, fill: COLOR.eje }} width={56} axisLine={false} tickLine={false} />
              <ReferenceLine y={0} stroke={COLOR.eje} />
              <ReferenceLine y={serie.tolerancia} stroke="hsl(var(--success))" strokeDasharray="4 3" />
              <ReferenceLine y={-serie.tolerancia} stroke="hsl(var(--success))" strokeDasharray="4 3" />
              <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = (payload[0]!.payload as (typeof datos)[number]).p;
                return <CajaTooltip titulo={fechaHora(p.fecha_hora)} filas={[
                  { label: "Medida", valor: `${fmt(p.actividad)} ${labelAct(serie.unidad)}` },
                  { label: "Esperada", valor: `${fmt(p.esperada)} ${labelAct(serie.unidad)}` },
                  { label: "Desviación", valor: fmtPct(p.desviacion) },
                ]} />;
              }} />
              <Bar dataKey="dev" radius={[4, 4, 4, 4]} maxBarSize={28} isAnimationActive={false}>
                {datos.map((d) => <Cell key={d.i} fill={color(d.p.estado)} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Seccion>
  );
}

function TablaMediciones({ serie, a, onEliminar }: { serie: Serie; a: Analisis; onEliminar: (id: number) => void }) {
  const u = labelAct(serie.unidad);
  return (
    <Seccion titulo="Mediciones de la semana" descripcion="Esperada = A_ref · e^(−λ·t) con la T½ nominal. Ajustada = curva exponencial por mínimos cuadrados de sus mediciones.">
      {!a.puntos.length ? <p className="text-sm text-muted-foreground">Aún no hay mediciones en esta semana.</p> : (
        <div className="-mx-5 -my-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Fecha y hora</th>
                <th className="px-3 py-2.5 text-right font-semibold">t desde ref.</th>
                <th className="px-3 py-2.5 text-right font-semibold">Medida ({u})</th>
                <th className="px-3 py-2.5 text-right font-semibold">Esperada ({u})</th>
                <th className="px-3 py-2.5 text-right font-semibold">Ajustada ({u})</th>
                <th className="px-3 py-2.5 text-right font-semibold">Desviación</th>
                <th className="px-3 py-2.5 font-semibold">Estado</th>
                <th className="px-3 py-2.5 font-semibold">Nota</th>
                <th className="px-5 py-2.5"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {a.puntos.map((p) => (
                <tr key={p.id} className="border-b border-border/70 last:border-0 hover:bg-muted/40">
                  <td className="whitespace-nowrap px-5 py-2.5">{fechaHora(p.fecha_hora)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmtTiempo(p.tH, "h")}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{fmt(p.actividad)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmt(p.esperada)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{fmt(p.ajustada)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{fmtPct(p.desviacion)}</td>
                  <td className="px-3 py-2.5"><EstadoChip estado={p.estado} /></td>
                  <td className="max-w-[16rem] truncate px-3 py-2.5 text-muted-foreground" title={p.nota ?? ""}>{p.nota ?? ""}</td>
                  <td className="px-5 py-2.5 text-right">
                    {serie.estado === "abierta" && p.id ? (
                      <button type="button" onClick={() => onEliminar(p.id!)} className="rounded p-1.5 text-muted-foreground hover:bg-danger-subtle hover:text-danger" aria-label="Quitar medición">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Seccion>
  );
}

function DialogoSerie({ serie, onClose, onGuardar }: { serie: Serie | null; onClose: () => void; onGuardar: (d: Record<string, unknown>) => Promise<void> }) {
  const [iso, setIso] = React.useState(serie?.isotopo ?? "Mo-99");
  const [tMedia, setTMedia] = React.useState(String(serie?.t_media_h ?? tMediaHoras(isotopo("Mo-99")!)));
  const [generador, setGenerador] = React.useState(serie?.generador ?? "");
  const [lote, setLote] = React.useState(serie?.lote ?? "");
  const [equipo, setEquipo] = React.useState(serie?.equipo ?? "");
  const [a0, setA0] = React.useState(serie ? String(serie.a0) : "");
  const [unidad, setUnidad] = React.useState<UnidadActividad>(serie?.unidad ?? "mCi");
  const [fRef, setFRef] = React.useState(serie ? isoALocal(serie.fecha_ref) : ahoraLocal());
  const [tol, setTol] = React.useState(String(serie?.tolerancia ?? 5));
  const [notas, setNotas] = React.useState(serie?.notas ?? "");
  const [guardando, setGuardando] = React.useState(false);
  const fIso = localAIso(fRef);
  const semana = fIso ? lunesDe(fIso) : null;

  const cambiarIso = (id: string) => {
    setIso(id);
    const i = isotopo(id);
    if (i) setTMedia(String(Number(tMediaHoras(i).toPrecision(6))));
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    await onGuardar({
      isotopo: iso, t_media_h: numOrNull(tMedia), generador, lote, equipo, a0: numOrNull(a0), unidad, fecha_ref: fIso,
      semana_inicio: semana, tolerancia: numOrNull(tol), notas, estado: serie?.estado ?? "abierta",
    });
    setGuardando(false);
  };
  return (
    <Dialogo titulo={serie ? "Editar semana" : "Nueva semana de mediciones"} subtitulo="Datos del certificado del generador o fuente y tolerancia aceptada." onClose={onClose}
      pie={<>
        <BotonSecundario type="button" onClick={onClose}>Cancelar</BotonSecundario>
        <BotonPrimario type="submit" form="form-serie" disabled={guardando}><Save className="h-4 w-4" /> {guardando ? "Guardando…" : "Guardar"}</BotonPrimario>
      </>}>
      <form id="form-serie" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Campo label="Radioisótopo">
          <select className={inputCls} value={iso} onChange={(e) => cambiarIso(e.target.value)}>
            {ISOTOPOS.map((i) => <option key={i.id} value={i.id}>{i.nombre} ({i.simbolo})</option>)}
          </select>
        </Campo>
        <Campo label="Vida media nominal (horas)" ayuda={`= ${fmtTiempo(numOrNull(tMedia) ?? NaN)}`}>
          <input className={inputCls} inputMode="decimal" required value={tMedia} onChange={(e) => setTMedia(e.target.value)} />
        </Campo>
        <Campo label="Generador / fuente" ayuda="Marca o identificación">
          <input className={inputCls} value={generador} onChange={(e) => setGenerador(e.target.value)} placeholder="Ej. Ultra‑TechneKow" />
        </Campo>
        <Campo label="Lote / N° de serie">
          <input className={inputCls} value={lote} onChange={(e) => setLote(e.target.value)} />
        </Campo>
        <Campo label="Actividad de referencia (certificado)">
          <div className="flex gap-2">
            <input className={inputCls} inputMode="decimal" required value={a0} onChange={(e) => setA0(e.target.value)} placeholder="0" />
            <select aria-label="Unidad" className="rounded-md border border-input bg-surface-elevated px-2 text-sm" value={unidad} onChange={(e) => setUnidad(e.target.value as UnidadActividad)}>
              {UNIDADES_ACTIVIDAD.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
          </div>
        </Campo>
        <Campo label="Fecha y hora de referencia" ayuda={semana ? `Semana del ${semana.split("-").reverse().join("-")} (semana ${semanaIso(semana).semana})` : undefined}>
          <input type="datetime-local" required className={inputCls} value={fRef} onChange={(e) => setFRef(e.target.value)} />
        </Campo>
        <Campo label="Activímetro usado">
          <input className={inputCls} value={equipo} onChange={(e) => setEquipo(e.target.value)} placeholder="Ej. CRC‑55t SN 552469H" />
        </Campo>
        <Campo label="Tolerancia (± %)" ayuda="Entre ± tolerancia: dentro; hasta el doble: revisar; más: fuera.">
          <input className={inputCls} inputMode="decimal" required value={tol} onChange={(e) => setTol(e.target.value)} />
        </Campo>
        <Campo label="Notas" className="sm:col-span-2">
          <textarea className={inputCls} rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </Campo>
        <p className="flex items-start gap-2 text-xs text-muted-foreground sm:col-span-2">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> La actividad esperada de cada día se calcula desde esta referencia con la vida media nominal.
        </p>
      </form>
    </Dialogo>
  );
}
