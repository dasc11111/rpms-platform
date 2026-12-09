"use client";

/**
 * Devolución de dosímetros: panel de estados, lista de devolución por código,
 * registro de dosímetros no usados y seguimiento de no devueltos.
 */
import * as React from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { TrimestreBadge, TrimestreSelector, TrimestreTick } from "@/components/dosimetry/trimestre";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { Download, FileSpreadsheet, LayoutDashboard, PackageCheck, PackageX, UserX, RefreshCw } from "lucide-react";
import { BotonSecundario } from "@/components/residuos/residuos-formularios";
import {
  COLOR_ESTADO, ESTADOS_PANEL, ORIGEN_LABEL, type EstadoPanel, type UnidadPanel,
} from "@/lib/dosimeter-returns-shared";
import { RegistroDevoluciones } from "./registro";
import { NoDevueltos } from "./no-devueltos";
import { descargarCsv, descargarExcel, hoyIso, type Fila } from "./exportar";

export type VistaDevolucion = "panel" | "registro" | "no-usados" | "no-devueltos";

const PESTANAS: { key: VistaDevolucion; label: string; href: string; icon: React.ReactNode }[] = [
  { key: "panel", label: "Panel", href: "/dosimetry/returns", icon: <LayoutDashboard className="h-4 w-4" /> },
  { key: "registro", label: "Lista de devolución", href: "/dosimetry/returns/registro", icon: <PackageCheck className="h-4 w-4" /> },
  { key: "no-usados", label: "No usados", href: "/dosimetry/returns/no-usados", icon: <PackageX className="h-4 w-4" /> },
  { key: "no-devueltos", label: "No devueltos y seguimiento", href: "/dosimetry/returns/no-devueltos", icon: <UserX className="h-4 w-4" /> },
];

export const filtroCls =
  "rounded-md border border-input bg-surface px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/25";

export function Seccion({ titulo, descripcion, accion, children, className }: { titulo: string; descripcion?: string; accion?: React.ReactNode; children: React.ReactNode; className?: string }) {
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

export function ChipEstado({ estado }: { estado: string }) {
  const color = COLOR_ESTADO[estado as EstadoPanel] ?? "#6b8794";
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-medium">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {estado}
    </span>
  );
}

export function BotonesDescarga({ filas, archivo, hoja }: { filas: () => Fila[]; archivo: string; hoja: string }) {
  return (
    <div className="flex gap-2">
      <BotonSecundario onClick={() => { const f = filas(); if (f.length) void descargarExcel(f, hoja, `${archivo}-${hoyIso()}`); }}>
        <FileSpreadsheet className="h-4 w-4" />Excel
      </BotonSecundario>
      <BotonSecundario onClick={() => { const f = filas(); if (f.length) descargarCsv(f, `${archivo}-${hoyIso()}`); }}>
        <Download className="h-4 w-4" />CSV
      </BotonSecundario>
    </div>
  );
}

export function DevolucionApp({ vista }: { vista: VistaDevolucion }) {
  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Devolución de dosímetros</h1>
        <p className="text-sm text-muted-foreground">
          Escanee o ingrese el código XA: el sistema completa la persona, su servicio clínico, el año y el trimestre a partir de la asignación y del informe del laboratorio.
        </p>
      </div>
      <nav className="flex flex-wrap gap-1 border-b border-border">
        {PESTANAS.map((p) => (
          <Link
            key={p.key}
            href={p.href}
            className={clsx(
              "inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-2 text-sm font-medium",
              vista === p.key ? "border-accent text-accent" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {p.icon}
            {p.label}
          </Link>
        ))}
      </nav>
      {vista === "panel" ? <Panel /> : null}
      {vista === "registro" ? <RegistroDevoluciones modo="devolucion" /> : null}
      {vista === "no-usados" ? <RegistroDevoluciones modo="no-usado" /> : null}
      {vista === "no-devueltos" ? <NoDevueltos /> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------

const DEVUELTOS: EstadoPanel[] = ["Usado", "No usado", "Dañado", "Irradiado sin persona"];

function contar(us: UnidadPanel[]) {
  const c = Object.fromEntries(ESTADOS_PANEL.map((e) => [e, 0])) as Record<EstadoPanel, number>;
  for (const u of us) c[u.estado]++;
  const devueltos = DEVUELTOS.reduce((a, e) => a + c[e], 0);
  const exigibles = devueltos + c["No devuelto"];
  return { c, total: us.length, devueltos, pct: exigibles ? (devueltos / exigibles) * 100 : null };
}

const pctTxt = (p: number | null) => (p == null ? "—" : `${p.toFixed(1).replace(".", ",")}%`);

function Indicador({ titulo, valor, detalle, color }: { titulo: string; valor: React.ReactNode; detalle: string; color: string }) {
  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-surface px-5 py-4">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight">{valor}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detalle}</p>
    </div>
  );
}

function Panel() {
  const [unidades, setUnidades] = React.useState<UnidadPanel[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [anio, setAnio] = React.useState<string>("");
  const [trim, setTrim] = React.useState<string>("todos");
  const [serv, setServ] = React.useState<string>("todos");
  const [estado, setEstado] = React.useState<string>("todos");
  const [q, setQ] = React.useState("");

  const cargar = React.useCallback(() => {
    setError(null);
    fetch("/api/dosimetry/returns/panel")
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) throw new Error(d.error ?? "Error al cargar");
        setUnidades(d.unidades);
        setAnio((a) => a || String(d.unidades[0]?.year ?? new Date().getFullYear()));
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);
  React.useEffect(cargar, [cargar]);

  const todas = unidades ?? [];
  const anios = [...new Set(todas.map((u) => u.year))].sort((a, b) => b - a);
  const servicios = [...new Set(todas.map((u) => u.servicio))].sort((a, b) => a.localeCompare(b, "es"));

  const delAnio = todas.filter((u) => anio === "todos" || String(u.year) === anio);
  const filtradas = delAnio.filter((u) => (trim === "todos" || String(u.quarter) === trim) && (serv === "todos" || u.servicio === serv));
  const k = contar(filtradas);

  // Serie por trimestre (respeta servicio y año).
  const porPeriodo = new Map<string, UnidadPanel[]>();
  for (const u of delAnio.filter((u) => serv === "todos" || u.servicio === serv)) {
    const key = `${u.year}-${u.quarter}`;
    porPeriodo.set(key, [...(porPeriodo.get(key) ?? []), u]);
  }
  const serie = [...porPeriodo.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([key, us]) => {
      const [y, qq] = key.split("-");
      const { c } = contar(us);
      return { periodo: `T${qq}-${y}`, ...c };
    });

  // Tabla servicio × estado.
  const porServicio = servicios
    .map((s) => ({ s, ...contar(filtradas.filter((u) => u.servicio === s)) }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);

  const detalle = filtradas.filter((u) => {
    if (estado !== "todos" && u.estado !== estado) return false;
    if (!q.trim()) return true;
    const s = q.trim().toLowerCase();
    return [u.codigo, u.worker_name, u.worker_rut].some((v) => (v ?? "").toLowerCase().includes(s));
  });

  const filasDetalle = (): Fila[] =>
    detalle.map((u) => ({
      "Año": u.year, "Trimestre": `T${u.quarter}`, "Código": u.codigo, "Nombre": u.worker_name ?? "", "RUT": u.worker_rut ?? "",
      "Servicio clínico": u.servicio, "Tipo": u.tipo ?? "", "Estado": u.estado, "Origen del estado": ORIGEN_LABEL[u.fuente],
      "Extraviado": u.extraviado ? "Sí" : "",
    }));
  const filasServicio = (): Fila[] =>
    porServicio.map((r) => ({
      "Servicio clínico": r.s, "Total": r.total, ...Object.fromEntries(ESTADOS_PANEL.map((e) => [e, r.c[e]])),
      "% devolución": r.pct == null ? "" : Number(r.pct.toFixed(1)),
    }));

  if (error) return <p className="rounded-md border border-danger/40 bg-danger/5 p-4 text-sm text-danger">No se pudo cargar el panel: {error}</p>;
  if (!unidades) return <p className="p-6 text-sm text-muted-foreground">Cargando panel…</p>;

  const th = "whitespace-nowrap px-2.5 py-2 text-left text-xs font-semibold text-muted-foreground";
  const td = "whitespace-nowrap px-2.5 py-1.5 tabular-nums";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-muted-foreground">Año<br />
          <select className={filtroCls} value={anio} onChange={(e) => setAnio(e.target.value)}>
            <option value="todos">Todos</option>
            {anios.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">Servicio clínico<br />
          <select className={filtroCls} value={serv} onChange={(e) => setServ(e.target.value)}>
            <option value="todos">Todos</option>
            {servicios.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <BotonSecundario onClick={cargar}><RefreshCw className="h-4 w-4" />Actualizar</BotonSecundario>
      </div>

      <TrimestreSelector
        value={trim === "todos" ? null : trim}
        onChange={(n) => setTrim(n ? String(n) : "todos")}
        year={anio === "todos" ? null : anio}
        disponibles={anio === "todos" ? undefined : [...new Set(delAnio.map((u) => u.quarter))]}
        conteos={anio === "todos" ? undefined : Object.fromEntries([1, 2, 3, 4].map((n) => [n, delAnio.filter((u) => u.quarter === n && (serv === "todos" || u.servicio === serv)).length]))}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Indicador titulo="Dosímetros" valor={k.total} detalle="Asignados o informados en el período" color="hsl(var(--primary))" />
        <Indicador titulo="Devueltos" valor={k.devueltos} detalle={`${pctTxt(k.pct)} de los exigibles`} color={COLOR_ESTADO.Usado} />
        <Indicador titulo="No usados" valor={k.c["No usado"]} detalle="Devueltos sin uso" color={COLOR_ESTADO["No usado"]} />
        <Indicador titulo="No devueltos" valor={k.c["No devuelto"]} detalle="Sin recepción del laboratorio o vencido el plazo" color={COLOR_ESTADO["No devuelto"]} />
        <Indicador titulo="Pendientes" valor={k.c.Pendiente} detalle="Trimestre en curso o dentro del plazo" color={COLOR_ESTADO.Pendiente} />
      </div>

      <Seccion titulo="Estados por trimestre" descripcion="Cantidad de dosímetros en cada estado (últimos 12 trimestres del filtro)">
        {serie.length ? (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serie} margin={{ top: 4, right: 8, left: -12, bottom: 14 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="periodo" interval={0} tick={<TrimestreTick />} stroke="hsl(var(--muted-foreground))" />
                <YAxis fontSize={11} allowDecimals={false} stroke="hsl(var(--muted-foreground))" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 22 }} />
                {ESTADOS_PANEL.map((e) => <Bar key={e} dataKey={e} stackId="a" fill={COLOR_ESTADO[e]} isAnimationActive={false} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="text-sm text-muted-foreground">Sin datos para el filtro.</p>}
      </Seccion>

      <Seccion titulo="Estados por servicio clínico" descripcion="Haga clic en un servicio para filtrar todo el panel"
        accion={<BotonesDescarga filas={filasServicio} archivo="devolucion-por-servicio" hoja="Por servicio" />}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border"><tr>
              <th className={th}>Servicio clínico</th><th className={th}>Total</th>
              {ESTADOS_PANEL.map((e) => <th key={e} className={th}>{e}</th>)}
              <th className={th}>% devolución</th>
            </tr></thead>
            <tbody>
              {porServicio.map((r) => (
                <tr key={r.s} className={clsx("cursor-pointer border-b border-border/60 hover:bg-muted/50", serv === r.s && "bg-accent/5")} onClick={() => setServ(serv === r.s ? "todos" : r.s)}>
                  <td className={clsx(td, "font-medium")}>{r.s}</td>
                  <td className={td}>{r.total}</td>
                  {ESTADOS_PANEL.map((e) => (
                    <td key={e} className={clsx(td, r.c[e] === 0 && "text-muted-foreground/50", e === "No devuelto" && r.c[e] > 0 && "font-semibold text-danger")}>{r.c[e]}</td>
                  ))}
                  <td className={td}>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full" style={{ width: `${r.pct ?? 0}%`, background: (r.pct ?? 100) >= 95 ? "hsl(var(--success))" : (r.pct ?? 0) >= 85 ? "hsl(var(--warning))" : "hsl(var(--danger))" }} />
                      </div>
                      {pctTxt(r.pct)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccion>

      <Seccion titulo="Detalle por dosímetro" descripcion={`${detalle.length} dosímetros. El estado viene de la lista de devolución; si no hay registro, del informe del laboratorio (NR = no recepcionado, NU = no usado).`}
        accion={<BotonesDescarga filas={filasDetalle} archivo="devolucion-dosimetros" hoja="Dosímetros" />}>
        <div className="mb-3 flex flex-wrap gap-2">
          <input className={filtroCls + " w-72"} placeholder="Buscar por código, nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} data-rpms-linker="off" />
          <select className={filtroCls} value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="todos">Todos los estados</option>
            {ESTADOS_PANEL.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 border-b border-border bg-surface"><tr>
              {["Período", "Código", "Nombre", "RUT", "Servicio", "Tipo", "Estado", "Origen"].map((h) => <th key={h} className={th}>{h}</th>)}
            </tr></thead>
            <tbody>
              {detalle.slice(0, 500).map((u) => (
                <tr key={`${u.codigo}-${u.year}-${u.quarter}`} className="border-b border-border/60">
                  <td className={td}><TrimestreBadge q={u.quarter} year={u.year} /></td>
                  <td className={clsx(td, "font-mono text-xs")}>{u.codigo}</td>
                  <td className={td}>{u.worker_name ?? "—"}</td>
                  <td className={td}>{u.worker_rut ?? "—"}</td>
                  <td className={td}>{u.servicio}</td>
                  <td className={td}>{u.tipo ?? ""}</td>
                  <td className={td}><ChipEstado estado={u.estado} /></td>
                  <td className={clsx(td, "text-xs text-muted-foreground")}>{ORIGEN_LABEL[u.fuente]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {detalle.length > 500 ? <p className="p-2 text-xs text-muted-foreground">Se muestran 500 de {detalle.length}; la descarga incluye todos.</p> : null}
        </div>
      </Seccion>
    </div>
  );
}
