"use client";

import * as React from "react";
import { Button } from "@/components/ui";
import { fmt, nuevoId } from "@/lib/blindaje-linac-wizard";
import { elegirPaginas, type MapaExtraido } from "@/lib/blindaje-isodosis-extraccion";
import type { DatosTc } from "@/lib/blindaje-sala-wizard";
import { CampoNumero, Resultado } from "../blindaje-linac/campos";

const MAX_PAGINAS = 5;
const ANCHO_IMAGEN = 1600;

/** Lee el PDF en el navegador: texto de cada página e imagen JPEG de las páginas del mapa. */
async function leerPdf(archivo: File): Promise<{ texto: string; imagenes: string[]; paginas: number[]; total: number }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjs: any = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
  const textos: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const pag = await pdf.getPage(i);
    const tc = await pag.getTextContent();
    textos.push(tc.items.map((it: { str?: string }) => it.str || "").join(" "));
  }
  const elegidas = elegirPaginas(textos, MAX_PAGINAS);
  const imagenes: string[] = [];
  for (const i of elegidas) {
    const pag = await pdf.getPage(i + 1);
    const base = pag.getViewport({ scale: 1 });
    const escala = Math.min(3, ANCHO_IMAGEN / base.width);
    const vp = pag.getViewport({ scale: escala });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await pag.render({ canvasContext: ctx, viewport: vp }).promise;
    imagenes.push(canvas.toDataURL("image/jpeg", 0.82));
  }
  const texto = elegidas.map((i) => `--- Página ${i + 1} ---\n${textos[i] ?? ""}`).join("\n").slice(0, 30_000);
  return { texto, imagenes, paginas: elegidas.map((i) => i + 1), total: pdf.numPages };
}

type Estado =
  | { fase: "inicio" }
  | { fase: "leyendo"; detalle: string }
  | { fase: "revision"; archivo: string; paginas: number[]; mapa: MapaExtraido }
  | { fase: "error"; mensaje: string };

export function LectorIsodosisPdf({ tc, onAplicar }: { tc: DatosTc; onAplicar: (c: Partial<DatosTc["isodosis"]>) => void }) {
  const [estado, setEstado] = React.useState<Estado>({ fase: "inicio" });
  const entrada = React.useRef<HTMLInputElement>(null);

  const procesar = async (archivo: File) => {
    if (archivo.size > 60 * 1024 * 1024) return setEstado({ fase: "error", mensaje: "El PDF supera 60 MB." });
    try {
      setEstado({ fase: "leyendo", detalle: "Abriendo el PDF y buscando las páginas del mapa…" });
      const { texto, imagenes, paginas, total } = await leerPdf(archivo);
      setEstado({ fase: "leyendo", detalle: `Leyendo el mapa en ${paginas.length === 1 ? "la página" : "las páginas"} ${paginas.join(", ")} de ${total}…` });
      const j = await fetch("/api/blindaje/isodosis-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: archivo.name, texto, imagenes }),
      }).then(async (r) => {
        const x = await r.json().catch(() => null);
        if (!x) throw new Error(r.status === 413 ? "Las páginas del PDF son demasiado grandes para enviarlas." : "El servidor no respondió.");
        return x;
      });
      if (!j.ok) throw new Error(j.error);
      setEstado({ fase: "revision", archivo: archivo.name, paginas, mapa: j.mapa });
    } catch (e) {
      setEstado({ fase: "error", mensaje: (e as Error)?.message || "No se pudo leer el PDF." });
    } finally {
      if (entrada.current) entrada.current.value = "";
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
            Suba el manual o la hoja de datos del tomógrafo. El sistema busca las páginas del mapa de radiación dispersa, lee los valores y la técnica
            de referencia, y se los muestra para que los revise antes de usarlos.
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

      {estado.fase === "leyendo" && <Resultado estado="info">{estado.detalle} Esto puede tardar hasta un minuto.</Resultado>}
      {estado.fase === "error" && <Resultado estado="error">{estado.mensaje}</Resultado>}

      {estado.fase === "revision" && (
        <div className="space-y-3">
          <Resultado estado={estado.mapa.puntos.length ? "ok" : "alerta"}>
            Se leyeron <b>{estado.mapa.puntos.length} puntos</b> de «{estado.archivo}» (página{estado.paginas.length > 1 ? "s" : ""} {estado.paginas.join(", ")}).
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
            <Button type="button" onClick={aplicar} disabled={estado.mapa.puntos.filter((p) => p.distanciaM > 0 && p.kermaUGy > 0).length === 0}>Usar estos valores</Button>
            <Button type="button" variant="ghost" onClick={() => setEstado({ fase: "inicio" })}>Descartar</Button>
          </div>
          <p className="text-xs text-muted-foreground">«Usar estos valores» reemplaza los puntos del mapa de la tabla de abajo y el mA·s de referencia. Los valores leídos por el sistema son una ayuda: el físico médico es responsable de verificarlos.</p>
        </div>
      )}
    </div>
  );
}
