"use client";

/**
 * Visor de PDF dibujado con pdf.js en <canvas>. A diferencia de un <iframe>,
 * no depende del visor de PDF del navegador: funciona igual en Chrome, Edge,
 * Safari, celulares y tablets, y no lo bloquean las cabeceras de seguridad.
 */
import * as React from "react";
import { Loader2 } from "lucide-react";

export function VisorPdf({ datos, url, alto = "75vh", titulo = "Vista previa del PDF" }: {
  /** Bytes del PDF (p. ej. respuesta de fetch). */
  datos?: ArrayBuffer | null;
  /** O una URL del mismo sitio que devuelve el PDF. */
  url?: string | null;
  alto?: string;
  titulo?: string;
}) {
  const caja = React.useRef<HTMLDivElement>(null);
  const [estado, setEstado] = React.useState<"cargando" | "listo" | "error">("cargando");
  const [error, setError] = React.useState("");
  const [paginas, setPaginas] = React.useState(0);

  React.useEffect(() => {
    let cancelado = false;
    const cont = caja.current;
    if (!cont) return;
    setEstado("cargando");
    (async () => {
      try {
        let bytes = datos ?? null;
        if (!bytes && url) {
          const r = await fetch(url, { cache: "no-store" });
          if (!r.ok) throw new Error(`El servidor respondió ${r.status}.`);
          bytes = await r.arrayBuffer();
        }
        if (!bytes) throw new Error("No hay documento.");
        const pdfjs: any = await import("pdfjs-dist"); // eslint-disable-line @typescript-eslint/no-explicit-any
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        // pdf.js transfiere el buffer al worker: se le pasa una copia.
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
        if (cancelado) return;
        cont.replaceChildren();
        setPaginas(pdf.numPages);
        const anchoCss = Math.max(320, cont.clientWidth - 24);
        const dpr = Math.min(2.5, window.devicePixelRatio || 1);
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          if (cancelado) return;
          const base = page.getViewport({ scale: 1 });
          const escala = anchoCss / base.width;
          const vp = page.getViewport({ scale: escala * dpr });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(vp.width);
          canvas.height = Math.floor(vp.height);
          canvas.style.width = `${Math.floor(anchoCss)}px`;
          canvas.style.height = `${Math.floor(vp.height / dpr)}px`;
          canvas.className = "mx-auto mb-3 block bg-white shadow-md ring-1 ring-black/10";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `${titulo}, página ${p} de ${pdf.numPages}`);
          cont.appendChild(canvas);
          const ctx = canvas.getContext("2d");
          if (ctx) await page.render({ canvasContext: ctx, viewport: vp }).promise;
          if (p === 1 && !cancelado) setEstado("listo");
        }
        if (!cancelado) setEstado("listo");
      } catch (e) {
        if (!cancelado) { setError((e as Error).message); setEstado("error"); }
      }
    })();
    return () => { cancelado = true; };
  }, [datos, url, titulo]);

  return (
    <div className="relative overflow-auto rounded-md border border-border bg-muted p-3" style={{ height: alto }}>
      {estado === "cargando" ? (
        <p className="absolute inset-x-0 top-6 flex items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 animate-spin" />Generando vista previa…
        </p>
      ) : null}
      {estado === "error" ? (
        <p className="p-6 text-center text-sm text-danger" role="alert">No se pudo mostrar la vista previa: {error}</p>
      ) : null}
      <div ref={caja} aria-label={titulo} data-paginas={paginas} />
    </div>
  );
}
