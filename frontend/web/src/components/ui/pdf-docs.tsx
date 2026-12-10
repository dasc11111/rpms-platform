"use client";

/**
 * Documentos PDF asociados a un registro (autorización de un equipo,
 * calibración, mantención…), con vista previa embebida y descarga.
 *
 * Usa la tabla genérica module_pdfs (/api/module-pdfs): los archivos quedan
 * en Vercel Blob como privados y se sirven a través de
 * /api/module-pdfs/[id]/download (inline para vista previa, ?dl=1 descarga).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Eye, EyeOff, FileText, Loader2, Trash2, Upload, X } from "lucide-react";

export interface PdfDoc {
  id: number;
  original_name: string;
  size_bytes: number | string | null;
  mime_type: string | null;
  description: string | null;
  uploaded_at: string;
}

/** Límite de cuerpo de las funciones de Vercel (4,5 MB) con margen, para subidas multipart. */
export const MAX_UPLOAD_BYTES = 4.4 * 1024 * 1024;

/** Máximo por archivo en uploadPdfDocs: va directo del navegador a Vercel Blob. */
export const MAX_DIRECT_UPLOAD_BYTES = 50 * 1024 * 1024;

export const pdfDocUrl = (id: number, download = false) => `/api/module-pdfs/${id}/download${download ? "?dl=1" : ""}`;

function fmtSize(b: number | string | null) {
  const n = Number(b ?? 0);
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function isPdfFile(f: File) {
  return f.type === "application/pdf" || /\.pdf$/i.test(f.name);
}

/**
 * Sube archivos a module_pdfs y devuelve los registros creados. Cada archivo va
 * directo a Vercel Blob (/api/module-pdfs/subir entrega el permiso) y luego se
 * registra con un POST JSON.
 */
export async function uploadPdfDocs(opts: {
  module: string;
  ownerType: string;
  ownerId: string;
  files: File[];
  description?: string;
  uploadedBy?: string;
}): Promise<PdfDoc[]> {
  const grande = opts.files.find((f) => f.size > MAX_DIRECT_UPLOAD_BYTES);
  if (grande) throw new Error(`«${grande.name}» supera 50 MB.`);
  const { upload } = await import("@vercel/blob/client");
  const subidos: { name: string; url: string; pathname: string; size: number; type: string }[] = [];
  for (const f of opts.files) {
    const seguro = f.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");
    try {
      const blob = await upload(`module-pdfs/${opts.module}/${opts.ownerType}/${opts.ownerId}/${seguro}`, f, {
        access: "private",
        handleUploadUrl: "/api/module-pdfs/subir",
        contentType: f.type || "application/pdf",
      });
      subidos.push({ name: f.name, url: blob.url, pathname: blob.pathname, size: f.size, type: f.type || "application/pdf" });
    } catch (e) {
      throw new Error(`No se pudo subir «${f.name}»: ${(e as Error).message || "error de red"}`);
    }
  }
  const res = await fetch("/api/module-pdfs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      module: opts.module,
      ownerType: opts.ownerType,
      ownerId: opts.ownerId,
      description: opts.description,
      uploadedBy: opts.uploadedBy,
      files: subidos,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new Error(json.error ?? "No se pudo registrar el archivo");
  return json.documents as PdfDoc[];
}

/** Vista previa en un iframe. `src` puede ser una URL del servidor o un blob: local. */
export function PdfFrame({ src, title, height = "60vh" }: { src: string; title: string; height?: string }) {
  return <iframe src={src} title={title} className="w-full rounded-md border border-border bg-white" style={{ height }} />;
}

/** Vista previa de un PDF servido por la app, con botón de descarga. */
export function PdfUrlPreviewModal({
  title,
  src,
  downloadHref,
  onClose,
}: {
  title: string;
  src: string;
  downloadHref: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div role="dialog" aria-label={title} className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-background shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <FileText size={16} className="shrink-0 text-primary" />
            <span className="truncate text-sm font-medium" title={title}>{title}</span>
          </div>
          <div className="flex items-center gap-1">
            <a href={downloadHref} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted">
              <Download size={13} /> Descargar
            </a>
            <button onClick={onClose} className="rounded p-1.5 hover:bg-muted" title="Cerrar"><X size={16} /></button>
          </div>
        </div>
        <div className="flex-1 bg-muted p-2">
          <iframe src={src} title={title} className="h-full w-full rounded bg-white" />
        </div>
      </div>
    </div>
  );
}

export function PdfPreviewModal({ doc, onClose }: { doc: PdfDoc; onClose: () => void }) {
  return <PdfUrlPreviewModal title={doc.original_name} src={pdfDocUrl(doc.id)} downloadHref={pdfDocUrl(doc.id, true)} onClose={onClose} />;
}

/** Vista previa local de un PDF elegido pero aún no subido. */
export function LocalPdfPreview({ file, height = "45vh" }: { file: File; height?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  if (!url) return null;
  return <PdfFrame src={url} title={file.name} height={height} />;
}

interface PdfDocsProps {
  module: string;
  ownerType: string;
  ownerId: string | number | null | undefined;
  title?: string;
  /** Muestra el primer PDF embebido bajo la lista. */
  inlinePreview?: boolean;
  /** Solo un documento vigente (p. ej. la autorización): subir reemplaza. */
  single?: boolean;
  emptyText?: string;
  onChange?: (docs: PdfDoc[]) => void;
  /** Se llama con el archivo elegido antes de subirlo (p. ej. para leerlo). */
  onFileSelected?: (file: File) => void;
  /** Incrementar para forzar recarga desde fuera. */
  reloadKey?: number;
  compact?: boolean;
}

export function PdfDocs({
  module,
  ownerType,
  ownerId,
  title = "Documentos PDF",
  inlinePreview = false,
  single = false,
  emptyText = "Sin documentos cargados.",
  onChange,
  onFileSelected,
  reloadKey = 0,
  compact = false,
}: PdfDocsProps) {
  const id = ownerId == null || ownerId === "" ? null : String(ownerId);
  const [docs, setDocs] = useState<PdfDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<PdfDoc | null>(null);
  const [showInline, setShowInline] = useState(inlinePreview);
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const load = useCallback(async () => {
    if (!id) {
      setDocs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const q = new URLSearchParams({ module, ownerType, ownerId: id });
      const res = await fetch(`/api/module-pdfs?${q}`);
      const json = await res.json();
      const list = (json.documents ?? []) as PdfDoc[];
      setDocs(list);
      onChangeRef.current?.(list);
    } catch {
      setErr("No se pudieron cargar los documentos");
    } finally {
      setLoading(false);
    }
  }, [module, ownerType, id]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  async function handleFiles(list: FileList | null) {
    if (!list || !id) return;
    const files = Array.from(list).filter(isPdfFile);
    if (!files.length) {
      setErr("Solo se aceptan archivos PDF.");
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      if (files[0]) onFileSelected?.(files[0]);
      const toUpload = single ? files.slice(0, 1) : files;
      await uploadPdfDocs({ module, ownerType, ownerId: id, files: toUpload });
      if (single) {
        for (const d of docs) await fetch(`/api/module-pdfs?id=${d.id}`, { method: "DELETE" });
      }
      await load();
      setShowInline(inlinePreview);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error al subir");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(d: PdfDoc) {
    if (!confirm(`¿Eliminar «${d.original_name}»?`)) return;
    setBusy(true);
    try {
      await fetch(`/api/module-pdfs?id=${d.id}`, { method: "DELETE" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  const first = docs[0];

  return (
    <div className={compact ? "" : "rounded-lg border border-border bg-background p-3"}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80">
          <FileText size={13} className="text-primary" /> {title}
          {docs.length > 0 && <span className="font-normal text-muted-foreground">({docs.length})</span>}
        </p>
        <div className="flex items-center gap-1.5">
          {first && inlinePreview && (
            <button type="button" onClick={() => setShowInline((v) => !v)} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted">
              {showInline ? <EyeOff size={12} /> : <Eye size={12} />} {showInline ? "Ocultar vista previa" : "Ver vista previa"}
            </button>
          )}
          {id && (
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {busy ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
              {single && first ? "Reemplazar PDF" : "Cargar PDF"}
            </button>
          )}
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" multiple={!single} className="hidden" onChange={(e) => handleFiles(e.target.files)} />
        </div>
      </div>

      {!id && <p className="text-xs text-muted-foreground">Guarde el registro para poder adjuntar documentos.</p>}
      {id && loading && <p className="text-xs text-muted-foreground">Cargando…</p>}
      {id && !loading && docs.length === 0 && <p className="text-xs italic text-muted-foreground">{emptyText}</p>}
      {err && <p className="mb-1 text-xs text-red-600">{err}</p>}

      {docs.length > 0 && (
        <ul className="divide-y divide-border rounded-md border border-border">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
              <FileText size={13} className="shrink-0 text-red-600" />
              <button type="button" onClick={() => setPreview(d)} className="min-w-0 flex-1 truncate text-left hover:underline" title="Vista previa">
                {d.original_name}
              </button>
              <span className="shrink-0 text-muted-foreground">{fmtSize(d.size_bytes)}</span>
              <span className="hidden shrink-0 text-muted-foreground sm:inline">{d.uploaded_at ? new Date(d.uploaded_at).toLocaleDateString("es-CL") : ""}</span>
              <button type="button" onClick={() => setPreview(d)} className="rounded p-1 hover:bg-muted" title="Vista previa"><Eye size={13} /></button>
              <a href={pdfDocUrl(d.id, true)} className="rounded p-1 hover:bg-muted" title="Descargar"><Download size={13} /></a>
              <button type="button" onClick={() => remove(d)} disabled={busy} className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-50" title="Eliminar"><Trash2 size={13} /></button>
            </li>
          ))}
        </ul>
      )}

      {first && inlinePreview && showInline && (
        <div className="mt-2">
          <PdfFrame src={pdfDocUrl(first.id)} title={first.original_name} height="55vh" />
        </div>
      )}

      {preview && <PdfPreviewModal doc={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
