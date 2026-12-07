"use client";

import * as React from "react";
import { Button } from "@/components/ui";
import { fmt, nuevoId } from "@/lib/blindaje-linac-wizard";
import { elegirPaginas, extraerMapaDesdeTexto, type EtiquetaIsodosis, type MapaExtraido, type TextoPdf } from "@/lib/blindaje-isodosis-extraccion";
import type { DatosTc } from "@/lib/blindaje-sala-wizard";
import { CampoNumero, Resultado } from "../blindaje-linac/campos";
import { DigitalizadorIsodosis, type PaginaImagen } from "./digitalizador-isodosis";
import { mapaDesdeGrillas, parsearGrillaScatter, quitarLineas, ubicarTablasScatter, type PalabraOcr, type ResultadoGrilla } from "@/lib/blindaje-isodosis-ocr";

const MAX_PAGINAS = 5;
const ANCHO_IMAGEN = 1600;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DocPdf = any;

async function abrirPdf(archivo: File): Promise<DocPdf> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjs: any = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
}

/** Dibuja una pagina como JPEG (para el digitalizador y la lectura opcional con IA). */
async function dibujarPagina(pdf: DocPdf, n: number): Promise<PaginaImagen | null> {
  const pag = await pdf.getPage(n);
  const base = pag.getViewport({ scale: 1 });
  const escala = Math.min(3, ANCHO_IMAGEN / base.width);
  const vp = pag.getViewport({ scale: escala });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await pag.render({ canvasContext: ctx, viewport: vp }).promise;
  return { pagina: n, url: canvas.toDataURL("image/jpeg", 0.82), ancho: canvas.width, alto: canvas.height, escala, altoPdf: base.height };
}

/** Lee todo en el navegador: texto con posiciones de cada pagina e imagen de las paginas del mapa. */
async function leerPdf(pdf: DocPdf): Promise<{ items: TextoPdf[]; textos: string[]; paginas: number[]; imagenes: PaginaImagen[] }> {
  const textos: string[] = [];
  const items: TextoPdf[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const pag = await pdf.getPage(i);
    const tc = await pag.getTextContent();
    const its = tc.items as { str?: string; transform?: number[] }[];
    textos.push(its.map((it) => it.str || "").join(" "));
    for (const it of its) if (it.str && it.transform) items.push({ pagina: i, str: it.str, x: it.transform[4]!, y: it.transform[5]! });
  }
  const paginas = elegirPaginas(textos, MAX_PAGINAS).map((i) => i + 1);
  const imagenes: PaginaImagen[] = [];
  for (const n of paginas) {
    const im = await dibujarPagina(pdf, n);
    if (im) imagenes.push(im);
  }
  return { items, textos, paginas, imagenes };
}

const MAX_PAGINAS_OCR = 8;

/**
 * OCR gratuito en el navegador (tesseract.js) para planos cuyo texto esta
 * dibujado como lineas (AutoCAD): ubica las grillas "RADIATION SCATTER" y las
 * lee en alta resolucion, despues de borrar las lineas del dibujo.
 */
async function ocrPlano(pdf: DocPdf, progreso: (t: string) => void): Promise<{ mapa: MapaExtraido; paginas: number[] } | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const T: any = await import("tesseract.js");
  progreso("Preparando el lector OCR (la primera vez descarga unos 6 MB)…");
  // Archivos servidos desde el mismo sitio (public/tesseract): la CSP no permite CDN externos.
  const worker = await T.createWorker("eng", 1, { workerPath: "/tesseract/worker.min.js", corePath: "/tesseract/core", langPath: "/tesseract/lang", workerBlobURL: false });
  try {
    const grillas: { resultado: ResultadoGrilla; contexto: string; pagina: number }[] = [];
    const paginas: number[] = [];
    let texto = "";
    const n = Math.min(pdf.numPages, MAX_PAGINAS_OCR);
    for (let i = 1; i <= n; i++) {
      progreso(`Buscando «Radiation scatter» con OCR: página ${i} de ${n}…`);
      const pag = await pdf.getPage(i);
      const base = pag.getViewport({ scale: 1 });
      const esc = Math.min(2, 5400 / Math.max(base.width, base.height));
      const vp = pag.getViewport({ scale: esc });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pag.render({ canvasContext: ctx, viewport: vp }).promise;
      await worker.setParameters({ tessedit_pageseg_mode: "3", tessedit_char_whitelist: "" });
      const { data } = await worker.recognize(canvas);
      const palabras: PalabraOcr[] = (data.words || []).map((w: { text: string; bbox: PalabraOcr["b"] }) => ({ t: w.text, b: w.bbox }));
      const tablas = ubicarTablasScatter(palabras);
      if (!tablas.length) continue;
      paginas.push(i);
      texto += ` ${data.text || ""}`;
      for (const t of tablas) {
        progreso(`Leyendo la grilla «Radiation scatter» de la página ${i}…`);
        // recorte en unidades PDF y nueva escala (~300 ppp) para leer los numeros
        const x0 = Math.max(0, t.caja.x0 / esc);
        const y0 = Math.max(0, t.caja.y0 / esc);
        const w = Math.min(base.width, t.caja.x1 / esc) - x0;
        const h = Math.min(base.height, t.caja.y1 / esc) - y0;
        if (w <= 0 || h <= 0) continue;
        const alta = Math.min(300 / 72, 4000 / Math.max(w, h));
        const vpa = pag.getViewport({ scale: alta, offsetX: -x0 * alta, offsetY: -y0 * alta });
        const c2 = document.createElement("canvas");
        c2.width = Math.round(w * alta);
        c2.height = Math.round(h * alta);
        const ctx2 = c2.getContext("2d", { willReadFrequently: true });
        if (!ctx2) continue;
        ctx2.fillStyle = "#fff";
        ctx2.fillRect(0, 0, c2.width, c2.height);
        await pag.render({ canvasContext: ctx2, viewport: vpa }).promise;
        const img = ctx2.getImageData(0, 0, c2.width, c2.height);
        quitarLineas(img.data, c2.width, c2.height, Math.round((45 * alta) / (300 / 72)));
        ctx2.putImageData(img, 0, 0);
        await worker.setParameters({ tessedit_pageseg_mode: "11", tessedit_char_whitelist: "0123456789.-" });
        const r2 = await worker.recognize(c2);
        const pal2: PalabraOcr[] = (r2.data.words || []).map((x: { text: string; bbox: PalabraOcr["b"] }) => ({ t: x.text, b: x.bbox }));
        grillas.push({ resultado: parsearGrillaScatter(pal2), contexto: t.contexto, pagina: i });
      }
    }
    if (!grillas.length) return null;
    return { mapa: mapaDesdeGrillas(grillas, texto), paginas };
  } finally {
    await worker.terminate();
  }
}

type Estado =
  | { fase: "inicio" }
  | { fase: "leyendo"; detalle: string }
  | { fase: "revision"; archivo: string; paginas: number[]; mapa: MapaExtraido; etiquetas: EtiquetaIsodosis[]; imagenes: PaginaImagen[]; texto: string; total: number; origen: string }
  | { fase: "error"; mensaje: string };

export function LectorIsodosisPdf({ tc, onAplicar }: { tc: DatosTc; onAplicar: (c: Partial<DatosTc["isodosis"]>) => void }) {
  const [estado, setEstado] = React.useState<Estado>({ fase: "inicio" });
  const [ia, setIa] = React.useState<"gemini" | "gateway" | null>(null);
  const [leyendoIa, setLeyendoIa] = React.useState<string | null>(null);
  const [errorIa, setErrorIa] = React.useState<string | null>(null);
  const entrada = React.useRef<HTMLInputElement>(null);
  const doc = React.useRef<DocPdf>(null);

  React.useEffect(() => {
    fetch("/api/blindaje/isodosis-pdf").then((r) => r.json()).then((j) => setIa(j?.ia ?? null)).catch(() => setIa(null));
  }, []);

  const procesar = async (archivo: File) => {
    if (archivo.size > 60 * 1024 * 1024) return setEstado({ fase: "error", mensaje: "El PDF supera 60 MB." });
    try {
      setEstado({ fase: "leyendo", detalle: "Abriendo el PDF y buscando la sección «Radiation scatter»…" });
      const pdf = await abrirPdf(archivo);
      doc.current = pdf;
      const { items, textos, paginas, imagenes } = await leerPdf(pdf);
      const { mapa, etiquetas } = extraerMapaDesdeTexto(items, paginas);
      const texto = paginas.map((n) => `--- Página ${n} ---\n${textos[n - 1] ?? ""}`).join("\n").slice(0, 30_000);
      setErrorIa(null);
      // Sin texto legible (plano AutoCAD o escaneo): OCR gratuito en el navegador.
      if (mapa.puntos.length === 0 && etiquetas.length === 0) {
        const ocr = await ocrPlano(pdf, (t) => setEstado({ fase: "leyendo", detalle: t })).catch((e) => {
          console.error("[isodosis OCR]", e);
          return null;
        });
        if (ocr && ocr.mapa.puntos.length) {
          const imgs: PaginaImagen[] = [];
          for (const n of ocr.paginas) {
            const im = imagenes.find((x) => x.pagina === n) || (await dibujarPagina(pdf, n));
            if (im) imgs.push(im);
          }
          setEstado({ fase: "revision", archivo: archivo.name, paginas: ocr.paginas, mapa: ocr.mapa, etiquetas, imagenes: imgs, texto, total: pdf.numPages, origen: "OCR del plano" });
          return;
        }
        mapa.avisos.push("El OCR no encontró una grilla «Radiation scatter» legible. Use el digitalizador.");
      }
      setEstado({ fase: "revision", archivo: archivo.name, paginas, mapa, etiquetas, imagenes, texto, total: pdf.numPages, origen: "texto del PDF" });
    } catch (e) {
      setEstado({ fase: "error", mensaje: (e as Error)?.message || "No se pudo leer el PDF." });
    } finally {
      if (entrada.current) entrada.current.value = "";
    }
  };

  const pedirPagina = async (n: number) => {
    if (!doc.current) return;
    const im = await dibujarPagina(doc.current, n);
    if (im) setEstado((s) => (s.fase === "revision" ? { ...s, imagenes: [...s.imagenes, im] } : s));
  };

  const leerConIa = async () => {
    if (estado.fase !== "revision") return;
    setErrorIa(null);
    setLeyendoIa(ia === "gemini" ? "Leyendo con Google Gemini…" : "Leyendo con IA…");
    try {
      const j = await fetch("/api/blindaje/isodosis-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: estado.archivo, texto: estado.texto, imagenes: estado.imagenes.slice(0, MAX_PAGINAS).map((x) => x.url) }),
      }).then(async (r) => {
        const x = await r.json().catch(() => null);
        if (!x) throw new Error(r.status === 413 ? "Las páginas del PDF son demasiado grandes para enviarlas." : "El servidor no respondió.");
        return x;
      });
      if (!j.ok) throw new Error(j.error);
      const m = j.mapa as MapaExtraido;
      setEstado((s) => (s.fase === "revision" ? { ...s, mapa: m, origen: `IA (${j.modelo || ia})` } : s));
    } catch (e) {
      setErrorIa((e as Error)?.message || "No se pudo leer con IA.");
    } finally {
      setLeyendoIa(null);
    }
  };

  const editar = (fn: (m: MapaExtraido) => MapaExtraido) => setEstado((s) => (s.fase === "revision" ? { ...s, mapa: fn(s.mapa) } : s));

  const aplicar = () => {
    if (estado.fase !== "revision") return;
    const m = estado.mapa;
    onAplicar({
      puntos: m.puntos.map((p) => ({ id: nuevoId("i"), distanciaM: p.distanciaM, kermaUGy: p.kermaUGy })),
      mAsReferencia: m.mAsReferencia ?? tc.isodosis.mAsReferencia,
      fuente: {
        archivo: estado.archivo,
        equipo: m.equipo,
        kvpReferencia: m.kvpReferencia,
        unidadOriginal: m.unidadOriginal,
        baseValor: m.baseValor,
        ctdiVolMGy: m.ctdiVolMGy,
        dlpMGyCm: m.dlpMGyCm,
        avisos: m.avisos,
        fecha: new Date().toISOString().slice(0, 10),
      },
    });
    setEstado({ fase: "inicio" });
  };

  return (
    <div className="space-y-3 rounded-lg border border-dashed border-accent/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">Leer el mapa desde el PDF del fabricante</div>
          <p className="text-xs text-muted-foreground">
            Suba el manual o la hoja de datos del tomógrafo. Gratis y sin enviar el archivo a nadie: el sistema busca la sección «Radiation scatter»,
            lee los valores y la técnica de referencia (del texto del PDF o con OCR si es un plano escaneado o de AutoCAD), y si el mapa es un dibujo le permite marcar las curvas sobre la imagen.
          </p>
        </div>
        <input
          ref={entrada}
          type="file"
          accept="application/pdf"
          className="hidden"
          aria-label="PDF del fabricante"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) procesar(f); }}
        />
        <Button type="button" variant="outline" onClick={() => entrada.current?.click()} loading={estado.fase === "leyendo"} disabled={estado.fase === "leyendo"}>
          Subir PDF del fabricante
        </Button>
      </div>

      {estado.fase === "leyendo" && <Resultado estado="info">{estado.detalle}</Resultado>}
      {estado.fase === "error" && <Resultado estado="error">{estado.mensaje}</Resultado>}

      {estado.fase === "revision" && (
        <div className="space-y-3">
          <Resultado estado={estado.mapa.puntos.length ? "ok" : "alerta"}>
            <b>{estado.mapa.puntos.length} puntos</b> en la tabla ({estado.origen}) · «{estado.archivo}», página{estado.paginas.length > 1 ? "s" : ""} del mapa {estado.paginas.join(", ") || "—"} de {estado.total}.
            Revise cada valor contra el PDF y corrija lo que haga falta antes de usarlo.
          </Resultado>
          {estado.mapa.avisos.length > 0 && (
            <Resultado estado="alerta">
              <ul className="ml-4 list-disc">
                {estado.mapa.avisos.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </Resultado>
          )}
          <div className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
            <div><span className="text-muted-foreground">Equipo:</span> {estado.mapa.equipo || "—"}</div>
            <div><span className="text-muted-foreground">Unidad del mapa:</span> {estado.mapa.unidadOriginal || "—"}{estado.mapa.baseValor ? ` (${estado.mapa.baseValor})` : ""}</div>
            <div><span className="text-muted-foreground">Técnica de referencia:</span> {estado.mapa.kvpReferencia ? `${estado.mapa.kvpReferencia} kV` : "kV —"} · {estado.mapa.mAsReferencia ? `${fmt(estado.mapa.mAsReferencia)} mA·s` : "mA·s —"}{estado.mapa.colimacionMm ? ` · ${fmt(estado.mapa.colimacionMm)} mm` : ""}{estado.mapa.tiempoRotacionS ? ` · ${fmt(estado.mapa.tiempoRotacionS)} s/rot` : ""}</div>
            <div><span className="text-muted-foreground">Dosis de referencia:</span> {estado.mapa.ctdiVolMGy ? `CTDIvol ${fmt(estado.mapa.ctdiVolMGy)} mGy` : "CTDIvol —"} · {estado.mapa.dlpMGyCm ? `DLP ${fmt(estado.mapa.dlpMGyCm)} mGy·cm` : "DLP —"}{estado.mapa.fantoma ? ` · fantoma de ${estado.mapa.fantoma}` : ""}</div>
          </div>
          {estado.mapa.kvpReferencia && estado.mapa.kvpReferencia !== tc.kvp && (
            <Resultado estado="alerta">El mapa está a {estado.mapa.kvpReferencia} kV y su sala está configurada a {tc.kvp} kVp. Revise la tensión o corrija los valores con los datos del fabricante.</Resultado>
          )}
          <CampoNumero
            etiqueta="mA·s de referencia del mapa"
            valor={estado.mapa.mAsReferencia}
            onCambio={(v) => editar((m) => ({ ...m, mAsReferencia: v }))}
            ayuda="Se copia al campo «mA·s por rotación del mapa». Si el mapa es por 100 mA·s, use 100."
            className="max-w-xs"
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-2">Distancia (m)</th>
                  <th className="py-2 pr-2">Kerma (µGy)</th>
                  <th className="py-2 pr-2">Dirección</th>
                  <th className="py-2 pr-2">Valor en el PDF</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {estado.mapa.puntos.map((p, i) => (
                  <tr key={i} className="border-b border-border">
                    <td className="w-28 py-1 pr-2"><CampoNumero etiqueta="" valor={p.distanciaM} onCambio={(v) => editar((m) => ({ ...m, puntos: m.puntos.map((x, j) => (j === i ? { ...x, distanciaM: v ?? 0 } : x)) }))} /></td>
                    <td className="w-28 py-1 pr-2"><CampoNumero etiqueta="" valor={p.kermaUGy} onCambio={(v) => editar((m) => ({ ...m, puntos: m.puntos.map((x, j) => (j === i ? { ...x, kermaUGy: v ?? 0 } : x)) }))} /></td>
                    <td className="py-1 pr-2 text-xs">{p.direccion || "—"}</td>
                    <td className="py-1 pr-2 text-xs text-muted-foreground">{p.original || "—"}</td>
                    <td className="py-1 text-right"><Button type="button" size="sm" variant="ghost" onClick={() => editar((m) => ({ ...m, puntos: m.puntos.filter((_, j) => j !== i) }))}>Quitar</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => editar((m) => ({ ...m, puntos: [...m.puntos, { distanciaM: 1, kermaUGy: 0, direccion: "", original: "manual" }] }))}>+ Agregar fila</Button>
            {ia && (
              <Button type="button" size="sm" variant="outline" onClick={leerConIa} loading={!!leyendoIa} disabled={!!leyendoIa}>
                Leer con IA ({ia === "gemini" ? "Google Gemini" : "Vercel AI Gateway"})
              </Button>
            )}
          </div>
          {leyendoIa && <Resultado estado="info">{leyendoIa}</Resultado>}
          {errorIa && <Resultado estado="error">{errorIa}</Resultado>}
          <DigitalizadorIsodosis
            paginas={estado.imagenes}
            etiquetas={estado.etiquetas}
            totalPaginas={estado.total}
            onPedirPagina={pedirPagina}
            onAgregar={(p) => editar((m) => ({ ...m, puntos: [...m.puntos, p] }))}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={aplicar} disabled={estado.mapa.puntos.filter((p) => p.distanciaM > 0 && p.kermaUGy > 0).length === 0}>Usar estos valores</Button>
            <Button type="button" variant="ghost" onClick={() => setEstado({ fase: "inicio" })}>Descartar</Button>
          </div>
          <p className="text-xs text-muted-foreground">«Usar estos valores» reemplaza los puntos del mapa de la tabla de abajo y el mA·s de referencia. Los valores leídos o digitalizados son una ayuda: el físico médico es responsable de verificarlos.</p>
        </div>
      )}
    </div>
  );
}
