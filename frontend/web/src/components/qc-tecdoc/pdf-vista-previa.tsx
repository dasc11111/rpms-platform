"use client";

/**
 * Documentos PDF con vista previa SIEMPRE: antes de subir (el archivo elegido
 * se muestra y se confirma) y después (lista + visor embebido).
 * Usa module_pdfs (Vercel Blob privado) igual que el resto de la app.
 */
import * as React from "react";
import { clsx } from "clsx";
import { Check, Download, Eye, FileText, Loader2, Trash2, Upload, X } from "lucide-react";
import { LocalPdfPreview, PdfFrame, PdfPreviewModal, isPdfFile, pdfDocUrl, uploadPdfDocs, type PdfDoc } from "@/components/ui/pdf-docs";

export function PdfConVistaPrevia({ module, ownerType, ownerId, titulo, vacio, unico, alto = "60vh", descripcion, onCambio }: {
  module: string; ownerType: string; ownerId: string; titulo: string; vacio: string; unico?: boolean; alto?: string;
  descripcion?: string; onCambio?: (docs: PdfDoc[]) => void;
}) {
  const [docs, setDocs] = React.useState<PdfDoc[] | null>(null);
  const [sel, setSel] = React.useState<number | null>(null);
  const [pendiente, setPendiente] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [modal, setModal] = React.useState<PdfDoc | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const cb = React.useRef(onCambio); cb.current = onCambio;

  const cargar = React.useCallback(async () => {
    try {
      const q = new URLSearchParams({ module, ownerType, ownerId });
      const j = await (await fetch(`/api/module-pdfs?${q}`, { cache: "no-store" })).json();
      const l = (j.documents ?? []) as PdfDoc[];
      setDocs(l);
      cb.current?.(l);
      setSel((s) => (s && l.some((d) => d.id === s) ? s : l[0]?.id ?? null));
    } catch { setErr("No se pudieron cargar los documentos."); setDocs([]); }
  }, [module, ownerType, ownerId]);
  React.useEffect(() => { cargar(); }, [cargar]);

  async function confirmar() {
    if (!pendiente) return;
    setBusy(true); setErr(null);
    try {
      const nuevos = await uploadPdfDocs({ module, ownerType, ownerId, files: [pendiente], description: descripcion });
      if (unico) for (const d of docs ?? []) await fetch(`/api/module-pdfs?id=${d.id}`, { method: "DELETE" });
      setPendiente(null);
      await cargar();
      if (nuevos[0]) setSel(nuevos[0].id);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function borrar(d: PdfDoc) {
    if (!window.confirm(`¿Eliminar «${d.original_name}»?`)) return;
    await fetch(`/api/module-pdfs?id=${d.id}`, { method: "DELETE" });
    cargar();
  }

  const actual = docs?.find((d) => d.id === sel) ?? null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold"><FileText className="h-4 w-4 text-primary" />{titulo}{docs?.length ? <span className="font-normal text-muted-foreground">({docs.length})</span> : null}</p>
        {!pendiente ? (
          <button type="button" onClick={() => input.current?.click()} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
            <Upload className="h-3.5 w-3.5" />{unico && docs?.length ? "Reemplazar PDF" : "Subir PDF"}
          </button>
        ) : null}
        <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; if (!isPdfFile(f)) { setErr("Solo se aceptan archivos PDF."); return; } setErr(null); setPendiente(f); }} />
      </div>
      {err ? <p className="text-xs text-danger">{err}</p> : null}

      {pendiente ? (
        <div className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">Vista previa antes de subir:</span><span className="min-w-0 flex-1 truncate">{pendiente.name}</span>
            <button onClick={() => setPendiente(null)} disabled={busy} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs hover:bg-muted"><X className="h-3.5 w-3.5" />Cancelar</button>
            <button onClick={confirmar} disabled={busy} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-60">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Confirmar y subir
            </button>
          </div>
          <LocalPdfPreview file={pendiente} height={alto} />
        </div>
      ) : null}

      {docs == null ? <p className="text-xs text-muted-foreground">Cargando…</p> : !docs.length && !pendiente ? (
        <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">{vacio}</p>
      ) : null}

      {docs?.length && !pendiente ? (
        <>
          <ul className="divide-y divide-border rounded-md border border-border bg-surface">
            {docs.map((d) => (
              <li key={d.id} className={clsx("flex items-center gap-2 px-2.5 py-1.5 text-xs", d.id === sel && "bg-primary/5")}>
                <button onClick={() => setSel(d.id)} className="min-w-0 flex-1 truncate text-left hover:underline" title="Mostrar abajo">{d.original_name}</button>
                <span className="text-muted-foreground">{d.uploaded_at ? new Date(d.uploaded_at).toLocaleDateString("es-CL") : ""}</span>
                <button onClick={() => setModal(d)} className="rounded p-1 hover:bg-muted" title="Pantalla completa"><Eye className="h-3.5 w-3.5" /></button>
                <a href={pdfDocUrl(d.id, true)} className="rounded p-1 hover:bg-muted" title="Descargar"><Download className="h-3.5 w-3.5" /></a>
                <button onClick={() => borrar(d)} className="rounded p-1 text-danger hover:bg-danger-subtle" title="Eliminar"><Trash2 className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
          {actual ? <PdfFrame src={pdfDocUrl(actual.id)} title={actual.original_name} height={alto} /> : null}
        </>
      ) : null}
      {modal ? <PdfPreviewModal doc={modal} onClose={() => setModal(null)} /> : null}
    </div>
  );
}
