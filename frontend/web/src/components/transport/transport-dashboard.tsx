"use client";

/**
 * Panel principal de «Transporte de material radiactivo».
 * Solo lectura: resume los envíos registrados con criterios de OIEA SSR-6.
 */
import * as React from "react";
import Link from "next/link";
import { clsx } from "clsx";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, PieChart, Pie, Cell,
} from "recharts";
import { DocumentosTransporte } from "@/components/transport/documentos-transporte";
import { AlertTriangle, ArrowRight, CheckCircle2, FileWarning, ShieldAlert } from "lucide-react";
import {
  CATEGORIAS, REQUISITOS, LIMITE_1M, LIMITE_SUPERFICIE, LIMITE_VEHICULO, categoriaBulto, cumple, excedeLimite,
  observaciones, itIncoherente, materialInfo, type EnvioPanel, type CategoriaBulto,
} from "@/lib/transport-panel";

type Periodo = "12m" | "anio" | "todo";
interface Datos {
  envios: EnvioPanel[];
  autorizacion: { numero: string | null; emision: string | null; vencimiento: string | null; archivo: string | null } | null;
  fechasConGuia: string[];
  conductores: number;
  oprs: number;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MCI_A_GBQ = 0.037;

function hoyIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fecha(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}-${MESES[Number(m) - 1]}-${y}`;
}
function num(v: number | null | undefined, dec = 1) {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: dec });
}
function dias(desde: string, hasta: string) {
  return Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000);
}
function percentil(xs: number[], p: number) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1));
  return s[i];
}

function Seccion({ titulo, descripcion, accion, children, className }: {
  titulo: string; descripcion?: string; accion?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={clsx("rounded-lg border border-border bg-surface", className)}>
      <header className="flex flex-wrap items-end justify-between gap-2 border-b border-border px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">{titulo}</h2>
          {descripcion ? <p className="text-xs text-muted-foreground">{descripcion}</p> : null}
        </div>
        {accion}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

function VerMas({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
      {children}<ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}

function Indicador({ titulo, valor, detalle, acento, borde, href, pequeno }: {
  titulo: string; valor: React.ReactNode; detalle: React.ReactNode; acento: string; borde?: string; href?: string; pequeno?: boolean;
}) {
  const cls = clsx("relative block overflow-hidden rounded-lg border bg-surface px-5 py-4", borde ?? "border-border", href && "transition-colors hover:bg-surface-elevated");
  const c = (
    <>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: acento }} />
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className={clsx("mt-1 font-bold tabular-nums tracking-tight", pequeno ? "text-2xl leading-10" : "text-4xl")}>{valor}</p>
      <p className="mt-1 truncate text-xs text-muted-foreground">{detalle}</p>
    </>
  );
  return href ? <Link href={href} className={cls}>{c}</Link> : <div className={cls}>{c}</div>;
}

export function TransportDashboard() {
  const [datos, setDatos] = React.useState<Datos | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [periodo, setPeriodo] = React.useState<Periodo>("12m");
  const hoy = hoyIso();

  React.useEffect(() => {
    fetch("/api/transport/panel", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.error || "No se pudieron cargar los envíos.");
        setDatos(j);
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  if (error) return <p className="rounded-md bg-danger-subtle px-4 py-3 text-sm text-danger">{error}</p>;
  if (!datos) return <p className="py-20 text-center text-sm text-muted-foreground">Cargando panel de transporte…</p>;

  return <Contenido datos={datos} hoy={hoy} periodo={periodo} setPeriodo={setPeriodo} />;
}

function Contenido({ datos, hoy, periodo, setPeriodo }: { datos: Datos; hoy: string; periodo: Periodo; setPeriodo: (p: Periodo) => void }) {
  const anio = hoy.slice(0, 4);
  const mesActual = hoy.slice(0, 7);
  const desde =
    periodo === "12m" ? (() => { const d = new Date(Number(anio), Number(hoy.slice(5, 7)) - 12, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; })()
    : periodo === "anio" ? `${anio}-01-01` : "0000-01-01";
  const periodoTxt = periodo === "12m" ? "últimos 12 meses" : periodo === "anio" ? `año ${anio}` : "todo el historial";

  const envios = datos.envios.filter((e) => e.fecha >= desde && e.fecha <= hoy);
  const total = envios.length;
  const conObs = envios.filter((e) => observaciones(e).length > 0);
  const conformes = total - conObs.length;
  const excedidos = envios.filter((e) => excedeLimite(e).length > 0);
  const esteMes = datos.envios.filter((e) => e.fecha.startsWith(mesActual)).length;

  // Autorización CCHEN
  const au = datos.autorizacion;
  const diasAu = au?.vencimiento ? dias(hoy, au.vencimiento) : null;
  const estadoAu =
    !au ? { t: "Sin registrar", c: "hsl(var(--danger))", b: "border-danger" }
    : diasAu == null ? { t: "Sin fecha", c: "hsl(var(--warning))", b: "border-warning" }
    : diasAu < 0 ? { t: "Vencida", c: "hsl(var(--danger))", b: "border-danger" }
    : diasAu < 90 ? { t: "Renovar ya", c: "hsl(var(--danger))", b: "border-danger" }
    : diasAu < 180 ? { t: "Por vencer", c: "hsl(var(--warning))", b: "border-warning" }
    : { t: "Vigente", c: "hsl(var(--success))", b: undefined };

  // Serie mensual por material
  const materiales = Array.from(new Set(datos.envios.map((e) => e.material)));
  const meses: { key: string; label: string }[] = [];
  {
    const fin = new Date(Number(anio), Number(hoy.slice(5, 7)) - 1, 1);
    let d: Date;
    if (periodo === "12m") d = new Date(fin.getFullYear(), fin.getMonth() - 11, 1);
    else if (periodo === "anio") d = new Date(Number(anio), 0, 1);
    else {
      const primero = datos.envios.reduce((m, e) => (e.fecha && e.fecha < m ? e.fecha : m), hoy);
      d = new Date(Number(primero.slice(0, 4)), Number(primero.slice(5, 7)) - 1, 1);
    }
    while (d <= fin) {
      meses.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` });
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
  }
  const serie = meses.map((m) => {
    const row: Record<string, string | number> = { mes: m.label };
    for (const mat of materiales) row[materialInfo(mat).corto] = envios.filter((e) => e.material === mat && e.fecha.startsWith(m.key)).length;
    return row;
  });
  const promMes = meses.length ? total / meses.length : 0;

  // Categoría de bulto
  const porCategoria = new Map<CategoriaBulto, number>();
  let sinCategoria = 0;
  for (const e of envios) {
    const c = categoriaBulto(e.it, e.contacto);
    if (c) porCategoria.set(c, (porCategoria.get(c) ?? 0) + 1); else sinCategoria++;
  }
  const dona = CATEGORIAS.map((c) => ({ nombre: c.id, color: c.color, n: porCategoria.get(c.id) ?? 0 })).filter((c) => c.n > 0);
  const incoherentes = envios.filter(itIncoherente).length;

  // Niveles de radiación
  const niveles = [
    { k: "IT", label: "Índice de transporte", unidad: "", vals: envios.map((e) => e.it), limite: 10, limiteTxt: "10" },
    { k: "contacto", label: "Contacto con el bulto", unidad: "µSv/h", vals: envios.map((e) => e.contacto), limite: LIMITE_SUPERFICIE, limiteTxt: "2 000" },
    { k: "1m", label: "A 1 m del bulto", unidad: "µSv/h", vals: envios.map((e) => e.unMetro), limite: LIMITE_1M, limiteTxt: "100" },
    { k: "vehiculo", label: "Contacto con el vehículo", unidad: "µSv/h", vals: envios.map((e) => e.vehiculo), limite: LIMITE_VEHICULO, limiteTxt: "2 000" },
  ].map((n) => {
    const xs = n.vals.filter((v): v is number => v != null);
    const max = xs.length ? Math.max(...xs) : null;
    return { ...n, n: xs.length, prom: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null, p95: percentil(xs, 95), max, sobre: xs.filter((v) => v > n.limite).length };
  });

  // Actividad
  const actividad = materiales.map((mat) => {
    const es = envios.filter((e) => e.material === mat);
    const xs = es.map((e) => e.actividadMci).filter((v): v is number => v != null && v > 0);
    return {
      mat, info: materialInfo(mat), envios: es.length, capsulas: es.reduce((a, e) => a + e.capsulas, 0),
      total: xs.reduce((a, b) => a + b, 0), prom: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null, max: xs.length ? Math.max(...xs) : null,
    };
  }).filter((a) => a.envios > 0);

  // Guías de despacho
  const conGuia = new Set(datos.fechasConGuia);
  const diasEnvio = Array.from(new Set(envios.map((e) => e.fecha))).sort().reverse();
  const diasSinGuia = diasEnvio.filter((f) => !conGuia.has(f));
  const pctGuia = diasEnvio.length ? ((diasEnvio.length - diasSinGuia.length) / diasEnvio.length) * 100 : null;

  // Personal
  const ranking = (campo: "opr" | "conductor") => {
    const m = new Map<string, number>();
    for (const e of envios) { const k = e[campo]; if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  };
  const topOpr = ranking("opr");
  const topCond = ranking("conductor");

  if (datos.envios.length === 0) {
    return (
      <div className="space-y-5">
        <EstadoAutorizacion au={au} diasAu={diasAu} estado={estadoAu} />
        <DocumentosTransporte />
        <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-16 text-center">
          <p className="text-lg font-semibold">Aún no hay envíos registrados</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Registra el primer envío con sus mediciones (IT, contacto, 1 m y vehículo) y la verificación de señalización para ver aquí los indicadores.</p>
          <Link href="/transport/envios?nuevo=1" className="mt-5 inline-flex rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground">Registrar envío</Link>
        </div>
        <MarcoNormativo />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Indicadores principales */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          titulo="Autorización CCHEN de transporte"
          valor={estadoAu.t}
          pequeno
          detalle={au ? `${au.numero ? `N° ${au.numero} · ` : ""}${au.vencimiento ? `vence ${fecha(au.vencimiento)}${diasAu != null && diasAu >= 0 ? ` (${diasAu} días)` : ""}` : "sin fecha de vencimiento"}` : "Cargue la resolución vigente"}
          acento={estadoAu.c}
          borde={estadoAu.b}
          href="/transport/authorization"
        />
        <Indicador
          titulo={`Envíos (${periodoTxt})`}
          valor={total.toLocaleString("es-CL")}
          detalle={`${esteMes} este mes · promedio ${num(promMes, 1)} por mes`}
          acento="hsl(var(--accent))"
          href="/transport/envios"
        />
        <Indicador
          titulo="Envíos conformes"
          valor={total ? `${num((conformes / total) * 100, 1)} %` : "—"}
          detalle={conObs.length ? `${conObs.length} con observaciones de registro o señalización` : "Todos los envíos sin observaciones"}
          acento={conObs.length === 0 ? "hsl(var(--success))" : conformes / Math.max(total, 1) >= 0.95 ? "hsl(var(--warning))" : "hsl(var(--danger))"}
        />
        <Indicador
          titulo="Sobre límites de tasa de dosis"
          valor={excedidos.length}
          detalle={excedidos.length ? "Revisar: bulto o vehículo sobre límite SSR-6" : "Ningún envío sobre límite"}
          acento={excedidos.length ? "hsl(var(--danger))" : "hsl(var(--success))"}
          borde={excedidos.length ? "border-danger" : undefined}
        />
      </div>

      <DocumentosTransporte />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Período:</span>
        {([["12m", "Últimos 12 meses"], ["anio", `Año ${anio}`], ["todo", "Todo"]] as [Periodo, string][]).map(([k, l]) => (
          <button key={k} onClick={() => setPeriodo(k)} className={clsx("rounded-full border px-3 py-1 text-sm", periodo === k ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface hover:bg-muted")}>{l}</button>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Seccion titulo="Envíos por mes" descripcion={`N° de envíos por material transportado (${periodoTxt})`}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serie} margin={{ top: 4, right: 8, left: -18, bottom: 0 }} barCategoryGap="22%">
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={{ borderRadius: 6, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
                {materiales.map((mat, i) => (
                  <Bar key={mat} dataKey={materialInfo(mat).corto} stackId="a" fill={materialInfo(mat).color} radius={i === materiales.length - 1 ? [3, 3, 0, 0] : 0} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Seccion>

        <Seccion titulo="Categoría de los bultos" descripcion="Asignada con el IT y el nivel en contacto (criterios de categorización SSR-6)">
          {dona.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Sin mediciones de IT o contacto en el período.</p> : (
            <div className="flex flex-col items-center gap-5 sm:flex-row xl:flex-col 2xl:flex-row">
              <div className="relative h-44 w-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={dona} dataKey="n" nameKey="nombre" innerRadius="62%" outerRadius="100%" paddingAngle={1.5} stroke="none" isAnimationActive={false}>
                      {dona.map((c) => <Cell key={c.nombre} fill={c.color} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 6, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold tabular-nums">{total - sinCategoria}</span>
                  <span className="text-xs text-muted-foreground">bultos</span>
                </div>
              </div>
              <ul className="w-full space-y-2 text-sm">
                {CATEGORIAS.map((c) => {
                  const n = porCategoria.get(c.id) ?? 0;
                  return (
                    <li key={c.id} className={clsx("flex items-start justify-between gap-2", n === 0 && "opacity-50")}>
                      <span className="flex items-start gap-2">
                        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: c.color }} />
                        <span><span className="font-medium">{c.id}</span><br /><span className="text-xs text-muted-foreground">{c.criterio}</span></span>
                      </span>
                      <span className="tabular-nums"><strong>{n}</strong></span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {incoherentes > 0 ? (
            <p className="mt-4 flex gap-2 rounded-md bg-warning-subtle px-3 py-2 text-xs text-warning">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {incoherentes} envío{incoherentes === 1 ? "" : "s"} con IT que no concuerda con la tasa a 1 m (IT ≈ µSv/h a 1 m ÷ 10). Revisar el registro.
            </p>
          ) : null}
        </Seccion>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Seccion titulo="Cumplimiento por requisito" descripcion={`Verificación registrada en cada envío (${total} envíos)`} accion={<VerMas href="/transport/envios">Ver registro</VerMas>}>
          <ul className="space-y-4">
            {REQUISITOS.map((r) => {
              const ok = envios.filter((e) => cumple(e, r.k)).length;
              const pct = total ? (ok / total) * 100 : 0;
              const color = pct >= 99.95 ? "bg-success" : pct >= 95 ? "bg-warning" : "bg-danger";
              return (
                <li key={r.k}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                    <span><span className="font-medium">{r.label}</span> <span className="hidden text-xs text-muted-foreground md:inline">· {r.detalle}</span></span>
                    <span className="shrink-0 tabular-nums"><strong>{num(pct, 1)} %</strong>{total - ok > 0 ? <span className="text-muted-foreground"> · faltan {total - ok}</span> : null}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted"><div className={clsx("h-full rounded-full", color)} style={{ width: `${pct}%` }} /></div>
                </li>
              );
            })}
          </ul>
        </Seccion>

        <Seccion titulo="Niveles de radiación medidos" descripcion="Comparados con los límites para transporte en uso no exclusivo (SSR-6)">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">Medición</th>
                  <th className="pb-2 pl-3 text-right font-medium">Promedio</th>
                  <th className="pb-2 pl-3 text-right font-medium">P95</th>
                  <th className="pb-2 pl-3 text-right font-medium">Máximo</th>
                  <th className="pb-2 pl-4 font-medium">Máximo / límite</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {niveles.map((n) => {
                  const frac = n.max != null ? n.max / n.limite : 0;
                  return (
                    <tr key={n.k}>
                      <td className="py-2.5">
                        <p className="font-medium">{n.label}</p>
                        <p className="text-xs text-muted-foreground">Límite {n.limiteTxt}{n.unidad ? ` ${n.unidad}` : ""} · {n.n} mediciones</p>
                      </td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">{num(n.prom, n.k === "IT" ? 2 : 1)}</td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">{num(n.p95, n.k === "IT" ? 2 : 1)}</td>
                      <td className={clsx("py-2.5 pl-3 text-right font-semibold tabular-nums", n.sobre > 0 && "text-danger")}>{num(n.max, n.k === "IT" ? 2 : 1)}</td>
                      <td className="py-2.5 pl-4">
                        <div className="flex w-32 items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div className={clsx("h-full rounded-full", frac > 1 ? "bg-danger" : frac > 0.8 ? "bg-warning" : "bg-accent")} style={{ width: `${Math.min(100, frac * 100)}%` }} />
                          </div>
                          <span className="w-10 text-right text-xs tabular-nums">{n.max != null ? `${Math.round(frac * 100)} %` : "—"}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Seccion>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Seccion titulo="Actividad transportada" descripcion={`Por radionúclido (${periodoTxt}) · 1 mCi = 37 MBq`}>
          {actividad.length === 0 ? <p className="text-sm text-muted-foreground">Sin envíos en el período.</p> : (
            <div className="grid gap-3 sm:grid-cols-2">
              {actividad.map((a) => (
                <div key={a.mat} className="rounded-md border border-border p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold"><span className="h-3 w-1.5 rounded-full" style={{ background: a.info.color }} />{a.info.nombre}</p>
                  <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight">{num(a.total, 0)} <span className="text-base font-medium text-muted-foreground">mCi</span></p>
                  <p className="text-xs text-muted-foreground">{num(a.total * MCI_A_GBQ, 1)} GBq en total</p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">Envíos</dt><dd className="text-right tabular-nums">{a.envios}</dd>
                    {a.capsulas > 0 ? <><dt className="text-muted-foreground">Cápsulas</dt><dd className="text-right tabular-nums">{a.capsulas}</dd></> : null}
                    <dt className="text-muted-foreground">Promedio por envío</dt><dd className="text-right tabular-nums">{num(a.prom, 1)} mCi</dd>
                    <dt className="text-muted-foreground">Máximo</dt><dd className="text-right tabular-nums">{num(a.max, 1)} mCi</dd>
                  </dl>
                </div>
              ))}
            </div>
          )}
        </Seccion>

        <Seccion titulo="Guías de despacho" descripcion="Días con envío que tienen su guía cargada" accion={<VerMas href="/transport/dispatch-documents">Gestionar guías</VerMas>}>
          <div className="flex items-end gap-6">
            <div>
              <p className="text-4xl font-bold tabular-nums tracking-tight">{pctGuia != null ? `${num(pctGuia, 0)} %` : "—"}</p>
              <p className="text-xs text-muted-foreground">{diasEnvio.length - diasSinGuia.length} de {diasEnvio.length} días con envío</p>
            </div>
            <div className="mb-2 h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div className={clsx("h-full rounded-full", (pctGuia ?? 0) >= 99.95 ? "bg-success" : (pctGuia ?? 0) >= 90 ? "bg-warning" : "bg-danger")} style={{ width: `${pctGuia ?? 0}%` }} />
            </div>
          </div>
          {diasSinGuia.length ? (
            <div className="mt-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><FileWarning className="h-3.5 w-3.5" />Días sin guía (más recientes)</p>
              <div className="flex flex-wrap gap-1.5">
                {diasSinGuia.slice(0, 12).map((f) => (
                  <Link key={f} href="/transport/dispatch-documents" className="rounded-full border border-border bg-surface-elevated px-2.5 py-0.5 text-xs tabular-nums hover:border-accent">{fecha(f)}</Link>
                ))}
                {diasSinGuia.length > 12 ? <span className="px-1 text-xs text-muted-foreground">y {diasSinGuia.length - 12} más</span> : null}
              </div>
            </div>
          ) : (
            <p className="mt-4 flex items-center gap-2 text-sm text-success"><CheckCircle2 className="h-4 w-4" />Todos los días con envío tienen su guía.</p>
          )}
        </Seccion>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Seccion titulo="Envíos con observaciones" descripcion="Los más recientes con datos faltantes o valores sobre límite" accion={<VerMas href="/transport/envios">Ver todos</VerMas>}>
          {conObs.length === 0 ? (
            <p className="flex items-center gap-2 py-6 text-sm text-success"><CheckCircle2 className="h-4 w-4" />Sin observaciones en el período.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Fecha</th>
                    <th className="pb-2 pr-3 font-medium">N°</th>
                    <th className="pb-2 pr-3 font-medium">Material</th>
                    <th className="pb-2 font-medium">Observaciones</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {conObs.slice(0, 8).map((e) => {
                    const obs = observaciones(e);
                    const grave = excedeLimite(e).length > 0;
                    return (
                      <tr key={e.id} className="align-top">
                        <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums">{fecha(e.fecha)}</td>
                        <td className="py-2.5 pr-3 font-semibold tabular-nums">{e.numero}</td>
                        <td className="whitespace-nowrap py-2.5 pr-3">{materialInfo(e.material).corto}</td>
                        <td className="py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {obs.map((o) => (
                              <span key={o} className={clsx("rounded px-1.5 py-0.5 text-xs", o.startsWith("Sobre") ? "bg-danger-subtle font-medium text-danger" : "bg-warning-subtle text-warning")}>{o}</span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 text-right">
                          <Link href={`/transport/envios?shipment=${e.id}`} className={clsx("whitespace-nowrap text-xs font-medium hover:underline", grave ? "text-danger" : "text-accent")}>Corregir</Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {conObs.length > 8 ? <p className="mt-3 text-xs text-muted-foreground">y {conObs.length - 8} envíos más con observaciones.</p> : null}
            </div>
          )}
        </Seccion>

        <Seccion titulo="Personal que participa" descripcion={`${datos.oprs} OPR y ${datos.conductores} conductores registrados`} accion={<VerMas href="/transport/oprs">Gestionar</VerMas>}>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            {([["OPR que liberan el envío", topOpr], ["Conductores", topCond]] as [string, [string, number][]][]).map(([t, lista]) => (
              <div key={t}>
                <p className="mb-2 text-xs font-medium text-muted-foreground">{t}</p>
                {lista.length === 0 ? <p className="text-sm text-muted-foreground">Sin registros.</p> : (
                  <ul className="space-y-1.5">
                    {lista.map(([nombre, n]) => (
                      <li key={nombre} className="flex items-center gap-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">{nombre}</span>
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent" style={{ width: `${(n / (lista[0]?.[1] ?? 1)) * 100}%` }} /></div>
                        <span className="w-8 text-right tabular-nums">{n}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Seccion>
      </div>

      <MarcoNormativo />
    </div>
  );
}

function EstadoAutorizacion({ au, diasAu, estado }: { au: Datos["autorizacion"]; diasAu: number | null; estado: { t: string; c: string } }) {
  return (
    <Link href="/transport/authorization" className="flex items-center gap-3 rounded-lg border border-border bg-surface px-5 py-3.5 hover:bg-surface-elevated">
      <ShieldAlert className="h-5 w-5" style={{ color: estado.c }} />
      <span className="text-sm"><strong>Autorización CCHEN de transporte:</strong> {estado.t}{au?.vencimiento ? ` · vence ${fecha(au.vencimiento)}${diasAu != null && diasAu >= 0 ? ` (${diasAu} días)` : ""}` : ""}</span>
    </Link>
  );
}

function MarcoNormativo() {
  return (
    <details className="rounded-lg border border-border bg-surface px-5 py-3.5 text-sm">
      <summary className="cursor-pointer font-medium">Marco normativo y criterios usados en este panel</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted-foreground">
        <li><strong className="text-foreground">DS N° 12/1985, Ministerio de Minería</strong> — Reglamento para el transporte seguro de materiales radiactivos (Chile).</li>
        <li><strong className="text-foreground">OIEA SSR-6 (Rev. 1), 2018</strong> — Reglamento para el transporte seguro de materiales radiactivos: índice de transporte, categorías de bulto (I-BLANCA, II-AMARILLA, III-AMARILLA), límites de tasa de dosis en bulto y vehículo, etiquetado y rotulado.</li>
        <li><strong className="text-foreground">Autorización CCHEN</strong> — Resolución vigente de la instalación para el transporte; el panel avisa a los 180 y 90 días del vencimiento.</li>
        <li>Un envío es <strong className="text-foreground">conforme</strong> cuando no supera límites y tiene dosímetro, rótulo clase 7, panel UN 2915, conductor y OPR registrados.</li>
      </ul>
    </details>
  );
}
