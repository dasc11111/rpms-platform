"use client";

/**
 * Etiqueta de residuo radiactivo: vista previa a escala real (mm) e impresión
 * en rollo térmico (100×50, 100×70, 100×150 mm) o en hoja A4/Carta con varias
 * etiquetas. Se imprime con @media print sobre un nodo propio, sin abrir
 * ventanas nuevas (la CSP del sitio bloquea popups con scripts).
 */
import * as React from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { Printer, X } from "lucide-react";
import { clsx } from "clsx";
import {
  tipoInfo, NUCLIDOS, formatoFecha, formatoNumero, type Radionuclido,
} from "@/lib/residuos-decaimiento";

export interface RegistroResiduo {
  id: number;
  tipo: string;
  radionuclido: string;
  n_etiqueta: number;
  n_lote: string | null;
  fecha_dispensa: string;
  cps_medida: number | null;
  cps_fondo: number | null;
  usv_medida: number | null;
  bq_cm2: number | null;
  eficiencia_pct: number;
  area_cm2: number;
  limite_bq_cm2: number;
  lambda_dia: number;
  dias_decaimiento: number;
  metodo_calculo: string;
  fecha_eliminacion: string;
  ubicacion: string | null;
  observaciones: string | null;
  eliminado: boolean;
  fecha_medicion_final: string | null;
  cps_final: number | null;
  fondo_final: number | null;
  usv_final: number | null;
  bq_cm2_final: number | null;
  firma_opr: string | null;
  origen: string;
  creado_por: string | null;
}

export interface Institucion {
  name: string;
  opr_name: string;
}

export type FormatoEtiqueta = "100x50" | "100x70" | "100x150" | "a4" | "carta";

const FORMATOS: Record<FormatoEtiqueta, { nombre: string; detalle: string; w: number; h: number; hoja?: { w: number; h: number; cols: number; rows: number } }> = {
  "100x50": { nombre: "Rollo 100 × 50 mm", detalle: "Impresora térmica, etiqueta compacta", w: 100, h: 50 },
  "100x70": { nombre: "Rollo 100 × 70 mm", detalle: "Impresora térmica, etiqueta estándar", w: 100, h: 70 },
  "100x150": { nombre: "Rollo 100 × 150 mm", detalle: "Etiqueta grande para contenedor o bolsa", w: 100, h: 150 },
  a4: { nombre: "Hoja A4 (8 por hoja)", detalle: "Impresora de oficina, papel adhesivo", w: 100, h: 70, hoja: { w: 210, h: 297, cols: 2, rows: 4 } },
  carta: { nombre: "Hoja Carta (6 por hoja)", detalle: "Impresora de oficina, papel adhesivo", w: 100, h: 70, hoja: { w: 215.9, h: 279.4, cols: 2, rows: 3 } },
};

export interface OpcionesEtiqueta {
  formato: FormatoEtiqueta;
  copias: number;
  color: boolean;
  qr: boolean;
  mediciones: boolean;
}

export const OPCIONES_DEFAULT: OpcionesEtiqueta = { formato: "100x70", copias: 1, color: true, qr: true, mediciones: true };

function textoQr(r: RegistroResiduo): string {
  return [
    "RPMS-RESIDUO",
    `ETQ:${r.n_etiqueta}`,
    r.n_lote ? `LOTE:${r.n_lote}` : null,
    `TIPO:${tipoInfo(r.tipo).nombre}`,
    `DISP:${r.fecha_dispensa}`,
    `ELIM:${r.fecha_eliminacion}`,
  ].filter(Boolean).join("|");
}

function useQr(texto: string, activo: boolean) {
  const [src, setSrc] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!activo) { setSrc(null); return; }
    let vivo = true;
    QRCode.toDataURL(texto, { margin: 0, errorCorrectionLevel: "M", width: 256 })
      .then((u) => { if (vivo) setSrc(u); })
      .catch(() => setSrc(null));
    return () => { vivo = false; };
  }, [texto, activo]);
  return src;
}

/** Trébol de radiación (ISO 361), proporciones normalizadas. */
export function Trebol({ size, fondo = "#facc15", trazo = "#000" }: { size: string; fondo?: string; trazo?: string }) {
  const hoja = (a: number) => {
    const r1 = 1.5, r2 = 5, a1 = ((a - 30) * Math.PI) / 180, a2 = ((a + 30) * Math.PI) / 180;
    const p = (r: number, t: number) => `${(r * Math.cos(t)).toFixed(3)} ${(r * Math.sin(t)).toFixed(3)}`;
    return `M ${p(r1, a1)} L ${p(r2, a1)} A ${r2} ${r2} 0 0 1 ${p(r2, a2)} L ${p(r1, a2)} A ${r1} ${r1} 0 0 0 ${p(r1, a1)} Z`;
  };
  return (
    <svg viewBox="-6 -6 12 12" style={{ width: size, height: size, flex: "none" }} aria-hidden>
      <circle r="6" fill={fondo} />
      <circle r="1" fill={trazo} />
      {[-90, 30, 150].map((a) => <path key={a} d={hoja(a)} fill={trazo} />)}
    </svg>
  );
}

/** La etiqueta en sí, dimensionada en mm. */
export function Etiqueta({ r, inst, op }: { r: RegistroResiduo; inst: Institucion; op: OpcionesEtiqueta }) {
  const f = FORMATOS[op.formato];
  const t = tipoInfo(r.tipo);
  const nuc = NUCLIDOS[(r.radionuclido as Radionuclido)] ?? NUCLIDOS[t.nuclido];
  const qr = useQr(textoQr(r), op.qr);
  const compacta = f.h <= 50;
  const grande = f.h >= 150;
  const banda = op.color ? t.color : "#000";
  const mm = (v: number) => `${v}mm`;
  const s = grande ? 1.25 : 1;

  const filas: [string, string][] = [
    ["Fecha de ingreso (dispensa)", formatoFecha(r.fecha_dispensa)],
  ];
  if (op.mediciones && !compacta) {
    filas.push(
      ["CPS medida / fondo", `${formatoNumero(r.cps_medida, 1)} / ${formatoNumero(r.cps_fondo, 1)}`],
      ["Tasa de dosis", r.usv_medida != null ? `${formatoNumero(r.usv_medida, 2)} µSv/h` : "—"],
      ["Contaminación superficial", r.bq_cm2 != null ? `${formatoNumero(r.bq_cm2, 2)} Bq/cm²` : "—"],
    );
  }
  filas.push(["Decaimiento", `${Math.ceil(Number(r.dias_decaimiento) - 1e-9)} días · T½ ${nuc.semividaTexto}`]);

  return (
    <div
      className="rpms-etiqueta"
      style={{
        width: mm(f.w), height: mm(f.h), boxSizing: "border-box", background: "#fff", color: "#000",
        border: "0.6mm solid #000", borderRadius: "2mm", overflow: "hidden", display: "flex", flexDirection: "column",
        fontFamily: "Arial, Helvetica, sans-serif", fontSize: mm(2.6 * s), lineHeight: 1.2,
        printColorAdjust: "exact", WebkitPrintColorAdjust: "exact",
      }}
    >
      {/* Banda superior: trébol, advertencia y radionúclido */}
      <div style={{ background: banda, color: "#fff", display: "flex", alignItems: "center", gap: mm(2), padding: `${mm(1.6 * s)} ${mm(2.5)}` }}>
        <Trebol size={mm((compacta ? 7.5 : 9) * s)} fondo="#facc15" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: mm((compacta ? 3.4 : 3.8) * s), letterSpacing: "0.02em" }}>Residuo radiactivo</div>
          <div style={{ fontSize: mm(2.5 * s), opacity: 0.95, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.nombre}</div>
        </div>
        <div style={{ fontWeight: 800, fontSize: mm((compacta ? 6 : 7) * s), lineHeight: 1 }}>{nuc.nombre}</div>
      </div>

      <div style={{ flex: 1, display: "flex", gap: mm(2.5), padding: `${mm(2 * s)} ${mm(2.5)}`, minHeight: 0 }}>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: mm(1.4 * s) }}>
          {/* Identificación */}
          <div style={{ display: "flex", gap: mm(2), alignItems: "stretch" }}>
            <div style={{ border: "0.35mm solid #000", borderRadius: "1mm", padding: `${mm(0.8)} ${mm(2)}`, minWidth: mm(24) }}>
              <div style={{ fontSize: mm(2.1 * s) }}>N° etiqueta</div>
              <div style={{ fontWeight: 800, fontSize: mm((compacta ? 5.2 : 6.2) * s), lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>{r.n_etiqueta}</div>
            </div>
            <div style={{ border: "0.35mm solid #000", borderRadius: "1mm", padding: `${mm(0.8)} ${mm(2)}`, flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: mm(2.1 * s) }}>N° lote</div>
              <div style={{ fontWeight: 800, fontSize: mm((compacta ? 4.2 : 5) * s), lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.n_lote || "—"}</div>
            </div>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: mm(2.45 * s) }}>
            <tbody>
              {filas.map(([k, v]) => (
                <tr key={k}>
                  <td style={{ padding: `${mm(0.25)} 0`, color: "#333" }}>{k}</td>
                  <td style={{ padding: `${mm(0.25)} 0`, textAlign: "right", fontWeight: 700, whiteSpace: "nowrap" }}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Fecha de eliminación destacada */}
          <div style={{ marginTop: "auto", border: `0.6mm solid ${banda}`, borderRadius: "1.2mm", display: "flex", alignItems: "center", justifyContent: "space-between", padding: `${mm(0.9 * s)} ${mm(2)}` }}>
            <span style={{ fontWeight: 700, fontSize: mm(2.5 * s) }}>Fecha de eliminación</span>
            <span style={{ fontWeight: 800, fontSize: mm((compacta ? 4.2 : 4.8) * s), fontVariantNumeric: "tabular-nums" }}>{formatoFecha(r.fecha_eliminacion)}</span>
          </div>
        </div>

        {op.qr && qr ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: mm(1) }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="" style={{ width: mm((compacta ? 17 : grande ? 30 : 21)), height: mm((compacta ? 17 : grande ? 30 : 21)), imageRendering: "pixelated" }} />
          </div>
        ) : null}
      </div>

      {!compacta ? (
        <div style={{ borderTop: "0.3mm solid #000", padding: `${mm(0.9)} ${mm(2.5)}`, display: "flex", justifyContent: "space-between", gap: mm(2), fontSize: mm(2.1 * s) }}>
          <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{inst.name}</span>
          <span style={{ whiteSpace: "nowrap" }}>OPR: {r.firma_opr || inst.opr_name || "________"}</span>
        </div>
      ) : null}
    </div>
  );
}

function paginas<T>(items: T[], porHoja: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += porHoja) out.push(items.slice(i, i + porHoja));
  return out;
}

/** Nodo que solo existe al imprimir: una página por etiqueta (rollo) o varias por hoja. */
function AreaImpresion({ registros, inst, op }: { registros: RegistroResiduo[]; inst: Institucion; op: OpcionesEtiqueta }) {
  const f = FORMATOS[op.formato];
  const copias = registros.flatMap((r) => Array.from({ length: Math.max(1, op.copias) }, () => r));
  const pageW = f.hoja ? f.hoja.w : f.w;
  const pageH = f.hoja ? f.hoja.h : f.h;
  const css = `
    @media screen { .rpms-print-root { display: none !important; } }
    @media print {
      @page { size: ${pageW}mm ${pageH}mm; margin: 0; }
      html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
      body > *:not(.rpms-print-root) { display: none !important; }
      .rpms-print-root { display: block !important; }
      .rpms-print-page { width: ${pageW}mm; height: ${pageH}mm; overflow: hidden; page-break-after: always; break-after: page; box-sizing: border-box; }
      .rpms-print-page:last-child { page-break-after: auto; break-after: auto; }
    }`;
  const grupos = f.hoja ? paginas(copias, f.hoja.cols * f.hoja.rows) : copias.map((c) => [c]);
  return (
    <div className="rpms-print-root">
      <style>{css}</style>
      {grupos.map((g, i) => (
        <div key={i} className="rpms-print-page" style={f.hoja ? {
          display: "grid", gridTemplateColumns: `repeat(${f.hoja.cols}, ${f.w}mm)`, gridAutoRows: `${f.h}mm`,
          justifyContent: "center", alignContent: "center", columnGap: `${(f.hoja.w - f.hoja.cols * f.w) / 3}mm`,
          rowGap: `${Math.max(0, (f.hoja.h - f.hoja.rows * f.h) / (f.hoja.rows + 1))}mm`,
        } : undefined}>
          {g.map((r, j) => <Etiqueta key={j} r={r} inst={inst} op={op} />)}
        </div>
      ))}
    </div>
  );
}

/** Modal de vista previa y opciones de impresión. */
export function ModalEtiquetas({
  registros, inst, onClose,
}: { registros: RegistroResiduo[]; inst: Institucion; onClose: () => void }) {
  const [op, setOp] = React.useState<OpcionesEtiqueta>(() => {
    if (typeof window === "undefined") return OPCIONES_DEFAULT;
    try { return { ...OPCIONES_DEFAULT, ...JSON.parse(localStorage.getItem("rpms-etiqueta-opciones") || "{}"), copias: 1 }; } catch { return OPCIONES_DEFAULT; }
  });
  const [idx, setIdx] = React.useState(0);
  const [imprimiendo, setImprimiendo] = React.useState(false);
  const f = FORMATOS[op.formato];
  const r = registros[Math.min(idx, registros.length - 1)] ?? registros[0]!;

  React.useEffect(() => {
    try { localStorage.setItem("rpms-etiqueta-opciones", JSON.stringify({ ...op, copias: 1 })); } catch { /* sin almacenamiento */ }
  }, [op]);

  React.useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  function imprimir() {
    setImprimiendo(true);
    // Esperar a que los QR del área de impresión se generen antes de abrir el diálogo.
    setTimeout(() => {
      window.print();
      setImprimiendo(false);
    }, 350);
  }

  const total = registros.length * Math.max(1, op.copias);
  const hojas = f.hoja ? Math.ceil(total / (f.hoja.cols * f.hoja.rows)) : total;
  // Escala de la vista previa: cabe en ~560 × 540 px.
  const escala = Math.min(1.6, 560 / (f.w * 3.78), 540 / (f.h * 3.78));

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Vista previa de etiqueta">
        <div className="absolute inset-0 bg-black/50" onClick={onClose} />
        <div className="relative z-10 flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <div>
              <h3 className="text-base font-semibold">Etiqueta de residuo</h3>
              <p className="text-xs text-muted-foreground">
                {registros.length === 1 ? `Etiqueta N° ${r.n_etiqueta}` : `${registros.length} etiquetas seleccionadas`} · vista a escala real
              </p>
            </div>
            <button onClick={onClose} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Cerrar">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[1fr_300px]">
            {/* Vista previa */}
            <div className="flex flex-col items-center justify-center gap-4 bg-muted/60 p-6">
              <div style={{ width: `${f.w * escala}mm`, height: `${f.h * escala}mm` }} className="relative">
                <div style={{ transform: `scale(${escala})`, transformOrigin: "top left" }} className="absolute left-0 top-0 shadow-[0_6px_24px_-8px_rgba(0,40,50,0.35)]">
                  <Etiqueta r={r} inst={inst} op={op} />
                </div>
              </div>
              {registros.length > 1 ? (
                <div className="flex items-center gap-2 text-sm">
                  <button className="rounded-md border border-border bg-surface px-2.5 py-1 disabled:opacity-40" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>Anterior</button>
                  <span className="tabular-nums text-muted-foreground">{idx + 1} de {registros.length}</span>
                  <button className="rounded-md border border-border bg-surface px-2.5 py-1 disabled:opacity-40" disabled={idx >= registros.length - 1} onClick={() => setIdx(idx + 1)}>Siguiente</button>
                </div>
              ) : null}
            </div>

            {/* Opciones */}
            <div className="flex flex-col gap-5 border-t border-border p-5 md:border-l md:border-t-0">
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Formato</legend>
                <div className="flex flex-col gap-1.5">
                  {(Object.keys(FORMATOS) as FormatoEtiqueta[]).map((k) => (
                    <label key={k} className={clsx(
                      "flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors",
                      op.formato === k ? "border-accent bg-accent-subtle" : "border-border hover:bg-muted",
                    )}>
                      <input type="radio" name="formato" className="mt-0.5 accent-[hsl(var(--accent))]" checked={op.formato === k} onChange={() => setOp({ ...op, formato: k })} />
                      <span>
                        <span className="block font-medium">{FORMATOS[k].nombre}</span>
                        <span className="block text-xs text-muted-foreground">{FORMATOS[k].detalle}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="flex flex-col gap-2 text-sm">
                <legend className="mb-2 font-semibold">Contenido</legend>
                <label className="flex items-center gap-2"><input type="checkbox" checked={op.mediciones} onChange={(e) => setOp({ ...op, mediciones: e.target.checked })} />Incluir mediciones de ingreso</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={op.qr} onChange={(e) => setOp({ ...op, qr: e.target.checked })} />Código QR de trazabilidad</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={op.color} onChange={(e) => setOp({ ...op, color: e.target.checked })} />Color por tipo de residuo</label>
                {op.formato === "100x50" ? <p className="text-xs text-muted-foreground">El formato compacto omite mediciones y pie de página.</p> : null}
              </fieldset>

              <label className="text-sm">
                <span className="mb-1 block font-semibold">Copias por etiqueta</span>
                <input type="number" min={1} max={20} value={op.copias}
                  onChange={(e) => setOp({ ...op, copias: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })}
                  className="w-24 rounded-md border border-input bg-surface px-2.5 py-1.5 tabular-nums" />
              </label>

              <div className="mt-auto rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                Se imprimirán {total} etiqueta{total === 1 ? "" : "s"} en {hojas} {f.hoja ? `hoja${hojas === 1 ? "" : "s"}` : `página${hojas === 1 ? "" : "s"} de rollo`}.
                En el diálogo del navegador elige la impresora, tamaño de papel {f.hoja ? (op.formato === "a4" ? "A4" : "Carta") : `${f.w} × ${f.h} mm`} y escala 100 %. También puedes guardar como PDF.
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
            <button onClick={onClose} className="rounded-md border border-border px-3.5 py-2 text-sm hover:bg-muted">Cerrar</button>
            <button onClick={imprimir} disabled={imprimiendo}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              <Printer className="h-4 w-4" /> {imprimiendo ? "Preparando…" : "Imprimir etiquetas"}
            </button>
          </div>
        </div>
      </div>
      {typeof document !== "undefined" ? createPortal(<AreaImpresion registros={registros} inst={inst} op={op} />, document.body) : null}
    </>
  );
}
