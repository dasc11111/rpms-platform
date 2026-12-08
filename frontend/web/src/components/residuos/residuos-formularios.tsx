"use client";

import * as React from "react";
import { clsx } from "clsx";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload, X } from "lucide-react";
import {
  TIPOS_ACTIVOS, tipoInfo, parametrosPorTipo, calcularDecaimiento, bqPorCm2, NUCLIDOS,
  formatoFecha, formatoNumero, hoyIso, filasDesdeEstadistica, DETECTOR_DEFAULT,
  type TipoResiduo, type FilaImportada,
} from "@/lib/residuos-decaimiento";
import type { RegistroResiduo } from "./etiqueta-residuo";

/* ───────────── Piezas comunes ───────────── */

export function Dialogo({ titulo, subtitulo, onClose, children, pie, ancho = "max-w-2xl" }: {
  titulo: string; subtitulo?: string; onClose: () => void; children: React.ReactNode; pie?: React.ReactNode; ancho?: string;
}) {
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className={clsx("relative z-10 flex max-h-[94vh] w-full flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-xl", ancho)}>
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-3">
          <div>
            <h3 className="text-base font-semibold">{titulo}</h3>
            {subtitulo ? <p className="text-xs text-muted-foreground">{subtitulo}</p> : null}
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Cerrar"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {pie ? <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">{pie}</div> : null}
      </div>
    </div>
  );
}

export function Campo({ label, ayuda, children, className }: { label: string; ayuda?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={clsx("block text-sm", className)}>
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {ayuda ? <span className="mt-1 block text-xs text-muted-foreground">{ayuda}</span> : null}
    </label>
  );
}

export const inputCls = "w-full rounded-md border border-input bg-surface px-3 py-2 text-sm tabular-nums outline-none focus:border-accent focus:ring-2 focus:ring-ring/25 disabled:bg-muted";

export function BotonPrimario(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={clsx("inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60", props.className)} />;
}
export function BotonSecundario(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={clsx("inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3.5 py-2 text-sm font-medium hover:bg-muted disabled:opacity-60", props.className)} />;
}

function numOrNull(s: string): number | null {
  if (s.trim() === "") return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
const str = (v: number | null | undefined) => (v == null ? "" : String(v));

const METODO_TEXTO: Record<string, string> = {
  medicion: "Calculado con la medición: t = ln(A / límite) / λ",
  bajo_limite: "La medición ya está bajo el límite: puede eliminarse en la fecha de dispensa",
  referencia: "Sin medición: se usan los días de referencia del radionúclido",
};

/* ───────────── Nuevo ingreso / edición ───────────── */

export function FormularioIngreso({
  registro, siguienteEtiqueta, ultimo, onClose, onGuardado,
}: {
  registro?: RegistroResiduo | null;
  siguienteEtiqueta: number;
  ultimo?: RegistroResiduo | null;
  onClose: () => void;
  onGuardado: (r: RegistroResiduo, imprimir: boolean) => void;
}) {
  const editando = !!registro;
  const [tipo, setTipo] = React.useState<TipoResiduo>((registro?.tipo as TipoResiduo) ?? "capacho_i131");
  const [etiqueta, setEtiqueta] = React.useState(String(registro?.n_etiqueta ?? siguienteEtiqueta));
  const [lote, setLote] = React.useState(registro?.n_lote ?? "");
  const [fecha, setFecha] = React.useState(registro?.fecha_dispensa?.slice(0, 10) ?? hoyIso());
  const [fondo, setFondo] = React.useState(str(registro?.cps_fondo));
  const [cps, setCps] = React.useState(str(registro?.cps_medida));
  const [usv, setUsv] = React.useState(str(registro?.usv_medida));
  const [ubicacion, setUbicacion] = React.useState(registro?.ubicacion ?? "Bodega de residuos MN");
  const [obs, setObs] = React.useState(registro?.observaciones ?? "");
  const [avanzado, setAvanzado] = React.useState(false);
  const [efic, setEfic] = React.useState(String(registro?.eficiencia_pct ?? DETECTOR_DEFAULT.eficienciaPct));
  const [area, setArea] = React.useState(String(registro?.area_cm2 ?? DETECTOR_DEFAULT.areaCm2));
  const [limite, setLimite] = React.useState(String(registro?.limite_bq_cm2 ?? DETECTOR_DEFAULT.limiteBqCm2));
  const [error, setError] = React.useState<string | null>(null);
  const [guardando, setGuardando] = React.useState(false);

  const t = tipoInfo(tipo);
  const nuc = NUCLIDOS[t.nuclido];
  const params = { ...parametrosPorTipo(tipo), eficienciaPct: numOrNull(efic) ?? 15, areaCm2: numOrNull(area) ?? 15, limiteBqCm2: numOrNull(limite) ?? 0.4 };
  const res = calcularDecaimiento({ fechaDispensa: fecha || null, cps: numOrNull(cps), fondo: numOrNull(fondo), params });

  async function guardar(imprimir: boolean) {
    setError(null);
    setGuardando(true);
    try {
      const body = {
        tipo, n_etiqueta: Number(etiqueta), n_lote: lote, fecha_dispensa: fecha,
        cps_medida: numOrNull(cps), cps_fondo: numOrNull(fondo), usv_medida: numOrNull(usv),
        eficiencia_pct: numOrNull(efic), area_cm2: numOrNull(area), limite_bq_cm2: numOrNull(limite),
        ubicacion, observaciones: obs,
      };
      const resp = await fetch(editando ? `/api/residuos/${registro!.id}` : "/api/residuos", {
        method: editando ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editando ? { accion: "editar", ...body } : body),
      });
      const j = await resp.json();
      if (!resp.ok) throw new Error(j.error || "No se pudo guardar.");
      onGuardado(j.registro, imprimir);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Dialogo
      titulo={editando ? `Editar etiqueta N° ${registro!.n_etiqueta}` : "Nuevo ingreso de residuo"}
      subtitulo="Medición de ingreso a la bodega de decaimiento"
      onClose={onClose}
      ancho="max-w-4xl"
      pie={<>
        <BotonSecundario onClick={onClose}>Cancelar</BotonSecundario>
        <BotonSecundario onClick={() => guardar(false)} disabled={guardando}>Guardar</BotonSecundario>
        <BotonPrimario onClick={() => guardar(true)} disabled={guardando}>{guardando ? "Guardando…" : "Guardar e imprimir etiqueta"}</BotonPrimario>
      </>}
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Tipo de residuo</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TIPOS_ACTIVOS.map((x) => (
                <button type="button" key={x.id} onClick={() => setTipo(x.id)}
                  className={clsx("flex items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors",
                    tipo === x.id ? "border-accent bg-accent-subtle font-semibold" : "border-border hover:bg-muted")}>
                  <span className="h-6 w-1.5 shrink-0 rounded-full" style={{ background: x.color }} />
                  <span className="leading-tight">{x.nombre}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-3">
            <Campo label="N° etiqueta" ayuda={!editando && ultimo ? `Anterior: ${ultimo.n_etiqueta}${ultimo.n_lote ? ` / ${ultimo.n_lote}` : ""}` : undefined}>
              <input className={inputCls} inputMode="numeric" value={etiqueta} onChange={(e) => setEtiqueta(e.target.value.replace(/\D/g, ""))} />
            </Campo>
            <Campo label={t.usaLote ? "N° lote" : "N° lote (opcional)"} ayuda={tipo === "generador_mo99" ? "N° del generador, p. ej. 4-20731" : tipo === "capacho_i131" ? "Lote de la cápsula de I-131" : undefined}>
              <input className={inputCls} value={lote} onChange={(e) => setLote(e.target.value)} />
            </Campo>
            <Campo label="Fecha de dispensa">
              <input type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </Campo>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Campo label="Fondo (CPS)"><input className={inputCls} inputMode="decimal" value={fondo} onChange={(e) => setFondo(e.target.value)} /></Campo>
            <Campo label="Medida del residuo (CPS)"><input className={inputCls} inputMode="decimal" value={cps} onChange={(e) => setCps(e.target.value)} /></Campo>
            <Campo label="Tasa de dosis (µSv/h)"><input className={inputCls} inputMode="decimal" value={usv} onChange={(e) => setUsv(e.target.value)} /></Campo>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Ubicación en bodega"><input className={inputCls} value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} /></Campo>
            <Campo label="Observaciones"><input className={inputCls} value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
          </div>

          <div>
            <button type="button" className="text-sm font-medium text-accent hover:underline" onClick={() => setAvanzado(!avanzado)}>
              {avanzado ? "Ocultar parámetros del detector" : "Parámetros del detector y límite de dispensa"}
            </button>
            {avanzado ? (
              <div className="mt-3 grid gap-4 rounded-md border border-border bg-surface-elevated p-4 sm:grid-cols-3">
                <Campo label="Eficiencia (%)"><input className={inputCls} value={efic} onChange={(e) => setEfic(e.target.value)} /></Campo>
                <Campo label="Área de la sonda (cm²)"><input className={inputCls} value={area} onChange={(e) => setArea(e.target.value)} /></Campo>
                <Campo label="Límite (Bq/cm²)"><input className={inputCls} value={limite} onChange={(e) => setLimite(e.target.value)} /></Campo>
              </div>
            ) : null}
          </div>
          {error ? <p className="flex items-center gap-2 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger"><AlertTriangle className="h-4 w-4" />{error}</p> : null}
        </div>

        {/* Resultado en vivo */}
        <aside className="h-fit rounded-lg border border-border bg-surface-elevated">
          <div className="border-b border-border px-4 py-3" style={{ borderTop: `4px solid ${t.color}`, borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
            <p className="text-sm font-semibold">{t.nombre}</p>
            <p className="text-xs text-muted-foreground">{nuc.nombre} · T½ {nuc.semividaTexto} · λ {formatoNumero(nuc.lambdaDia, 4)} d⁻¹</p>
          </div>
          <dl className="space-y-3 px-4 py-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Contaminación</dt><dd className="font-semibold tabular-nums">{res.bqCm2 != null ? `${formatoNumero(res.bqCm2, 2)} Bq/cm²` : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Límite de dispensa</dt><dd className="tabular-nums">{formatoNumero(params.limiteBqCm2, 3)} Bq/cm²</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Tiempo de decaimiento</dt><dd className="font-semibold tabular-nums">{formatoNumero(res.dias, 1)} d → {res.diasEnteros} días</dd></div>
          </dl>
          <div className="mx-4 mb-4 rounded-md bg-accent-subtle px-4 py-3">
            <p className="text-xs text-muted-foreground">Fecha de eliminación</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">{formatoFecha(res.fechaEliminacion)}</p>
          </div>
          <p className="px-4 pb-4 text-xs text-muted-foreground">{METODO_TEXTO[res.metodo]}</p>
        </aside>
      </div>
    </Dialogo>
  );
}

/* ───────────── Registrar eliminación ───────────── */

export function FormularioEliminacion({ registro, firmaSugerida, onClose, onGuardado }: {
  registro: RegistroResiduo; firmaSugerida: string; onClose: () => void; onGuardado: (r: RegistroResiduo) => void;
}) {
  const [fecha, setFecha] = React.useState(hoyIso());
  const [fondo, setFondo] = React.useState("");
  const [cps, setCps] = React.useState("");
  const [usv, setUsv] = React.useState("");
  const [firma, setFirma] = React.useState(firmaSugerida);
  const [error, setError] = React.useState<string | null>(null);
  const [guardando, setGuardando] = React.useState(false);
  const bq = bqPorCm2(numOrNull(cps), numOrNull(fondo), registro.eficiencia_pct, registro.area_cm2);
  const sobre = bq != null && bq > registro.limite_bq_cm2;
  const t = tipoInfo(registro.tipo);
  const anticipado = registro.fecha_eliminacion > fecha;

  async function guardar() {
    setGuardando(true); setError(null);
    try {
      const resp = await fetch(`/api/residuos/${registro.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "eliminar", fecha_medicion_final: fecha, cps_final: numOrNull(cps), fondo_final: numOrNull(fondo), usv_final: numOrNull(usv), firma_opr: firma }),
      });
      const j = await resp.json();
      if (!resp.ok) throw new Error(j.error || "No se pudo registrar.");
      onGuardado(j.registro);
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }

  return (
    <Dialogo titulo={`Registrar eliminación · etiqueta N° ${registro.n_etiqueta}`} subtitulo={`${t.nombre}${registro.n_lote ? ` · lote ${registro.n_lote}` : ""} · fecha programada ${formatoFecha(registro.fecha_eliminacion)}`}
      onClose={onClose}
      pie={<>
        <BotonSecundario onClick={onClose}>Cancelar</BotonSecundario>
        <BotonPrimario onClick={guardar} disabled={guardando || sobre || bq == null || !firma.trim()}>
          <CheckCircle2 className="h-4 w-4" />{guardando ? "Guardando…" : "Confirmar eliminación"}
        </BotonPrimario>
      </>}>
      <p className="mb-4 text-sm text-muted-foreground">Mide el residuo antes de eliminarlo. Solo se puede eliminar si la contaminación está bajo {formatoNumero(registro.limite_bq_cm2, 3)} Bq/cm².</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo label="Fecha de medición final"><input type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} /></Campo>
        <Campo label="Firma OPR (iniciales)"><input className={inputCls} value={firma} onChange={(e) => setFirma(e.target.value)} /></Campo>
        <Campo label="Fondo (CPS)"><input className={inputCls} inputMode="decimal" value={fondo} onChange={(e) => setFondo(e.target.value)} /></Campo>
        <Campo label="Medida del residuo (CPS)"><input className={inputCls} inputMode="decimal" value={cps} onChange={(e) => setCps(e.target.value)} /></Campo>
        <Campo label="Tasa de dosis (µSv/h)"><input className={inputCls} inputMode="decimal" value={usv} onChange={(e) => setUsv(e.target.value)} /></Campo>
        <div className={clsx("flex flex-col justify-center rounded-md px-4 py-3", bq == null ? "bg-muted" : sobre ? "bg-danger-subtle" : "bg-success-subtle")}>
          <span className="text-xs text-muted-foreground">Contaminación final</span>
          <span className={clsx("text-xl font-bold tabular-nums", bq == null ? "" : sobre ? "text-danger" : "text-success")}>{bq != null ? `${formatoNumero(bq, 2)} Bq/cm²` : "—"}</span>
        </div>
      </div>
      {sobre ? <p className="mt-4 flex items-start gap-2 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Supera el límite. Deja el residuo en la bodega y vuelve a medir más adelante.</p> : null}
      {anticipado && !sobre ? <p className="mt-4 flex items-start gap-2 rounded-md bg-warning-subtle px-3 py-2 text-sm text-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Aún no se cumple la fecha programada. La medición permite eliminarlo, pero queda registrado como eliminación anticipada.</p> : null}
      {error ? <p className="mt-4 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">{error}</p> : null}
    </Dialogo>
  );
}

/* ───────────── Importar planilla ───────────── */

export function ImportarPlanilla({ existentes, onClose, onImportado }: {
  existentes: Set<number>; onClose: () => void; onImportado: (msg: string) => void;
}) {
  const [filas, setFilas] = React.useState<FilaImportada[] | null>(null);
  const [omitidas, setOmitidas] = React.useState(0);
  const [archivo, setArchivo] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [enviando, setEnviando] = React.useState(false);

  async function leer(file: File) {
    setError(null); setFilas(null); setArchivo(file.name);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
      const nombre = wb.SheetNames.find((n) => n.toLowerCase().startsWith("estad"));
      if (!nombre) throw new Error("El archivo no tiene una hoja llamada \"Estadistica\".");
      const matriz = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nombre]!, { header: 1, raw: true, blankrows: false });
      const r = filasDesdeEstadistica(matriz);
      if (!r.filas.length) throw new Error("No se encontraron registros con tipo, N° de etiqueta y fecha de dispensa.");
      setFilas(r.filas); setOmitidas(r.omitidas);
    } catch (e) { setError((e as Error).message); }
  }

  const nuevas = (filas ?? []).filter((f, i, arr) => !existentes.has(f.n_etiqueta) && arr.findIndex((g) => g.n_etiqueta === f.n_etiqueta) === i);
  const porTipo = nuevas.reduce<Record<string, number>>((m, f) => { m[f.tipo] = (m[f.tipo] ?? 0) + 1; return m; }, {});

  async function importar() {
    setEnviando(true); setError(null);
    try {
      let creados = 0, duplicados = 0;
      for (let i = 0; i < nuevas.length; i += 60) {
        const resp = await fetch("/api/residuos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ importar: nuevas.slice(i, i + 60) }) });
        const j = await resp.json();
        if (!resp.ok) throw new Error(`${j.error || "No se pudo importar."} (${creados} registros ya importados)`);
        creados += j.creados; duplicados += j.duplicados;
      }
      onImportado(`Se importaron ${creados} registros${duplicados ? ` (${duplicados} ya existían)` : ""}.`);
    } catch (e) { setError((e as Error).message); } finally { setEnviando(false); }
  }

  return (
    <Dialogo titulo="Importar planilla de residuos" subtitulo="Lee la hoja Estadistica de GESTION DE RESIDUOS.xlsm" onClose={onClose}
      pie={<>
        <BotonSecundario onClick={onClose}>Cancelar</BotonSecundario>
        <BotonPrimario onClick={importar} disabled={!nuevas.length || enviando}><Upload className="h-4 w-4" />{enviando ? "Importando…" : `Importar ${nuevas.length} registros`}</BotonPrimario>
      </>}>
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border px-6 py-8 text-center hover:bg-muted">
        <FileSpreadsheet className="h-8 w-8 text-accent" />
        <span className="text-sm font-medium">{archivo || "Elegir archivo .xlsm o .xlsx"}</span>
        <span className="text-xs text-muted-foreground">El archivo se lee en tu navegador; solo se envían los registros.</span>
        <input type="file" accept=".xlsm,.xlsx,.xls" className="sr-only" onChange={(e) => e.target.files?.[0] && leer(e.target.files[0])} />
      </label>
      {filas ? (
        <div className="mt-5 space-y-3 text-sm">
          <p><strong>{filas.length}</strong> registros leídos · <strong>{nuevas.length}</strong> nuevos · {filas.length - nuevas.length} ya registrados{omitidas ? ` · ${omitidas} filas sin etiqueta o fecha` : ""}.</p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {Object.entries(porTipo).map(([k, v]) => (
              <li key={k} className="flex items-center justify-between rounded-md border border-border px-3 py-1.5">
                <span className="flex items-center gap-2"><span className="h-3 w-1.5 rounded-full" style={{ background: tipoInfo(k).color }} />{tipoInfo(k).nombre}</span>
                <span className="font-semibold tabular-nums">{v}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Las fechas de eliminación se recalculan con la semivida de cada radionúclido. Los registros marcados “OK” en la planilla quedan como eliminados con su firma OPR.</p>
        </div>
      ) : null}
      {error ? <p className="mt-4 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">{error}</p> : null}
    </Dialogo>
  );
}
