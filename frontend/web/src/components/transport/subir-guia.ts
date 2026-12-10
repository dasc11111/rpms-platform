"use client";

/**
 * Sube una guía de despacho: el archivo va directo del navegador a Vercel Blob
 * (sin el límite de 4,5 MB de las funciones) y luego se registra para la fecha.
 * Lanza un Error con un mensaje en español si algo falla.
 */
import { upload } from "@vercel/blob/client";

export async function subirGuia(file: File, transportDate: string, uploadedBy?: string | null) {
  const seguro = file.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");
  let blobUrl: string;
  try {
    const blob = await upload(`transport/dispatch/${transportDate}/${seguro}`, file, {
      access: "private",
      handleUploadUrl: "/api/transport/dispatch-documents/subir",
      contentType: file.type || undefined,
    });
    blobUrl = blob.url;
  } catch (e) {
    throw new Error("No se pudo subir el archivo: " + ((e as Error).message || "error de red"));
  }
  const res = await fetch("/api/transport/dispatch-documents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      transportDate,
      fileName: file.name,
      blobUrl,
      mimeType: file.type || null,
      sizeBytes: file.size,
      uploadedBy: uploadedBy || null,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(data.error || "No se pudo registrar la guía.");
  return data as { id: number; version: number };
}
