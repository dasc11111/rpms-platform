"use client";

// Dashboard de vigilancia radiológica de área (contaminación superficial).
// Se calcula en el navegador a partir de contamination_records, con filtros de
// período y área. Niveles respecto del nivel derivado configurado por
// radionúclido (contamination_limits): Registro / Investigación / Intervención.

import { useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Gauge,
  Info,
  Loader2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MESES, type Clasificacion, type ContaminationRecord } from "@/lib/contamination";

type Periodo = "30" | "90" | "365" | "todo";
type AreaFiltro = "TODAS" | "LABORATORIO" | "SALA DE PACIENTES";

// Paleta categórica validada (slots 1 y 2) y paleta de estado fija.
const AREA_COLOR: Record<string, string> = {
  LABORATORIO: "#257de0",
  "SALA DE PACIENTES": "#f47230",
};
const AREA_LABEL: Record<string, string> = {
  LABORATORIO: "Laboratorio",
  "SALA DE PACIENTES": "Sala de pacientes",
};

const NIVELES: { key: Clasificacion; label: string; color: string }[] = [
  { key: "sin_contaminacion", label: "Normal", color: "#0aac23" },
  { key: "bajo_referencia", label: "Registro", color: "#fbb315" },
  { key: "cercano_limite", label: "Investigación", color: "#f18a59" },
  { key: "sobre_limite", label: "Intervención", color: "#dc3c3d" },
];
const NIVEL_BY_KEY = Object.fromEntries(NIVELES.map((n) => [n.key, n])) as Record<
  Clasificacion,
  (typeof NIVELES)[number]
>;

type Limit = { radionuclido: string; pct_registro: number; pct_investigacion: number; pct_intervencion: number };

function n(v: unknown): number {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

function fmt(v: number, d = 1): string {
  return v.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d });
}

function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function fmtShort(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}`;
}

function daysBetween(aIso: string, b: Date): number {
  const a = new Date(aIso.slice(0, 10) + "T00:00:00");
  const bb = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((bb.getTime() - a.getTime()) / 86400000);
}

function businessDays(fromIso: string, to: Date): number {
  const d = new Date(fromIso + "T00:00:00");
  let c = 0;
  while (d <= to) {
    const w = d.getDay();
    if (w !== 0 && w !== 6) c++;
    d.setDate(d.getDate() + 1);
  }
  return c;
}

function isoOf(d: Date): string {
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function SurveillanceDashboard({ version }: { version: number }) {
  const [records, setRecords] = useState<ContaminationRecord[]>([]);
  const [limits, setLimits] = useState<Limit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>("90");
  const [area, setArea] = useState<AreaFiltro>("TODAS");

  useEffect(() => {
    let cancel = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const all: ContaminationRecord[] = [];
        for (let page = 1; page <= 20; page++) {
          const r = await fetch(`/api/contamination?pageSize=500&page=${page}&sort=monitor_date&dir=desc`);
          if (!r.ok) throw new Error(String(r.status));
          const j = await r.json();
          all.push(...((j?.rows ?? []) as ContaminationRecord[]));
          if (all.length >= (j?.total ?? 0) || (j?.rows ?? []).length === 0) break;
        }
        const l = await fetch("/api/contamination/limits").then((x) => x.json()).catch(() => ({ rows: [] }));
        if (!cancel) {
          setRecords(all);
          setLimits((l?.rows ?? []) as Limit[]);
        }
      } catch {
        if (!cancel) setError("No se pudieron cargar las mediciones.");
      } finally {
        if (!cancel) setLoading(false);
      }
    }
    load();
    return () => {
      cancel = true;
    };
  }, [version]);

  const today = useMemo(() => new Date(), []);

  // Ventana del período: se ancla en la última medición si es anterior a hoy,
  // para que un período sin datos recientes no aparezca vacío.
  const { desde, hasta } = useMemo(() => {
    const last = records[0]?.monitor_date?.slice(0, 10);
    const end = last && new Date(last + "T00:00:00") < today ? new Date(last + "T00:00:00") : today;
    if (periodo === "todo") {
      const first = records[records.length - 1]?.monitor_date?.slice(0, 10) ?? isoOf(end);
      return { desde: first, hasta: end };
    }
    const start = new Date(end);
    start.setDate(start.getDate() - Number(periodo) + 1);
    return { desde: isoOf(start), hasta: end };
  }, [records, periodo, today]);

  const rows = useMemo(
    () =>
      records.filter((r) => {
        const d = r.monitor_date?.slice(0, 10) ?? "";
        if (d < desde || d > isoOf(hasta)) return false;
        if (area !== "TODAS" && (r.area ?? "").toUpperCase() !== area) return false;
        return true;
      }),
    [records, desde, hasta, area]
  );

  const lim = limits.find((l) => l.radionuclido === "TC-99M") ?? {
    pct_registro: 5,
    pct_investigacion: 30,
    pct_intervencion: 50,
  };

  const kpi = useMemo(() => {
    const dias = new Set(rows.map((r) => r.monitor_date.slice(0, 10)));
    const puntos = new Set(rows.map((r) => `${r.area}|${r.punto_medicion.toLowerCase()}`));
    const sobreInv = rows.filter((r) => r.clasificacion === "cercano_limite" || r.clasificacion === "sobre_limite");
    const conformes = rows.length - sobreInv.length;
    let max: ContaminationRecord | null = null;
    for (const r of rows) if (!max || n(r.pct_limite) > n(max.pct_limite)) max = r;
    const pendientes = sobreInv.filter((r) => r.conteo_post_limpieza_cps === null || r.conteo_post_limpieza_cps === undefined);
    const habiles = businessDays(desde, hasta);
    return {
      n: rows.length,
      dias: dias.size,
      puntos: puntos.size,
      conformidad: rows.length ? (conformes / rows.length) * 100 : 100,
      sobreInv,
      pendientes,
      max,
      cobertura: habiles ? Math.min(100, (dias.size / habiles) * 100) : 0,
      habiles,
    };
  }, [rows, desde, hasta]);

  const ultimas = useMemo(() => {
    const out: { area: string; fecha: string | null; dias: number | null }[] = [];
    for (const a of ["LABORATORIO", "SALA DE PACIENTES"]) {
      const r = records.find((x) => (x.area ?? "").toUpperCase() === a);
      out.push({ area: a, fecha: r?.monitor_date?.slice(0, 10) ?? null, dias: r ? daysBetween(r.monitor_date, today) : null });
    }
    return out;
  }, [records, today]);

  // Tendencia: máximo diario del % del nivel derivado, una serie por área.
  const tendencia = useMemo(() => {
    const map = new Map<string, Record<string, number | string>>();
    for (const r of rows) {
      const d = r.monitor_date.slice(0, 10);
      const a = (r.area ?? "").toUpperCase();
      const row = map.get(d) ?? { fecha: d };
      row[a] = Math.max(n(row[a]), n(r.pct_limite));
      map.set(d, row);
    }
    return Array.from(map.values()).sort((x, y) => (String(x.fecha) < String(y.fecha) ? -1 : 1));
  }, [rows]);

  const areasEnDatos = useMemo(
    () => ["LABORATORIO", "SALA DE PACIENTES"].filter((a) => rows.some((r) => (r.area ?? "").toUpperCase() === a)),
    [rows]
  );

  const maxTrend = Math.max(0, ...rows.map((r) => n(r.pct_limite)));
  const yTop = Math.max(10, Math.ceil((maxTrend * 1.25) / 5) * 5);

  // Por punto: máximo y promedio del % del nivel derivado.
  const porPunto = useMemo(() => {
    const map = new Map<string, { punto: string; area: string; max: number; sum: number; c: number; clas: Clasificacion }>();
    for (const r of rows) {
      const k = `${r.area}|${r.punto_medicion.toLowerCase()}`;
      const p = n(r.pct_limite);
      const cur = map.get(k) ?? { punto: r.punto_medicion, area: (r.area ?? "").toUpperCase(), max: -1, sum: 0, c: 0, clas: r.clasificacion };
      if (p > cur.max) {
        cur.max = p;
        cur.clas = r.clasificacion;
      }
      cur.sum += p;
      cur.c++;
      map.set(k, cur);
    }
    return Array.from(map.values())
      .map((x) => ({ ...x, prom: x.c ? x.sum / x.c : 0 }))
      .sort((a, b) => b.max - a.max);
  }, [rows]);

  // Distribución mensual por nivel.
  const mensual = useMemo(() => {
    const map = new Map<string, Record<string, number | string>>();
    for (const r of rows) {
      const k = `${r.monitor_year}-${String(r.monitor_month).padStart(2, "0")}`;
      const row = map.get(k) ?? { mes: `${MESES[r.monitor_month - 1]?.slice(0, 3)} ${String(r.monitor_year).slice(2)}`, k };
      row[r.clasificacion] = n(row[r.clasificacion]) + 1;
      map.set(k, row);
    }
    return Array.from(map.values()).sort((a, b) => (String(a.k) < String(b.k) ? -1 : 1));
  }, [rows]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-border bg-surface py-16 text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Cargando indicadores…
      </div>
    );
  }
  if (error) {
    return <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</div>;
  }

  const estadoGlobal =
    kpi.sobreInv.some((r) => r.clasificacion === "sobre_limite")
      ? { label: "Intervención requerida", icon: AlertOctagon, cls: "border-red-300 bg-red-50 text-red-900" }
      : kpi.pendientes.length
        ? { label: "Investigación pendiente", icon: AlertTriangle, cls: "border-amber-300 bg-amber-50 text-amber-900" }
        : { label: "Bajo control", icon: ShieldCheck, cls: "border-emerald-300 bg-emerald-50 text-emerald-900" };

  return (
    <div className="space-y-4">
      {/* Filtros: una fila sobre los gráficos */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            value={periodo}
            onChange={(v) => setPeriodo(v as Periodo)}
            options={[
              ["30", "30 días"],
              ["90", "90 días"],
              ["365", "12 meses"],
              ["todo", "Todo"],
            ]}
          />
          <Segmented
            value={area}
            onChange={(v) => setArea(v as AreaFiltro)}
            options={[
              ["TODAS", "Ambas áreas"],
              ["LABORATORIO", "Laboratorio"],
              ["SALA DE PACIENTES", "Sala de pacientes"],
            ]}
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {fmtDate(desde)} – {fmtDate(isoOf(hasta))} · Tc-99m · nivel derivado 37 Bq/cm²
        </span>
      </div>

      {/* Estado y última vigilancia */}
      <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr_1fr]">
        <div className={`flex items-center gap-3 rounded-lg border px-4 py-3 ${estadoGlobal.cls}`}>
          <estadoGlobal.icon className="h-7 w-7 shrink-0" />
          <div>
            <div className="text-xs font-medium uppercase tracking-wide opacity-80">Estado del período</div>
            <div className="text-lg font-semibold">{estadoGlobal.label}</div>
            <div className="text-xs opacity-80">
              {kpi.sobreInv.length
                ? `${kpi.sobreInv.length} medición(es) sobre el nivel de investigación, ${kpi.pendientes.length} sin control post-limpieza.`
                : `Ninguna medición sobre el nivel de investigación (${lim.pct_investigacion} %).`}
            </div>
          </div>
        </div>
        {ultimas.map((u) => {
          const atrasada = u.dias === null || u.dias > 7;
          return (
            <div key={u.area} className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-sm">
              <span className="h-10 w-1 rounded-full" style={{ background: AREA_COLOR[u.area] }} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="text-xs text-muted-foreground">Última vigilancia · {AREA_LABEL[u.area]}</div>
                <div className="text-lg font-semibold tabular-nums">{u.fecha ? fmtDate(u.fecha) : "Sin registros"}</div>
              </div>
              {u.dias !== null && (
                <span
                  className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${
                    atrasada ? "border-amber-300 bg-amber-50 text-amber-900" : "border-emerald-300 bg-emerald-50 text-emerald-900"
                  }`}
                >
                  {atrasada ? <Clock className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                  {u.dias === 0 ? "hoy" : `hace ${u.dias} d`}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={Gauge} label="Mediciones" value={kpi.n.toLocaleString("es-CL")} hint={`${kpi.puntos} puntos`} />
        <Kpi
          icon={CalendarCheck2}
          label="Cobertura"
          value={`${fmt(kpi.cobertura, 0)} %`}
          hint={`${kpi.dias} de ${kpi.habiles} días hábiles`}
        />
        <Kpi
          icon={ShieldCheck}
          label="Conformidad"
          value={`${fmt(kpi.conformidad, 1)} %`}
          hint={`bajo ${lim.pct_investigacion} % del nivel derivado`}
        />
        <Kpi
          icon={AlertTriangle}
          label="Sobre investigación"
          value={String(kpi.sobreInv.length)}
          hint={kpi.pendientes.length ? `${kpi.pendientes.length} pendiente${kpi.pendientes.length === 1 ? "" : "s"}` : "sin pendientes"}
          tone={kpi.sobreInv.length ? "warn" : undefined}
        />
        <Kpi
          icon={MapPin}
          label="Máximo del período"
          value={kpi.max ? `${fmt(n(kpi.max.actividad_bq_cm2), 2)} Bq/cm²` : "—"}
          hint={kpi.max ? `${kpi.max.punto_medicion} · ${fmtShort(kpi.max.monitor_date)} · ${fmt(n(kpi.max.pct_limite), 1)} %` : ""}
        />
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-10 text-center text-sm text-muted-foreground">
          No hay mediciones en este período.
        </div>
      ) : (
        <>
          {/* Tendencia */}
          <Card
            title="Tendencia diaria · máximo del % del nivel derivado"
            subtitle={`Líneas de referencia: registro ${lim.pct_registro} %, investigación ${lim.pct_investigacion} %, intervención ${lim.pct_intervencion} % (solo se dibujan las que caen dentro de la escala).`}
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={tendencia} margin={{ top: 8, right: 110, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="0" vertical={false} />
                  <XAxis
                    dataKey="fecha"
                    tickFormatter={fmtShort}
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={{ stroke: "hsl(var(--border))" }}
                    tickLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    domain={[0, yTop]}
                    tickFormatter={(v) => `${v} %`}
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <Tooltip
                    labelFormatter={(l) => fmtDate(String(l))}
                    formatter={(v: number, name: string) => [`${fmt(Number(v), 2)} %`, AREA_LABEL[name] ?? name]}
                    contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid hsl(var(--border))" }}
                  />
                  {[
                    [lim.pct_registro, "Registro", "#fbb315"],
                    [lim.pct_investigacion, "Investigación", "#f18a59"],
                    [lim.pct_intervencion, "Intervención", "#dc3c3d"],
                  ].map(([y, label, color]) =>
                    Number(y) <= yTop ? (
                      <ReferenceLine
                        key={String(label)}
                        y={Number(y)}
                        stroke={String(color)}
                        strokeDasharray="4 4"
                        label={{ value: `${label} ${y} %`, position: "right", fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                      />
                    ) : null
                  )}
                  {areasEnDatos.map((a) => (
                    <Line
                      key={a}
                      type="linear"
                      dataKey={a}
                      name={a}
                      stroke={AREA_COLOR[a]}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }}
                      connectNulls
                    />
                  ))}
                  {areasEnDatos.length > 1 && (
                    <Legend formatter={(v) => <span className="text-xs text-foreground">{AREA_LABEL[String(v)] ?? v}</span>} />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            {/* Por punto */}
            <Card title="Puntos de medición · máximo del período" subtitle="Ordenados de mayor a menor. El color indica el nivel alcanzado.">
              <div style={{ height: Math.max(220, porPunto.length * 26 + 30) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={porPunto} layout="vertical" margin={{ top: 0, right: 48, left: 8, bottom: 0 }} barCategoryGap={4}>
                    <CartesianGrid stroke="hsl(var(--border))" horizontal={false} />
                    <XAxis
                      type="number"
                      tickFormatter={(v) => `${v} %`}
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="punto"
                      width={170}
                      tick={{ fontSize: 11, fill: "hsl(var(--foreground))" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: "hsl(var(--muted))" }}
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid hsl(var(--border))" }}
                      formatter={(v: number, _n, p) => {
                        const d = p?.payload as (typeof porPunto)[number];
                        return [
                          `${fmt(Number(v), 2)} % · promedio ${fmt(d.prom, 2)} % · ${NIVEL_BY_KEY[d.clas]?.label ?? ""}`,
                          `${AREA_LABEL[d.area] ?? d.area} · ${d.c} mediciones`,
                        ];
                      }}
                    />
                    <Bar dataKey="max" radius={[0, 4, 4, 0]} maxBarSize={18}>
                      {porPunto.map((p) => (
                        <Cell key={`${p.area}-${p.punto}`} fill={NIVEL_BY_KEY[p.clas]?.color ?? "#0aac23"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <NivelLegend />
            </Card>

            {/* Distribución mensual */}
            <Card title="Mediciones por mes y nivel" subtitle="Cantidad de mediciones clasificadas en cada nivel.">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mensual} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="30%">
                    <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                    <XAxis
                      dataKey="mes"
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      axisLine={{ stroke: "hsl(var(--border))" }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      axisLine={false}
                      tickLine={false}
                      width={40}
                    />
                    <Tooltip
                      cursor={{ fill: "hsl(var(--muted))" }}
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid hsl(var(--border))" }}
                      formatter={(v: number, name: string) => [v, NIVEL_BY_KEY[name as Clasificacion]?.label ?? name]}
                    />
                    {NIVELES.map((nv, i) => (
                      <Bar
                        key={nv.key}
                        dataKey={nv.key}
                        stackId="n"
                        fill={nv.color}
                        stroke="#ffffff"
                        strokeWidth={1}
                        radius={i === NIVELES.length - 1 ? [4, 4, 0, 0] : 0}
                        maxBarSize={40}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <NivelLegend />
            </Card>
          </div>

          {/* Eventos */}
          <Card
            title="Eventos sobre el nivel de investigación"
            subtitle="Cada evento requiere limpieza y nueva medición; el factor de descontaminación (FD) confirma la eficacia."
          >
            {kpi.sobreInv.length === 0 ? (
              <div className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-3 text-sm text-emerald-900">
                <CheckCircle2 className="h-4 w-4" /> Sin eventos en el período.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-muted/60 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Fecha</th>
                      <th className="px-3 py-2 text-left font-medium">Área</th>
                      <th className="px-3 py-2 text-left font-medium">Punto</th>
                      <th className="px-3 py-2 text-right font-medium">Bq/cm²</th>
                      <th className="px-3 py-2 text-right font-medium">% nivel</th>
                      <th className="px-3 py-2 text-left font-medium">Nivel</th>
                      <th className="px-3 py-2 text-right font-medium">FD</th>
                      <th className="px-3 py-2 text-left font-medium">Control post-limpieza</th>
                    </tr>
                  </thead>
                  <tbody>
                    {kpi.sobreInv.slice(0, 50).map((r) => {
                      const nv = NIVEL_BY_KEY[r.clasificacion];
                      const hecho = r.conteo_post_limpieza_cps !== null && r.conteo_post_limpieza_cps !== undefined;
                      return (
                        <tr key={r.id} className="border-t border-border">
                          <td className="px-3 py-1.5 tabular-nums">{fmtDate(r.monitor_date)}</td>
                          <td className="px-3 py-1.5">{AREA_LABEL[(r.area ?? "").toUpperCase()] ?? r.area}</td>
                          <td className="px-3 py-1.5 font-medium">{r.punto_medicion}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{fmt(n(r.actividad_bq_cm2), 2)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{fmt(n(r.pct_limite), 1)}</td>
                          <td className="px-3 py-1.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: nv?.color }} aria-hidden />
                              {nv?.label}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums">
                            {r.factor_descontaminacion ? fmt(n(r.factor_descontaminacion), 1) : "—"}
                          </td>
                          <td className="px-3 py-1.5">
                            {hecho ? (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-800">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Realizado
                                {r.pct_actividad_residual !== null ? ` · ${fmt(n(r.pct_actividad_residual), 0)} % residual` : ""}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-amber-900">
                                <Clock className="h-3.5 w-3.5" /> Pendiente
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Actividad superficial = (CPS medida − CPS fondo) / (eficiencia × área de la sonda). Los niveles se expresan como
        porcentaje del nivel derivado configurado en “Límites” (Tc-99m: 370 000 Bq/m² = 37 Bq/cm²), según OIEA SRS 63 y
        GSG-7. Cobertura = días con vigilancia / días hábiles del período.
      </p>
    </div>
  );
}

function Segmented({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="flex rounded-md border border-border bg-background p-0.5 text-xs">
      {options.map(([k, l]) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          className={`rounded px-2.5 py-1 font-medium ${value === k ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint?: string;
  tone?: "warn";
}) {
  return (
    <div
      className={`rounded-lg border px-4 py-3 shadow-sm ${tone === "warn" ? "border-amber-300 bg-amber-50" : "border-border bg-surface"}`}
    >
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-medium">{label}</span>
        <Icon className="h-4 w-4" />
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint ? <div className="mt-0.5 truncate text-xs text-muted-foreground" title={hint}>{hint}</div> : null}
    </div>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
      <h3 className="text-sm font-semibold">{title}</h3>
      {subtitle ? <p className="mb-3 text-xs text-muted-foreground">{subtitle}</p> : null}
      {children}
    </div>
  );
}

function NivelLegend() {
  return (
    <div className="mt-2 flex flex-wrap gap-3 text-xs text-foreground">
      {NIVELES.map((nv) => (
        <span key={nv.key} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: nv.color }} aria-hidden />
          {nv.label}
        </span>
      ))}
    </div>
  );
}
