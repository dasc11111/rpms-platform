"use client";

/**
 * Importación de la planilla "Anexo QA 08 — Activímetro TECDOC‑602" (.xlsx).
 * Se lee en el navegador, se muestra una vista previa con los avisos y solo
 * entonces se envía al servidor (que recalcula y evita duplicados).
 */
import * as React from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { leerPlanilla, type PlanillaLeida } from "@/lib/activimetro-excel";
import {
  calcularPrecision, calcularLinealidad, calcularGeometria, NOMBRE_CONTROL, UNIDADES_ACTIVIDAD, fmt, fmtFecha,
  type EntradaPrecision, type EntradaLinealidad, type EntradaGeometria, type TipoControl, type UnidadActividad,
} from "@/lib/activimetro-tecdoc";
import { Dialogo, Campo, inputCls, BotonPrimario, BotonSecundario } from "@/components/residuos/residuos-formularios";
import { ResultadoChip } from "./activimetro-app";

export function ImportarPlanillaActivimetro({ onClose, onImportado }: { onClose: () => void; onImportado: (mensaje: string, equipoId: number | null) => void }) {
  const [archivo, setArchivo] = React.useState<string | null>(null);
  const [datos, setDatos] = React.useState<PlanillaLeida | null>(null);
  const [unidadCert, setUnidadCert] = React.useState<UnidadActividad | null>(null);
  const [fechaGeo, setFechaGeo] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [enviando, setEnviando] = React.useState(false);

  async function leer(f: File) {
    setError(null); setDatos(null); setArchivo(f.name);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
      if (!wb.SheetNames.includes("Precision_Exactitud") && !wb.SheetNames.includes("Respuesta_Fondo")) {
        throw new Error("El archivo no tiene las hojas de la planilla Anexo QA 08 (Precision_Exactitud, Linealidad, Respuesta_Fondo…).");
      }
      const p = leerPlanilla((h, c) => wb.Sheets[h]?.[c]?.v, wb.SheetNames);
      setDatos(p);
      setUnidadCert((p.sugerenciaUnidadCert?.propuesta as UnidadActividad) ?? null);
    } catch (e) { setError((e as Error).message); }
  }

  const controles = React.useMemo(() => {
    if (!datos) return [];
    return datos.controles.map((c) => {
      if (c.tipo === "precision" && unidadCert) return { ...c, entrada: { ...(c.entrada as object), unidad_cert: unidadCert } };
      if (c.tipo === "geometria" && !c.fecha && fechaGeo) return { ...c, fecha: fechaGeo };
      return c;
    });
  }, [datos, unidadCert, fechaGeo]);

  function resumen(c: Record<string, unknown>): { valor: string; estado: string } {
    const e = c.entrada as Record<string, unknown>;
    if (c.tipo === "precision") { const r = calcularPrecision({ ...(e as unknown as EntradaPrecision), fecha_medicion: String(c.fecha ?? "") }); return { valor: `${r.n} lecturas · Ā ${fmt(r.media, 3)} · máx. ${fmt(r.maxPrecision, 3)} % · exactitud ${fmt(r.exactitud, 2)} %`, estado: r.resultado }; }
    if (c.tipo === "linealidad") { const r = calcularLinealidad(e as unknown as EntradaLinealidad); return { valor: `${r.filas.length} lecturas · desv. máx. ${fmt(r.maxDesviacion, 2)} %`, estado: r.resultado }; }
    if (c.tipo === "geometria") { const r = calcularGeometria(e as unknown as EntradaGeometria); return { valor: `${r.filas.length} volúmenes · desv. máx. ${fmt(r.maxDesviacion, 2)} %`, estado: r.resultado }; }
    return { valor: `lectura ${fmt(Number(e.lectura), 3)} ${String(e.unidad ?? "")}`, estado: "—" };
  }

  async function importar() {
    setEnviando(true); setError(null);
    try {
      const validos = controles.filter((c) => c.fecha);
      const r = await fetch("/api/quality-control/activimetro/tecdoc", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importar: { equipo: datos?.equipo, controles: validos } }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "No se pudo importar.");
      const partes = [`${j.creados} control(es) cargado(s)`];
      if (j.duplicados) partes.push(`${j.duplicados} ya estaban registrados`);
      if (j.errores?.length) partes.push(`${j.errores.length} con errores: ${j.errores.join("; ")}`);
      onImportado(`Planilla importada: ${partes.join(", ")}.`, j.equipo?.id ?? null);
    } catch (e) { setError((e as Error).message); } finally { setEnviando(false); }
  }

  const eq = datos?.equipo as Record<string, string | null> | undefined;
  const sinFecha = controles.filter((c) => !c.fecha).length;

  return (
    <Dialogo titulo="Importar planilla Anexo QA 08" subtitulo="Activímetro · TECDOC‑602 (.xlsx)" onClose={onClose} ancho="max-w-3xl"
      pie={<>
        {error ? <span className="mr-auto text-sm text-danger">{error}</span> : null}
        <BotonSecundario onClick={onClose}>Cancelar</BotonSecundario>
        <BotonPrimario onClick={importar} disabled={!datos || enviando || controles.length - sinFecha === 0}><Upload className="h-4 w-4" />{enviando ? "Importando…" : `Importar ${controles.length - sinFecha} control(es)`}</BotonPrimario>
      </>}>
      <div className="space-y-5">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border bg-surface-elevated px-6 py-8 text-center hover:border-accent">
          <FileSpreadsheet className="h-8 w-8 text-accent" />
          <span className="text-sm font-medium">{archivo ?? "Seleccione el archivo .xlsx de la planilla"}</span>
          <span className="text-xs text-muted-foreground">Se leen la Portada (ficha del equipo) y las hojas de precisión/exactitud, linealidad, fondo y geometría. El registro histórico se arma solo con los controles guardados.</span>
          <input type="file" accept=".xlsx,.xlsm,.xls" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) leer(f); }} />
        </label>

        {datos ? (
          <>
            <div className="rounded-md border border-border p-4 text-sm">
              <p className="mb-1 font-semibold">Equipo</p>
              <p>{[eq?.tipo, eq?.marca, eq?.modelo].filter(Boolean).join(" · ") || "—"}{eq?.serie ? ` · N° serie ${eq.serie}` : ""}</p>
              <p className="text-xs text-muted-foreground">Si ya existe un equipo con la misma marca y N° de serie, se actualiza su ficha (no se duplica).</p>
            </div>

            {datos.avisos.length ? (
              <ul className="space-y-1.5 rounded-md bg-warning-subtle px-4 py-3 text-sm text-warning">
                {datos.avisos.map((a) => <li key={a}>• {a}</li>)}
              </ul>
            ) : null}

            {datos.sugerenciaUnidadCert ? (
              <Campo label="Unidad de la actividad certificada para la exactitud" ayuda={`La planilla dice ${datos.sugerenciaUnidadCert.planilla}. Se propone ${datos.sugerenciaUnidadCert.propuesta} porque es la que hace coherente la lectura con el certificado; cámbiela si el certificado indica otra.`}>
                <select className={inputCls} value={unidadCert ?? ""} onChange={(e) => setUnidadCert(e.target.value as UnidadActividad)}>
                  {UNIDADES_ACTIVIDAD.map((u) => <option key={u}>{u}</option>)}
                </select>
              </Campo>
            ) : null}

            {datos.controles.some((c) => c.tipo === "geometria" && !c.fecha) ? (
              <Campo label="Fecha de la prueba de geometría/volumen"><input type="date" className={inputCls} value={fechaGeo} onChange={(e) => setFechaGeo(e.target.value)} /></Campo>
            ) : null}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground"><tr className="border-b border-border"><th className="py-2 pr-3">Control</th><th className="py-2 pr-3">Fecha</th><th className="py-2 pr-3">Contenido</th><th className="py-2">Resultado</th></tr></thead>
                <tbody>
                  {controles.length ? controles.map((c, i) => {
                    const r = resumen(c);
                    return (
                      <tr key={i} className="border-b border-border/60 last:border-0">
                        <td className="py-2 pr-3">{NOMBRE_CONTROL[c.tipo as TipoControl]}</td>
                        <td className="py-2 pr-3 tabular-nums">{c.fecha ? fmtFecha(String(c.fecha)) : <span className="text-danger">sin fecha</span>}</td>
                        <td className="py-2 pr-3 tabular-nums">{r.valor}</td>
                        <td className="py-2">{r.estado !== "—" ? <ResultadoChip r={r.estado} /> : null}</td>
                      </tr>
                    );
                  }) : <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">La planilla no tiene lecturas cargadas.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">Hojas encontradas: {datos.hojas.join(", ")}. Las hojas sin lecturas (por ejemplo Linealidad vacía) no generan registros.</p>
          </>
        ) : null}
      </div>
    </Dialogo>
  );
}
