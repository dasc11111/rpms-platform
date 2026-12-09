"use client";

/**
 * Subida de un PDF al Ordenamiento: va directo del navegador a Vercel Blob
 * (sin el límite de 4,5 MB de las funciones), se registra el documento y se
 * extrae el texto de cada página aquí mismo con pdf.js para el buscador.
 */
import { upload } from "@vercel/blob/client";

export type FaseSubida = "subiendo" | "registrando" | "leyendo" | "listo" | "error";

export interface ProgresoSubida {
  fase: FaseSubida;
  porcentaje: number;
  detalle?: string;
}

export interface OpcionesSubida {
  archivo: File;
  titulo?: string;
  carpetaId?: number | null;
  notas?: string;
  subidoPor?: string;
  reemplazaId?: number | null;
  completaId?: number | null;
  onProgreso?: (p: ProgresoSubida) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function abrirPdf(datos: ArrayBuffer): Promise<any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjs: any = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs.getDocument({ data: new Uint8Array(datos) }).promise;
}

export async function subirDocumento(o: OpcionesSubida): Promise<{ id: number }> {
  const avisar = o.onProgreso ?? (() => {});
  const seguro = o.archivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");

  // 1) Archivo → Blob
  avisar({ fase: "subiendo", porcentaje: 0 });
  const blob = await upload(`ordenamiento/subidos/${seguro}`, o.archivo, {
    access: "private",
    handleUploadUrl: "/api/ordenamiento/subir",
    contentType: "application/pdf",
    onUploadProgress: ({ percentage }) => avisar({ fase: "subiendo", porcentaje: percentage }),
  });

  // 2) Contar páginas (si el PDF se puede leer)
  const datos = await o.archivo.arrayBuffer();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let pdf: any = null;
  try {
    pdf = await abrirPdf(datos.slice(0));
  } catch {
    pdf = null;
  }

  // 3) Registrar
  avisar({ fase: "registrando", porcentaje: 100 });
  const res = await fetch("/api/ordenamiento/documentos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      titulo: o.titulo,
      archivo_nombre: o.archivo.name,
      carpeta_id: o.carpetaId ?? null,
      blob_url: blob.url,
      blob_pathname: blob.pathname,
      size_bytes: o.archivo.size,
      paginas: pdf?.numPages ?? null,
      notas: o.notas,
      subido_por: o.subidoPor,
      reemplaza_id: o.reemplazaId ?? null,
      completa_id: o.completaId ?? null,
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "No se pudo registrar el documento.");
  const id = json.documento.id as number;

  // 4) Texto por página → buscador
  const total = pdf?.numPages ?? 0;
  let lote: { n: number; texto: string }[] = [];
  let tamano = 0;
  const enviar = async (final: boolean) => {
    await fetch(`/api/ordenamiento/documentos/${id}/paginas`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paginas: lote, final }),
    });
    lote = [];
    tamano = 0;
  };
  for (let n = 1; n <= total; n++) {
    avisar({ fase: "leyendo", porcentaje: Math.round((n / total) * 100), detalle: `Página ${n} de ${total}` });
    let texto = "";
    try {
      const pagina = await pdf.getPage(n);
      const contenido = await pagina.getTextContent();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      texto = contenido.items.map((it: any) => (it.str ?? "") + (it.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+/g, " ").trim();
    } catch {
      texto = "";
    }
    lote.push({ n, texto });
    tamano += texto.length;
    if (tamano > 600_000) await enviar(false);
  }
  await enviar(true);
  avisar({ fase: "listo", porcentaje: 100 });
  return { id };
}
