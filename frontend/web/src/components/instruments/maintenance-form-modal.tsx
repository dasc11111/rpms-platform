"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X, Loader2, Upload } from "lucide-react";
import { LocalPdfPreview, MAX_UPLOAD_BYTES, isPdfFile } from "@/components/ui/pdf-docs";

const empty = { maintenanceDate: "", maintenanceType: "preventivo", company: "", responsible: "", cost: "", nextMaintenanceDate: "", notes: "" };

/** Registro de mantención de un instrumento con su informe técnico en PDF. */
export function MaintenanceFormModal({ instrumentId }: { instrumentId: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof typeof empty, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const inp = "w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-accent";

  async function submit() {
    if (!form.maintenanceDate) return setMsg("La fecha es obligatoria.");
    if (files.reduce((a, f) => a + f.size, 0) > MAX_UPLOAD_BYTES) return setMsg("Los archivos superan 4,4 MB.");
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      files.forEach((f) => fd.append("files", f));
      const r = await fetch(`/api/instruments/${instrumentId}/maintenances`, { method: "POST", body: fd });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Error");
      setOpen(false);
      setForm(empty);
      setFiles([]);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 rounded-md border border-accent bg-accent px-3 py-1.5 text-xs font-medium text-white">
        <Plus className="h-3.5 w-3.5" /> Registrar mantención
      </button>
    );

  const pdf = files.find(isPdfFile);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-border bg-surface p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Registrar mantención</h2>
          <button onClick={() => setOpen(false)}><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[11px]"><span className="mb-1 block text-muted-foreground">Fecha *</span><input type="date" className={inp} value={form.maintenanceDate} onChange={(e) => set("maintenanceDate", e.target.value)} /></label>
          <label className="text-[11px]"><span className="mb-1 block text-muted-foreground">Tipo</span>
            <select className={inp} value={form.maintenanceType} onChange={(e) => set("maintenanceType", e.target.value)}>
              <option value="preventivo">Preventivo</option>
              <option value="correctivo">Correctivo</option>
            </select>
          </label>
          <label className="text-[11px]"><span className="mb-1 block text-muted-foreground">Empresa</span><input className={inp} value={form.company} onChange={(e) => set("company", e.target.value)} /></label>
          <label className="text-[11px]"><span className="mb-1 block text-muted-foreground">Responsable</span><input className={inp} value={form.responsible} onChange={(e) => set("responsible", e.target.value)} /></label>
          <label className="text-[11px]"><span className="mb-1 block text-muted-foreground">Costo ($)</span><input type="number" className={inp} value={form.cost} onChange={(e) => set("cost", e.target.value)} /></label>
          <label className="text-[11px]"><span className="mb-1 block text-muted-foreground">Próxima mantención</span><input type="date" className={inp} value={form.nextMaintenanceDate} onChange={(e) => set("nextMaintenanceDate", e.target.value)} /></label>
          <label className="col-span-2 text-[11px]"><span className="mb-1 block text-muted-foreground">Observaciones</span><textarea rows={2} className={inp} value={form.notes} onChange={(e) => set("notes", e.target.value)} /></label>
          <label className="col-span-2 flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium hover:border-accent">
            <Upload className="h-3.5 w-3.5" />
            {files.length ? `${files.length} archivo(s) seleccionado(s)` : "Adjuntar informe técnico PDF"}
            <input type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
          </label>
        </div>
        {pdf && (
          <div className="mt-3">
            <p className="mb-1 text-[11px] text-muted-foreground">Vista previa: {pdf.name}</p>
            <LocalPdfPreview file={pdf} height="40vh" />
          </div>
        )}
        {msg && <p className="mt-3 text-xs text-danger">{msg}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:border-accent">Cancelar</button>
          <button type="button" onClick={submit} disabled={busy} className="flex items-center gap-1.5 rounded-md border border-accent bg-accent px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Guardar mantención
          </button>
        </div>
      </div>
    </div>
  );
}
