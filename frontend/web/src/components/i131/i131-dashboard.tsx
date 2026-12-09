"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { AlertTriangle, Info, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  ResponsiveContainer, ComposedChart, BarChart, Bar, Line, ScatterChart, Scatter, XAxis, YAxis, ZAxis,
  CartesianGrid, Tooltip, Legend, ReferenceLine,
} from "recharts";
import type { I131Filters } from "./i131-search-panel";
import {
  INDICACIONES, MCI_A_GBQ, TOLERANCIA_ACTIVIDAD_PCT, UMBRAL_ACUMULADA_MCI, UMBRAL_HOSPITALIZACION_MCI,
  type AnalisisI131, type Indicacion,
} from "@/lib/i131-analitica";

const nf = (v: number, d = 0) => v.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtFecha = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" }) : "—");

function Kpi({ titulo, valor, unidad, detalle, tono = "neutro" }: {
  titulo: string; valor: string; unidad?: string; detalle?: React.ReactNode; tono?: "neutro" | "ok" | "alerta" | "critico";
}) {
  return (
    <div className={clsx("rounded-lg border bg-surface p-4",
      tono === "critico" ? "border-danger/40" : tono === "alerta" ? "border-warning/50" : "border-border")}>
      <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
      <p className="mt-1 flex items-baseline gap-1">
        <span className={clsx("text-2xl font-semibold tabular-nums",
          tono === "critico" ? "text-danger" : tono === "alerta" ? "text-warning" : tono === "ok" ? "text-success" : "text-foreground")}>{valor}</span>
        {unidad ? <span className="text-sm text-muted-foreground">{unidad}</span> : null}
      </p>
      {detalle ? <p className="mt-1 text-xs text-muted-foreground">{detalle}</p> : null}
    </div>
  );
}

function Tarjeta({ titulo, subtitulo, children, className, accion }: {
  titulo: string; subtitulo?: string; children: React.ReactNode; className?: string; accion?: React.ReactNode;
}) {
  return (
    <section className={clsx("rounded-lg border border-border bg-surface p-4", className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{titulo}</h3>
          {subtitulo ? <p className="text-xs text-muted-foreground">{subtitulo}</p> : null}
        </div>
        {accion}
      </div>
      {children}
    </section>
  );
}

function filtersToQuery(filters: I131Filters) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
  return params.toString();
}

export function I131Dashboard({ filters, version }: { filters: I131Filters; version: number }) {
  const [a, setA] = useState<AnalisisI131 | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/i131/stats?${filtersToQuery(filters)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Error al cargar");
        if (vivo) { setA(j); setError(null); }
      })
      .catch((e) => vivo && setError((e as Error).message));
    return () => { vivo = false; };
  }, [filters, version]);

  if (error) return <p className="rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">{error}</p>;
  if (!a) return <p className="text-sm text-muted-foreground">Calculando indicadores…</p>;
  if (a.kpis.total === 0) {
    return <p className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted-foreground">No hay administraciones que coincidan con los filtros.</p>;
  }

  const k = a.kpis;
  const variacion = k.ultimos12mPrevios ? (100 * (k.ultimos12m - k.ultimos12mPrevios)) / k.ultimos12mPrevios : null;
  const dentroPct = k.evaluablesTolerancia ? (100 * (k.evaluablesTolerancia - k.fueraTolerancia)) / k.evaluablesTolerancia : null;
  const porInd = Object.fromEntries(a.dispersion.length ? (Object.keys(INDICACIONES) as Indicacion[]).map((id) => [id, a.dispersion.filter((p) => p.indicacion === id)]) : []) as Record<Indicacion, AnalisisI131["dispersion"]>;
  const meses = new Set(Object.keys(a.heatmap.celdas));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi titulo="Administraciones" valor={nf(k.total)}
          detalle={<>Últimos 12 meses: <b className="text-foreground">{k.ultimos12m}</b>{variacion != null ? ` (${variacion >= 0 ? "+" : ""}${nf(variacion)} % vs 12 m previos)` : ""}</>} />
        <Kpi titulo="Pacientes tratados" valor={nf(k.pacientes)} detalle={`${k.retratados} con más de una terapia`} />
        <Kpi titulo="Actividad total administrada" valor={nf(k.actividadTotalMci * MCI_A_GBQ, 1)} unidad="GBq" detalle={`${nf(k.actividadTotalMci)} mCi`} />
        <Kpi titulo={`Terapias > ${UMBRAL_HOSPITALIZACION_MCI} mCi`} valor={nf(k.hospitalizadas)}
          detalle={`Requieren hospitalización/aislamiento · ${k.ambulatorias} ambulatorias`} />
        <Kpi titulo={`Exactitud de actividad (±${TOLERANCIA_ACTIVIDAD_PCT} %)`} valor={dentroPct == null ? "—" : nf(dentroPct, 1)} unidad={dentroPct == null ? undefined : "%"}
          tono={k.fueraTolerancia ? "alerta" : "ok"}
          detalle={`${k.fueraTolerancia} de ${k.evaluablesTolerancia} fuera de tolerancia (solicitada vs administrada)`} />
        <Kpi titulo="Tasa de dosis a 1 m (mediana)" valor={k.tasaDosisMediana == null ? "—" : nf(k.tasaDosisMediana, 1)} unidad={k.tasaDosisMediana == null ? undefined : "µSv/h"}
          tono={k.conTasaDosis < k.hospitalizadas ? "alerta" : "neutro"}
          detalle={`Registrada en ${k.conTasaDosis} de ${k.total} administraciones`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Tarjeta titulo="Actividad mensual por indicación" subtitulo="Administraciones (barras) y actividad total del mes en GBq (línea)" className="xl:col-span-2">
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={a.mensual} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="label" fontSize={11} interval="preserveStartEnd" />
              <YAxis yAxisId="n" allowDecimals={false} fontSize={11} />
              <YAxis yAxisId="g" orientation="right" fontSize={11} unit=" GBq" width={70} />
              <Tooltip formatter={(v: number, n: string) => (n === "GBq" ? `${nf(v, 2)} GBq` : v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="n" dataKey="cdt" stackId="i" name="CDT" fill={INDICACIONES.cdt.color} />
              <Bar yAxisId="n" dataKey="hiper" stackId="i" name="Hipertiroidismo" fill={INDICACIONES.hiper.color} />
              <Bar yAxisId="n" dataKey="otra" stackId="i" name="Otra" fill={INDICACIONES.otra.color} />
              <Line yAxisId="g" dataKey="gbq" name="GBq" stroke="#0b2b33" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </Tarjeta>

        <Tarjeta titulo="Alertas y calidad del registro" subtitulo="Revisión automática del libro de administraciones">
          {a.calidad.length === 0 ? (
            <p className="flex items-center gap-2 rounded-md bg-success-subtle px-3 py-2 text-sm text-success"><ShieldCheck className="h-4 w-4" /> Sin observaciones.</p>
          ) : (
            <ul className="space-y-2">
              {a.calidad.map((c) => (
                <li key={c.id} className={clsx("flex gap-2 rounded-md px-3 py-2 text-sm",
                  c.nivel === "critica" ? "bg-danger-subtle" : c.nivel === "media" ? "bg-warning-subtle" : "bg-muted")}>
                  {c.nivel === "critica" ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" /> : c.nivel === "media" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> : <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
                  <span><b className="tabular-nums">{c.n}</b> {c.texto}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Última administración registrada: {fmtFecha(k.ultimaFecha)}</p>
        </Tarjeta>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Tarjeta titulo="Actividad administrada por indicación" subtitulo="Rangos de referencia SNMMI/EANM: hipertiroidismo 10–30 mCi; ablación 30–100; adyuvante 100–150; metastásico ≥ 150">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 text-left font-medium">Indicación</th>
                  <th className="py-2 text-right font-medium">N</th>
                  <th className="py-2 text-right font-medium">Mediana</th>
                  <th className="py-2 text-right font-medium">Media</th>
                  <th className="py-2 text-right font-medium">Rango (mCi)</th>
                  <th className="py-2 text-right font-medium">Total (GBq)</th>
                </tr>
              </thead>
              <tbody>
                {a.porIndicacion.filter((r) => r.n > 0).map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="py-2"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: r.color }} />{r.nombre}</td>
                    <td className="py-2 text-right tabular-nums">{r.n}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{r.mediana == null ? "—" : `${nf(r.mediana, 1)} mCi`}</td>
                    <td className="py-2 text-right tabular-nums">{r.media == null ? "—" : nf(r.media, 1)}</td>
                    <td className="py-2 text-right tabular-nums">{r.min == null ? "—" : `${nf(r.min)}–${nf(r.max ?? 0)}`}</td>
                    <td className="py-2 text-right tabular-nums">{nf(r.total * MCI_A_GBQ, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ResponsiveContainer width="100%" height={180} className="mt-3">
            <BarChart data={a.bandas} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="nombre" fontSize={11} />
              <YAxis allowDecimals={false} fontSize={11} />
              <Tooltip />
              <Bar dataKey="cdt" stackId="b" name="CDT" fill={INDICACIONES.cdt.color} />
              <Bar dataKey="hiper" stackId="b" name="Hipertiroidismo" fill={INDICACIONES.hiper.color} />
              <Bar dataKey="otra" stackId="b" name="Otra" fill={INDICACIONES.otra.color} />
            </BarChart>
          </ResponsiveContainer>
        </Tarjeta>

        <Tarjeta titulo="Actividad por paciente en el tiempo" subtitulo="Cada punto es una administración; líneas en 30, 100 y 150 mCi">
          <ResponsiveContainer width="100%" height={340}>
            <ScatterChart margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} fontSize={11}
                tickFormatter={(t: number) => new Date(t).toLocaleDateString("es-CL", { month: "short", year: "2-digit" })} />
              <YAxis dataKey="mci" type="number" fontSize={11} unit=" mCi" width={70} />
              <ZAxis range={[40, 40]} />
              <Tooltip cursor={{ strokeDasharray: "3 3" }}
                content={({ payload }) => {
                  const p = payload?.[0]?.payload as AnalisisI131["dispersion"][number] | undefined;
                  if (!p) return null;
                  return (
                    <div className="rounded-md border border-border bg-surface px-3 py-2 text-xs shadow">
                      <p className="font-semibold">{p.paciente}</p>
                      <p>{fmtFecha(p.fecha)} · {nf(p.mci, 1)} mCi ({nf(p.mci * MCI_A_GBQ, 2)} GBq)</p>
                      <p className="text-muted-foreground">{INDICACIONES[p.indicacion].nombre}</p>
                    </div>
                  );
                }} />
              {[30, 100, 150].map((y) => <ReferenceLine key={y} y={y} stroke="#94a3b8" strokeDasharray="4 4" />)}
              {(Object.keys(INDICACIONES) as Indicacion[]).map((id) => (porInd[id]?.length ? (
                <Scatter key={id} name={INDICACIONES[id].corto} data={porInd[id]} fill={INDICACIONES[id].color} />
              ) : null))}
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </ScatterChart>
          </ResponsiveContainer>
        </Tarjeta>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Tarjeta titulo="Retratamientos y actividad acumulada" subtitulo={`Pacientes con más de una administración. Umbral de evaluación: ${UMBRAL_ACUMULADA_MCI} mCi (22,2 GBq) acumulados`}
          accion={<Link href="/i131/registros" className="text-xs font-medium text-accent hover:underline">Ver registros</Link>}>
          {a.retratamientos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Ningún paciente con más de una administración en el período.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="py-2 text-left font-medium">Paciente</th>
                    <th className="py-2 text-right font-medium">Terapias</th>
                    <th className="py-2 text-left font-medium pl-3">Fechas</th>
                    <th className="py-2 text-right font-medium">Acumulada</th>
                  </tr>
                </thead>
                <tbody>
                  {a.retratamientos.map((r) => (
                    <tr key={r.clave} className="border-b border-border last:border-0">
                      <td className="py-2">{r.paciente}</td>
                      <td className="py-2 text-right tabular-nums">{r.n}</td>
                      <td className="py-2 pl-3 text-xs text-muted-foreground">{r.fechas.map(fmtFecha).join(" · ")}</td>
                      <td className={clsx("py-2 text-right font-semibold tabular-nums", r.acumuladaMci >= UMBRAL_ACUMULADA_MCI && "text-danger")}>
                        {nf(r.acumuladaMci)} mCi
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">El paciente se identifica por RUN; si no hay RUN, por nombre. Registrar el RUN mejora esta trazabilidad.</p>
        </Tarjeta>

        <Tarjeta titulo="Administraciones por mes" subtitulo="Mapa de calor año × mes">
          <div className="overflow-x-auto">
            <table className="w-full text-center text-xs">
              <thead>
                <tr className="text-muted-foreground">
                  <th className="px-1 py-1 text-left font-medium">Año</th>
                  {["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"].map((m, i) => <th key={i} className="px-1 py-1 font-medium">{m}</th>)}
                  <th className="px-1 py-1 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {a.heatmap.years.map((y) => {
                  let total = 0;
                  return (
                    <tr key={y}>
                      <td className="px-1 py-1 text-left font-medium">{y}</td>
                      {Array.from({ length: 12 }, (_, i) => {
                        const clave = `${y}-${String(i + 1).padStart(2, "0")}`;
                        const n = a.heatmap.celdas[clave] ?? 0;
                        total += n;
                        const alpha = n ? 0.15 + 0.85 * (n / a.heatmap.max) : 0;
                        return (
                          <td key={i} className="p-0.5">
                            <div className={clsx("flex h-8 items-center justify-center rounded tabular-nums", !meses.has(clave) && "bg-muted/40", alpha > 0.55 ? "text-white" : "text-foreground")}
                              style={n ? { background: `rgba(0,116,129,${alpha})` } : undefined} title={`${n} administraciones`}>
                              {n || ""}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-1 py-1 text-right font-semibold tabular-nums">{total}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      </div>
    </div>
  );
}
