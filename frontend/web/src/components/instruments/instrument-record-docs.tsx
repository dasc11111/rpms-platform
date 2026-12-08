"use client";

/**
 * PDF de una calibración o mantención de instrumento (tabla instrument_documents):
 * lista, vista previa embebida, descarga y carga de nuevos PDF.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Eye, FileText, Loader2, Upload, X } from "lucide-react";
import { MAX_UPLOAD_BYTES, isPdfFile } from "@/components/ui/pdf-docs";

type Owner = "calibration" | "maintenance" | "instrument" | "failure";

interface Doc {
  id: number;
  original_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  uploaded_at?: string;
}

const url = (id: number, dl = false) => `/api/instruments/documents/${id}/download${dl ? "?dl=1" : ""}`;

export function InstrumentDocPreviewModal({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const isImg = doc.mime_type?.startsWith("image/");
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-background shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <span className="truncate text-sm font-medium" title={doc.original_name}>{doc.original_name}</span>
          <div className="flex items-center gap-1">
            <a href={url(doc.id, true)} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted"><Download size={13} /> Descargar</a>
            <button onClick={onClose} className="rounded p-1.5 hover:bg-muted" title="Cerrar"><X size={16} /></button>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center bg-muted p-2">
          {isImg ? (
            <img src={url(doc.id)} alt={doc.original_name} className="max-h-full max-w-full object-contain" />
          ) : (
            <iframe src={url(doc.id)} title={doc.original_name} className="h-full w-full rounded bg-white" />
          )}
        </div>
      </div>
    </div>
  );
}

export function InstrumentRecordDocs({ ownerType, ownerId, category = "certificado" }: { ownerType: Owner; ownerId: number; category?: string }) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<Doc | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/instruments/documents?ownerType=${ownerType}&ownerId=${ownerId}`);
    const j = await r.json().catch(() => ({}));
    setDocs(j.documents ?? []);
  }, [ownerType, ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  async function upload(list: FileList | null) {
    const files = Array.from(list ?? []).filter(isPdfFile);
    if (!files.length) return setErr("Solo PDF");
    if (files.reduce((a, f) => a + f.size, 0) > MAX_UPLOAD_BYTES) return setErr("Máx. 4,4 MB");
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("ownerType", ownerType);
      fd.append("ownerId", String(ownerId));
      fd.append("category", category);
      files.forEach((f) => fd.append("files", f));
      const r = await fetch("/api/instruments/documents", { method: "POST", body: fd });
      if (!r.ok) throw new Error();
      await load();
    } catch {
      setErr("Error al subir");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      {docs.map((d) => (
        <span key={d.id} className="inline-flex items-center gap-0.5 rounded border border-border bg-background px-1.5 py-0.5">
          <button type="button" onClick={() => setPreview(d)} className="inline-flex max-w-[140px] items-center gap-1 truncate text-[11px] hover:underline" title={`Vista previa: ${d.original_name}`}>
            <FileText size={11} className="shrink-0 text-red-600" />
            <span className="truncate">{d.original_name}</span>
          </button>
          <button type="button" onClick={() => setPreview(d)} className="p-0.5 hover:text-primary" title="Vista previa"><Eye size={11} /></button>
          <a href={url(d.id, true)} className="p-0.5 hover:text-primary" title="Descargar"><Download size={11} /></a>
        </span>
      ))}
      <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="inline-flex items-center gap-1 rounded border border-dashed border-border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-50" title="Cargar PDF">
        {busy ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />} PDF
      </button>
      <input ref={ref} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      {err && <span className="text-[11px] text-red-600">{err}</span>}
      {preview && <InstrumentDocPreviewModal doc={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
