"use client";

/**
 * Registros trimestrales de dosimetría.
 *
 * Muestra la base real cargada (dosimetry_quarterly) con filtros por año,
 * trimestre, nivel y búsqueda por nombre/RUT/departamento/dosímetro.
 * Datos: GET /api/dosimetry/quarterly.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, AlertTriangle, RefreshCw, Search, Download, Upload } from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { TrimestreBadge, TrimestreSelector } from "@/components/dosimetry/trimestre";

const inp = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40";

interface Reading {
  id: number;
  worker_rut: string;
  worker_name: string;
  departamento: string | null;
  year: number;
  quarter: number;
  period_label: string;
  tipo: string | null;
  dosimetro: string | null;
  radiacion: string | null;
  dose_body: number | null;
  dose_lens: number | null;
  dose_skin: number | null;
  accum_year_body: number | null;
  accum_12m_body: number | null;
  accum_60m_body: number | null;
  level: string | null;
  entry_method: string | null;
}

interface WorkerSummary {
  worker_rut: string;
  worker_name: string;
  departamento: string | null;
  total_dose: number;
  max_quarter_dose: number;
  quarters: number;
  periods: string;
  quarters_investigation: number;
  pct_limit: number;
  semaphore: string;
}

interface PeriodRow { year: number; quarter: number; registros: number; trabajadores: number }

const LEVEL: Record<string, { label: string; cls: string }> = {
  normal: { label: "Normal", cls: "bg-muted text-muted-foreground" },
  registro: { label: "Registro", cls: "bg-emerald-100 text-emerald-800" },
  investigacion: { label: "Investigación", cls: "bg-orange-100 text-orange-800" },
  intervencion: { label: "Intervención", cls: "bg-red-100 text-red-800" },
};

const SEM: Record<string, { label: string; cls: string; bar: string }> = {
  verde: { label: "< 1 mSv", cls: "bg-emerald-100 text-emerald-800", bar: "bg-emerald-500" },
  amarillo: { label: "1–6 mSv", cls: "bg-yellow-100 text-yellow-800", bar: "bg-yellow-500" },
  naranja: { label: "≥ 6 mSv (cat. A)", cls: "bg-orange-100 text-orange-800", bar: "bg-orange-500" },
  rojo: { label: "≥ 20 mSv (límite)", cls: "bg-red-100 text-red-800", bar: "bg-red-500" },
};

const fmt = (v: number | null | undefined, d = 2) =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? "—" : Number(v).toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d });

export default function DosimetryQuarterlyPage() {
  const [view, setView] = useState<"readings" | "summary">("readings");
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [year, setYear] = useState<string>("");
  const [quarter, setQuarter] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [readings, setReadings] = useState<Reading[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<{ workers: number; registro: number; investigacion: number; intervencion: number } | null>(null);
  const [summary, setSummary] = useState<WorkerSummary[]>([]);
  const [sumStats, setSumStats] = useState<{ workers: number; collective_dose: number; max_dose: number; over_cat_b: number; over_limit: number; with_investigation: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Años/trimestres disponibles en la base. Por defecto: el año más reciente con datos.
  useEffect(() => {
    fetch("/api/dosimetry/quarterly?view=years")
      .then((r) => r.json())
      .then((d) => {
        const p: PeriodRow[] = d.periods ?? [];
        setPeriods(p);
        setYear((y) => y || (p[0] ? String(p[0].year) : "all"));
      })
      .catch(() => setYear((y) => y || "all"));
  }, []);

  // Búsqueda con pequeña espera para no consultar en cada tecla
  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const years = useMemo(() => [...new Set(periods.map((p) => p.year))].sort((a, b) => b - a), [periods]);
  const quartersOfYear = useMemo(
    () => periods.filter((p) => year === "all" || String(p.year) === year).map((p) => p.quarter),
    [periods, year],
  );

  const load = useCallback(async () => {
    if (!year) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ view, year });
      if (quarter) params.set("quarter", quarter);
      if (q) params.set("q", q);
      if (view === "readings") {
        if (level) params.set("level", level);
        params.set("page", String(page));
        params.set("pageSize", String(pageSize));
      }
      const res = await fetch(`/api/dosimetry/quarterly?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
      if (view === "readings") {
        setReadings(data.readings ?? []);
        setTotal(data.total ?? 0);
        setStats(data.stats ?? null);
      } else {
        setSummary(data.workers ?? []);
        setSumStats(data.stats ?? null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los datos");
    } finally {
      setLoading(false);
    }
  }, [view, year, quarter, level, q, page]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const periodText = `${quarter ? `T${quarter} ` : ""}${year === "all" ? "todos los años" : year}`;

  async function exportCsv() {
    const params = new URLSearchParams({ view, year: year || "all" });
    if (quarter) params.set("quarter", quarter);
    if (q) params.set("q", q);
    if (view === "readings") {
      if (level) params.set("level", level);
      params.set("pageSize", "200");
      const all: Reading[] = [];
      for (let p = 1; p <= 100; p++) {
        params.set("page", String(p));
        const d = await fetch(`/api/dosimetry/quarterly?${params}`).then((r) => r.json());
        all.push(...(d.readings ?? []));
        if ((d.readings ?? []).length < 200) break;
      }
      downloadCsv(`dosimetria-trimestral-${periodText.replace(/\s+/g, "-")}.csv`, all as unknown as Record<string, unknown>[], [
        { key: "worker_name", label: "Trabajador" },
        { key: "worker_rut", label: "RUT" },
        { key: "departamento", label: "Departamento" },
        { key: "period_label", label: "Período" },
        { key: "tipo", label: "Tipo" },
        { key: "dosimetro", label: "Dosímetro" },
        { key: "dose_body", label: "Hp(10) mSv" },
        { key: "dose_lens", label: "Hp(3) mSv" },
        { key: "dose_skin", label: "Hp(0,07) mSv" },
        { key: "accum_12m_body", label: "Acum. 12 meses mSv" },
        { key: "accum_60m_body", label: "Acum. 5 años mSv" },
        { key: "level", label: "Nivel" },
      ]);
    } else {
      downloadCsv(`dosimetria-resumen-${periodText.replace(/\s+/g, "-")}.csv`, summary as unknown as Record<string, unknown>[], [
        { key: "worker_name", label: "Trabajador" },
        { key: "worker_rut", label: "RUT" },
        { key: "departamento", label: "Departamento" },
        { key: "total_dose", label: "Dosis efectiva acumulada mSv" },
        { key: "max_quarter_dose", label: "Máx. trimestral mSv" },
        { key: "quarters", label: "Trimestres" },
        { key: "periods", label: "Períodos" },
        { key: "pct_limit", label: "% límite 20 mSv" },
      ]);
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Registros trimestrales de dosimetría</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Lecturas del laboratorio por trabajador y trimestre · Hp(10) cuerpo entero, Hp(3) cristalino, Hp(0,07) piel · DS 3/1985
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 rounded-lg border bg-background text-sm hover:bg-muted">
            <RefreshCw className="h-4 w-4" /> Actualizar
          </button>
          <button onClick={exportCsv} className="flex items-center gap-2 px-3 py-2 rounded-lg border bg-background text-sm hover:bg-muted">
            <Download className="h-4 w-4" /> Exportar CSV
          </button>
          <Link href="/dosimetry/import-quarterly" className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm hover:opacity-90">
            <Upload className="h-4 w-4" /> Importar planilla
          </Link>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-card rounded-xl border border-border p-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex rounded-lg overflow-hidden border border-border">
            {(["readings", "summary"] as const).map((v) => (
              <button key={v} onClick={() => { setView(v); setPage(1); }}
                className={`px-4 py-2 text-sm font-medium transition ${view === v ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted/50"}`}>
                {v === "readings" ? "Lecturas" : "Resumen por trabajador"}
              </button>
            ))}
          </div>
          <div className="w-32">
            <label className="block text-xs text-muted-foreground mb-1">Año</label>
            <select value={year} onChange={(e) => { setYear(e.target.value); setQuarter(""); setPage(1); }} className={inp}>
              {years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
              <option value="all">Todos</option>
            </select>
          </div>
          {view === "readings" && (
            <div className="w-40">
              <label className="block text-xs text-muted-foreground mb-1">Nivel</label>
              <select value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }} className={inp}>
                <option value="">Todos</option>
                <option value="registro">Registro</option>
                <option value="investigacion">Investigación</option>
                <option value="intervencion">Intervención</option>
              </select>
            </div>
          )}
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs text-muted-foreground mb-1">Buscar</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, RUT, departamento o dosímetro…"
                className={`${inp} pl-9`} />
            </div>
          </div>
        </div>
        <div className="mt-4 border-t border-border pt-3">
          <p className="mb-2 text-xs text-muted-foreground">Trimestre</p>
          <TrimestreSelector
            value={quarter || null}
            onChange={(n) => { setQuarter(n ? String(n) : ""); setPage(1); }}
            disponibles={year === "all" ? undefined : quartersOfYear}
            year={year === "all" ? null : year}
            conteos={year === "all" ? undefined : Object.fromEntries(periods.filter((p) => String(p.year) === year).map((p) => [p.quarter, p.registros]))}
          />
        </div>
        {view === "summary" && quarter && (
          <p className="mt-2 text-xs text-muted-foreground">Resumen acumulado del año hasta T{quarter} inclusive.</p>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center gap-3 text-sm text-red-700">
          <AlertTriangle className="h-5 w-5 shrink-0" /> {error}
        </div>
      )}

      {/* KPIs */}
      {view === "readings" && stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: `Lecturas · ${periodText}`, value: total },
            { label: "Trabajadores", value: stats.workers },
            { label: "Nivel de investigación", value: stats.investigacion, warn: stats.investigacion > 0 },
            { label: "Nivel de intervención", value: stats.intervencion, warn: stats.intervencion > 0 },
          ].map((k) => (
            <div key={k.label} className="bg-card rounded-xl border border-border p-4">
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className={`text-2xl font-bold tabular-nums ${k.warn ? "text-orange-600" : "text-foreground"}`}>{k.value.toLocaleString("es-CL")}</p>
            </div>
          ))}
        </div>
      )}
      {view === "summary" && sumStats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: `Trabajadores · ${periodText}`, value: sumStats.workers.toLocaleString("es-CL") },
            { label: "Dosis colectiva (mSv·persona)", value: fmt(sumStats.collective_dose) },
            { label: "Dosis individual máxima (mSv)", value: fmt(sumStats.max_dose) },
            { label: "≥ 6 mSv / ≥ 20 mSv", value: `${sumStats.over_cat_b} / ${sumStats.over_limit}`, warn: sumStats.over_cat_b > 0 },
          ].map((k) => (
            <div key={k.label} className="bg-card rounded-xl border border-border p-4">
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className={`text-2xl font-bold tabular-nums ${k.warn ? "text-orange-600" : "text-foreground"}`}>{k.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Lecturas */}
      {view === "readings" && (
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-xs text-muted-foreground uppercase tracking-wide">
                  <th className="px-3 py-3 text-left">Trabajador</th>
                  <th className="px-3 py-3 text-left">RUT</th>
                  <th className="px-3 py-3 text-left">Departamento</th>
                  <th className="px-3 py-3 text-left">Período</th>
                  <th className="px-3 py-3 text-left">Tipo / dosímetro</th>
                  <th className="px-3 py-3 text-right">Hp(10)</th>
                  <th className="px-3 py-3 text-right">Hp(3)</th>
                  <th className="px-3 py-3 text-right">Hp(0,07)</th>
                  <th className="px-3 py-3 text-right">Acum. 12 m</th>
                  <th className="px-3 py-3 text-right">Acum. 5 años</th>
                  <th className="px-3 py-3 text-left">Nivel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr><td colSpan={11} className="px-4 py-10 text-center text-muted-foreground">Cargando…</td></tr>
                ) : readings.length === 0 ? (
                  <tr><td colSpan={11} className="px-4 py-10 text-center text-muted-foreground">Sin registros para {periodText} con los filtros seleccionados</td></tr>
                ) : readings.map((r) => {
                  const lv = LEVEL[r.level ?? ""] ?? null;
                  return (
                    <tr key={r.id} className="hover:bg-muted/40">
                      <td className="px-3 py-2 font-medium text-foreground">
                        <Link href={`/dosimetry/worker-history?rut=${encodeURIComponent(r.worker_rut)}`} className="hover:underline">{r.worker_name}</Link>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-muted-foreground whitespace-nowrap">{r.worker_rut}</td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">{r.departamento ?? "—"}</td>
                      <td className="px-3 py-2 whitespace-nowrap" title={r.period_label}><TrimestreBadge q={r.quarter} year={r.year} /></td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        <div>{r.tipo ?? "—"}</div>
                        {r.dosimetro && <div className="font-mono">{r.dosimetro}</div>}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmt(r.dose_body)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt(r.dose_lens)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt(r.dose_skin)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt(r.accum_12m_body)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt(r.accum_60m_body)}</td>
                      <td className="px-3 py-2">
                        {lv ? <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${lv.cls}`}>{lv.label}</span> : <span className="text-xs text-muted-foreground">{r.level ?? "—"}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-border px-4 py-3 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {total.toLocaleString("es-CL")} registros · Pág. {page} de {totalPages}
            </span>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Página anterior"
                className="p-1 rounded border border-border disabled:opacity-40 hover:bg-muted/50"><ChevronLeft size={16} /></button>
              <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Página siguiente"
                className="p-1 rounded border border-border disabled:opacity-40 hover:bg-muted/50"><ChevronRight size={16} /></button>
            </div>
          </div>
        </div>
      )}

      {/* Resumen por trabajador */}
      {view === "summary" && (
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-xs text-muted-foreground uppercase tracking-wide">
                  <th className="px-3 py-3 text-left">Trabajador</th>
                  <th className="px-3 py-3 text-left">RUT</th>
                  <th className="px-3 py-3 text-left">Departamento</th>
                  <th className="px-3 py-3 text-right">Dosis efectiva (mSv)</th>
                  <th className="px-3 py-3 text-right">Máx. trimestral</th>
                  <th className="px-3 py-3 text-right">% de 20 mSv</th>
                  <th className="px-3 py-3 text-left">Trimestres</th>
                  <th className="px-3 py-3 text-left">Semáforo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">Cargando…</td></tr>
                ) : summary.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">Sin datos para {periodText}</td></tr>
                ) : summary.map((w) => {
                  const s = SEM[w.semaphore] ?? SEM.verde!;
                  return (
                    <tr key={w.worker_rut} className="hover:bg-muted/40">
                      <td className="px-3 py-2 font-medium text-foreground">
                        <Link href={`/dosimetry/worker-history?rut=${encodeURIComponent(w.worker_rut)}`} className="hover:underline">{w.worker_name}</Link>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-muted-foreground whitespace-nowrap">{w.worker_rut}</td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">{w.departamento ?? "—"}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmt(w.total_dose)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt(w.max_quarter_dose)}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-16 bg-muted rounded-full h-1.5">
                            <div className={`h-1.5 rounded-full ${s.bar}`} style={{ width: `${Math.min(100, w.pct_limit ?? 0)}%` }} />
                          </div>
                          <span className="text-xs tabular-nums">{fmt(w.pct_limit, 1)} %</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground" title={w.periods}>
                        {w.quarters}{w.quarters_investigation > 0 && <span className="ml-1 text-orange-600">({w.quarters_investigation} ≥ 1,6 mSv)</span>}
                      </td>
                      <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${s.cls}`}>{s.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs text-muted-foreground space-y-1">
        <p className="font-semibold text-foreground">Criterios</p>
        <p>Niveles trimestrales Hp(10): registro ≥ 0,1 mSv · investigación ≥ 1,6 mSv · intervención ≥ 5 mSv.</p>
        <p>Límite de dosis efectiva: 20 mSv/año promediado en 5 años (máx. 50 mSv en un año) · cristalino 20 mSv/año · piel 500 mSv/año (DS 3/1985, OIEA GSR Part 3).</p>
        <p>El resumen por trabajador toma una dosis por trimestre (la mayor Hp(10) del trimestre) para no sumar dos veces lecturas duplicadas del mismo dosímetro.</p>
      </div>
    </div>
  );
}
