"use client";

/**
 * Gestión de residuos radiactivos por decaimiento: panel, bodega, registro
 * (equivalente a la hoja "Estadistica"), parámetros y etiquetas.
 */
import * as React from "react";
import Link from "next/link";
import { clsx } from "clsx";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, PieChart, Pie, Cell,
} from "recharts";
import {
  Plus, Printer, Upload, Download, Search, Pencil, Trash2, CheckCircle2, RotateCcw, Tag,
} from "lucide-react";
import {
  TIPOS, TIPOS_ACTIVOS, tipoInfo, NUCLIDOS, DETECTOR_DEFAULT, estadoResiduo, ESTADO_LABEL,
  formatoFecha, formatoNumero, hoyIso, diferenciaDias, bqEstimado, type EstadoResiduo, type VistaResiduos, type Radionuclido,
} from "@/lib/residuos-decaimiento";
import { ModalEtiquetas, Trebol, type RegistroResiduo, type Institucion } from "./etiqueta-residuo";
import { FormularioIngreso, FormularioEliminacion, ImportarPlanilla, BotonPrimario, BotonSecundario } from "./residuos-formularios";

const RUTA_VISTA: Record<VistaResiduos, string> = {
  dashboard: "/residuos", bodega: "/residuos/bodega", registro: "/residuos/registro", formulas: "/residuos/formulas",
};
type Periodo = "12m" | "anio" | "todo";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const ESTADO_CLS: Record<EstadoResiduo, string> = {
  en_decaimiento: "bg-info-subtle text-info",
  listo: "bg-warning-subtle text-warning",
  eliminado: "bg-success-subtle text-success",
};

function EstadoChip({ e }: { e: EstadoResiduo }) {
  return <span className={clsx("inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", ESTADO_CLS[e])}>{ESTADO_LABEL[e]}</span>;
}

function TipoChip({ tipo }: { tipo: string }) {
  const t = tipoInfo(tipo);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="h-3 w-1.5 rounded-full" style={{ background: t.color }} />
      {t.nombre}
    </span>
  );
}

function Seccion({ titulo, descripcion, accion, children, className }: { titulo: string; descripcion?: string; accion?: React.ReactNode; children: React.ReactNode; className?: string }) {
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

/** Barra de decaimiento: de la dispensa a la fecha de eliminación, con la posición de hoy. */
function BarraDecaimiento({ r, hoy }: { r: RegistroResiduo; hoy: string }) {
  const total = Math.max(1, diferenciaDias(r.fecha_dispensa, r.fecha_eliminacion));
  const trans = diferenciaDias(r.fecha_dispensa, hoy);
  const pct = r.fecha_eliminacion <= hoy ? 100 : Math.min(100, Math.max(0, (trans / total) * 100));
  const color = tipoInfo(r.tipo).color;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Avance del decaimiento">
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 100 ? "hsl(var(--warning))" : color }} />
    </div>
  );
}

export function ResiduosApp({ vista }: { vista: VistaResiduos }) {
  const [registros, setRegistros] = React.useState<RegistroResiduo[]>([]);
  const [inst, setInst] = React.useState<Institucion>({ name: "", opr_name: "" });
  const [siguiente, setSiguiente] = React.useState(1);
  const [cargando, setCargando] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [aviso, setAviso] = React.useState<string | null>(null);

  const [nuevo, setNuevo] = React.useState(false);
  const [editar, setEditar] = React.useState<RegistroResiduo | null>(null);
  const [eliminar, setEliminar] = React.useState<RegistroResiduo | null>(null);
  const [etiquetas, setEtiquetas] = React.useState<RegistroResiduo[] | null>(null);
  const [importar, setImportar] = React.useState(false);

  const hoy = hoyIso();

  const cargar = React.useCallback(async () => {
    setError(null);
    try {
      const r = await fetch("/api/residuos", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "No se pudo cargar el registro.");
      setRegistros(j.registros); setSiguiente(j.siguienteEtiqueta); setInst(j.institucion ?? { name: "", opr_name: "" });
    } catch (e) { setError((e as Error).message); } finally { setCargando(false); }
  }, []);

  React.useEffect(() => { cargar(); }, [cargar]);
  React.useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 5000); return () => clearTimeout(t); }, [aviso]);

  const ultimo = registros[0] ?? null;
  const firmaSugerida = React.useMemo(() => {
    const f = registros.find((r) => r.firma_opr)?.firma_opr;
    if (f) return f;
    return (inst.opr_name || "").split(/\s+/).filter(Boolean).map((p) => p[0]).join("").toUpperCase();
  }, [registros, inst]);

  async function darDeBaja(r: RegistroResiduo) {
    if (!confirm(`¿Dar de baja la etiqueta N° ${r.n_etiqueta}? El registro deja de mostrarse, pero no se borra de la base de datos.`)) return;
    const resp = await fetch(`/api/residuos/${r.id}`, { method: "DELETE" });
    if (resp.ok) { setAviso(`Etiqueta N° ${r.n_etiqueta} dada de baja.`); cargar(); }
  }
  async function reabrir(r: RegistroResiduo) {
    const resp = await fetch(`/api/residuos/${r.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "reabrir" }) });
    if (resp.ok) { setAviso(`Etiqueta N° ${r.n_etiqueta} vuelve a la bodega.`); cargar(); }
  }

  const acciones = {
    etiqueta: (r: RegistroResiduo) => setEtiquetas([r]),
    eliminar: (r: RegistroResiduo) => setEliminar(r),
    editar: (r: RegistroResiduo) => setEditar(r),
    baja: darDeBaja,
    reabrir,
  };

  const tabs: { k: VistaResiduos; label: string; n?: number }[] = [
    { k: "dashboard", label: "Dashboard" },
    { k: "bodega", label: "Bodega", n: registros.filter((r) => !r.eliminado).length },
    { k: "registro", label: "Registro", n: registros.length },
    { k: "formulas", label: "Fórmulas y parámetros" },
  ];

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Trebol size="44px" fondo="#facc15" trazo="#0b2b33" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Gestión de residuos radiactivos</h1>
            <p className="text-sm text-muted-foreground">Almacenamiento por decaimiento de Medicina Nuclear: ingreso, etiquetado, control de bodega y eliminación.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <BotonSecundario onClick={() => setImportar(true)}><Upload className="h-4 w-4" />Importar planilla</BotonSecundario>
          <BotonPrimario onClick={() => setNuevo(true)}><Plus className="h-4 w-4" />Nuevo ingreso</BotonPrimario>
        </div>
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Secciones">
        {tabs.map((t) => (
          <Link key={t.k} href={RUTA_VISTA[t.k]} aria-current={vista === t.k ? "page" : undefined}
            className={clsx("-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors",
              vista === t.k ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
            {t.n != null ? <span className={clsx("rounded-full px-1.5 text-xs tabular-nums", vista === t.k ? "bg-accent text-accent-foreground" : "bg-muted")}>{t.n}</span> : null}
          </Link>
        ))}
      </nav>

      {aviso ? <p className="rounded-md bg-success-subtle px-4 py-2.5 text-sm text-success" role="status">{aviso}</p> : null}
      {error ? <p className="rounded-md bg-danger-subtle px-4 py-2.5 text-sm text-danger">{error}</p> : null}

      {cargando ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Cargando registro…</p>
      ) : registros.length === 0 && vista !== "formulas" ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-16 text-center">
          <p className="text-lg font-semibold">Aún no hay residuos registrados</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Registra el primer ingreso a la bodega o importa el historial desde la planilla GESTION DE RESIDUOS.xlsm.</p>
          <div className="mt-5 flex justify-center gap-2">
            <BotonSecundario onClick={() => setImportar(true)}><Upload className="h-4 w-4" />Importar planilla</BotonSecundario>
            <BotonPrimario onClick={() => setNuevo(true)}><Plus className="h-4 w-4" />Nuevo ingreso</BotonPrimario>
          </div>
        </div>
      ) : vista === "dashboard" ? (
        <Panel registros={registros} hoy={hoy} acciones={acciones} />
      ) : vista === "bodega" ? (
        <Bodega registros={registros} hoy={hoy} acciones={acciones} imprimirVarias={setEtiquetas} />
      ) : vista === "registro" ? (
        <Registro registros={registros} hoy={hoy} acciones={acciones} imprimirVarias={setEtiquetas} />
      ) : (
        <Parametros />
      )}

      {nuevo || editar ? (
        <FormularioIngreso registro={editar} siguienteEtiqueta={siguiente} ultimo={ultimo}
          onClose={() => { setNuevo(false); setEditar(null); }}
          onGuardado={(r, imprimir) => {
            setAviso(editar ? `Etiqueta N° ${r.n_etiqueta} actualizada.` : `Etiqueta N° ${r.n_etiqueta} ingresada a la bodega. Eliminación el ${formatoFecha(r.fecha_eliminacion)}.`);
            setNuevo(false); setEditar(null); cargar();
            if (imprimir) setEtiquetas([r]);
          }} />
      ) : null}
      {eliminar ? (
        <FormularioEliminacion registro={eliminar} firmaSugerida={firmaSugerida} onClose={() => setEliminar(null)}
          onGuardado={(r) => { setAviso(`Etiqueta N° ${r.n_etiqueta} eliminada y firmada por ${r.firma_opr}.`); setEliminar(null); cargar(); }} />
      ) : null}
      {importar ? (
        <ImportarPlanilla existentes={new Set(registros.map((r) => r.n_etiqueta))} onClose={() => setImportar(false)}
          onImportado={(m) => { setAviso(m); setImportar(false); cargar(); }} />
      ) : null}
      {etiquetas ? <ModalEtiquetas registros={etiquetas} inst={inst} onClose={() => setEtiquetas(null)} /> : null}
    </div>
  );
}

type Acciones = {
  etiqueta: (r: RegistroResiduo) => void;
  eliminar: (r: RegistroResiduo) => void;
  editar: (r: RegistroResiduo) => void;
  baja: (r: RegistroResiduo) => void;
  reabrir: (r: RegistroResiduo) => void;
};

/* ───────────────────────── Panel ───────────────────────── */

function Panel({ registros, hoy, acciones }: { registros: RegistroResiduo[]; hoy: string; acciones: Acciones }) {
  const [periodo, setPeriodo] = React.useState<Periodo>("12m");
  const anio = hoy.slice(0, 4);
  const desde = periodo === "12m" ? `${Number(anio) - 1}${hoy.slice(4, 7)}-01` : periodo === "anio" ? `${anio}-01-01` : "0000-01-01";
  const enPeriodo = registros.filter((r) => r.fecha_dispensa >= desde);

  const enBodega = registros.filter((r) => !r.eliminado);
  const listos = enBodega.filter((r) => r.fecha_eliminacion <= hoy);
  const proximos = enBodega.filter((r) => r.fecha_eliminacion > hoy).sort((a, b) => a.fecha_eliminacion.localeCompare(b.fecha_eliminacion));
  const eliminadosPeriodo = enPeriodo.filter((r) => r.eliminado).length;
  const proximo = proximos[0];
  const tiposUsados = TIPOS.filter((t) => !t.historico || registros.some((r) => r.tipo === t.id));

  // Por tipo: generados en el período, en bodega (actual), eliminados en el período
  const porTipo = tiposUsados.map((t) => {
    const gen = enPeriodo.filter((r) => r.tipo === t.id);
    const bod = enBodega.filter((r) => r.tipo === t.id);
    const bqs = gen.map((r) => r.bq_cm2).filter((x): x is number => x != null && x > 0);
    return {
      t,
      generados: gen.length,
      eliminados: gen.filter((r) => r.eliminado).length,
      bodega: bod.length,
      listos: bod.filter((r) => r.fecha_eliminacion <= hoy).length,
      bqProm: bqs.length ? bqs.reduce((a, b) => a + b, 0) / bqs.length : null,
      diasProm: gen.length ? gen.reduce((a, r) => a + Number(r.dias_decaimiento), 0) / gen.length : null,
    };
  });
  const maxGen = Math.max(1, ...porTipo.map((x) => x.generados));

  // Generación mensual (12 meses móviles o año, apilado por tipo)
  const meses: { key: string; label: string }[] = [];
  {
    const n = periodo === "anio" ? Number(hoy.slice(5, 7)) : 12;
    const base = periodo === "anio" ? new Date(Number(anio), 0, 1) : new Date(Number(anio), Number(hoy.slice(5, 7)) - 12, 1);
    if (periodo === "todo") {
      const primero = registros.reduce((m, r) => (r.fecha_dispensa < m ? r.fecha_dispensa : m), hoy);
      const d = new Date(Number(primero.slice(0, 4)), Number(primero.slice(5, 7)) - 1, 1);
      while (d <= new Date(Number(anio), Number(hoy.slice(5, 7)) - 1, 1)) {
        meses.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` });
        d.setMonth(d.getMonth() + 1);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
        meses.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` });
      }
    }
  }
  const serie = meses.map((m) => {
    const row: Record<string, string | number> = { mes: m.label };
    for (const t of tiposUsados) row[t.nombre] = registros.filter((r) => r.tipo === t.id && r.fecha_dispensa.startsWith(m.key)).length;
    return row;
  });

  const composicion = tiposUsados
    .map((t) => ({ nombre: t.nombre, color: t.color, n: enBodega.filter((r) => r.tipo === t.id).length }))
    .filter((c) => c.n > 0);
  const decaimientoNuclido = (Object.keys(NUCLIDOS) as Radionuclido[]).map((nuclido) => {
    const rs = enBodega.filter((r) => tipoInfo(r.tipo).nuclido === nuclido);
    let inicial = 0, actual = 0, bajo = 0;
    for (const r of rs) {
      inicial += Math.max(0, r.bq_cm2 ?? 0);
      const h = bqEstimado(r, hoy) ?? 0;
      actual += h;
      if (h <= r.limite_bq_cm2) bajo++;
    }
    return { nuclido, n: rs.length, inicial, hoy: actual, bajo };
  });

  const periodoTxt = periodo === "12m" ? "últimos 12 meses" : periodo === "anio" ? `año ${anio}` : "todo el historial";

  return (
    <div className="space-y-5">
      {/* Indicadores */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador titulo="En bodega por eliminar" valor={enBodega.length} detalle={`${enBodega.length - listos.length} en decaimiento`} acento="hsl(var(--info))" />
        <Indicador titulo="Listos para eliminar" valor={listos.length} detalle={listos.length ? "Fecha de eliminación cumplida" : "Ninguno pendiente hoy"} acento="hsl(var(--warning))" destacado={listos.length > 0} href={listos.length ? "/residuos/bodega" : undefined} />
        <Indicador titulo={`Eliminados (${periodoTxt})`} valor={eliminadosPeriodo} detalle={`${registros.filter((r) => r.eliminado).length} en todo el historial`} acento="hsl(var(--success))" />
        <Indicador titulo="Próxima eliminación" valor={proximo ? formatoFecha(proximo.fecha_eliminacion) : "—"} detalle={proximo ? `N° ${proximo.n_etiqueta} · ${tipoInfo(proximo.tipo).nombre} · en ${diferenciaDias(hoy, proximo.fecha_eliminacion)} días` : "Sin residuos en decaimiento"} acento="hsl(var(--accent))" pequeno />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Período:</span>
        {([["12m", "Últimos 12 meses"], ["anio", `Año ${anio}`], ["todo", "Todo"]] as [Periodo, string][]).map(([k, l]) => (
          <button key={k} onClick={() => setPeriodo(k)} className={clsx("rounded-full border px-3 py-1 text-sm", periodo === k ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface hover:bg-muted")}>{l}</button>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
        <Seccion titulo="Residuos generados por tipo" descripcion={`Ingresos a bodega en ${periodoTxt}, separados entre eliminados y aún en bodega`}>
          <ul className="space-y-3.5">
            {porTipo.map(({ t, generados, eliminados }) => (
              <li key={t.id}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{t.nombre} <span className="font-normal text-muted-foreground">· {t.nuclido}</span></span>
                  <span className="tabular-nums"><strong>{generados}</strong> <span className="text-muted-foreground">({eliminados} eliminados)</span></span>
                </div>
                <div className="flex h-3.5 w-full overflow-hidden rounded-sm bg-muted">
                  <div style={{ width: `${(eliminados / maxGen) * 100}%`, background: t.color }} title={`${eliminados} eliminados`} />
                  <div style={{ width: `${((generados - eliminados) / maxGen) * 100}%`, background: t.color, opacity: 0.35 }} title={`${generados - eliminados} en bodega`} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-foreground/70" />Eliminados</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-foreground/25" />En bodega</span>
          </p>
        </Seccion>

        <Seccion titulo="Bodega de residuos" descripcion="Estado actual de lo almacenado por tipo" accion={<Link href="/residuos/bodega" className="text-sm font-medium text-accent hover:underline">Ver bodega</Link>}>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-2 font-medium">Tipo</th>
                <th className="pb-2 text-right font-medium">En decaimiento</th>
                <th className="pb-2 text-right font-medium">Listos</th>
                <th className="pb-2 text-right font-medium">Total en bodega</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {porTipo.map(({ t, bodega, listos: l }) => (
                <tr key={t.id}>
                  <td className="py-2"><TipoChip tipo={t.id} /></td>
                  <td className="py-2 text-right tabular-nums">{bodega - l}</td>
                  <td className={clsx("py-2 text-right tabular-nums", l > 0 && "font-semibold text-warning")}>{l}</td>
                  <td className="py-2 text-right font-semibold tabular-nums">{bodega}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border font-semibold">
                <td className="pt-2">Total</td>
                <td className="pt-2 text-right tabular-nums">{enBodega.length - listos.length}</td>
                <td className="pt-2 text-right tabular-nums">{listos.length}</td>
                <td className="pt-2 text-right tabular-nums">{enBodega.length}</td>
              </tr>
            </tfoot>
          </table>
        </Seccion>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Seccion titulo="Composición de la bodega" descripcion="Residuos almacenados hoy, por tipo">
          {enBodega.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">La bodega está vacía.</p> : (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="relative h-48 w-48 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={composicion} dataKey="n" nameKey="nombre" innerRadius="62%" outerRadius="100%" paddingAngle={1.5} stroke="none" isAnimationActive={false}>
                      {composicion.map((c) => <Cell key={c.nombre} fill={c.color} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 6, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold tabular-nums">{enBodega.length}</span>
                  <span className="text-xs text-muted-foreground">en bodega</span>
                </div>
              </div>
              <ul className="w-full space-y-1.5 text-sm">
                {composicion.map((c) => (
                  <li key={c.nombre} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />{c.nombre}</span>
                    <span className="tabular-nums"><strong>{c.n}</strong> <span className="text-muted-foreground">({Math.round((c.n / enBodega.length) * 100)} %)</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Seccion>

        <Seccion titulo="Decaimiento en bodega por radionúclido" descripcion="Contaminación medida al ingreso y estimada hoy con A = A₀·e^(−λt)">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-2 font-medium">Radionúclido</th>
                <th className="pb-2 text-right font-medium">Residuos</th>
                <th className="pb-2 text-right font-medium">Al ingreso (Bq/cm²)</th>
                <th className="pb-2 text-right font-medium">Hoy (Bq/cm²)</th>
                <th className="pb-2 text-right font-medium">Bajo el límite hoy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {decaimientoNuclido.map((d) => (
                <tr key={d.nuclido}>
                  <td className="py-2.5 font-medium">{d.nuclido} <span className="font-normal text-muted-foreground">· T½ {NUCLIDOS[d.nuclido].semividaTexto}</span></td>
                  <td className="py-2.5 text-right tabular-nums">{d.n}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatoNumero(d.inicial, 1)}</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">{formatoNumero(d.hoy, 2)}</td>
                  <td className="py-2.5 text-right">
                    <div className="ml-auto flex w-28 items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-success" style={{ width: `${d.n ? (d.bajo / d.n) * 100 : 0}%` }} /></div>
                      <span className="w-9 text-right tabular-nums">{d.bajo}/{d.n}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted-foreground">La estimación orienta la planificación; la eliminación siempre requiere la medición final bajo el límite.</p>
        </Seccion>
      </div>

      <Seccion titulo="Generación mensual" descripcion={`N° de residuos ingresados a bodega por mes y tipo (${periodoTxt})`}>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={serie} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="mes" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={{ borderRadius: 6, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
              {tiposUsados.map((t, i) => <Bar key={t.id} dataKey={t.nombre} stackId="a" fill={t.color} radius={i === tiposUsados.length - 1 ? [3, 3, 0, 0] : 0} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Seccion>

      <div className="grid gap-5 xl:grid-cols-[1fr_1.15fr]">
        <Seccion titulo="Próximas eliminaciones" descripcion="Residuos en bodega ordenados por fecha de eliminación">
          {enBodega.length === 0 ? <p className="text-sm text-muted-foreground">La bodega está vacía.</p> : (
            <ul className="divide-y divide-border">
              {[...listos, ...proximos].slice(0, 8).map((r) => {
                const dias = diferenciaDias(hoy, r.fecha_eliminacion);
                return (
                  <li key={r.id} className="flex items-center gap-3 py-2.5">
                    <div className="w-14 shrink-0 text-right">
                      <p className="text-xs text-muted-foreground">N°</p>
                      <p className="font-bold tabular-nums">{r.n_etiqueta}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-sm"><TipoChip tipo={r.tipo} /><span className="tabular-nums text-muted-foreground">{formatoFecha(r.fecha_eliminacion)}</span></div>
                      <div className="mt-1.5"><BarraDecaimiento r={r} hoy={hoy} /></div>
                    </div>
                    <div className="w-24 shrink-0 text-right text-sm">
                      {dias <= 0
                        ? <button onClick={() => acciones.eliminar(r)} className="rounded-md bg-warning px-2.5 py-1 text-xs font-semibold text-warning-foreground">Eliminar</button>
                        : <span className="tabular-nums">en <strong>{dias}</strong> d</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Seccion>

        <Seccion titulo="Resumen por tipo" descripcion={`Promedios de ingreso en ${periodoTxt}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">Tipo</th>
                  <th className="pb-2 text-right font-medium">Generados</th>
                  <th className="pb-2 text-right font-medium">Eliminados</th>
                  <th className="pb-2 text-right font-medium">Bq/cm² medio</th>
                  <th className="pb-2 text-right font-medium">Días medios</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {porTipo.map(({ t, generados, eliminados, bqProm, diasProm }) => (
                  <tr key={t.id}>
                    <td className="py-2"><TipoChip tipo={t.id} /></td>
                    <td className="py-2 text-right tabular-nums">{generados}</td>
                    <td className="py-2 text-right tabular-nums">{eliminados}</td>
                    <td className="py-2 text-right tabular-nums">{formatoNumero(bqProm, 1)}</td>
                    <td className="py-2 text-right tabular-nums">{formatoNumero(diasProm, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Seccion>
      </div>
    </div>
  );
}

function Indicador({ titulo, valor, detalle, acento, destacado, pequeno, href }: {
  titulo: string; valor: React.ReactNode; detalle: string; acento: string; destacado?: boolean; pequeno?: boolean; href?: string;
}) {
  const cls = clsx("relative block overflow-hidden rounded-lg border bg-surface px-5 py-4 text-left", destacado ? "border-warning" : "border-border", href && "hover:bg-surface-elevated");
  const contenido = (
    <>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: acento }} />
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className={clsx("mt-1 font-bold tabular-nums tracking-tight", pequeno ? "text-2xl" : "text-4xl")}>{valor}</p>
      <p className="mt-1 truncate text-xs text-muted-foreground">{detalle}</p>
    </>
  );
  return href ? <Link href={href} className={cls}>{contenido}</Link> : <div className={cls}>{contenido}</div>;
}

/* ───────────────────────── Bodega ───────────────────────── */

function Bodega({ registros, hoy, acciones, imprimirVarias }: { registros: RegistroResiduo[]; hoy: string; acciones: Acciones; imprimirVarias: (r: RegistroResiduo[]) => void }) {
  const [tipo, setTipo] = React.useState<string>("todos");
  const [sel, setSel] = React.useState<Set<number>>(new Set());
  const lista = registros
    .filter((r) => !r.eliminado && (tipo === "todos" || r.tipo === tipo))
    .sort((a, b) => a.fecha_eliminacion.localeCompare(b.fecha_eliminacion) || a.n_etiqueta - b.n_etiqueta);
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <Seccion titulo="Bodega de residuos por eliminar" descripcion="Cada barra muestra el avance desde la dispensa hasta la fecha de eliminación"
      accion={<div className="flex flex-wrap gap-2">
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="rounded-md border border-input bg-surface px-2.5 py-1.5 text-sm">
          <option value="todos">Todos los tipos</option>
          {TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
        <BotonSecundario disabled={!sel.size} onClick={() => imprimirVarias(lista.filter((r) => sel.has(r.id)))}><Printer className="h-4 w-4" />Imprimir {sel.size || ""} etiqueta{sel.size === 1 ? "" : "s"}</BotonSecundario>
      </div>}>
      {lista.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No hay residuos de este tipo en la bodega.</p> : (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {lista.map((r) => {
            const e = estadoResiduo(r, hoy);
            const dias = diferenciaDias(hoy, r.fecha_eliminacion);
            const t = tipoInfo(r.tipo);
            return (
              <article key={r.id} className={clsx("rounded-lg border bg-surface p-4", e === "listo" ? "border-warning" : "border-border")} style={{ borderLeft: `4px solid ${t.color}` }}>
                <div className="flex items-start justify-between gap-3">
                  <label className="flex items-start gap-2.5">
                    <input type="checkbox" className="mt-1" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Seleccionar etiqueta ${r.n_etiqueta}`} />
                    <span>
                      <span className="block text-lg font-bold leading-tight tabular-nums">N° {r.n_etiqueta}{r.n_lote ? <span className="text-sm font-medium text-muted-foreground"> · lote {r.n_lote}</span> : null}</span>
                      <span className="block text-sm">{t.nombre}</span>
                    </span>
                  </label>
                  <EstadoChip e={e} />
                </div>
                <div className="mt-3"><BarraDecaimiento r={r} hoy={hoy} /></div>
                <div className="mt-1.5 flex justify-between text-xs text-muted-foreground tabular-nums">
                  <span>Dispensa {formatoFecha(r.fecha_dispensa)}</span>
                  <span>Eliminación {formatoFecha(r.fecha_eliminacion)}</span>
                </div>
                {r.bq_cm2 != null ? (
                  <p className="mt-2 text-xs text-muted-foreground tabular-nums">Ingreso {formatoNumero(r.bq_cm2, 2)} Bq/cm² · hoy ≈ <strong className="text-foreground">{formatoNumero(bqEstimado(r, hoy), 2)}</strong> Bq/cm²</p>
                ) : null}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-sm">{dias > 0 ? <>Faltan <strong className="tabular-nums">{dias}</strong> días</> : <strong className="text-warning">Fecha cumplida{dias < 0 ? ` hace ${-dias} d` : ""}</strong>}</span>
                  <div className="flex gap-1.5">
                    <button onClick={() => acciones.etiqueta(r)} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium hover:bg-muted"><Tag className="h-3.5 w-3.5" />Etiqueta</button>
                    <button onClick={() => acciones.eliminar(r)} className={clsx("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold", e === "listo" ? "bg-warning text-warning-foreground" : "border border-border hover:bg-muted")}><CheckCircle2 className="h-3.5 w-3.5" />Eliminar</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </Seccion>
  );
}

/* ───────────────────────── Registro ───────────────────────── */

function Registro({ registros, hoy, acciones, imprimirVarias }: { registros: RegistroResiduo[]; hoy: string; acciones: Acciones; imprimirVarias: (r: RegistroResiduo[]) => void }) {
  const [q, setQ] = React.useState("");
  const [tipo, setTipo] = React.useState("todos");
  const [estado, setEstado] = React.useState<"todos" | EstadoResiduo>("todos");
  const [anio, setAnio] = React.useState("todos");
  const [limite, setLimite] = React.useState(100);
  const anios = Array.from(new Set(registros.map((r) => r.fecha_dispensa.slice(0, 4)))).sort().reverse();

  const lista = registros.filter((r) => {
    if (tipo !== "todos" && r.tipo !== tipo) return false;
    if (estado !== "todos" && estadoResiduo(r, hoy) !== estado) return false;
    if (anio !== "todos" && !r.fecha_dispensa.startsWith(anio)) return false;
    if (q.trim()) {
      const s = q.trim().toLowerCase();
      if (!String(r.n_etiqueta).includes(s) && !(r.n_lote ?? "").toLowerCase().includes(s)) return false;
    }
    return true;
  });

  async function exportar() {
    const XLSX = await import("xlsx");
    const filas = lista.map((r) => ({
      "Tipo de residuo": tipoInfo(r.tipo).nombre,
      "Radionúclido": r.radionuclido,
      "N° etiqueta": r.n_etiqueta,
      "N° lote": r.n_lote ?? "",
      "CPS medida": r.cps_medida, "Fondo CPS": r.cps_fondo, "µSv/h": r.usv_medida,
      "Bq/cm²": r.bq_cm2 != null ? Number(r.bq_cm2.toFixed(3)) : null,
      "Tiempo dispensa (días)": Number(Number(r.dias_decaimiento).toFixed(2)),
      "Fecha dispensa": formatoFecha(r.fecha_dispensa),
      "Fecha eliminación": formatoFecha(r.fecha_eliminacion),
      "Días restantes": r.eliminado ? "" : diferenciaDias(hoy, r.fecha_eliminacion),
      "CPS final": r.cps_final, "Fondo final": r.fondo_final, "µSv/h final": r.usv_final,
      "Bq/cm² final": r.bq_cm2_final != null ? Number(r.bq_cm2_final.toFixed(3)) : null,
      "Eliminado": r.eliminado ? "OK" : "PENDIENTE",
      "Firma OPR": r.firma_opr ?? "PENDIENTE",
      "Fecha medición final": formatoFecha(r.fecha_medicion_final),
    }));
    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Estadistica");
    XLSX.writeFile(wb, `residuos-radiactivos-${hoy}.xlsx`);
  }

  const th = "whitespace-nowrap px-2.5 py-2 text-left text-xs font-semibold text-muted-foreground";
  const td = "whitespace-nowrap px-2.5 py-2 tabular-nums";

  return (
    <Seccion titulo="Registro de residuos" descripcion="Todas las mediciones de ingreso y de eliminación (equivale a la hoja Estadistica)"
      accion={<div className="flex flex-wrap gap-2">
        <BotonSecundario onClick={() => imprimirVarias(lista.slice(0, 64))} disabled={!lista.length}><Printer className="h-4 w-4" />Etiquetas del filtro</BotonSecundario>
        <BotonSecundario onClick={exportar}><Download className="h-4 w-4" />Exportar Excel</BotonSecundario>
      </div>}>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="N° etiqueta o lote" className="w-48 rounded-md border border-input bg-surface py-2 pl-8 pr-3 text-sm" />
        </div>
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="rounded-md border border-input bg-surface px-2.5 py-2 text-sm">
          <option value="todos">Todos los tipos</option>
          {TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
        <select value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)} className="rounded-md border border-input bg-surface px-2.5 py-2 text-sm">
          <option value="todos">Todos los estados</option>
          {(Object.keys(ESTADO_LABEL) as EstadoResiduo[]).map((k) => <option key={k} value={k}>{ESTADO_LABEL[k]}</option>)}
        </select>
        <select value={anio} onChange={(e) => setAnio(e.target.value)} className="rounded-md border border-input bg-surface px-2.5 py-2 text-sm">
          <option value="todos">Todos los años</option>
          {anios.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <span className="self-center text-sm text-muted-foreground">{lista.length} registros</span>
      </div>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/70">
            <tr>
              <th className={th} rowSpan={2}>Tipo</th>
              <th className={th} rowSpan={2}>N° etiqueta / lote</th>
              <th className={clsx(th, "border-l border-border text-center")} colSpan={4}>Medición de ingreso</th>
              <th className={clsx(th, "border-l border-border text-center")} colSpan={4}>Decaimiento</th>
              <th className={clsx(th, "border-l border-border text-center")} colSpan={4}>Medición final</th>
              <th className={clsx(th, "border-l border-border")} rowSpan={2}>Estado</th>
              <th className={th} rowSpan={2}>OPR</th>
              <th className={th} rowSpan={2}><span className="sr-only">Acciones</span></th>
            </tr>
            <tr>
              <th className={clsx(th, "border-l border-border text-right")}>CPS</th><th className={clsx(th, "text-right")}>Fondo</th><th className={clsx(th, "text-right")}>µSv/h</th><th className={clsx(th, "text-right")}>Bq/cm²</th>
              <th className={clsx(th, "border-l border-border text-right")}>Días</th><th className={th}>Dispensa</th><th className={th}>Eliminación</th><th className={clsx(th, "text-right")}>Restan</th>
              <th className={clsx(th, "border-l border-border text-right")}>CPS</th><th className={clsx(th, "text-right")}>Fondo</th><th className={clsx(th, "text-right")}>µSv/h</th><th className={clsx(th, "text-right")}>Bq/cm²</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lista.slice(0, limite).map((r) => {
              const e = estadoResiduo(r, hoy);
              const restan = diferenciaDias(hoy, r.fecha_eliminacion);
              return (
                <tr key={r.id} className="hover:bg-surface-elevated">
                  <td className="whitespace-nowrap px-2.5 py-2"><TipoChip tipo={r.tipo} /></td>
                  <td className={clsx(td, "font-semibold")}>{r.n_etiqueta}{r.n_lote ? <span className="font-normal text-muted-foreground"> / {r.n_lote}</span> : null}</td>
                  <td className={clsx(td, "border-l border-border text-right")}>{formatoNumero(r.cps_medida, 1)}</td>
                  <td className={clsx(td, "text-right")}>{formatoNumero(r.cps_fondo, 1)}</td>
                  <td className={clsx(td, "text-right")}>{formatoNumero(r.usv_medida, 2)}</td>
                  <td className={clsx(td, "text-right font-medium")}>{formatoNumero(r.bq_cm2, 2)}</td>
                  <td className={clsx(td, "border-l border-border text-right")} title={r.metodo_calculo === "referencia" ? "Días de referencia (sin medición)" : undefined}>{formatoNumero(r.dias_decaimiento, 1)}{r.metodo_calculo === "referencia" ? "*" : ""}</td>
                  <td className={td}>{formatoFecha(r.fecha_dispensa)}</td>
                  <td className={clsx(td, "font-medium")}>{formatoFecha(r.fecha_eliminacion)}</td>
                  <td className={clsx(td, "text-right", !r.eliminado && restan <= 0 && "font-semibold text-warning")}>{r.eliminado ? "—" : restan}</td>
                  <td className={clsx(td, "border-l border-border text-right")}>{formatoNumero(r.cps_final, 1)}</td>
                  <td className={clsx(td, "text-right")}>{formatoNumero(r.fondo_final, 1)}</td>
                  <td className={clsx(td, "text-right")}>{formatoNumero(r.usv_final, 2)}</td>
                  <td className={clsx(td, "text-right")}>{formatoNumero(r.bq_cm2_final, 2)}</td>
                  <td className="border-l border-border px-2.5 py-2"><EstadoChip e={e} /></td>
                  <td className={td}>{r.firma_opr ?? "—"}</td>
                  <td className="whitespace-nowrap px-2 py-1.5">
                    <div className="flex justify-end gap-0.5">
                      <IconoBoton titulo="Etiqueta" onClick={() => acciones.etiqueta(r)}><Tag className="h-4 w-4" /></IconoBoton>
                      {r.eliminado
                        ? <IconoBoton titulo="Volver a bodega" onClick={() => acciones.reabrir(r)}><RotateCcw className="h-4 w-4" /></IconoBoton>
                        : <IconoBoton titulo="Registrar eliminación" onClick={() => acciones.eliminar(r)}><CheckCircle2 className="h-4 w-4" /></IconoBoton>}
                      <IconoBoton titulo="Editar" onClick={() => acciones.editar(r)}><Pencil className="h-4 w-4" /></IconoBoton>
                      <IconoBoton titulo="Dar de baja" onClick={() => acciones.baja(r)} peligro><Trash2 className="h-4 w-4" /></IconoBoton>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {lista.length > limite ? (
        <div className="mt-3 text-center"><BotonSecundario onClick={() => setLimite(limite + 200)}>Mostrar más ({lista.length - limite} restantes)</BotonSecundario></div>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">* Sin medición de ingreso: se usaron los días de referencia del radionúclido.</p>
    </Seccion>
  );
}

function IconoBoton({ titulo, onClick, children, peligro }: { titulo: string; onClick: () => void; children: React.ReactNode; peligro?: boolean }) {
  return (
    <button title={titulo} aria-label={titulo} onClick={onClick}
      className={clsx("rounded-md p-1.5 text-muted-foreground hover:bg-muted", peligro ? "hover:text-danger" : "hover:text-foreground")}>
      {children}
    </button>
  );
}

/* ───────────────────────── Parámetros ───────────────────────── */

function Parametros() {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Seccion titulo="Cómo se calcula la fecha de eliminación" descripcion="Mismas fórmulas de la planilla GESTION DE RESIDUOS">
        <ol className="space-y-4 text-sm">
          <li>
            <p className="font-semibold">Contaminación superficial de ingreso</p>
            <p className="mt-1 rounded-md bg-muted px-3 py-2 font-mono text-[13px]">Bq/cm² = (CPS medida − CPS fondo) × (100 / ε) / A</p>
            <p className="mt-1 text-muted-foreground">Eficiencia del detector ε = {DETECTOR_DEFAULT.eficienciaPct} % y área de la sonda A = {DETECTOR_DEFAULT.areaCm2} cm² (editables en cada ingreso).</p>
          </li>
          <li>
            <p className="font-semibold">Tiempo de dispensa</p>
            <p className="mt-1 rounded-md bg-muted px-3 py-2 font-mono text-[13px]">t (días) = ln(Bq/cm² / límite) / λ</p>
            <p className="mt-1 text-muted-foreground">Límite de dispensa {DETECTOR_DEFAULT.limiteBqCm2} Bq/cm². Si la medición ya está bajo el límite, t = 0. Si no hay medición, se usan los días de referencia del radionúclido.</p>
          </li>
          <li>
            <p className="font-semibold">Fecha de eliminación</p>
            <p className="mt-1 rounded-md bg-muted px-3 py-2 font-mono text-[13px]">Fecha dispensa + t (redondeado hacia arriba)</p>
            <p className="mt-1 text-muted-foreground">El día se redondea hacia arriba para no eliminar antes de tiempo; la planilla truncaba los decimales.</p>
          </li>
          <li>
            <p className="font-semibold">Eliminación</p>
            <p className="mt-1 text-muted-foreground">Antes de eliminar se repite la medición. Solo se permite si la contaminación final queda bajo el límite, y se registra la firma del OPR.</p>
          </li>
        </ol>
      </Seccion>

      <div className="space-y-5">
        <Seccion titulo="Radionúclidos" descripcion="λ = ln 2 / T½">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="pb-2 font-medium">Radionúclido</th><th className="pb-2 font-medium">T½</th><th className="pb-2 text-right font-medium">λ (d⁻¹)</th><th className="pb-2 text-right font-medium">Días de referencia</th></tr></thead>
            <tbody className="divide-y divide-border">
              {Object.values(NUCLIDOS).map((n) => (
                <tr key={n.nombre}><td className="py-2 font-medium">{n.nombre}</td><td className="py-2">{n.semividaTexto}</td><td className="py-2 text-right tabular-nums">{formatoNumero(n.lambdaDia, 4)}</td><td className="py-2 text-right tabular-nums">{n.diasReferencia}</td></tr>
              ))}
            </tbody>
          </table>
        </Seccion>
        <Seccion titulo="Tipos de residuo">
          <ul className="divide-y divide-border text-sm">
            {TIPOS_ACTIVOS.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2"><TipoChip tipo={t.id} /><span className="text-muted-foreground">{t.nuclido}{t.usaLote ? " · con N° de lote" : ""}</span></li>
            ))}
          </ul>
        </Seccion>
        <div className="rounded-lg border border-warning bg-warning-subtle px-5 py-4 text-sm">
          <p className="font-semibold text-warning">Diferencia con la planilla</p>
          <p className="mt-1 text-foreground">Desde fines de julio de 2025 la planilla calcula casi todos los residuos con λ = 0,252 (Mo‑99), también los de I‑131 y Tc‑99m. Antes, el I‑131 usaba λ = 0,0865 con un límite de 4 Bq/cm². Aquí cada tipo usa la semivida de su propio radionúclido y el límite de 0,4 Bq/cm², por lo que los residuos de I‑131 quedan más tiempo en bodega que en la planilla.</p>
        </div>
      </div>
    </div>
  );
}
