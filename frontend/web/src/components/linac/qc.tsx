"use client";

/**
 * Control de calidad del LINAC: plan TG‑142 (qué toca y qué está vencido),
 * registro guiado con evaluación en vivo y la historia con tendencia.
 *
 * La evaluación usa lib/rt-qc.ts: geometría (mm, °) en diferencia absoluta,
 * dosimetría en desviación relativa y pruebas de seguridad como pasa/no pasa.
 * El instrumento se elige del inventario de Instrumentos (no se reescribe) y
 * se avisa si su calibración está vencida.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eye, Download, AlertTriangle, CheckCircle2, FileDown, Bell, ClipboardCheck, Info } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceArea, ReferenceLine } from "recharts";
import {
  FRECUENCIAS, UNIDADES, PLAN_TG142, hoyChile, SEMAFORO_UI, estadoDelPlan, evaluarPrueba, evaluarFila, modoDeUnidad,
  type PruebaTG142, type Frecuencia, type Semaforo,
} from "@/lib/rt-qc";

const inputCls = "w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/30";
const labelCls = "mb-1 block text-xs font-medium text-muted-foreground";
const fecha = (s: unknown) => (s ? String(s).slice(0, 10).split("-").reverse().join("-") : "—");

const ESTADO_PLAN = {
  al_dia: { label: "Al día", cls: "bg-success/10 text-success" },
  vence_pronto: { label: "Vence pronto", cls: "bg-warning/15 text-warning" },
  vencida: { label: "Vencido", cls: "bg-danger/10 text-danger" },
  nunca: { label: "Sin registro", cls: "bg-muted text-muted-foreground" },
} as const;

function exportCsv(rows: any[], filename: string) {
  if (!rows.length) return;
  const cols = ["test_date", "periodicity", "test_name", "expected_value", "obtained_value", "tolerance", "unit", "semaphore", "status", "instrument_used", "energy", "responsible", "observations"];
  const lines = [cols.join(";")].concat(rows.map((r) => cols.map((h) => JSON.stringify(r[h] ?? "")).join(";")));
  const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function Chip({ s }: { s: Semaforo }) {
  const u = SEMAFORO_UI[s];
  return <span className={"inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium " + u.chip}><span className={"h-2 w-2 rounded-full " + u.dot} />{u.label}</span>;
}

const VACIO = { testName: "", periodicity: "diario", testDate: "", expectedValue: "", obtainedValue: "", tolerance: "", unit: "%", status: "cumple", energy: "", modality: "", measurementType: "", instrumentUsed: "", responsible: "", procedure: "", applicableRegulation: "", observations: "" };

export function QcTab({ unitId, actorEmail }: any) {
  const [list, setList] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [instrumentos, setInstrumentos] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ ...VACIO, testDate: hoyChile() });
  const [plantilla, setPlantilla] = useState<PruebaTG142 | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);
  const [freqPlan, setFreqPlan] = useState<Frecuencia>("diario");
  const [filtroHist, setFiltroHist] = useState<string>("");
  const [trendTest, setTrendTest] = useState<string>("");
  const formRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/linac/qc?linacId=" + unitId);
    const data = await res.json();
    if (data.ok) setList(data.tests);
  }, [unitId]);
  const loadAlerts = useCallback(async () => {
    const res = await fetch("/api/linac/qc/alerts?linacId=" + unitId + "&status=abierta");
    const data = await res.json();
    if (data.ok) setAlerts(data.alerts);
  }, [unitId]);
  useEffect(() => { load(); loadAlerts(); }, [load, loadAlerts]);
  useEffect(() => {
    fetch("/api/instruments").then((r) => r.json()).then((d) => {
      const l: any[] = d.instruments || [];
      const rt = (i: any) => /radioter|b[uú]nker|linac/i.test(`${i.service} ${i.location} ${i.name}`) ? 0 : 1;
      setInstrumentos(l.sort((a, b) => rt(a) - rt(b) || String(a.name).localeCompare(String(b.name))));
    }).catch(() => {});
  }, []);

  const plan = useMemo(() => estadoDelPlan(list), [list]);
  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

  function usarPlantilla(p: PruebaTG142) {
    setPlantilla(p);
    setForm((f: any) => ({
      ...f, testName: p.nombre, periodicity: p.frecuencia, tolerance: p.tolerancia, unit: p.unidad,
      procedure: p.procedimiento, applicableRegulation: "AAPM TG‑142", status: "cumple",
    }));
    setLastResult(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const funcional = modoDeUnidad(form.unit) === "funcional";
  const previa = evaluarPrueba({ esperado: form.expectedValue, obtenido: form.obtainedValue, tolerancia: form.tolerance, unidad: form.unit, estadoFuncional: form.status });
  const instSel = instrumentos.find((i) => String(i.code ? `${i.code} · ${i.name}` : i.name) === form.instrumentUsed);
  const instVencido = instSel?.last_calibration_expiry && String(instSel.last_calibration_expiry).slice(0, 10) < hoyChile();

  async function handleSave() {
    if (!form.testName || !form.testDate) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.set("linacId", String(unitId));
      Object.entries(form).forEach(([k, v]: [string, any]) => fd.set(k, v ?? ""));
      if (funcional) { fd.set("expectedValue", ""); fd.set("obtainedValue", ""); }
      if (!form.responsible && actorEmail) fd.set("responsible", actorEmail);
      if (file) fd.set("file", file);
      const res = await fetch("/api/linac/qc", { method: "POST", body: fd });
      const data = await res.json();
      if (data.ok) {
        setLastResult(data);
        setForm((f: any) => ({ ...VACIO, testDate: f.testDate, periodicity: f.periodicity, responsible: f.responsible, instrumentUsed: f.instrumentUsed }));
        setPlantilla(null); setFile(null);
        load(); loadAlerts();
      } else setLastResult({ error: data.error || "No se pudo guardar." });
    } finally { setSaving(false); }
  }

  async function resolveAlert(id: number) {
    await fetch("/api/linac/qc/alerts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status: "resuelta", actorEmail }) });
    loadAlerts();
  }

  const historial = useMemo(() => list.filter((q) => !filtroHist || q.periodicity === filtroHist), [list, filtroHist]);
  const nombres = useMemo(() => Array.from(new Set(list.map((q) => q.test_name))).sort(), [list]);
  const trend = useMemo(() => {
    if (!trendTest) return null;
    const filas = list.filter((q) => q.test_name === trendTest).slice().sort((a, b) => String(a.test_date).localeCompare(String(b.test_date)));
    if (!filas.length) return null;
    const ult = filas[filas.length - 1];
    const ev = evaluarFila(ult);
    const e = parseFloat(ult.expected_value ?? ult.baseline_value);
    const tol = ev.tolerancia;
    let banda: [number, number] | null = null;
    if (Number.isFinite(e) && tol) banda = ev.modo === "relativa" ? [e * (1 - tol / 100), e * (1 + tol / 100)] : [e - tol, e + tol];
    return { datos: filas.map((q) => ({ fecha: String(q.test_date).slice(0, 10), valor: parseFloat(q.obtained_value) })), esperado: Number.isFinite(e) ? e : null, banda, unidad: ult.unit };
  }, [list, trendTest]);

  const grupoPlan = plan.filter((p) => p.prueba.frecuencia === freqPlan);
  const frecuenciasPlan = FRECUENCIAS.filter((f) => PLAN_TG142.some((p) => p.frecuencia === f.value));

  return (
    <div className="space-y-4">
      {alerts.length > 0 && (
        <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-danger"><Bell className="h-4 w-4" /> Alertas de CC abiertas ({alerts.length})</p>
          <ul className="space-y-1 text-sm">
            {alerts.map((a: any) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 border-t border-danger/15 pt-1 first:border-0 first:pt-0">
                <span className="tabular-nums text-muted-foreground">{fecha(a.created_at)}</span>
                <span className="font-medium text-foreground">{a.test_name}</span>
                <span className="flex-1 text-muted-foreground">{a.message}</span>
                <button onClick={() => resolveAlert(a.id)} className="rounded border border-border bg-surface px-2 py-0.5 text-xs text-foreground hover:bg-muted">Marcar resuelta</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Plan TG-142 */}
      <section className="rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground"><ClipboardCheck className="h-4 w-4 text-accent" /> Plan de controles AAPM TG‑142</h2>
            <p className="text-xs text-muted-foreground">Elija un control y presione Registrar: la tolerancia, la unidad y el procedimiento se completan solos.</p>
          </div>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Frecuencia">
            {frecuenciasPlan.map((f) => {
              const g = plan.filter((p) => p.prueba.frecuencia === f.value);
              const v = g.filter((p) => p.estado === "vencida" || (f.value === "diario" && p.estado === "nunca")).length;
              return (
                <button key={f.value} role="tab" aria-selected={freqPlan === f.value} onClick={() => setFreqPlan(f.value)}
                  className={"rounded-full px-3 py-1 text-xs font-medium " + (freqPlan === f.value ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
                  {f.label}{v ? <span className="ml-1 rounded-full bg-danger px-1.5 text-[10px] text-danger-foreground">{v}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr><th className="px-4 py-2 font-medium">Control</th><th className="px-2 py-2 font-medium">Tolerancia</th><th className="px-2 py-2 font-medium">Último</th><th className="px-2 py-2 font-medium">Resultado</th><th className="px-2 py-2 font-medium">Estado</th><th className="px-4 py-2" /></tr>
            </thead>
            <tbody>
              {grupoPlan.map((e) => (
                <tr key={e.prueba.id} className="border-t border-border align-top">
                  <td className="px-4 py-2">
                    <p className="font-medium text-foreground">{e.prueba.nombre}</p>
                    <p className="text-xs text-muted-foreground">{e.prueba.grupo} · {e.prueba.porQue}</p>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 tabular-nums text-foreground">{e.prueba.unidad === "funcional" ? "Funcional" : `±${e.prueba.tolerancia} ${e.prueba.unidad === "pp" ? "pp" : e.prueba.unidad}`}</td>
                  <td className="whitespace-nowrap px-2 py-2 tabular-nums text-foreground">{fecha(e.ultima)}</td>
                  <td className="px-2 py-2">{e.ultima ? <Chip s={e.semaforo} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
                  <td className="px-2 py-2"><span className={"whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium " + ESTADO_PLAN[e.estado].cls}>{ESTADO_PLAN[e.estado].label}{e.diasAtraso ? ` (${e.diasAtraso} d)` : ""}</span></td>
                  <td className="px-4 py-2 text-right"><button onClick={() => usarPlantilla(e.prueba)} className="rounded-md border border-accent/40 px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent/5">Registrar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Registro */}
      <section ref={formRef} className="scroll-mt-4 rounded-lg border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold text-foreground">Registrar medición</h2>
        {plantilla ? (
          <p className="mt-1 flex gap-1.5 rounded-md bg-accent/5 px-3 py-2 text-xs text-foreground"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" /><span><b>Cómo:</b> {plantilla.procedimiento}</span></p>
        ) : <p className="mt-0.5 text-xs text-muted-foreground">Use el plan de arriba o escriba una prueba propia del protocolo institucional.</p>}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2"><label className={labelCls} htmlFor="qc-nombre">Prueba</label><input id="qc-nombre" className={inputCls} value={form.testName} onChange={(e) => { set("testName", e.target.value); setPlantilla(null); }} placeholder="Ej. Constancia de salida de fotones" /></div>
          <div><label className={labelCls} htmlFor="qc-frec">Frecuencia</label>
            <select id="qc-frec" className={inputCls} value={form.periodicity} onChange={(e) => set("periodicity", e.target.value)}>{FRECUENCIAS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}</select></div>
          <div><label className={labelCls} htmlFor="qc-fecha">Fecha</label><input id="qc-fecha" type="date" className={inputCls} value={form.testDate} onChange={(e) => set("testDate", e.target.value)} /></div>
          <div><label className={labelCls} htmlFor="qc-unidad">Unidad y forma de evaluar</label>
            <select id="qc-unidad" className={inputCls} value={form.unit} onChange={(e) => set("unit", e.target.value)}>{UNIDADES.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select></div>
          {funcional ? (
            <div className="sm:col-span-3"><span className={labelCls}>Resultado</span>
              <div className="flex gap-2">
                {[["cumple", "Funciona"], ["no_cumple", "Falla"]].map(([v, l]) => (
                  <button key={v} type="button" onClick={() => set("status", v)} aria-pressed={form.status === v}
                    className={"rounded-md border px-3 py-1.5 text-sm font-medium " + (form.status === v ? (v === "cumple" ? "border-success bg-success/10 text-success" : "border-danger bg-danger/10 text-danger") : "border-border text-muted-foreground")}>{l}</button>
                ))}
              </div></div>
          ) : (<>
            <div><label className={labelCls} htmlFor="qc-esp">Esperado / línea base</label><input id="qc-esp" inputMode="decimal" className={inputCls} value={form.expectedValue} onChange={(e) => set("expectedValue", e.target.value)} placeholder={form.unit === "mm" || form.unit === "°" ? "0" : "100"} /></div>
            <div><label className={labelCls} htmlFor="qc-obt">Obtenido</label><input id="qc-obt" inputMode="decimal" className={inputCls} value={form.obtainedValue} onChange={(e) => set("obtainedValue", e.target.value)} /></div>
            <div><label className={labelCls} htmlFor="qc-tol">Tolerancia (±)</label><input id="qc-tol" inputMode="decimal" className={inputCls} value={form.tolerance} onChange={(e) => set("tolerance", e.target.value)} /></div>
          </>)}
          <div><label className={labelCls} htmlFor="qc-energia">Energía</label><input id="qc-energia" className={inputCls} value={form.energy} onChange={(e) => set("energy", e.target.value)} placeholder="6 MV, 10 MV FFF, 9 MeV" /></div>
          <div className="sm:col-span-2"><label className={labelCls} htmlFor="qc-inst">Instrumento (desde Instrumentos)</label>
            <input id="qc-inst" list="qc-inst-lista" className={inputCls} value={form.instrumentUsed} onChange={(e) => set("instrumentUsed", e.target.value)} placeholder="Cámara, electrómetro, arreglo de diodos…" />
            <datalist id="qc-inst-lista">{instrumentos.map((i) => <option key={i.id} value={i.code ? `${i.code} · ${i.name}` : i.name}>{[i.brand, i.model, i.serial_number].filter(Boolean).join(" ")}</option>)}</datalist>
            {instSel ? <p className={"mt-1 text-xs " + (instVencido ? "text-danger" : "text-muted-foreground")}>{instVencido ? "⚠ Calibración vencida el " : "Calibración vigente hasta "}{fecha(instSel.last_calibration_expiry)}</p> : null}
          </div>
          <div><label className={labelCls} htmlFor="qc-resp">Responsable</label><input id="qc-resp" className={inputCls} value={form.responsible} onChange={(e) => set("responsible", e.target.value)} placeholder={actorEmail || "Físico médico"} /></div>
          <div><label className={labelCls} htmlFor="qc-arch">Evidencia (opcional)</label><input id="qc-arch" type="file" className="block w-full text-xs text-foreground file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2 file:py-1" onChange={(e) => setFile(e.target.files?.[0] || null)} /></div>
          <div className="sm:col-span-2 lg:col-span-4"><label className={labelCls} htmlFor="qc-obs">Observaciones</label><input id="qc-obs" className={inputCls} value={form.observations} onChange={(e) => set("observations", e.target.value)} /></div>
        </div>
        <div className={"mt-3 flex items-start gap-2 rounded-md border px-3 py-2 text-sm " + (previa.semaforo === "verde" ? "border-success/30 bg-success/5" : previa.semaforo === "amarillo" ? "border-warning/30 bg-warning/5" : previa.semaforo === "rojo" ? "border-danger/30 bg-danger/5" : "border-border bg-muted/30")} aria-live="polite">
          {previa.semaforo === "verde" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : previa.semaforo === "sin_dato" ? <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /> : <AlertTriangle className={"mt-0.5 h-4 w-4 shrink-0 " + SEMAFORO_UI[previa.semaforo].text} />}
          <span className="text-foreground"><b>Evaluación:</b> {previa.texto}{previa.modo === "absoluta" ? " (diferencia absoluta)" : previa.modo === "relativa" && previa.desviacion !== null ? " (desviación relativa)" : ""}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button onClick={handleSave} disabled={saving || !form.testName || !form.testDate} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground disabled:opacity-50">{saving ? "Guardando…" : "Guardar medición"}</button>
          {lastResult?.error ? <span className="text-sm text-danger">{lastResult.error}</span> : null}
          {lastResult?.ok ? <span className="text-sm text-muted-foreground">Guardado. {lastResult.evaluation?.texto} {lastResult.baseline ? `Comparado con la línea base v${lastResult.baseline.version}.` : ""}{lastResult.semaphore !== "verde" ? " Se creó una alerta de CC." : ""}</span> : null}
        </div>
      </section>

      {/* Tendencia */}
      {nombres.length > 0 && (
        <section className="rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Tendencia de una prueba</h2>
              <p className="text-xs text-muted-foreground">La franja es la tolerancia alrededor del valor esperado; un desplazamiento sostenido dentro de ella anticipa una falla.</p>
            </div>
            <select className={inputCls + " max-w-xs"} value={trendTest} onChange={(e) => setTrendTest(e.target.value)} aria-label="Prueba">
              <option value="">Elegir prueba…</option>{nombres.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          {trend ? (
            <div className="mt-3 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend.datos} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="fecha" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} unit={trend.unidad && trend.unidad !== "%" ? ` ${trend.unidad}` : ""} />
                  <Tooltip contentStyle={{ fontSize: 12 }} />
                  {trend.banda ? <ReferenceArea y1={trend.banda[0]} y2={trend.banda[1]} fill="hsl(var(--success))" fillOpacity={0.08} /> : null}
                  {trend.esperado !== null ? <ReferenceLine y={trend.esperado} stroke="hsl(var(--accent))" strokeDasharray="4 4" /> : null}
                  <Line isAnimationActive={false} type="monotone" dataKey="valor" name="Obtenido" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </section>
      )}

      {/* Historial */}
      <section className="rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <h2 className="text-sm font-semibold text-foreground">Mediciones registradas <span className="font-normal text-muted-foreground">({historial.length})</span></h2>
          <div className="flex items-center gap-2">
            <select className={inputCls + " w-40"} value={filtroHist} onChange={(e) => setFiltroHist(e.target.value)} aria-label="Filtrar por frecuencia">
              <option value="">Todas las frecuencias</option>{FRECUENCIAS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
            <button onClick={() => exportCsv(historial, "cc_linac.csv")} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs text-foreground hover:bg-muted"><FileDown className="h-3.5 w-3.5" /> CSV</button>
          </div>
        </div>
        {historial.length ? (
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface text-left text-xs text-muted-foreground shadow-[0_1px_0_hsl(var(--border))]">
                <tr><th className="px-4 py-2 font-medium">Fecha</th><th className="px-2 py-2 font-medium">Prueba</th><th className="px-2 py-2 text-right font-medium">Esperado</th><th className="px-2 py-2 text-right font-medium">Obtenido</th><th className="px-2 py-2 text-right font-medium">Desviación</th><th className="px-2 py-2 font-medium">Resultado</th><th className="px-2 py-2 font-medium">Responsable</th><th className="px-4 py-2" /></tr>
              </thead>
              <tbody>
                {historial.map((q: any) => {
                  const ev = q.evaluation ?? evaluarFila(q);
                  const u = ev.modo === "relativa" ? "%" : ` ${q.unit ?? ""}`;
                  return (
                    <tr key={q.id} className="border-t border-border">
                      <td className="whitespace-nowrap px-4 py-1.5 tabular-nums text-foreground">{fecha(q.test_date)}</td>
                      <td className="px-2 py-1.5 text-foreground">{q.test_name}<span className="block text-xs capitalize text-muted-foreground">{q.periodicity}{q.energy ? ` · ${q.energy}` : ""}</span></td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-foreground">{q.expected_value ?? q.baseline_value ?? "—"}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-foreground">{q.obtained_value ?? "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground">{ev.desviacion !== null ? `${ev.desviacion > 0 ? "+" : ""}${ev.desviacion}${u}` : "—"}{ev.tolerancia ? <span className="block text-xs text-muted-foreground">tol. ±{ev.tolerancia}{u}</span> : null}</td>
                      <td className="px-2 py-1.5"><Chip s={ev.semaforo} /></td>
                      <td className="px-2 py-1.5 text-foreground">{q.responsible || "—"}</td>
                      <td className="px-4 py-1.5">
                        {q.blob_url ? (
                          <div className="flex gap-1">
                            <a href={"/api/linac/download?table=qc&id=" + q.id} target="_blank" rel="noreferrer" aria-label="Ver evidencia" className="rounded border border-border p-1 text-foreground hover:bg-muted"><Eye className="h-3.5 w-3.5" /></a>
                            <a href={"/api/linac/download?table=qc&id=" + q.id + "&dl=1"} aria-label="Descargar evidencia" className="rounded border border-border p-1 text-foreground hover:bg-muted"><Download className="h-3.5 w-3.5" /></a>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="px-4 py-6 text-center text-sm text-muted-foreground">Aún no hay mediciones{filtroHist ? " con esta frecuencia" : ""}. Empiece por los controles diarios del plan.</p>}
      </section>
    </div>
  );
}
