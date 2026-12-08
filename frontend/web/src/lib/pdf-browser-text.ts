/**
 * Extracción de texto de un PDF en el navegador, sin servicios externos.
 *
 * 1. pdf.js lee la capa de texto (PDF generados digitalmente).
 * 2. Si el PDF es un escaneo sin texto, se intenta OCR con tesseract.js servido
 *    desde el mismo sitio (/tesseract, ver scripts/copiar-tesseract.mjs). Si esos
 *    archivos no están publicados, se informa y el usuario completa a mano.
 *
 * Solo para componentes cliente ("use client").
 */

export type PdfTextMethod = "texto" | "ocr" | "sin_texto";

export interface PdfTextResult {
  text: string;
  method: PdfTextMethod;
  pages: number;
  message?: string;
}

const MAX_PAGINAS = 4;

async function openPdf(file: File) {
  const pdfjs: any = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}

export async function extractPdfTextInBrowser(file: File, progress?: (msg: string) => void): Promise<PdfTextResult> {
  progress?.("Leyendo el texto del PDF…");
  const pdf = await openPdf(file);
  const n = Math.min(pdf.numPages, MAX_PAGINAS);
  let text = "";
  for (let i = 1; i <= n; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    text += " " + (content.items as { str?: string }[]).map((it) => it.str ?? "").join(" ");
  }
  text = text.replace(/\s+/g, " ").trim();
  if (text.replace(/[^a-z0-9]/gi, "").length >= 60) {
    return { text, method: "texto", pages: pdf.numPages };
  }

  // PDF escaneado: OCR
  let T: any;
  try {
    T = await import("tesseract.js");
  } catch {
    return { text, method: "sin_texto", pages: pdf.numPages, message: "El PDF es una imagen escaneada y el lector OCR no está disponible." };
  }
  let worker: any;
  try {
    progress?.("El PDF es un escaneo: aplicando OCR (la primera vez descarga unos 6 MB)…");
    worker = await T.createWorker("eng", 1, {
      workerPath: "/tesseract/worker.min.js",
      corePath: "/tesseract/core",
      langPath: "/tesseract/lang",
      workerBlobURL: false,
    });
  } catch {
    return { text, method: "sin_texto", pages: pdf.numPages, message: "El PDF es una imagen escaneada y el lector OCR aún no está instalado en el sitio; complete los datos a mano." };
  }
  try {
    let ocr = "";
    for (let i = 1; i <= Math.min(pdf.numPages, 2); i++) {
      progress?.(`OCR página ${i}…`);
      const page = await pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(2.5, 3000 / Math.max(base.width, base.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const { data } = await worker.recognize(canvas);
      ocr += " " + (data?.text ?? "");
    }
    ocr = ocr.replace(/\s+/g, " ").trim();
    return ocr ? { text: ocr, method: "ocr", pages: pdf.numPages } : { text, method: "sin_texto", pages: pdf.numPages, message: "No se pudo reconocer texto en el PDF." };
  } finally {
    await worker?.terminate?.();
  }
}
