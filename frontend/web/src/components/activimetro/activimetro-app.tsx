"use client";

/**
 * Control de calidad del activímetro — OIEA TECDOC‑602 (Anexo QA 08).
 * Panel + una pestaña por cada hoja de la planilla del servicio.
 */
import * as React from "react";
import Link from "next/link";
import { clsx } from "clsx";
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, Legend, Cell, ReferenceArea,
} from "recharts";
import {
  Plus, Upload, Eye, Pencil, PenLine, Trash2, Gauge, CheckCircle2, AlertTriangle, Clock, FileSpreadsheet, Settings2, Save, X, Info,
} from "lucide-react";
import {
  calcularPrecision, calcularLinealidad, calcularFondo, calcularGeometria, vencimiento,
  TOLERANCIAS, FRECUENCIAS, NOMBRE_CONTROL, RADIONUCLIDOS, UNIDADES_ACTIVIDAD, UNIDADES_TIEMPO,
  radionuclido, vidaMediaEnHoras, num, fmt, fmtFecha, hoyLocal,
  type VistaActivimetro, type TipoControl, type Resultado, type EntradaPrecision, type EntradaLinealidad,
  type EntradaGeometria, type UnidadActividad, type UnidadTiempo, type EstadoVencimiento,
} from "@/lib/activimetro-tecdoc";
import type { Equipo, Control } from "@/lib/activimetro-tecdoc-db";
import { Dialogo, Campo, inputCls, BotonPrimario, BotonSecundario } from "@/components/residuos/residuos-formularios";
import { ImportarPlanillaActivimetro } from "./importar-planilla";
import { VistaPreviaInforme } from "./vista-previa";
import type { DatosInforme } from "@/lib/activimetro-informe";

/** Abre la vista previa (imprimir / PDF) desde cualquier parte del módulo. */
const PreviaCtx = React.createContext<(d: DatosInforme) => void>(() => {});
const useVistaPrevia = () => React.useContext(PreviaCtx);

const RUTA: Record<VistaActivimetro, string> = {
  panel: "/quality-control/activimetro",
  precision: "/quality-control/activimetro/precision",
  linealidad: "/quality-control/activimetro/linealidad",
  fondo: "/quality-control/activimetro/fondo",
  geometria: "/quality-control/activimetro/geometria",
  historial: "/quality-control/activimetro/historial",
  formulas: "/quality-control/activimetro/formulas",
};

const TIPOS: TipoControl[] = ["precision", "linealidad", "fondo", "geometria"];

/* ───────────────────────── piezas ───────────────────────── */

const CHIP: Record<string, string> = {
  PASO: "bg-success-subtle text-success",
  DENTRO: "bg-success-subtle text-success",
  "NO PASO": "bg-danger-subtle text-danger",
  INVESTIGAR: "bg-warning-subtle text-warning",
  PENDIENTE: "bg-muted text-muted-foreground",
};
export function ResultadoChip({ r, grande }: { r: Resultado | string; grande?: boolean }) {
  return <span className={clsx("inline-flex whitespace-nowrap rounded-full font-semibold", grande ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs", CHIP[r] ?? CHIP.PENDIENTE)}>{r === "DENTRO" ? "DENTRO DE RANGO" : r}</span>;
}

const VENC: Record<EstadoVencimiento, { label: string; cls: string }> = {
  al_dia: { label: "Al día", cls: "text-success" },
  por_vencer: { label: "Por vencer", cls: "text-warning" },
  vencido: { label: "Vencido", cls: "text-danger" },
  sin_registro: { label: "Sin registro", cls: "text-muted-foreground" },
};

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

function Dato({ label, valor, unidad, fuerte }: { label: string; valor: string; unidad?: string; fuerte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/60 py-1.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className={clsx("tabular-nums", fuerte && "font-semibold")}>{valor}{unidad ? <span className="ml-1 text-xs text-muted-foreground">{unidad}</span> : null}</span>
    </div>
  );
}

const nStr = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));

function NumInput({ value, onChange, placeholder, className, ...rest }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [txt, setTxt] = React.useState(nStr(value));
  React.useEffect(() => { if (num(txt) !== value) setTxt(nStr(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <input {...rest} inputMode="decimal" className={clsx(inputCls, className)} placeholder={placeholder} value={txt} onChange={(e) => { setTxt(e.target.value); onChange(num(e.target.value)); }} />;
}

function Aviso({ tono = "info", children }: { tono?: "info" | "warning" | "danger" | "success"; children: React.ReactNode }) {
  const cls = { info: "bg-info-subtle text-info", warning: "bg-warning-subtle text-warning", danger: "bg-danger-subtle text-danger", success: "bg-success-subtle text-success" }[tono];
  const Icon = tono === "success" ? CheckCircle2 : tono === "info" ? Info : AlertTriangle;
  return <p className={clsx("flex items-start gap-2 rounded-md px-3 py-2 text-sm", cls)}><Icon className="mt-0.5 h-4 w-4 shrink-0" /><span>{children}</span></p>;
}

/* ───────────────────────── App ───────────────────────── */

export function ActivimetroApp({ vista }: { vista: VistaActivimetro }) {
  const [equipos, setEquipos] = React.useState<Equipo[]>([]);
  const [controles, setControles] = React.useState<Control[]>([]);
  const [equipoId, setEquipoId] = React.useState<number | null>(null);
  const [cargando, setCargando] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [aviso, setAviso] = React.useState<string | null>(null);
  const [importar, setImportar] = React.useState(false);
  const [fichaAbierta, setFichaAbierta] = React.useState(false);
  const [editar, setEditar] = React.useState<Control | null>(null);
  const [previa, setPrevia] = React.useState<DatosInforme | null>(null);

  const cargar = React.useCallback(async () => {
    setError(null);
    try {
      const r = await fetch("/api/quality-control/activimetro/tecdoc", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "No se pudo cargar.");
      setEquipos(j.equipos); setControles(j.controles);
      setEquipoId((cur) => cur ?? j.equipos[0]?.id ?? null);
    } catch (e) { setError((e as Error).message); } finally { setCargando(false); }
  }, []);
  React.useEffect(() => { cargar(); }, [cargar]);
  React.useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 6000); return () => clearTimeout(t); }, [aviso]);
  React.useEffect(() => { setEditar(null); }, [vista]);

  const equipo = equipos.find((e) => e.id === equipoId) ?? null;
  const delEquipo = controles.filter((c) => equipoId == null || c.equipo_id === equipoId || c.equipo_id == null);
  const hoy = hoyLocal();

  async function darDeBaja(c: Control) {
    if (!confirm(`¿Dar de baja el control de ${NOMBRE_CONTROL[c.tipo].toLowerCase()} del ${fmtFecha(c.fecha)}? Deja de mostrarse, pero no se borra de la base de datos.`)) return;
    const r = await fetch(`/api/quality-control/activimetro/tecdoc/${c.id}`, { method: "DELETE" });
    if (r.ok) { setAviso("Control dado de baja."); cargar(); }
  }

  async function guardar(tipo: TipoControl, payload: { fecha: string; responsable: string; observaciones: string; entrada: Record<string, unknown> }, id?: number) {
    const r = await fetch(id ? `/api/quality-control/activimetro/tecdoc/${id}` : "/api/quality-control/activimetro/tecdoc", {
      method: id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo, equipo_id: equipoId, ...payload }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || "No se pudo guardar.");
    setAviso(`${NOMBRE_CONTROL[tipo]} del ${fmtFecha(payload.fecha)} ${id ? "actualizado" : "guardado"}: ${j.control.estado === "DENTRO" ? "dentro de rango" : j.control.estado}.`);
    setEditar(null);
    await cargar();
  }

  const conteo = (t: TipoControl) => delEquipo.filter((c) => c.tipo === t).length;
  const tabs: { k: VistaActivimetro; label: string; n?: number }[] = [
    { k: "panel", label: "Panel" },
    { k: "precision", label: "Precisión y exactitud", n: conteo("precision") },
    { k: "linealidad", label: "Linealidad", n: conteo("linealidad") },
    { k: "fondo", label: "Respuesta al fondo", n: conteo("fondo") },
    { k: "geometria", label: "Geometría / volumen", n: conteo("geometria") },
    { k: "historial", label: "Registro histórico", n: delEquipo.length },
    { k: "formulas", label: "Fórmulas y tolerancias" },
  ];

  const onEditar = (c: Control | null) => { setEditar(c); if (c) window.scrollTo({ top: 0, behavior: "smooth" }); };
  const comunes = { equipo, controles: delEquipo, hoy, onBaja: darDeBaja, onEditar, editar, onGuardar: guardar };

  return (
    <PreviaCtx.Provider value={setPrevia}>
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent text-accent-foreground"><Gauge className="h-6 w-6" /></div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Control de calidad del activímetro</h1>
            <p className="text-sm text-muted-foreground">
              OIEA TECDOC‑602 · Anexo QA 08
              {equipo ? <> · <span className="font-medium text-foreground">{[equipo.marca, equipo.modelo].filter(Boolean).join(" ")}</span>{equipo.serie ? ` · N° serie ${equipo.serie}` : ""}</> : null}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {equipos.length > 1 ? (
            <select className={clsx(inputCls, "w-auto")} value={equipoId ?? ""} onChange={(e) => setEquipoId(Number(e.target.value))} aria-label="Equipo">
              {equipos.map((e) => <option key={e.id} value={e.id}>{[e.marca, e.modelo, e.serie].filter(Boolean).join(" · ")}</option>)}
            </select>
          ) : null}
          <BotonSecundario onClick={() => setFichaAbierta(true)}><Settings2 className="h-4 w-4" />Ficha del equipo</BotonSecundario>
          <Link href={vista === "panel" || vista === "historial" || vista === "formulas" ? RUTA.precision : RUTA[vista]}
            className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3.5 py-2 text-sm font-medium hover:bg-muted"><PenLine className="h-4 w-4" />Ingreso manual</Link>
          <BotonPrimario onClick={() => setImportar(true)}><Upload className="h-4 w-4" />Importar planilla Excel</BotonPrimario>
        </div>
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Secciones">
        {tabs.map((t) => (
          <Link key={t.k} href={RUTA[t.k]} aria-current={vista === t.k ? "page" : undefined}
            className={clsx("-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors",
              vista === t.k ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
            {t.n ? <span className={clsx("rounded-full px-1.5 text-xs tabular-nums", vista === t.k ? "bg-accent text-accent-foreground" : "bg-muted")}>{t.n}</span> : null}
          </Link>
        ))}
      </nav>

      {aviso ? <p className="rounded-md bg-success-subtle px-4 py-2.5 text-sm text-success" role="status">{aviso}</p> : null}
      {error ? <p className="rounded-md bg-danger-subtle px-4 py-2.5 text-sm text-danger">{error}</p> : null}

      {cargando ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Cargando controles…</p>
      ) : !equipo && vista !== "formulas" ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-16 text-center">
          <p className="text-lg font-semibold">Registre el activímetro para comenzar</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted-foreground">Puede importar la planilla Anexo QA 08 (carga la ficha del equipo y los controles que tenga) o completar la ficha a mano.</p>
          <div className="mt-5 flex justify-center gap-2">
            <BotonSecundario onClick={() => setFichaAbierta(true)}><Settings2 className="h-4 w-4" />Completar ficha</BotonSecundario>
            <BotonPrimario onClick={() => setImportar(true)}><Upload className="h-4 w-4" />Importar planilla Excel</BotonPrimario>
          </div>
        </div>
      ) : vista === "panel" ? (
        <Panel {...comunes} onFicha={() => setFichaAbierta(true)} />
      ) : vista === "precision" ? (
        <VistaPrecision {...comunes} />
      ) : vista === "linealidad" ? (
        <VistaLinealidad {...comunes} />
      ) : vista === "fondo" ? (
        <VistaFondo {...comunes} />
      ) : vista === "geometria" ? (
        <VistaGeometria {...comunes} />
      ) : vista === "historial" ? (
        <Historial {...comunes} />
      ) : (
        <Formulas />
      )}

      {fichaAbierta ? (
        <FichaEquipo equipo={equipo} onClose={() => setFichaAbierta(false)} onGuardado={(e) => { setFichaAbierta(false); setEquipoId(e.id); setAviso("Ficha del equipo guardada."); cargar(); }} />
      ) : null}
      {importar ? (
        <ImportarPlanillaActivimetro onClose={() => setImportar(false)} onImportado={(m, id) => { setImportar(false); if (id) setEquipoId(id); setAviso(m); cargar(); }} />
      ) : null}
      {previa ? <VistaPreviaInforme datos={previa} onClose={() => setPrevia(null)} /> : null}
    </div>
    </PreviaCtx.Provider>
  );
}

interface Comunes {
  equipo: Equipo | null;
  controles: Control[];
  hoy: string;
  editar: Control | null;
  onBaja: (c: Control) => void;
  onEditar: (c: Control | null) => void;
  onGuardar: (tipo: TipoControl, p: { fecha: string; responsable: string; observaciones: string; entrada: Record<string, unknown> }, id?: number) => Promise<void>;
}

/* ───────────────────────── Panel ───────────────────────── */

function valorClave(c: Control): string {
  if (c.tipo === "precision") return `máx. ${fmt(c.valor_principal, 2)} % · exactitud ${fmt(c.exactitud, 2)} %`;
  if (c.tipo === "fondo") return `variación ${fmt(c.valor_principal, 1)} %`;
  return `desv. máx. ${fmt(c.valor_principal, 2)} %`;
}

function Panel({ equipo, controles, hoy, onFicha }: Comunes & { onFicha: () => void }) {
  const ultimo = (t: TipoControl) => controles.filter((c) => c.tipo === t).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id)[0] ?? null;
  const prec = controles.filter((c) => c.tipo === "precision").sort((a, b) => a.fecha.localeCompare(b.fecha));
  const fondo = calcularFondo(controles.filter((c) => c.tipo === "fondo").map((c) => ({ id: c.id, fecha: c.fecha, lectura: Number(c.entrada.lectura) })));
  const lin = controles.filter((c) => c.tipo === "linealidad").sort((a, b) => a.fecha.localeCompare(b.fecha));
  const calExt = equipo?.proxima_calibracion ? { dias: Math.round((Date.parse(equipo.proxima_calibracion) - Date.parse(hoy)) / 86_400_000) } : null;

  const pendientes = TIPOS.filter((t) => { const u = ultimo(t); const v = vencimiento(t, u?.fecha ?? null, hoy); return v.estado === "vencido" || v.estado === "sin_registro"; });
  const fuera = TIPOS.map(ultimo).filter((c): c is Control => !!c && (c.estado === "NO PASO" || c.estado === "INVESTIGAR"));

  return (
    <div className="space-y-5">
      {fuera.length ? <Aviso tono="danger">Último resultado fuera de tolerancia en: {fuera.map((c) => `${NOMBRE_CONTROL[c.tipo]} (${fmtFecha(c.fecha)})`).join(", ")}. Restrinja el uso clínico y registre la acción correctiva.</Aviso> : null}
      {pendientes.length ? <Aviso tono="warning">Controles vencidos o sin registro: {pendientes.map((t) => NOMBRE_CONTROL[t]).join(", ")}.</Aviso> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {TIPOS.map((t) => {
          const u = ultimo(t);
          const v = vencimiento(t, u?.fecha ?? null, hoy);
          return (
            <div key={t} className="flex flex-col rounded-lg border border-border bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{NOMBRE_CONTROL[t]}</p>
                  <p className="text-xs text-muted-foreground">{FRECUENCIAS[t].label}</p>
                </div>
                {u ? <ResultadoChip r={u.estado} /> : <ResultadoChip r="PENDIENTE" />}
              </div>
              <p className="mt-3 text-sm tabular-nums">{u ? valorClave(u) : "Aún no hay registros"}</p>
              <div className="mt-auto flex items-end justify-between gap-2 pt-4 text-xs">
                <div>
                  <p className="text-muted-foreground">Último: {fmtFecha(u?.fecha)}</p>
                  <p className={clsx("font-medium", VENC[v.estado].cls)}>
                    <Clock className="mr-1 inline h-3 w-3" />{VENC[v.estado].label}{v.proxima ? ` · próximo ${fmtFecha(v.proxima)}` : ""}
                  </p>
                </div>
                <Link href={RUTA[t]} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 font-medium hover:bg-muted"><Plus className="h-3.5 w-3.5" />Registrar</Link>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <Seccion titulo="Precisión y exactitud en el tiempo" descripcion={`Gráfico de control: precisión máx. (± ${TOLERANCIAS.precision} %) y exactitud (± ${TOLERANCIAS.exactitud} %)`}>
          {prec.length ? (
            <div className="h-64">
              <ResponsiveContainer>
                <LineChart data={prec.map((c) => ({ f: fmtFecha(c.fecha), precision: c.valor_principal, exactitud: c.exactitud }))} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="f" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit=" %" domain={[-12, 12]} />
                  <Tooltip formatter={(v: number) => `${fmt(v, 2)} %`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <ReferenceLine y={10} stroke="hsl(var(--danger))" strokeDasharray="4 4" />
                  <ReferenceLine y={-10} stroke="hsl(var(--danger))" strokeDasharray="4 4" />
                  <ReferenceLine y={5} stroke="hsl(var(--warning))" strokeDasharray="2 4" />
                  <ReferenceLine y={-5} stroke="hsl(var(--warning))" strokeDasharray="2 4" />
                  <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" />
                  <Line type="monotone" dataKey="exactitud" name="Exactitud (%)" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ r: 4 }} connectNulls />
                  <Line type="monotone" dataKey="precision" name="Precisión máx. (%)" stroke="hsl(var(--info))" strokeWidth={2} dot={{ r: 4 }} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="py-10 text-center text-sm text-muted-foreground">Sin controles de precisión registrados.</p>}
        </Seccion>

        <Seccion titulo="Ficha del equipo" accion={<button onClick={onFicha} className="text-sm font-medium text-accent hover:underline">Editar</button>}>
          <Dato label="Tipo" valor={equipo?.tipo ?? "—"} />
          <Dato label="Marca / modelo" valor={[equipo?.marca, equipo?.modelo].filter(Boolean).join(" ") || "—"} />
          <Dato label="N° de serie" valor={equipo?.serie ?? "—"} />
          <Dato label="Servicio" valor={equipo?.servicio ?? "—"} />
          <Dato label="Físico médico" valor={equipo?.fisico_medico ?? "—"} />
          <Dato label="Última calibración externa" valor={fmtFecha(equipo?.ultima_calibracion)} />
          <Dato label="Próxima calibración" valor={fmtFecha(equipo?.proxima_calibracion)} fuerte />
          {calExt && calExt.dias < 0 ? <div className="mt-2"><Aviso tono="danger">Calibración externa vencida hace {-calExt.dias} días.</Aviso></div> : null}
          {calExt && calExt.dias >= 0 && calExt.dias <= 60 ? <div className="mt-2"><Aviso tono="warning">Calibración externa vence en {calExt.dias} días.</Aviso></div> : null}
          {!equipo?.proxima_calibracion ? <p className="mt-2 text-xs text-muted-foreground">Registre la calibración externa (LMRI/CCHEN) para recibir el aviso de vencimiento.</p> : null}
        </Seccion>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Seccion titulo="Respuesta al fondo" descripcion={`Línea base ${fmt(fondo.lineaBase, 3)} · investigar si la variación es ≥ ${TOLERANCIAS.fondo} %`}>
          <GraficoFondo filas={fondo.filas} base={fondo.lineaBase} />
        </Seccion>
        <Seccion titulo="Linealidad" descripcion={`Desviación máxima respecto del decaimiento teórico (± ${TOLERANCIAS.linealidad} %)`}>
          {lin.length ? (
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={lin.map((c) => ({ f: fmtFecha(c.fecha), v: c.valor_principal, e: c.estado }))} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="f" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit=" %" domain={[0, (max: number) => Math.max(12, Math.ceil(max))]} />
                  <Tooltip formatter={(v: number) => `${fmt(v, 2)} %`} />
                  <ReferenceLine y={10} stroke="hsl(var(--danger))" strokeDasharray="4 4" />
                  <Bar dataKey="v" name="Desviación máx." radius={[4, 4, 0, 0]}>
                    {lin.map((c) => <Cell key={c.id} fill={c.estado === "PASO" ? "hsl(var(--accent))" : "hsl(var(--danger))"} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="py-10 text-center text-sm text-muted-foreground">Sin pruebas de linealidad registradas.</p>}
        </Seccion>
      </div>

      <Seccion titulo="Últimos controles">
        <TablaControles controles={controles.slice(0, 8)} equipo={equipo} todos={controles} />
      </Seccion>
    </div>
  );
}

function GraficoFondo({ filas, base }: { filas: { fecha: string; lectura: number; variacion: number | null; estado: Resultado }[]; base: number | null }) {
  if (!filas.length) return <p className="py-10 text-center text-sm text-muted-foreground">Sin lecturas de fondo registradas.</p>;
  return (
    <div className="h-56">
      <ResponsiveContainer>
        <LineChart data={filas.map((f) => ({ f: fmtFecha(f.fecha), v: f.lectura }))} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey="f" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
          <Tooltip formatter={(v: number) => fmt(v, 3)} />
          {base ? <ReferenceArea y1={base * 0.8} y2={base * 1.2} fill="hsl(var(--success))" fillOpacity={0.07} /> : null}
          {base ? <ReferenceLine y={base} stroke="hsl(var(--muted-foreground))" label={{ value: "Línea base", fontSize: 10, position: "insideTopLeft" }} /> : null}
          {base ? <ReferenceLine y={base * 1.2} stroke="hsl(var(--warning))" strokeDasharray="4 4" /> : null}
          {base ? <ReferenceLine y={base * 0.8} stroke="hsl(var(--warning))" strokeDasharray="4 4" /> : null}
          <Line type="monotone" dataKey="v" name="Fondo" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ───────────────────────── tabla común ───────────────────────── */

function datosFondo(todos: Control[], equipo: Equipo | null): DatosInforme {
  const lista = todos.filter((x) => x.tipo === "fondo");
  const r = calcularFondo(lista.map((x) => ({ id: x.id, fecha: x.fecha, lectura: Number(x.entrada.lectura), unidad: String(x.entrada.unidad ?? ""), observacion: x.observaciones })));
  const ultimo = r.filas[r.filas.length - 1];
  return {
    tipo: "fondo", fecha: ultimo?.fecha ?? hoyLocal(), responsable: lista.find((x) => x.responsable)?.responsable ?? equipo?.fisico_medico ?? null,
    observaciones: null, estado: r.resultado, entrada: {}, equipo,
    fondo: { lineaBase: r.lineaBase, maxVariacion: r.maxVariacion, filas: r.filas.map((f) => ({ fecha: f.fecha, lectura: f.lectura, unidad: f.unidad, variacion: f.variacion, estado: f.estado, observacion: f.observacion })) },
  };
}

function datosControl(c: Control, equipo: Equipo | null, todos: Control[]): DatosInforme {
  if (c.tipo === "fondo") return datosFondo(todos, equipo);
  return { tipo: c.tipo, fecha: c.fecha, responsable: c.responsable, observaciones: c.observaciones, estado: c.estado, entrada: c.entrada, equipo };
}

function TablaControles({ controles, equipo, todos, onEditar, onBaja, mostrarTipo = true }: { controles: Control[]; equipo: Equipo | null; todos: Control[]; onEditar?: (c: Control) => void; onBaja?: (c: Control) => void; mostrarTipo?: boolean }) {
  const abrir = useVistaPrevia();
  if (!controles.length) return <p className="py-8 text-center text-sm text-muted-foreground">Sin controles registrados.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr className="border-b border-border">
            <th className="py-2 pr-3">Fecha</th>
            {mostrarTipo ? <th className="py-2 pr-3">Control</th> : null}
            <th className="py-2 pr-3">Valor</th>
            <th className="py-2 pr-3">Resultado</th>
            <th className="py-2 pr-3">Responsable</th>
            <th className="py-2 pr-3">Observaciones</th>
            <th className="py-2 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {controles.map((c) => (
            <tr key={c.id} className="border-b border-border/60 last:border-0">
              <td className="whitespace-nowrap py-2 pr-3 tabular-nums">{fmtFecha(c.fecha)}</td>
              {mostrarTipo ? <td className="whitespace-nowrap py-2 pr-3">{NOMBRE_CONTROL[c.tipo]}</td> : null}
              <td className="whitespace-nowrap py-2 pr-3 tabular-nums">{valorClave(c)}</td>
              <td className="py-2 pr-3"><ResultadoChip r={c.estado} /></td>
              <td className="py-2 pr-3">{c.responsable ?? "—"}</td>
              <td className="max-w-[260px] truncate py-2 pr-3 text-muted-foreground" title={c.observaciones ?? ""}>
                {c.origen === "excel" ? <span className="mr-1.5 rounded bg-muted px-1.5 py-0.5 text-[11px]">Excel</span> : null}
                {c.observaciones ?? ""}
              </td>
              <td className="whitespace-nowrap py-2 text-right">
                <button onClick={() => abrir(datosControl(c, equipo, todos))} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" title="Vista previa, imprimir o PDF" aria-label="Vista previa, imprimir o PDF"><Eye className="h-4 w-4" /></button>
                {onEditar ? <button onClick={() => onEditar(c)} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" title="Corregir" aria-label="Corregir"><Pencil className="h-4 w-4" /></button> : null}
                {onBaja ? <button onClick={() => onBaja(c)} className="rounded p-1.5 text-muted-foreground hover:bg-danger-subtle hover:text-danger" title="Dar de baja" aria-label="Dar de baja"><Trash2 className="h-4 w-4" /></button> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Cabecera común de los formularios (fecha, responsable, observaciones). */
function useCabecera(editar: Control | null, tipo: TipoControl, equipo: Equipo | null, hoy: string) {
  const ed = editar && editar.tipo === tipo ? editar : null;
  const [fecha, setFecha] = React.useState(ed?.fecha ?? hoy);
  const [responsable, setResponsable] = React.useState(ed?.responsable ?? equipo?.fisico_medico ?? "");
  const [observaciones, setObservaciones] = React.useState(ed?.observaciones ?? "");
  return { ed, fecha, setFecha, responsable, setResponsable, observaciones, setObservaciones };
}

function PieFormulario({ ed, guardando, error, onCancelar, onGuardar, resultado, previa }: { ed: Control | null; guardando: boolean; error: string | null; onCancelar: () => void; onGuardar: () => void; resultado: Resultado; previa: () => DatosInforme }) {
  const abrir = useVistaPrevia();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <div className="flex items-center gap-2 text-sm">Resultado: <ResultadoChip r={resultado} grande /></div>
      <div className="flex flex-wrap items-center gap-2">
        {error ? <span className="text-sm text-danger">{error}</span> : null}
        {ed ? <BotonSecundario onClick={onCancelar}><X className="h-4 w-4" />Cancelar corrección</BotonSecundario> : null}
        <BotonSecundario onClick={() => abrir(previa())}><Eye className="h-4 w-4" />Vista previa / imprimir</BotonSecundario>
        <BotonPrimario onClick={onGuardar} disabled={guardando}><Save className="h-4 w-4" />{guardando ? "Guardando…" : ed ? "Guardar corrección" : "Guardar control"}</BotonPrimario>
      </div>
    </div>
  );
}

function useGuardar(onGuardar: Comunes["onGuardar"]) {
  const [guardando, setGuardando] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const run = async (...a: Parameters<Comunes["onGuardar"]>) => {
    setGuardando(true); setError(null);
    try { await onGuardar(...a); return true; } catch (e) { setError((e as Error).message); return false; } finally { setGuardando(false); }
  };
  return { guardando, error, run };
}

function Cabecera({ c }: { c: ReturnType<typeof useCabecera> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Campo label="Fecha de la medición"><input type="date" className={inputCls} value={c.fecha} onChange={(e) => c.setFecha(e.target.value)} /></Campo>
      <Campo label="Responsable"><input className={inputCls} value={c.responsable} onChange={(e) => c.setResponsable(e.target.value)} placeholder="Físico médico / TM" /></Campo>
      <Campo label="Observaciones"><input className={inputCls} value={c.observaciones} onChange={(e) => c.setObservaciones(e.target.value)} placeholder="Opcional" /></Campo>
    </div>
  );
}

/* ───────────────────────── 1. Precisión y exactitud ───────────────────────── */

function precisionInicial(ultimo: Control | null): Omit<EntradaPrecision, "fecha_medicion"> {
  const prev = ultimo?.entrada as unknown as EntradaPrecision | undefined;
  return {
    radionuclido: prev?.radionuclido ?? "Cs-137", certificado: prev?.certificado ?? "",
    actividad_cert: prev?.actividad_cert ?? null, unidad_cert: prev?.unidad_cert ?? "mCi", fecha_cert: prev?.fecha_cert ?? "",
    vida_media: prev?.vida_media ?? 30.08, unidad_vida_media: prev?.unidad_vida_media ?? "años",
    fondo: null, unidad_lectura: prev?.unidad_lectura ?? "µCi",
    lecturas: Array.from({ length: 10 }, () => ({ hora: "", valor: null })),
  };
}

function VistaPrecision(p: Comunes) {
  const lista = p.controles.filter((c) => c.tipo === "precision");
  const key = p.editar?.tipo === "precision" ? `e${p.editar.id}` : "nuevo";
  return (
    <div className="space-y-5">
      <FormPrecision key={key} {...p} ultimo={lista[0] ?? null} />
      <Seccion titulo="Controles registrados" descripcion="Use el lápiz para cargar un control en el formulario y corregirlo.">
        <TablaControles controles={lista} equipo={p.equipo} todos={p.controles} onEditar={p.onEditar} onBaja={p.onBaja} mostrarTipo={false} />
      </Seccion>
    </div>
  );
}

function FormPrecision({ equipo, hoy, editar, onEditar, onGuardar, ultimo }: Comunes & { ultimo: Control | null }) {
  const cab = useCabecera(editar, "precision", equipo, hoy);
  const [e, setE] = React.useState<Omit<EntradaPrecision, "fecha_medicion">>(() => {
    if (cab.ed) { const x = cab.ed.entrada as unknown as EntradaPrecision; const l = [...x.lecturas]; while (l.length < 10) l.push({ hora: "", valor: null }); return { ...x, lecturas: l }; }
    return precisionInicial(ultimo);
  });
  const g = useGuardar(onGuardar);
  const r = calcularPrecision({ ...e, fecha_medicion: cab.fecha });
  const set = <K extends keyof typeof e>(k: K, v: (typeof e)[K]) => setE((x) => ({ ...x, [k]: v }));
  const setLectura = (i: number, k: "hora" | "valor", v: string | number | null) => setE((x) => ({ ...x, lecturas: x.lecturas.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }));
  const ul = e.unidad_lectura;

  const guardar = async () => {
    const ok = await g.run("precision", { fecha: cab.fecha, responsable: cab.responsable, observaciones: cab.observaciones, entrada: { ...e, lecturas: e.lecturas.filter((l) => l.valor != null) } }, cab.ed?.id);
    if (ok && !cab.ed) setE((x) => ({ ...x, fondo: null, lecturas: x.lecturas.map(() => ({ hora: "", valor: null })) }));
  };

  return (
    <Seccion titulo={cab.ed ? `Corregir control del ${fmtFecha(cab.ed.fecha)}` : "Nuevo control de precisión y exactitud"} descripcion="Ingreso manual: 10 lecturas sucesivas de la fuente de referencia, misma geometría y radionúclido. Los cálculos se actualizan mientras escribe. Frecuencia trimestral.">
      <div className="space-y-5">
        <Cabecera c={cab} />
        <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
          <div className="space-y-5">
            <fieldset className="grid gap-4 rounded-md border border-border bg-surface-elevated p-4 sm:grid-cols-4">
              <legend className="px-1 text-sm font-medium">Fuente de referencia</legend>
              <Campo label="Radionúclido">
                <select className={inputCls} value={e.radionuclido} onChange={(ev) => { const rn = radionuclido(ev.target.value); setE((x) => ({ ...x, radionuclido: ev.target.value, ...(rn ? { vida_media: rn.t, unidad_vida_media: rn.u } : {}) })); }}>
                  {RADIONUCLIDOS.filter((x) => x.uso.startsWith("Fuente")).map((x) => <option key={x.id}>{x.id}</option>)}
                </select>
              </Campo>
              <Campo label="N° certificado"><input className={inputCls} value={e.certificado ?? ""} onChange={(ev) => set("certificado", ev.target.value)} /></Campo>
              <Campo label="Actividad certificada">
                <div className="flex gap-1.5"><NumInput value={e.actividad_cert} onChange={(v) => set("actividad_cert", v)} />
                  <select className={clsx(inputCls, "w-24")} value={e.unidad_cert} onChange={(ev) => set("unidad_cert", ev.target.value as UnidadActividad)}>{UNIDADES_ACTIVIDAD.map((u) => <option key={u}>{u}</option>)}</select></div>
              </Campo>
              <Campo label="Fecha de certificación"><input type="date" className={inputCls} value={e.fecha_cert} onChange={(ev) => set("fecha_cert", ev.target.value)} /></Campo>
              <Campo label="Vida media (T½)">
                <div className="flex gap-1.5"><NumInput value={e.vida_media} onChange={(v) => set("vida_media", v)} />
                  <select className={clsx(inputCls, "w-28")} value={e.unidad_vida_media} onChange={(ev) => set("unidad_vida_media", ev.target.value as UnidadTiempo)}>{UNIDADES_TIEMPO.map((u) => <option key={u}>{u}</option>)}</select></div>
              </Campo>
              <Campo label="Unidad de lectura">
                <select className={inputCls} value={ul} onChange={(ev) => set("unidad_lectura", ev.target.value as UnidadActividad)}>{UNIDADES_ACTIVIDAD.map((u) => <option key={u}>{u}</option>)}</select>
              </Campo>
              <Campo label={`Lectura de fondo (${ul})`}><NumInput value={e.fondo} onChange={(v) => set("fondo", v)} /></Campo>
            </fieldset>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr className="border-b border-border"><th className="py-2 pr-2">N°</th><th className="py-2 pr-2">Hora</th><th className="py-2 pr-2">Lectura bruta Aᵢ <span className="normal-case">({ul})</span></th><th className="py-2 pr-2 text-right">Neta <span className="normal-case">(Aᵢ − fondo)</span></th><th className="py-2 text-right">Precisiónᵢ (%)</th></tr>
                </thead>
                <tbody>
                  {e.lecturas.map((l, i) => {
                    const pi = r.precisiones[i];
                    return (
                      <tr key={i} className="border-b border-border/50">
                        <td className="py-1 pr-2 tabular-nums text-muted-foreground">{i + 1}</td>
                        <td className="py-1 pr-2"><input type="time" className={clsx(inputCls, "w-28 py-1.5")} value={l.hora ?? ""} onChange={(ev) => setLectura(i, "hora", ev.target.value)} /></td>
                        <td className="py-1 pr-2"><NumInput className="w-36 py-1.5" value={l.valor} onChange={(v) => setLectura(i, "valor", v)} aria-label={`Lectura ${i + 1}`} /></td>
                        <td className="py-1 pr-2 text-right tabular-nums">{fmt(r.netas[i], 3)}</td>
                        <td className={clsx("py-1 text-right tabular-nums", pi != null && Math.abs(pi) > TOLERANCIAS.precision && "font-semibold text-danger")}>{fmt(pi, 3)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <aside className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-elevated p-4">
              <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Precisión</p><ResultadoChip r={r.resultadoPrecision} /></div>
              <Dato label="Promedio lecturas netas (Ā)" valor={fmt(r.media, 3)} unidad={ul} fuerte />
              <Dato label="Desviación estándar (s)" valor={fmt(r.desviacion, 4)} />
              <Dato label="Coef. de variación" valor={fmt(r.cv, 3)} unidad="%" />
              <Dato label="Máx. |Precisiónᵢ|" valor={fmt(r.maxPrecision, 3)} unidad="%" fuerte />
              <Dato label="Tolerancia" valor={`± ${TOLERANCIAS.precision}`} unidad="%" />
              {r.media != null ? (
                <div className="mt-3 h-28">
                  <ResponsiveContainer>
                    <BarChart data={r.precisiones.map((v, i) => ({ i: i + 1, v }))} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                      <XAxis dataKey="i" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} domain={[-6, 6]} />
                      <ReferenceLine y={5} stroke="hsl(var(--danger))" strokeDasharray="3 3" />
                      <ReferenceLine y={-5} stroke="hsl(var(--danger))" strokeDasharray="3 3" />
                      <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" />
                      <Bar dataKey="v" fill="hsl(var(--accent))" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : null}
            </div>
            <div className="rounded-lg border border-border bg-surface-elevated p-4">
              <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Exactitud</p><ResultadoChip r={r.resultadoExactitud} /></div>
              <Dato label="Días desde certificación" valor={fmt(r.diasTranscurridos, 0)} />
              <Dato label="Vida media en días" valor={fmt(r.vidaMediaDias, 2)} />
              <Dato label="Actividad corregida (C_corr)" valor={fmt(r.actividadCorregida, 3)} unidad={ul} />
              <Dato label="Exactitud 100·(Ā−C)/C" valor={fmt(r.exactitud, 3)} unidad="%" fuerte />
              <Dato label="Tolerancia" valor={`± ${TOLERANCIAS.exactitud}`} unidad="%" />
              {r.avisoUnidades ? <div className="mt-2"><Aviso tono="warning">{r.avisoUnidades}</Aviso></div> : null}
            </div>
          </aside>
        </div>
        <PieFormulario ed={cab.ed} guardando={g.guardando} error={g.error} onCancelar={() => onEditar(null)} onGuardar={guardar} resultado={r.resultado}
          previa={() => ({ tipo: "precision", fecha: cab.fecha, responsable: cab.responsable || null, observaciones: cab.observaciones || null, estado: r.resultado, entrada: { ...e, fecha_medicion: cab.fecha } as unknown as Record<string, unknown>, equipo, borrador: true })} />
      </div>
    </Seccion>
  );
}

/* ───────────────────────── 2. Linealidad ───────────────────────── */

function VistaLinealidad(p: Comunes) {
  const lista = p.controles.filter((c) => c.tipo === "linealidad");
  const key = p.editar?.tipo === "linealidad" ? `e${p.editar.id}` : "nuevo";
  return (
    <div className="space-y-5">
      <FormLinealidad key={key} {...p} />
      <Seccion titulo="Pruebas registradas">
        <TablaControles controles={lista} equipo={p.equipo} todos={p.controles} onEditar={p.onEditar} onBaja={p.onBaja} mostrarTipo={false} />
      </Seccion>
    </div>
  );
}

function FormLinealidad({ equipo, hoy, editar, onEditar, onGuardar }: Comunes) {
  const cab = useCabecera(editar, "linealidad", equipo, hoy);
  const [e, setE] = React.useState<EntradaLinealidad>(() => {
    if (cab.ed) { const x = cab.ed.entrada as unknown as EntradaLinealidad; const l = [...x.lecturas]; while (l.length < 10) l.push({ fecha: "", valor: null }); return { ...x, lecturas: l }; }
    return { radionuclido: "Tc-99m", vida_media_h: 6.0067, actividad_inicial: null, unidad: "mCi", inicio: `${hoy}T08:00`, fondo: null, lecturas: Array.from({ length: 10 }, () => ({ fecha: "", valor: null })) };
  });
  const g = useGuardar(onGuardar);
  const r = calcularLinealidad(e);
  const set = <K extends keyof EntradaLinealidad>(k: K, v: EntradaLinealidad[K]) => setE((x) => ({ ...x, [k]: v }));
  const setL = (i: number, k: "fecha" | "valor", v: string | number | null) => setE((x) => ({ ...x, lecturas: x.lecturas.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }));
  const datos = r.filas.map((f, i) => ({ t: f.t, medida: f.neta, teorica: f.teorica, i })).filter((d) => d.t != null && d.medida != null && d.medida > 0);

  const guardar = async () => {
    const ok = await g.run("linealidad", { fecha: cab.fecha, responsable: cab.responsable, observaciones: cab.observaciones, entrada: { ...e, lecturas: e.lecturas.filter((l) => l.fecha && l.valor != null) } }, cab.ed?.id);
    if (ok && !cab.ed) setE((x) => ({ ...x, actividad_inicial: null, lecturas: x.lecturas.map(() => ({ fecha: "", valor: null })) }));
  };

  return (
    <Seccion titulo={cab.ed ? `Corregir prueba del ${fmtFecha(cab.ed.fecha)}` : "Nueva prueba de linealidad"} descripcion="Ingreso manual con cálculo automático. Decaimiento de una fuente de vida media corta de alta actividad (A0 ≥ dosis clínica máxima, ref. 100 mCi / 4 GBq), 8‑10 lecturas durante 48‑72 h.">
      <div className="space-y-5">
        <Cabecera c={cab} />
        <fieldset className="grid gap-4 rounded-md border border-border bg-surface-elevated p-4 sm:grid-cols-5">
          <legend className="px-1 text-sm font-medium">Datos de entrada</legend>
          <Campo label="Radionúclido">
            <select className={inputCls} value={e.radionuclido} onChange={(ev) => { const rn = radionuclido(ev.target.value); setE((x) => ({ ...x, radionuclido: ev.target.value, vida_media_h: rn ? Number(vidaMediaEnHoras(rn.t, rn.u).toFixed(4)) : x.vida_media_h })); }}>
              {RADIONUCLIDOS.filter((x) => x.u === "horas" || x.u === "minutos").map((x) => <option key={x.id}>{x.id}</option>)}
            </select>
          </Campo>
          <Campo label="T½ nominal (h)"><NumInput value={e.vida_media_h} onChange={(v) => set("vida_media_h", v)} /></Campo>
          <Campo label="Actividad inicial A0">
            <div className="flex gap-1.5"><NumInput value={e.actividad_inicial} onChange={(v) => set("actividad_inicial", v)} />
              <select className={clsx(inputCls, "w-24")} value={e.unidad} onChange={(ev) => set("unidad", ev.target.value as UnidadActividad)}>{UNIDADES_ACTIVIDAD.map((u) => <option key={u}>{u}</option>)}</select></div>
          </Campo>
          <Campo label="Inicio (t = 0)"><input type="datetime-local" className={inputCls} value={e.inicio} onChange={(ev) => set("inicio", ev.target.value)} /></Campo>
          <Campo label="Lectura de fondo"><NumInput value={e.fondo} onChange={(v) => set("fondo", v)} /></Campo>
        </fieldset>

        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border"><th className="py-2 pr-2">N°</th><th className="py-2 pr-2">Fecha / hora</th><th className="py-2 pr-2">Lectura bruta</th><th className="py-2 pr-2 text-right">t <span className="normal-case">(h)</span></th><th className="py-2 pr-2 text-right">Neta</th><th className="py-2 pr-2 text-right">Teórica</th><th className="py-2 text-right">Desv. (%)</th></tr>
              </thead>
              <tbody>
                {e.lecturas.map((l, i) => {
                  const f = r.filas[i];
                  return (
                    <tr key={i} className="border-b border-border/50">
                      <td className="py-1 pr-2 tabular-nums text-muted-foreground">{i + 1}</td>
                      <td className="py-1 pr-2"><input type="datetime-local" className={clsx(inputCls, "w-52 py-1.5")} value={l.fecha} onChange={(ev) => setL(i, "fecha", ev.target.value)} /></td>
                      <td className="py-1 pr-2"><NumInput className="w-32 py-1.5" value={l.valor} onChange={(v) => setL(i, "valor", v)} /></td>
                      <td className="py-1 pr-2 text-right tabular-nums">{fmt(f?.t, 2)}</td>
                      <td className="py-1 pr-2 text-right tabular-nums">{fmt(f?.neta, 3)}</td>
                      <td className="py-1 pr-2 text-right tabular-nums">{fmt(f?.teorica, 3)}</td>
                      <td className={clsx("py-1 text-right tabular-nums", f?.desviacion != null && Math.abs(f.desviacion) > TOLERANCIAS.linealidad && "font-semibold text-danger")}>{fmt(f?.desviacion, 2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button type="button" className="mt-2 text-sm font-medium text-accent hover:underline" onClick={() => setE((x) => ({ ...x, lecturas: [...x.lecturas, { fecha: "", valor: null }] }))}>+ Agregar lectura</button>
          </div>
          <aside className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-elevated p-4">
              <Dato label="Máx. |desviación| vs teórica" valor={fmt(r.maxDesviacion, 2)} unidad="%" fuerte />
              <Dato label="Pendiente ln(neta) vs t" valor={fmt(r.pendiente, 6)} unidad="h⁻¹" />
              <Dato label="Vida media medida = −ln2/pendiente" valor={fmt(r.vidaMediaMedida, 3)} unidad="h" />
              <Dato label="Diferencia vs T½ nominal" valor={fmt(r.difVidaMedia, 2)} unidad="%" />
              <Dato label="Rango verificado" valor={r.rangoActividad ? `${fmt(r.rangoActividad.max, 2)} → ${fmt(r.rangoActividad.min, 3)}` : "—"} unidad={e.unidad} />
              <Dato label="Tolerancia" valor={`± ${TOLERANCIAS.linealidad}`} unidad="%" />
            </div>
            {datos.length >= 2 ? (
              <div className="h-56 rounded-lg border border-border bg-surface p-2">
                <ResponsiveContainer>
                  <LineChart data={datos} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="t" type="number" tick={{ fontSize: 10 }} unit=" h" domain={["dataMin", "dataMax"]} />
                    <YAxis scale="log" domain={["auto", "auto"]} tick={{ fontSize: 10 }} allowDataOverflow />
                    <Tooltip formatter={(v: number) => fmt(v, 3)} labelFormatter={(t) => `t = ${fmt(Number(t), 2)} h`} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line dataKey="teorica" name="Teórica" stroke="hsl(var(--muted-foreground))" strokeDasharray="5 4" dot={false} />
                    <Line dataKey="medida" name="Medida (neta)" stroke="hsl(var(--accent))" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : null}
          </aside>
        </div>
        <PieFormulario ed={cab.ed} guardando={g.guardando} error={g.error} onCancelar={() => onEditar(null)} onGuardar={guardar} resultado={r.resultado}
          previa={() => ({ tipo: "linealidad", fecha: cab.fecha, responsable: cab.responsable || null, observaciones: cab.observaciones || null, estado: r.resultado, entrada: e as unknown as Record<string, unknown>, equipo, borrador: true })} />
      </div>
    </Seccion>
  );
}

/* ───────────────────────── 3. Respuesta al fondo ───────────────────────── */

function VistaFondo({ equipo, controles, hoy, editar, onEditar, onBaja, onGuardar }: Comunes) {
  const abrir = useVistaPrevia();
  const lista = controles.filter((c) => c.tipo === "fondo");
  const res = calcularFondo(lista.map((c) => ({ id: c.id, fecha: c.fecha, lectura: Number(c.entrada.lectura), unidad: String(c.entrada.unidad ?? ""), observacion: c.observaciones })));
  const ed = editar?.tipo === "fondo" ? editar : null;
  const unidadPrev = String(lista[0]?.entrada.unidad ?? "µCi");
  const [fecha, setFecha] = React.useState(ed?.fecha ?? hoy);
  const [lectura, setLectura] = React.useState<number | null>(ed ? Number(ed.entrada.lectura) : null);
  const [unidad, setUnidad] = React.useState(ed ? String(ed.entrada.unidad ?? unidadPrev) : unidadPrev);
  const [responsable, setResponsable] = React.useState(ed?.responsable ?? equipo?.fisico_medico ?? "");
  const [obs, setObs] = React.useState(ed?.observaciones ?? "");
  React.useEffect(() => {
    if (ed) { setFecha(ed.fecha); setLectura(Number(ed.entrada.lectura)); setUnidad(String(ed.entrada.unidad ?? "")); setResponsable(ed.responsable ?? ""); setObs(ed.observaciones ?? ""); }
  }, [ed]);
  const g = useGuardar(onGuardar);
  const base = res.lineaBase ?? (lectura ?? null);
  const v = lectura != null && base ? (100 * (lectura - base)) / base : null;
  const estado: Resultado = v == null ? "PENDIENTE" : Math.abs(v) >= TOLERANCIAS.fondo ? "INVESTIGAR" : "DENTRO";

  const guardar = async () => {
    const ok = await g.run("fondo", { fecha, responsable, observaciones: obs, entrada: { lectura, unidad } }, ed?.id);
    if (ok && !ed) { setLectura(null); setObs(""); }
  };

  return (
    <div className="space-y-5">
      <Seccion titulo={ed ? `Corregir lectura del ${fmtFecha(ed.fecha)}` : "Registrar lectura semanal de fondo"} descripcion="Ingreso manual con cálculo automático. Sin fuentes en el pozo ni cerca del equipo; la línea base es el promedio de las primeras 4 lecturas.">
        <div className="grid items-end gap-4 sm:grid-cols-6">
          <Campo label="Fecha"><input type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} /></Campo>
          <Campo label="Lectura de fondo"><NumInput value={lectura} onChange={setLectura} /></Campo>
          <Campo label="Unidad"><input className={inputCls} value={unidad} onChange={(e) => setUnidad(e.target.value)} /></Campo>
          <Campo label="Responsable"><input className={inputCls} value={responsable} onChange={(e) => setResponsable(e.target.value)} /></Campo>
          <Campo label="Observación" className="sm:col-span-2"><input className={inputCls} value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">Variación vs línea base: <span className="font-semibold tabular-nums">{fmt(v, 1)} %</span> <ResultadoChip r={estado} /></p>
          <div className="flex items-center gap-2">
            {g.error ? <span className="text-sm text-danger">{g.error}</span> : null}
            {ed ? <BotonSecundario onClick={() => onEditar(null)}><X className="h-4 w-4" />Cancelar</BotonSecundario> : null}
            <BotonPrimario onClick={guardar} disabled={g.guardando || lectura == null}><Save className="h-4 w-4" />{ed ? "Guardar corrección" : "Guardar lectura"}</BotonPrimario>
          </div>
        </div>
      </Seccion>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <Seccion titulo="Gráfico de control del fondo" descripcion={`Banda verde: línea base ± ${TOLERANCIAS.fondo} %`}>
          <GraficoFondo filas={res.filas} base={res.lineaBase} />
        </Seccion>
        <Seccion titulo="Resumen">
          <Dato label="Línea base (primeras 4)" valor={fmt(res.lineaBase, 3)} unidad={unidadPrev} fuerte />
          <Dato label="LSC (+20 %)" valor={fmt(res.lineaBase ? res.lineaBase * 1.2 : null, 3)} />
          <Dato label="LIC (−20 %)" valor={fmt(res.lineaBase ? res.lineaBase * 0.8 : null, 3)} />
          <Dato label="Máx. |variación| registrada" valor={fmt(res.maxVariacion, 1)} unidad="%" />
          <div className="mt-3 flex items-center justify-between text-sm">Resultado global <ResultadoChip r={res.resultado} /></div>
          {lista.length < 4 ? <p className="mt-3 text-xs text-muted-foreground">La línea base se fija con las primeras 4 lecturas ({lista.length} de 4 registradas).</p> : null}
        </Seccion>
      </div>

      <Seccion titulo="Lecturas registradas" descripcion="El informe de esta categoría incluye todas las lecturas, la línea base y los límites."
        accion={<BotonSecundario onClick={() => abrir(datosFondo(controles, equipo))} disabled={!lista.length}><Eye className="h-4 w-4" />Vista previa / imprimir</BotonSecundario>}>
        {res.filas.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border"><th className="py-2 pr-3">N°</th><th className="py-2 pr-3">Fecha</th><th className="py-2 pr-3 text-right">Lectura</th><th className="py-2 pr-3 text-right">Variación (%)</th><th className="py-2 pr-3">Estado</th><th className="py-2 pr-3">Observación</th><th className="py-2 text-right">Acciones</th></tr>
              </thead>
              <tbody>
                {[...res.filas].reverse().map((f, i) => {
                  const c = lista.find((x) => x.id === f.id)!;
                  return (
                    <tr key={f.id} className="border-b border-border/60 last:border-0">
                      <td className="py-2 pr-3 tabular-nums text-muted-foreground">{res.filas.length - i}{res.filas.length - i <= 4 ? <span className="ml-1 text-[11px]">(base)</span> : null}</td>
                      <td className="py-2 pr-3 tabular-nums">{fmtFecha(f.fecha)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{fmt(f.lectura, 3)} <span className="text-xs text-muted-foreground">{f.unidad}</span></td>
                      <td className="py-2 pr-3 text-right tabular-nums">{fmt(f.variacion, 1)}</td>
                      <td className="py-2 pr-3"><ResultadoChip r={f.estado} /></td>
                      <td className="max-w-[260px] truncate py-2 pr-3 text-muted-foreground">{f.observacion ?? ""}</td>
                      <td className="whitespace-nowrap py-2 text-right">
                        <button onClick={() => onEditar(c)} className="rounded p-1.5 text-muted-foreground hover:bg-muted" title="Corregir" aria-label="Corregir"><Pencil className="h-4 w-4" /></button>
                        <button onClick={() => onBaja(c)} className="rounded p-1.5 text-muted-foreground hover:bg-danger-subtle hover:text-danger" title="Dar de baja" aria-label="Dar de baja"><Trash2 className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="py-8 text-center text-sm text-muted-foreground">Sin lecturas registradas.</p>}
      </Seccion>
    </div>
  );
}

/* ───────────────────────── 4. Geometría / volumen ───────────────────────── */

const VOLUMENES = [1, 2, 3, 5, 10, 15, 20, 25];

function VistaGeometria(p: Comunes) {
  const lista = p.controles.filter((c) => c.tipo === "geometria");
  const key = p.editar?.tipo === "geometria" ? `e${p.editar.id}` : "nuevo";
  return (
    <div className="space-y-5">
      <FormGeometria key={key} {...p} />
      <Seccion titulo="Pruebas registradas">
        <TablaControles controles={lista} equipo={p.equipo} todos={p.controles} onEditar={p.onEditar} onBaja={p.onBaja} mostrarTipo={false} />
      </Seccion>
    </div>
  );
}

function FormGeometria({ equipo, hoy, editar, onEditar, onGuardar }: Comunes) {
  const cab = useCabecera(editar, "geometria", equipo, hoy);
  const [e, setE] = React.useState<EntradaGeometria>(() => cab.ed
    ? (cab.ed.entrada as unknown as EntradaGeometria)
    : { radionuclido: "Tc-99m", actividad_nominal: null, unidad: "mCi", contenedor: "Jeringa / vial habitual", lecturas: VOLUMENES.map((v) => ({ volumen: v, valor: null })) });
  const g = useGuardar(onGuardar);
  const r = calcularGeometria(e);
  const setL = (i: number, k: "volumen" | "valor", v: number | null) => setE((x) => ({ ...x, lecturas: x.lecturas.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }));
  const guardar = async () => {
    const ok = await g.run("geometria", { fecha: cab.fecha, responsable: cab.responsable, observaciones: cab.observaciones, entrada: { ...e, lecturas: e.lecturas.filter((l) => l.valor != null) } }, cab.ed?.id);
    if (ok && !cab.ed) setE((x) => ({ ...x, lecturas: x.lecturas.map((l) => ({ ...l, valor: null })) }));
  };
  return (
    <Seccion titulo={cab.ed ? `Corregir prueba del ${fmtFecha(cab.ed.fecha)}` : "Nueva prueba de geometría / volumen"} descripcion="Ingreso manual con cálculo automático. Misma actividad diluida a distintos volúmenes; la fila 1 es el volumen de referencia clínico habitual.">
      <div className="space-y-5">
        <Cabecera c={cab} />
        <fieldset className="grid gap-4 rounded-md border border-border bg-surface-elevated p-4 sm:grid-cols-3">
          <legend className="px-1 text-sm font-medium">Datos de entrada</legend>
          <Campo label="Radionúclido"><select className={inputCls} value={e.radionuclido} onChange={(ev) => setE((x) => ({ ...x, radionuclido: ev.target.value }))}>{RADIONUCLIDOS.map((x) => <option key={x.id}>{x.id}</option>)}</select></Campo>
          <Campo label="Actividad nominal constante">
            <div className="flex gap-1.5"><NumInput value={e.actividad_nominal} onChange={(v) => setE((x) => ({ ...x, actividad_nominal: v }))} />
              <select className={clsx(inputCls, "w-24")} value={e.unidad} onChange={(ev) => setE((x) => ({ ...x, unidad: ev.target.value as UnidadActividad }))}>{UNIDADES_ACTIVIDAD.map((u) => <option key={u}>{u}</option>)}</select></div>
          </Campo>
          <Campo label="Contenedor"><input className={inputCls} value={e.contenedor ?? ""} onChange={(ev) => setE((x) => ({ ...x, contenedor: ev.target.value }))} /></Campo>
        </fieldset>
        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border"><th className="py-2 pr-2">N°</th><th className="py-2 pr-2">Volumen <span className="normal-case">(mL)</span></th><th className="py-2 pr-2">Lectura medida</th><th className="py-2 pr-2 text-right">Desv. vs ref. (%)</th><th className="py-2">Resultado</th></tr>
              </thead>
              <tbody>
                {e.lecturas.map((l, i) => {
                  const f = r.filas[i];
                  return (
                    <tr key={i} className="border-b border-border/50">
                      <td className="py-1 pr-2 tabular-nums text-muted-foreground">{i + 1}</td>
                      <td className="py-1 pr-2"><NumInput className="w-24 py-1.5" value={l.volumen} onChange={(v) => setL(i, "volumen", v)} /></td>
                      <td className="py-1 pr-2"><NumInput className="w-32 py-1.5" value={l.valor} onChange={(v) => setL(i, "valor", v)} /></td>
                      <td className="py-1 pr-2 text-right tabular-nums">{i === 0 ? <span className="text-xs text-muted-foreground">referencia</span> : fmt(f?.desviacion, 2)}</td>
                      <td className="py-1">{i > 0 && f?.desviacion != null ? <ResultadoChip r={f.resultado} /> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button type="button" className="mt-2 text-sm font-medium text-accent hover:underline" onClick={() => setE((x) => ({ ...x, lecturas: [...x.lecturas, { volumen: null, valor: null }] }))}>+ Agregar volumen</button>
          </div>
          <aside className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-elevated p-4">
              <Dato label="Máx. |desviación|" valor={fmt(r.maxDesviacion, 2)} unidad="%" fuerte />
              <Dato label="Tolerancia" valor={`± ${TOLERANCIAS.geometria}`} unidad="%" />
            </div>
            {r.filas.filter((f) => f.desviacion != null).length > 1 ? (
              <div className="h-52 rounded-lg border border-border bg-surface p-2">
                <ResponsiveContainer>
                  <LineChart data={r.filas.filter((f) => f.desviacion != null).map((f) => ({ v: f.volumen, d: f.desviacion }))} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="v" tick={{ fontSize: 10 }} unit=" mL" />
                    <YAxis tick={{ fontSize: 10 }} domain={[-12, 12]} unit="%" />
                    <ReferenceArea y1={-10} y2={10} fill="hsl(var(--success))" fillOpacity={0.07} />
                    <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip formatter={(x: number) => `${fmt(x, 2)} %`} />
                    <Line dataKey="d" name="Desviación" stroke="hsl(var(--accent))" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : null}
          </aside>
        </div>
        <PieFormulario ed={cab.ed} guardando={g.guardando} error={g.error} onCancelar={() => onEditar(null)} onGuardar={guardar} resultado={r.resultado}
          previa={() => ({ tipo: "geometria", fecha: cab.fecha, responsable: cab.responsable || null, observaciones: cab.observaciones || null, estado: r.resultado, entrada: e as unknown as Record<string, unknown>, equipo, borrador: true })} />
      </div>
    </Seccion>
  );
}

/* ───────────────────────── Registro histórico ───────────────────────── */

function Historial({ equipo, controles, onBaja }: Comunes) {
  const [tipo, setTipo] = React.useState<TipoControl | "todos">("todos");
  const lista = controles.filter((c) => tipo === "todos" || c.tipo === tipo);

  async function exportar() {
    const XLSX = await import("xlsx");
    const fondo = calcularFondo(controles.filter((c) => c.tipo === "fondo").map((c) => ({ id: c.id, fecha: c.fecha, lectura: Number(c.entrada.lectura) })));
    const filas = [...controles].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((c, i) => ({
      "N°": i + 1, Fecha: c.fecha, Control: NOMBRE_CONTROL[c.tipo],
      "Precisión máx. (%)": c.tipo === "precision" ? c.valor_principal : null,
      "Exactitud (%)": c.tipo === "precision" ? c.exactitud : null,
      "Linealidad desv. máx. (%)": c.tipo === "linealidad" ? c.valor_principal : null,
      "Fondo var. (%)": c.tipo === "fondo" ? fondo.filas.find((f) => f.id === c.id)?.variacion ?? null : null,
      "Geometría desv. máx. (%)": c.tipo === "geometria" ? c.valor_principal : null,
      Resultado: c.estado, Responsable: c.responsable ?? "", Observaciones: c.observaciones ?? "",
    }));
    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Registro_Historico");
    XLSX.writeFile(wb, `Registro_Historico_activimetro_${equipo?.serie ?? ""}.xlsx`);
  }

  return (
    <Seccion titulo="Registro histórico de controles" descripcion="Consolida todos los controles del equipo (equivale a la hoja Registro_Historico)."
      accion={<div className="flex gap-2">
        <select className={clsx(inputCls, "w-auto py-1.5")} value={tipo} onChange={(e) => setTipo(e.target.value as TipoControl | "todos")} aria-label="Filtrar">
          <option value="todos">Todos los controles</option>
          {TIPOS.map((t) => <option key={t} value={t}>{NOMBRE_CONTROL[t]}</option>)}
        </select>
        <BotonSecundario onClick={exportar} disabled={!controles.length}><FileSpreadsheet className="h-4 w-4" />Exportar a Excel</BotonSecundario>
      </div>}>
      <TablaControles controles={lista} equipo={equipo} todos={controles} onBaja={onBaja} />
    </Seccion>
  );
}

/* ───────────────────────── Fórmulas ───────────────────────── */

function Formulas() {
  const filas: [string, string, string, string][] = [
    ["Precisión", "Precisiónᵢ = 100 · (Aᵢ,neta − Ā) / Ā, con Aᵢ,neta = Aᵢ − fondo y Ā = promedio de 10 lecturas netas", `máx. |Precisiónᵢ| ≤ ${TOLERANCIAS.precision} %`, FRECUENCIAS.precision.label],
    ["Exactitud", "C_corr = A_cert · e^(−ln2 · t / T½) ; Exactitud = 100 · (Ā − C_corr) / C_corr", `|Exactitud| ≤ ${TOLERANCIAS.exactitud} %`, FRECUENCIAS.precision.label],
    ["Linealidad", "A_teo(t) = A0 · e^(−ln2 · t / T½) ; Desv. = 100 · (A_neta − A_teo) / A_teo ; T½ medida = −ln2 / pendiente[ln(A_neta) vs t]", `máx. |Desv.| ≤ ${TOLERANCIAS.linealidad} %`, FRECUENCIAS.linealidad.label],
    ["Respuesta al fondo", "Línea base = promedio de las primeras 4 lecturas ; Variación = 100 · (Fondo − base) / base", `investigar si |Variación| ≥ ${TOLERANCIAS.fondo} %`, FRECUENCIAS.fondo.label],
    ["Geometría / volumen", "Desv. = 100 · (Lectura_V − Lectura_ref) / Lectura_ref (fila 1 = volumen clínico habitual)", `máx. |Desv.| ≤ ${TOLERANCIAS.geometria} %`, FRECUENCIAS.geometria.label],
  ];
  return (
    <div className="space-y-5">
      <Seccion titulo="Fórmulas, tolerancias y frecuencias" descripcion="Iguales a las de la planilla Anexo QA 08 (OIEA TECDOC‑602, Quality Control of Nuclear Medicine Instruments).">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground"><tr className="border-b border-border"><th className="py-2 pr-3">Control</th><th className="py-2 pr-3">Fórmula</th><th className="py-2 pr-3">Tolerancia</th><th className="py-2">Frecuencia</th></tr></thead>
            <tbody>
              {filas.map(([a, b, c, d]) => (
                <tr key={a} className="border-b border-border/60 align-top last:border-0">
                  <td className="py-2.5 pr-3 font-medium">{a}</td><td className="py-2.5 pr-3 font-mono text-[13px]">{b}</td><td className="whitespace-nowrap py-2.5 pr-3">{c}</td><td className="py-2.5">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccion>
      <div className="grid gap-5 lg:grid-cols-2">
        <Seccion titulo="Períodos de semidesintegración de referencia" descripcion="Valores NNDC/DDEP propuestos al elegir el radionúclido; se pueden reemplazar en cada control.">
          {RADIONUCLIDOS.map((r) => <Dato key={r.id} label={`${r.id} — ${r.uso}`} valor={fmt(r.t, r.t < 10 ? 4 : 2)} unidad={r.u} />)}
        </Seccion>
        <Seccion titulo="Criterios de uso">
          <ul className="list-disc space-y-2 pl-5 text-sm">
            <li>Un resultado <b>NO PASO</b> restringe el uso clínico del activímetro hasta investigar y repetir el control.</li>
            <li>Una variación de fondo ≥ 20 % obliga a verificar contaminación del pozo, del inserto o del entorno.</li>
            <li>La exactitud compara contra la actividad certificada <b>corregida por decaimiento</b> a la fecha de medición; la unidad de la actividad certificada y la de lectura se convierten automáticamente.</li>
            <li>La línea base del fondo se fija con las primeras 4 lecturas del equipo y no cambia al agregar lecturas nuevas.</li>
            <li>Los controles no se borran: la baja solo los oculta y queda registro en la base de datos.</li>
          </ul>
        </Seccion>
      </div>
    </div>
  );
}

/* ───────────────────────── Ficha del equipo ───────────────────────── */

function FichaEquipo({ equipo, onClose, onGuardado }: { equipo: Equipo | null; onClose: () => void; onGuardado: (e: Equipo) => void }) {
  const [f, setF] = React.useState<Record<string, string>>({
    tipo: equipo?.tipo ?? "Calibrador de dosis (cámara de pozo)", marca: equipo?.marca ?? "", modelo: equipo?.modelo ?? "", serie: equipo?.serie ?? "",
    institucion: equipo?.institucion ?? "", servicio: equipo?.servicio ?? "Medicina Nuclear", fisico_medico: equipo?.fisico_medico ?? "",
    ultima_calibracion: equipo?.ultima_calibracion ?? "", proxima_calibracion: equipo?.proxima_calibracion ?? "", observaciones: equipo?.observaciones ?? "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [guardando, setGuardando] = React.useState(false);
  const campo = (k: string, label: string, type = "text") => (
    <Campo label={label}><input type={type} className={inputCls} value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} /></Campo>
  );
  async function guardar() {
    setGuardando(true); setError(null);
    try {
      const r = await fetch("/api/quality-control/activimetro/tecdoc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ equipo: f, equipo_id: equipo?.id ?? null }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "No se pudo guardar.");
      onGuardado(j.equipo);
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }
  return (
    <Dialogo titulo="Ficha del activímetro" subtitulo="Información del instrumento (Portada de la planilla)" onClose={onClose}
      pie={<>{error ? <span className="mr-auto text-sm text-danger">{error}</span> : null}<BotonSecundario onClick={onClose}>Cancelar</BotonSecundario><BotonPrimario onClick={guardar} disabled={guardando}><Save className="h-4 w-4" />Guardar</BotonPrimario></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {campo("tipo", "Tipo")}{campo("marca", "Marca")}{campo("modelo", "Modelo")}{campo("serie", "N° de serie")}
        {campo("institucion", "Institución")}{campo("servicio", "Servicio")}{campo("fisico_medico", "Físico médico responsable")}
        <div />
        {campo("ultima_calibracion", "Última calibración externa (LMRI/CCHEN)", "date")}{campo("proxima_calibracion", "Próxima calibración", "date")}
        <Campo label="Observaciones" className="sm:col-span-2"><input className={inputCls} value={f.observaciones} onChange={(e) => setF((x) => ({ ...x, observaciones: e.target.value }))} /></Campo>
      </div>
    </Dialogo>
  );
}
