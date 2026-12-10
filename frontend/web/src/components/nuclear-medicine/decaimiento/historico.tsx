"use client";

/**
 * Comparación histórica de las curvas medidas: semanal, mensual o anual.
 * T½ efectiva y desviación por período, y superposición de semanas.
 */
import * as React from "react";
import Link from "next/link";
import { clsx } from "clsx";
import {
  ResponsiveContainer, ComposedChart, LineChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ReferenceArea, Scatter,
} from "recharts";
import { CalendarRange, TrendingDown, Target, AlertTriangle, ArrowRight } from "lucide-react";
import {
  analizarSerie, agrupar, isotopo, fmt, fmtPct, fmtTiempo, semanaIso, type Periodo, type ResumenSerie, type Analisis,
} from "@/lib/decaimiento";
import type { Serie } from "@/lib/decaimiento-db";
import { inputCls } from "@/components/residuos/residuos-formularios";
import { Seccion, Segmentado, EstadoChip, Leyenda, CajaTooltip, COLOR, colorCategoria, fechaHora } from "./comun";
import { useSeries } from "./datos";
import { nombreSerie } from "./curva-medida";

type Fila = { s: Serie; a: Analisis; r: ResumenSerie };

export function HistoricoDecaimiento() {
  const { series, error } = useSeries();
  const [iso, setIso] = React.useState<string>("");
  const [periodo, setPeriodo] = React.useState<Periodo>("semana");
  const [comparar, setComparar] = React.useState<number[]>([]);

  const isotoposPresentes = React.useMemo(() => [...new Set((series ?? []).map((s) => s.isotopo))], [series]);
  React.useEffect(() => {
    if (!iso && isotoposPresentes.length) setIso(isotoposPresentes.includes("Mo-99") ? "Mo-99" : isotoposPresentes[0]!);
  }, [iso, isotoposPresentes]);

  const filas: Fila[] = React.useMemo(() => (series ?? [])
    .filter((s) => s.isotopo === iso)
    .map((s) => {
      const a = analizarSerie(s, s.mediciones);
      const tEf = a.ajuste && Number.isFinite(a.ajuste.tMediaH) && a.ajuste.tMediaH > 0 ? a.ajuste.tMediaH : null;
      return { s, a, r: { id: s.id, isotopo: s.isotopo, semana_inicio: s.semana_inicio, t_media_h: s.t_media_h, n: a.puntos.length, tMediaEf: tEf, difTMedia: a.difTMedia, desvMedia: a.desvMedia, desvMaxAbs: a.desvMaxAbs } };
    })
    .sort((x, y) => x.s.semana_inicio.localeCompare(y.s.semana_inicio)), [series, iso]);

  // Por defecto se comparan las 3 semanas más recientes con mediciones.
  React.useEffect(() => {
    setComparar(filas.filter((f) => f.a.puntos.length).slice(-3).map((f) => f.s.id));
  }, [filas]);

  const grupos = React.useMemo(() => agrupar(filas.map((f) => f.r), periodo), [filas, periodo]);
  const nominal = filas[0]?.s.t_media_h ?? (isotopo(iso) ? null : null);
  const tol = filas.length ? filas[filas.length - 1]!.s.tolerancia : 5;

  if (!series) return <p className="py-16 text-center text-sm text-muted-foreground">Cargando historial…</p>;
  if (!series.length) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-14 text-center">
        <CalendarRange className="mx-auto h-8 w-8 text-accent" />
        <p className="mt-3 font-semibold">Aún no hay semanas registradas</p>
        <p className="mt-1 text-sm text-muted-foreground">Cuando registre sus mediciones diarias, aquí podrá compararlas por semana, mes y año.</p>
        <Link href="/nuclear-medicine/decaimiento/curva" className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          Ir a curva medida <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  const conDatos = filas.filter((f) => f.a.puntos.length);
  const tEfs = conDatos.map((f) => f.r.tMediaEf).filter((x): x is number => x != null);
  const tEfProm = tEfs.length ? tEfs.reduce((a, b) => a + b, 0) / tEfs.length : null;
  const devs = conDatos.map((f) => f.r.desvMedia).filter((x): x is number => x != null);
  const devProm = devs.length ? devs.reduce((a, b) => a + b, 0) / devs.length : null;
  const fuera = conDatos.filter((f) => f.a.estado === "fuera").length;
  const nomPeriodo = { semana: "semana", mes: "mes", anio: "año" }[periodo];

  return (
    <div className="space-y-5">
      {error ? <p role="alert" className="rounded-md border border-danger/30 bg-danger-subtle px-4 py-2 text-sm text-danger">{error}</p> : null}

      {/* Filtros, en una fila sobre los gráficos */}
      <div className="flex flex-wrap items-end gap-4">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Radioisótopo</span>
          <select className={clsx(inputCls, "min-w-[200px]")} value={iso} onChange={(e) => setIso(e.target.value)}>
            {isotoposPresentes.map((i) => <option key={i} value={i}>{isotopo(i)?.nombre ?? i} ({i})</option>)}
          </select>
        </label>
        <div className="text-sm">
          <span className="mb-1 block font-medium">Agrupar por</span>
          <Segmentado etiqueta="Agrupar por" valor={periodo} onChange={setPeriodo} opciones={[{ id: "semana", label: "Semana" }, { id: "mes", label: "Mes" }, { id: "anio", label: "Año" }]} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={CalendarRange} titulo="Semanas registradas" valor={String(filas.length)} detalle={`${conDatos.reduce((a, f) => a + f.a.puntos.length, 0)} mediciones en total`} />
        <Kpi icon={TrendingDown} titulo="T½ efectiva promedio" valor={tEfProm ? fmtTiempo(tEfProm, "h") : "—"}
          detalle={nominal ? <>Nominal {fmtTiempo(nominal, "h")} · {fmtPct(tEfProm ? ((tEfProm - nominal) / nominal) * 100 : null)}</> : undefined} />
        <Kpi icon={Target} titulo="Desviación media global" valor={fmtPct(devProm)} detalle="Promedio de las semanas (medida vs esperada)" />
        <Kpi icon={AlertTriangle} titulo="Semanas fuera de tolerancia" valor={String(fuera)} tono={fuera ? "fuera" : undefined}
          detalle={conDatos.length ? `de ${conDatos.length} con mediciones` : "Sin mediciones"} />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <GraficoTMedia grupos={grupos} nominal={nominal} tol={tol} periodo={nomPeriodo} />
        <GraficoDesv grupos={grupos} tol={tol} periodo={nomPeriodo} />
      </div>

      <Superposicion filas={filas.filter((f) => comparar.includes(f.s.id))} nominal={nominal} />

      <Seccion titulo={`Resumen por ${nomPeriodo}`} descripcion="Promedios de las semanas de cada período; la desviación máxima es la mayor de todas sus mediciones.">
        <div className="-mx-5 -my-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Período</th>
                <th className="px-3 py-2.5 text-right font-semibold">Semanas</th>
                <th className="px-3 py-2.5 text-right font-semibold">Mediciones</th>
                <th className="px-3 py-2.5 text-right font-semibold">T½ efectiva</th>
                <th className="px-3 py-2.5 text-right font-semibold">Dif. vs nominal</th>
                <th className="px-3 py-2.5 text-right font-semibold">Desv. media</th>
                <th className="px-5 py-2.5 text-right font-semibold">Desv. máx.</th>
              </tr>
            </thead>
            <tbody>
              {[...grupos].reverse().map((g) => (
                <tr key={g.clave} className="border-b border-border/70 last:border-0 hover:bg-muted/40">
                  <td className="px-5 py-2.5 font-medium">{g.etiqueta}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{g.series}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{g.mediciones}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{g.tMediaEf ? fmtTiempo(g.tMediaEf, "h") : "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmtPct(g.difTMedia)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmtPct(g.desvMedia)}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{g.desvMaxAbs == null ? "—" : `${fmt(g.desvMaxAbs, 3)} %`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccion>

      <Seccion titulo="Semanas registradas" descripcion="Marque hasta 4 semanas para superponer sus curvas.">
        <div className="-mx-5 -my-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Comparar</th>
                <th className="px-3 py-2.5 font-semibold">Semana</th>
                <th className="px-3 py-2.5 font-semibold">Generador / lote</th>
                <th className="px-3 py-2.5 text-right font-semibold">Med.</th>
                <th className="px-3 py-2.5 text-right font-semibold">T½ efectiva</th>
                <th className="px-3 py-2.5 text-right font-semibold">Desv. media</th>
                <th className="px-3 py-2.5 font-semibold">Estado</th>
                <th className="px-5 py-2.5"><span className="sr-only">Abrir</span></th>
              </tr>
            </thead>
            <tbody>
              {[...filas].reverse().map((f) => {
                const idx = comparar.indexOf(f.s.id);
                const marcado = idx >= 0;
                const color = marcado ? colorCategoria(ordenComparacion(filas, comparar).indexOf(f.s.id)) : undefined;
                return (
                  <tr key={f.s.id} className="border-b border-border/70 last:border-0 hover:bg-muted/40">
                    <td className="px-5 py-2.5">
                      <label className="inline-flex items-center gap-2">
                        <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--accent))]" checked={marcado} disabled={!marcado && (comparar.length >= 4 || !f.a.puntos.length)}
                          onChange={() => setComparar((c) => (marcado ? c.filter((x) => x !== f.s.id) : [...c, f.s.id]))} aria-label={`Comparar ${nombreSerie(f.s)}`} />
                        {color ? <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} /> : null}
                      </label>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium">S{semanaIso(f.s.semana_inicio).semana} · {f.s.semana_inicio.split("-").reverse().join("-")}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{[f.s.generador, f.s.lote].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{f.a.puntos.length}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{f.r.tMediaEf ? fmtTiempo(f.r.tMediaEf, "h") : "—"} <span className="text-xs text-muted-foreground">{f.r.difTMedia != null ? `(${fmtPct(f.r.difTMedia)})` : ""}</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmtPct(f.r.desvMedia)}</td>
                    <td className="px-3 py-2.5"><EstadoChip estado={f.a.estado} /></td>
                    <td className="px-5 py-2.5 text-right">
                      <Link href={`/nuclear-medicine/decaimiento/curva?serie=${f.s.id}`} className="text-sm font-medium text-accent hover:underline">Abrir</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Seccion>
    </div>
  );
}

/** Color fijo por orden cronológico de las semanas marcadas (no por orden de clic). */
function ordenComparacion(filas: Fila[], ids: number[]): number[] {
  return filas.filter((f) => ids.includes(f.s.id)).map((f) => f.s.id);
}

function Kpi({ icon: Icon, titulo, valor, detalle, tono }: { icon: React.ElementType; titulo: string; valor: string; detalle?: React.ReactNode; tono?: "fuera" }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{titulo}</span>
        <Icon className={clsx("h-5 w-5", tono === "fuera" ? "text-danger" : "text-accent")} aria-hidden />
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight">{valor}</p>
      {detalle ? <div className="mt-1 text-xs text-muted-foreground">{detalle}</div> : null}
    </div>
  );
}

type G = ReturnType<typeof agrupar>[number];

function GraficoTMedia({ grupos, nominal, tol, periodo }: { grupos: G[]; nominal: number | null; tol: number; periodo: string }) {
  const datos = grupos.filter((g) => g.tMediaEf != null);
  return (
    <Seccion titulo={`T½ efectiva por ${periodo}`} descripcion={nominal ? `Horas. Línea: T½ nominal ${fmtTiempo(nominal, "h")}; banda ±${fmt(tol)} %.` : "Horas."}>
      {!datos.length ? <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">Se necesitan semanas con al menos 2 mediciones.</p> : (
        <div className="h-64">
          <ResponsiveContainer>
            <LineChart data={datos} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid stroke={COLOR.grilla} vertical={false} />
              <XAxis dataKey="etiqueta" tick={{ fontSize: 11, fill: COLOR.eje }} axisLine={{ stroke: COLOR.grilla }} tickLine={false} />
              <YAxis domain={["auto", "auto"]} tickFormatter={(v) => fmt(v, 3)} tick={{ fontSize: 11, fill: COLOR.eje }} width={52} axisLine={false} tickLine={false} />
              {nominal ? <ReferenceArea y1={nominal * (1 - tol / 100)} y2={nominal * (1 + tol / 100)} fill={COLOR.teorica} fillOpacity={0.08} stroke="none" /> : null}
              {nominal ? <ReferenceLine y={nominal} stroke={COLOR.teorica} strokeDasharray="6 4" strokeWidth={2} label={{ value: "Nominal", position: "insideTopRight", fontSize: 11, fill: "hsl(var(--foreground))" }} /> : null}
              <Tooltip cursor={{ stroke: COLOR.eje, strokeWidth: 1 }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const g = payload[0]!.payload as G;
                return <CajaTooltip titulo={g.etiqueta} filas={[
                  { color: COLOR.medida, label: "T½ efectiva", valor: fmtTiempo(g.tMediaEf, "h") },
                  { label: "Dif. vs nominal", valor: fmtPct(g.difTMedia) },
                  { label: "Semanas", valor: String(g.series) },
                ]} />;
              }} />
              <Line dataKey="tMediaEf" stroke={COLOR.medida} strokeWidth={2} dot={{ r: 4.5, fill: COLOR.medida, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Seccion>
  );
}

function GraficoDesv({ grupos, tol, periodo }: { grupos: G[]; tol: number; periodo: string }) {
  const datos = grupos.filter((g) => g.desvMedia != null);
  const max = Math.ceil((Math.max(tol * 2, ...datos.map((g) => Math.max(Math.abs(g.desvMedia ?? 0), g.desvMaxAbs ?? 0))) * 1.1) / tol) * tol;
  const ticks = Array.from({ length: Math.round((2 * max) / tol) + 1 }, (_, i) => -max + i * tol);
  return (
    <Seccion titulo={`Desviación medida vs esperada por ${periodo}`} descripcion={`Barra: desviación media; punto: desviación máxima absoluta. Líneas: ±${fmt(tol)} %.`}>
      {!datos.length ? <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">Sin mediciones.</p> : (
        <div className="h-64">
          <ResponsiveContainer>
            <ComposedChart data={datos} margin={{ top: 10, right: 16, left: 0, bottom: 4 }} barCategoryGap="35%">
              <CartesianGrid stroke={COLOR.grilla} vertical={false} />
              <XAxis dataKey="etiqueta" tick={{ fontSize: 11, fill: COLOR.eje }} axisLine={{ stroke: COLOR.grilla }} tickLine={false} />
              <YAxis domain={[-max, max]} ticks={ticks.length <= 13 ? ticks : undefined} tickFormatter={(v) => `${fmt(v, 2)} %`} tick={{ fontSize: 11, fill: COLOR.eje }} width={56} axisLine={false} tickLine={false} />
              <ReferenceLine y={0} stroke={COLOR.eje} />
              <ReferenceLine y={tol} stroke="hsl(var(--success))" strokeDasharray="4 3" />
              <ReferenceLine y={-tol} stroke="hsl(var(--success))" strokeDasharray="4 3" />
              <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const g = payload[0]!.payload as G;
                return <CajaTooltip titulo={g.etiqueta} filas={[
                  { color: COLOR.medida, label: "Desv. media", valor: fmtPct(g.desvMedia) },
                  { label: "Desv. máx.", valor: g.desvMaxAbs == null ? "—" : `${fmt(g.desvMaxAbs, 3)} %` },
                  { label: "Mediciones", valor: String(g.mediciones) },
                ]} />;
              }} />
              <Bar dataKey="desvMedia" fill={COLOR.medida} radius={[4, 4, 4, 4]} maxBarSize={32} isAnimationActive={false} />
              <Scatter dataKey="desvMaxAbs" fill={COLOR.teorica} isAnimationActive={false} shape={(p: { cx?: number; cy?: number }) => <circle cx={p.cx} cy={p.cy} r={4.5} fill={COLOR.teorica} stroke="#fff" strokeWidth={2} />} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </Seccion>
  );
}

/** Curvas de varias semanas normalizadas a su actividad de referencia (A/A_ref, %). */
function Superposicion({ filas, nominal }: { filas: Fila[]; nominal: number | null }) {
  const finD = 7;
  const lN = nominal ? Math.LN2 / nominal : null;
  const datos = Array.from({ length: 57 }, (_, i) => {
    const d = (finD * i) / 56, h = d * 24;
    const o: Record<string, number | null> = { d, nom: lN ? 100 * Math.exp(-lN * h) : null };
    filas.forEach((f) => {
      o[`s${f.s.id}`] = f.a.ajuste ? (100 * f.a.ajuste.a0 * Math.exp(-f.a.ajuste.lambdaH * h)) / f.s.a0 : null;
    });
    return o;
  });
  const nombre = (f: Fila) => `S${semanaIso(f.s.semana_inicio).semana}/${semanaIso(f.s.semana_inicio).anio}`;
  return (
    <Seccion titulo="Comparación de semanas superpuestas" descripcion="Actividad relativa a la referencia de cada semana (%), por día. Puntos: mediciones; líneas: ajuste de cada semana.">
      {!filas.length ? <p className="py-10 text-center text-sm text-muted-foreground">Marque semanas en la tabla inferior para compararlas.</p> : (
        <>
          <Leyenda items={[
            ...(nominal ? [{ color: COLOR.teorica, label: "Teórica nominal", tipo: "discontinua" as const }] : []),
            ...filas.map((f, i) => ({ color: colorCategoria(i), label: `${nombre(f)}${f.a.ajuste ? ` · T½ ${fmtTiempo(f.a.ajuste.tMediaH, "h")}` : ""}`, tipo: "linea" as const })),
          ]} />
          <div className="mt-3 h-72">
            <ResponsiveContainer>
              <ComposedChart data={datos} margin={{ top: 10, right: 16, left: 0, bottom: 18 }}>
                <CartesianGrid stroke={COLOR.grilla} vertical={false} />
                <XAxis dataKey="d" type="number" domain={[0, finD]} ticks={[0, 1, 2, 3, 4, 5, 6, 7]} tick={{ fontSize: 11, fill: COLOR.eje }} axisLine={{ stroke: COLOR.grilla }} tickLine={false}
                  label={{ value: "Días desde la referencia", position: "insideBottom", offset: -10, fontSize: 11, fill: COLOR.eje }} />
                <YAxis domain={[0, 100]} tickFormatter={(v) => `${v} %`} tick={{ fontSize: 11, fill: COLOR.eje }} width={52} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ stroke: COLOR.eje, strokeWidth: 1 }} content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pl = payload[0]!.payload as Record<string, number | null> & { m?: { f: Fila; fecha: string; rel: number; dev: number } };
                  if (pl.m) return <CajaTooltip titulo={`${nombre(pl.m.f)} · ${fechaHora(pl.m.fecha)}`} filas={[{ label: "Relativa", valor: `${fmt(pl.m.rel, 4)} %` }, { label: "Desviación", valor: fmtPct(pl.m.dev) }]} />;
                  return <CajaTooltip titulo={`Día ${fmt(pl.d ?? 0, 3)}`} filas={[
                    ...(pl.nom != null ? [{ color: COLOR.teorica, label: "Nominal", valor: `${fmt(pl.nom, 4)} %` }] : []),
                    ...filas.map((f, i) => ({ color: colorCategoria(i), label: nombre(f), valor: pl[`s${f.s.id}`] != null ? `${fmt(pl[`s${f.s.id}`], 4)} %` : "—" })),
                  ]} />;
                }} />
                {nominal ? <Line dataKey="nom" stroke={COLOR.teorica} strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={false} isAnimationActive={false} /> : null}
                {filas.map((f, i) => f.a.ajuste ? <Line key={f.s.id} dataKey={`s${f.s.id}`} stroke={colorCategoria(i)} strokeWidth={2} dot={false} activeDot={false} isAnimationActive={false} /> : null)}
                {filas.map((f, i) => (
                  <Scatter key={`p${f.s.id}`} isAnimationActive={false}
                    data={f.a.puntos.map((p) => ({ d: p.tH / 24, rel: (100 * p.actividad) / f.s.a0, m: { f, fecha: p.fecha_hora, rel: (100 * p.actividad) / f.s.a0, dev: p.desviacion } }))}
                    dataKey="rel" shape={(p: { cx?: number; cy?: number }) => <circle cx={p.cx} cy={p.cy} r={4.5} fill={colorCategoria(i)} stroke="#fff" strokeWidth={2} />} />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Seccion>
  );
}
