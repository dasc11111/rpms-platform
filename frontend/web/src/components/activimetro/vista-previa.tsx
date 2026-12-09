"use client";

/**
 * Vista previa del informe de un control (o de la categoría completa, en el
 * caso del fondo) con impresión directa y descarga en PDF.
 */
import * as React from "react";
import { clsx } from "clsx";
import { Printer, FileDown, X } from "lucide-react";
import { armarInforme, type DatosInforme } from "@/lib/activimetro-informe";
import { BotonPrimario, BotonSecundario } from "@/components/residuos/residuos-formularios";

const CHIP: Record<string, string> = {
  PASO: "bg-success-subtle text-success", DENTRO: "bg-success-subtle text-success", "NO PASO": "bg-danger-subtle text-danger",
  INVESTIGAR: "bg-warning-subtle text-warning", PENDIENTE: "bg-muted text-muted-foreground",
};

export function VistaPreviaInforme({ datos, onClose }: { datos: DatosInforme; onClose: () => void }) {
  const inf = React.useMemo(() => armarInforme(datos), [datos]);
  const [descargando, setDescargando] = React.useState(false);

  React.useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  async function pdf() {
    setDescargando(true);
    try { const { descargarPdfControl } = await import("@/lib/activimetro-tecdoc-pdf"); await descargarPdfControl(datos); } finally { setDescargando(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/60 print:static print:bg-white" role="dialog" aria-modal="true" aria-label="Vista previa del informe">
      {/* Solo la hoja se imprime */}
      <style>{`@media print {
        @page { size: A4; margin: 14mm; }
        body * { visibility: hidden !important; }
        #informe-activimetro, #informe-activimetro * { visibility: visible !important; }
        #informe-activimetro { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; margin: 0 !important; }
      }`}</style>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3 print:hidden">
        <div>
          <p className="text-base font-semibold">Vista previa del informe</p>
          <p className="text-xs text-muted-foreground">{datos.borrador ? "Datos del formulario aún no guardados (se marca como borrador)." : "Tal como saldrá impreso o en PDF."}</p>
        </div>
        <div className="flex items-center gap-2">
          <BotonSecundario onClick={() => window.print()}><Printer className="h-4 w-4" />Imprimir</BotonSecundario>
          <BotonPrimario onClick={pdf} disabled={descargando}><FileDown className="h-4 w-4" />{descargando ? "Generando…" : "Descargar PDF"}</BotonPrimario>
          <button onClick={onClose} className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Cerrar"><X className="h-5 w-5" /></button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8 print:overflow-visible print:p-0">
        <article id="informe-activimetro" className="mx-auto w-full max-w-[210mm] bg-white text-[13px] text-[#0f1d24] shadow-xl">
          <header className="flex items-start justify-between gap-4 bg-[#007481] px-8 py-5 text-white" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
            <div>
              <h1 className="text-lg font-bold leading-tight">{inf.titulo}</h1>
              <p className="text-xs opacity-90">{inf.subtitulo}{datos.borrador ? " · BORRADOR (no guardado)" : ""}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wide opacity-80">Resultado</p>
              <p className="text-base font-bold">{inf.resultado === "DENTRO" ? "DENTRO DE RANGO" : inf.resultado}</p>
            </div>
          </header>

          <div className="space-y-5 px-8 py-6">
            {inf.secciones.map((sec, i) => (
              <section key={i} className="break-inside-avoid">
                {sec.titulo ? <h2 className="mb-1.5 border-b border-[#c9d4da] pb-1 text-[13px] font-bold uppercase tracking-wide text-[#007481]">{sec.titulo}</h2> : null}
                {sec.kv ? (
                  <dl className="grid grid-cols-[minmax(180px,45%)_1fr] gap-x-4">
                    {sec.kv.map(([k, v]) => (
                      <React.Fragment key={k}>
                        <dt className="border-b border-[#edf1f4] py-1 font-medium text-[#3d5560]">{k}</dt>
                        <dd className="border-b border-[#edf1f4] py-1 tabular-nums">
                          {/^Resultado/.test(k) ? <span className={clsx("rounded-full px-2 py-0.5 text-xs font-bold", CHIP[v] ?? (v.startsWith("DENTRO") ? CHIP.DENTRO : CHIP.PENDIENTE))}>{v}</span> : v}
                        </dd>
                      </React.Fragment>
                    ))}
                  </dl>
                ) : null}
                {sec.tabla ? (
                  <table className="mt-1 w-full border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#007481] text-white" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
                        {sec.tabla.head.map((h) => <th key={h} className="px-2 py-1.5 text-center font-semibold">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {sec.tabla.body.map((r, j) => (
                        <tr key={j} className={clsx("border-b border-[#e3e9ed]", (sec.tabla!.resaltar ?? []).includes(j) && "font-bold text-[#be123c]")}>
                          {r.map((c, k) => <td key={k} className={clsx("px-2 py-1 tabular-nums", k === 0 ? "text-center" : "text-right")}>{c}</td>)}
                        </tr>
                      ))}
                      {!sec.tabla.body.length ? <tr><td colSpan={sec.tabla.head.length} className="py-4 text-center text-[#6b7f88]">Sin lecturas.</td></tr> : null}
                    </tbody>
                  </table>
                ) : null}
              </section>
            ))}

            <div className="grid grid-cols-2 gap-16 pt-14 text-[11px] text-[#3d5560]">
              <div className="border-t border-[#6b7f88] pt-1">Responsable del control</div>
              <div className="border-t border-[#6b7f88] pt-1">Físico médico / OPR</div>
            </div>
            <p className="pt-2 text-[10px] text-[#6b7f88]">Generado por RPMS el {new Date().toLocaleString("es-CL")}</p>
          </div>
        </article>
      </div>
    </div>
  );
}
