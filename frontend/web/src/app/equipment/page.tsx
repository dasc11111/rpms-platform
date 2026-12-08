"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Wrench, Plus, ChevronDown, ChevronUp, AlertTriangle,
  CheckCircle2, X, Edit2, Trash2, Zap, ShieldCheck, FileText, Building2,
} from "lucide-react";
import { ModulePdfPanel } from "@/components/ui/module-pdf-panel";
import { ClinicalServiceSelect } from "@/components/ui/clinical-service-select";
import { PdfDocs, LocalPdfPreview, uploadPdfDocs, isPdfFile } from "@/components/ui/pdf-docs";
import { useAuthorizationReader, ReadResult } from "@/components/equipment/authorization-reader";
import { CLINICAL_SERVICES, matchClinicalService } from "@/lib/clinical-services";
import { authorizationState, AUTH_STATE_CLASS, AUTH_STATE_LABEL, type AuthorizationFields } from "@/lib/authorization-pdf";

// Equipos generadores de radiaciones ionizantes por servicio clínico.
// DS 3/1985 (Reglamento de protección radiológica) y DS 133/1984 — autorización
// sanitaria de operación otorgada por la SEREMI de Salud (2ª y 3ª categoría)
// o por la CCHEN (1ª categoría).

interface Equipment {
  id: number;
  equipment_code: string;
  name: string;
  category: string;
  model: string | null;
  brand: string | null;
  serial_number: string | null;
  acquisition_date: string | null;
  installation_date: string | null;
  location: string | null;
  responsible: string | null;
  maintenance_freq_months: number;
  last_maintenance: string | null;
  next_maintenance: string | null;
  calibration_freq_months: number;
  last_calibration: string | null;
  next_calibration: string | null;
  qa_freq_months: number;
  last_qa: string | null;
  next_qa: string | null;
  warranty_expiry: string | null;
  status: string;
  observations: string | null;
  references_norm: string | null;
  notes: string | null;
  clinical_service: string | null;
  tube_serial: string | null;
  manufacture_year: number | null;
  kvp_max: number | string | null;
  ma_max: number | string | null;
  installation_category: string | null;
  authorization_number: string | null;
  authorization_date: string | null;
  authorization_expiry: string | null;
  authorizing_entity: string | null;
  authorization_holder: string | null;
}

interface EquipmentEvent {
  id: number;
  equipment_id: number;
  event_type: string;
  event_date: string;
  performed_by: string | null;
  entity: string | null;
  description: string | null;
  findings: string | null;
  result: string;
  next_due: string | null;
  cost: number | null;
  notes: string | null;
}

interface Stats {
  total: string; operational: string; maintenance: string;
  out_of_service: string; maintenance_due: string; calibration_due: string; qa_overdue: string;
  auth_expired?: string; auth_expiring?: string; auth_valid?: string; auth_missing?: string;
}

const CAT_CFG: Record<string, { label: string; color: string; bg: string }> = {
  xray_conventional: { label: "Rayos X convencional / digital", color: "text-sky-700",    bg: "bg-sky-100"    },
  xray_mobile:     { label: "Rayos X portátil",        color: "text-sky-700",    bg: "bg-sky-100"    },
  fluoroscopy:     { label: "Fluoroscopía / Arco en C", color: "text-indigo-700", bg: "bg-indigo-100" },
  angiography:     { label: "Angiógrafo / Hemodinamia", color: "text-indigo-700", bg: "bg-indigo-100" },
  ct:              { label: "Tomógrafo computado (TC)", color: "text-violet-700", bg: "bg-violet-100" },
  mammography:     { label: "Mamógrafo",               color: "text-pink-700",   bg: "bg-pink-100"   },
  dental_intraoral:{ label: "Dental intraoral",        color: "text-teal-700",   bg: "bg-teal-100"   },
  dental_panoramic:{ label: "Dental panorámico / CBCT", color: "text-teal-700",  bg: "bg-teal-100"   },
  densitometry:    { label: "Densitómetro óseo",       color: "text-emerald-700", bg: "bg-emerald-100" },
  gamma_camera:    { label: "Gammacámara",             color: "text-blue-700",   bg: "bg-blue-100"   },
  pet_ct:          { label: "PET/CT",                  color: "text-purple-700", bg: "bg-purple-100" },
  dose_calibrator: { label: "Calibrador de dosis",     color: "text-orange-700", bg: "bg-orange-100" },
  survey_meter:    { label: "Monitor/Contador",        color: "text-green-700",  bg: "bg-green-100"  },
  radiation_source:{ label: "Fuente radiactiva",       color: "text-red-700",    bg: "bg-red-100"    },
  it_equipment:    { label: "Equipo informático",      color: "text-foreground/80", bg: "bg-muted"   },
  other:           { label: "Otro",                    color: "text-muted-foreground", bg: "bg-muted" },
};

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  operational:    { label: "Operativo",         color: "text-green-700",  bg: "bg-green-100", icon: <CheckCircle2 size={13} /> },
  maintenance:    { label: "En mantención",     color: "text-amber-700",  bg: "bg-amber-100", icon: <Wrench size={13} />       },
  out_of_service: { label: "Fuera de servicio", color: "text-red-700",    bg: "bg-red-100",   icon: <X size={13} />            },
  retired:        { label: "Dado de baja",      color: "text-muted-foreground", bg: "bg-muted", icon: <Trash2 size={13} />    },
};

const EVENT_CFG: Record<string, { label: string; color: string }> = {
  maintenance:  { label: "Mantención",  color: "text-amber-700"  },
  calibration:  { label: "Calibración", color: "text-blue-700"   },
  qa:           { label: "Control QA",  color: "text-purple-700" },
  repair:       { label: "Reparación",  color: "text-red-700"    },
  inspection:   { label: "Inspección",  color: "text-indigo-700" },
};

const NO_SERVICE = "__none__";

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const diff = new Date(dateStr).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

const fmtDate = (d: string | null) => (d ? new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("es-CL") : "—");

function DueChip({ date, label }: { date: string | null; label: string }) {
  const days = daysUntil(date);
  if (days === null) return null;
  if (days < 0)   return <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">{label} venc. {-days}d</span>;
  if (days <= 30) return <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">{label} en {days}d</span>;
  return null;
}

function AuthChip({ eq }: { eq: Equipment }) {
  const { state, days } = authorizationState(eq.authorization_number, eq.authorization_expiry);
  const extra = state === "por_vencer" && days !== null ? ` · ${days} d` : state === "vencida" && days !== null ? ` · hace ${-days} d` : "";
  return (
    <span className={`text-xs inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${AUTH_STATE_CLASS[state]}`}>
      <ShieldCheck size={12} />{AUTH_STATE_LABEL[state]}{extra}
    </span>
  );
}

const EMPTY_EVENT = { event_type: "maintenance", event_date: "", performed_by: "", entity: "", description: "", result: "approved", next_due: "", cost: "" };

function EquipmentCard({ eq, onEdit, onDelete, onPatched }: { eq: Equipment; onEdit: () => void; onDelete: () => void; onPatched: () => void }) {
  const [open, setOpen]       = useState(false);
  const [events, setEvents]   = useState<EquipmentEvent[]>([]);
  const [showEvent, setShowEvent] = useState(false);
  const [eForm, setEForm]     = useState(EMPTY_EVENT);
  const [eFiles, setEFiles]   = useState<File[]>([]);
  const [eSaving, setESaving] = useState(false);
  const [eErr, setEErr]       = useState<string | null>(null);
  const reader = useAuthorizationReader();

  const cat = CAT_CFG[eq.category] ?? CAT_CFG.other!;
  const st  = STATUS_CFG[eq.status] ?? STATUS_CFG.operational!;

  async function loadEvents() {
    const r = await fetch(`/api/equipment?id=${eq.id}`);
    const d = await r.json();
    setEvents(d.events ?? []);
  }

  async function addEvent() {
    if (!eForm.event_date) { setEErr("Indique la fecha del evento."); return; }
    setESaving(true); setEErr(null);
    try {
      const r = await fetch("/api/equipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _type: "event", equipment_id: eq.id, ...eForm, next_due: eForm.next_due || null, cost: eForm.cost ? parseFloat(eForm.cost) : undefined })
      });
      const row = await r.json();
      if (!r.ok) throw new Error(row.error ?? "Error al guardar");
      if (eFiles.length && row?.id) {
        await uploadPdfDocs({ module: "equipment", ownerType: "equipment_event", ownerId: String(row.id), files: eFiles });
      }
      setShowEvent(false);
      setEForm(EMPTY_EVENT);
      setEFiles([]);
      await loadEvents();
      onPatched();
    } catch (e) {
      setEErr(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setESaving(false);
    }
  }

  async function applyRead(f: AuthorizationFields) {
    const patch: Record<string, unknown> = { id: eq.id };
    for (const k of ["authorization_number", "authorization_date", "authorization_expiry", "authorizing_entity", "installation_category"] as const) {
      if (f[k]) patch[k] = f[k];
    }
    if (f.brand && !eq.brand) patch.brand = f.brand;
    if (f.model && !eq.model) patch.model = f.model;
    if (f.serial_number && !eq.serial_number) patch.serial_number = f.serial_number;
    await fetch("/api/equipment", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    reader.reset();
    onPatched();
  }

  const handleOpen = () => { setOpen(o => !o); if (!open) loadEvents(); };
  const inpXs = "border border-border bg-background text-foreground rounded px-2 py-1 w-full text-xs";

  return (
    <div className="bg-background rounded-lg border border-border shadow-sm">
      <button className="w-full text-left px-5 py-4 flex items-start gap-3" onClick={handleOpen}>
        <div className={`mt-1 p-1.5 rounded-md ${cat.bg} shrink-0`}>
          <Wrench size={14} className={cat.color} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="font-mono text-sm font-semibold text-muted-foreground">{eq.equipment_code}</span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cat.bg} ${cat.color}`}>{cat.label}</span>
            <span className={`text-xs flex items-center gap-1 px-2 py-0.5 rounded-full ${st.bg} ${st.color}`}>{st.icon}{st.label}</span>
            <AuthChip eq={eq} />
          </div>
          <p className="font-medium text-foreground truncate">{eq.name}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {eq.clinical_service ? <span className="font-medium text-primary">{eq.clinical_service}</span> : <span className="italic">Sin servicio asignado</span>}
            {" · "}{[eq.brand, eq.model].filter(Boolean).join(" ")}{eq.serial_number ? ` · S/N: ${eq.serial_number}` : ""}
            {eq.authorization_number ? ` · Aut. N° ${eq.authorization_number}` : ""}
          </p>
          <div className="flex flex-wrap gap-2 mt-1">
            <DueChip date={eq.next_maintenance} label="Mantención" />
            <DueChip date={eq.next_calibration} label="Calibración" />
            <DueChip date={eq.next_qa} label="QA" />
          </div>
        </div>
        {open ? <ChevronUp size={18} className="text-muted-foreground mt-1 shrink-0" />
               : <ChevronDown size={18} className="text-muted-foreground mt-1 shrink-0" />}
      </button>

      {open && (
        <div className="px-5 pb-5 border-t border-border/50 pt-4 space-y-4 text-sm">
          {/* Antecedentes */}
          <div>
            <p className="text-xs font-semibold text-foreground/80 mb-2">Antecedentes del equipo</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              <div><span className="font-medium">Servicio clínico:</span> {eq.clinical_service || "—"}</div>
              <div><span className="font-medium">Ubicación:</span> {eq.location || "—"}</div>
              <div><span className="font-medium">Responsable:</span> {eq.responsible || "—"}</div>
              <div><span className="font-medium">Marca / modelo:</span> {[eq.brand, eq.model].filter(Boolean).join(" ") || "—"}</div>
              <div><span className="font-medium">N° serie equipo:</span> {eq.serial_number || "—"}</div>
              <div><span className="font-medium">N° serie tubo:</span> {eq.tube_serial || "—"}</div>
              <div><span className="font-medium">Año fabricación:</span> {eq.manufacture_year ?? "—"}</div>
              <div><span className="font-medium">kVp máx / mA máx:</span> {eq.kvp_max ?? "—"} / {eq.ma_max ?? "—"}</div>
              <div><span className="font-medium">Adquisición:</span> {fmtDate(eq.acquisition_date)}</div>
              <div><span className="font-medium">Instalación:</span> {fmtDate(eq.installation_date)}</div>
              <div><span className="font-medium">Garantía:</span> {fmtDate(eq.warranty_expiry)}</div>
            </div>
          </div>

          {/* Autorización sanitaria */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-foreground flex items-center gap-1.5"><ShieldCheck size={14} className="text-primary" />Autorización sanitaria de operación</p>
              <AuthChip eq={eq} />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              <div><span className="font-medium">N° autorización:</span> {eq.authorization_number || "—"}</div>
              <div><span className="font-medium">Fecha emisión:</span> {fmtDate(eq.authorization_date)}</div>
              <div><span className="font-medium">Vigente hasta:</span> <span className="font-semibold text-foreground">{fmtDate(eq.authorization_expiry)}</span></div>
              <div><span className="font-medium">Entidad:</span> {eq.authorizing_entity || "—"}</div>
              <div><span className="font-medium">Categoría instalación:</span> {eq.installation_category || "—"}</div>
              <div><span className="font-medium">Titular:</span> {eq.authorization_holder || "—"}</div>
            </div>
            <PdfDocs
              module="equipment"
              ownerType="equipment_authorization"
              ownerId={eq.id}
              title="PDF de la autorización sanitaria"
              single
              inlinePreview
              emptyText="Cargue el PDF de la resolución: se leerán el N° y la vigencia automáticamente."
              onFileSelected={(f) => { reader.read(f); }}
            />
            <ReadResult state={reader.state} onApply={applyRead} applyLabel="Actualizar la ficha con estos datos" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Mantención", last: eq.last_maintenance, next: eq.next_maintenance, freq: eq.maintenance_freq_months },
              { label: "Calibración", last: eq.last_calibration, next: eq.next_calibration, freq: eq.calibration_freq_months },
              { label: "Control QA", last: eq.last_qa, next: eq.next_qa, freq: eq.qa_freq_months },
            ].map(item => {
              const days = daysUntil(item.next);
              const overdue = days !== null && days < 0;
              const warn    = days !== null && days <= 30 && !overdue;
              return (
                <div key={item.label} className={`rounded-lg p-3 text-xs border ${overdue ? "bg-red-50 border-red-200" : warn ? "bg-amber-50 border-amber-200" : "bg-muted/50 border-border"}`}>
                  <p className="font-semibold text-foreground/80 mb-1">{item.label}</p>
                  <p className="text-muted-foreground">Último: {fmtDate(item.last)}</p>
                  <p className={overdue ? "text-red-700 font-medium" : warn ? "text-amber-700 font-medium" : "text-muted-foreground"}>
                    Próximo: {fmtDate(item.next)}
                  </p>
                  <p className="text-muted-foreground">Frec.: {item.freq} m</p>
                </div>
              );
            })}
          </div>

          {/* Historial de eventos */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-foreground/80">Calibraciones, mantenciones y controles ({events.length})</p>
              <button onClick={() => setShowEvent(!showEvent)} className="text-xs text-primary hover:underline flex items-center gap-1">
                <Plus size={12} />Registrar evento
              </button>
            </div>

            {showEvent && (
              <div className="bg-muted border border-border rounded p-3 mb-3 text-xs space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <select className={inpXs} value={eForm.event_type} onChange={e => setEForm(f => ({ ...f, event_type: e.target.value }))}>
                    {Object.entries(EVENT_CFG).map(([v, c]) => <option key={v} value={v}>{c.label}</option>)}
                  </select>
                  <label className="flex items-center gap-1">Fecha <input type="date" className={inpXs} value={eForm.event_date} onChange={e => setEForm(f => ({ ...f, event_date: e.target.value }))} /></label>
                  <input placeholder="Realizado por" className={inpXs} value={eForm.performed_by} onChange={e => setEForm(f => ({ ...f, performed_by: e.target.value }))} />
                  <input placeholder="Empresa / Entidad" className={inpXs} value={eForm.entity} onChange={e => setEForm(f => ({ ...f, entity: e.target.value }))} />
                  <input placeholder="Descripción" className={`${inpXs} col-span-2`} value={eForm.description} onChange={e => setEForm(f => ({ ...f, description: e.target.value }))} />
                  <label className="flex items-center gap-1 whitespace-nowrap">Próxima <input type="date" className={inpXs} value={eForm.next_due} onChange={e => setEForm(f => ({ ...f, next_due: e.target.value }))} /></label>
                  <select className={inpXs} value={eForm.result} onChange={e => setEForm(f => ({ ...f, result: e.target.value }))}>
                    <option value="approved">Aprobado</option>
                    <option value="conditional">Con observaciones</option>
                    <option value="rejected">Rechazado</option>
                  </select>
                  <input type="number" placeholder="Costo ($)" className={inpXs} value={eForm.cost} onChange={e => setEForm(f => ({ ...f, cost: e.target.value }))} />
                </div>
                <div className="rounded border border-dashed border-border bg-background p-2 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <FileText size={13} className="text-primary" />
                    <span className="font-medium">Certificado / informe en PDF</span>
                    <input type="file" accept="application/pdf,.pdf" multiple className="text-xs"
                      onChange={e => setEFiles(Array.from(e.target.files ?? []).filter(isPdfFile))} />
                  </label>
                  {eFiles[0] && <LocalPdfPreview file={eFiles[0]} height="40vh" />}
                </div>
                {eErr && <p className="text-red-600">{eErr}</p>}
                <div className="flex gap-2">
                  <button onClick={addEvent} disabled={eSaving} className="text-xs px-3 py-1 bg-primary text-primary-foreground rounded hover:opacity-90 disabled:opacity-50">{eSaving ? "Guardando…" : "Guardar"}</button>
                  <button onClick={() => { setShowEvent(false); setEFiles([]); }} className="text-xs px-3 py-1 bg-background border border-border rounded hover:bg-muted">Cancelar</button>
                </div>
              </div>
            )}

            {events.length > 0 ? (
              <div className="space-y-2">
                {events.map(ev => {
                  const ec = EVENT_CFG[ev.event_type] ?? EVENT_CFG.maintenance!;
                  return (
                    <div key={ev.id} className="text-xs border border-border/60 rounded p-2 space-y-2">
                      <div className="flex items-start gap-3">
                        <div className="shrink-0">
                          <span className={`font-medium ${ec.color}`}>{ec.label}</span>
                          <p className="text-muted-foreground">{fmtDate(ev.event_date)}</p>
                        </div>
                        <div className="flex-1">
                          {ev.description && <p className="text-muted-foreground">{ev.description}</p>}
                          {ev.performed_by && <p className="text-muted-foreground">{ev.performed_by}{ev.entity ? ` · ${ev.entity}` : ""}</p>}
                          {ev.next_due && <p className="text-muted-foreground">Próx.: {fmtDate(ev.next_due)}</p>}
                        </div>
                        <span className={`shrink-0 text-xs font-medium ${ev.result === "approved" ? "text-green-700" : ev.result === "rejected" ? "text-red-600" : "text-amber-700"}`}>
                          {ev.result === "approved" ? "Aprobado" : ev.result === "rejected" ? "Rechazado" : ev.result === "conditional" ? "Con observaciones" : "—"}
                        </span>
                      </div>
                      <PdfDocs module="equipment" ownerType="equipment_event" ownerId={ev.id} title="Certificados / informes PDF" compact emptyText="Sin PDF adjunto." />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic">Sin eventos registrados</p>
            )}
          </div>

          <PdfDocs module="equipment" ownerType="equipment" ownerId={eq.id} title="Otros documentos del equipo (manuales, actas de aceptación, informes)" />

          {eq.references_norm && (
            <p className="text-xs text-indigo-700 bg-indigo-50 rounded px-3 py-2">{eq.references_norm}</p>
          )}

          <div className="flex gap-2 pt-1 flex-wrap">
            <button onClick={onEdit} className="flex items-center gap-1 text-xs px-3 py-1.5 bg-muted hover:bg-muted/70 rounded text-foreground/80">
              <Edit2 size={12} />Editar antecedentes
            </button>
            <button onClick={onDelete} className="flex items-center gap-1 text-xs px-3 py-1.5 bg-red-50 hover:bg-red-100 rounded text-red-600">
              <Trash2 size={12} />Dar de baja
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const EMPTY: Partial<Equipment> = {
  equipment_code: "", name: "", category: "xray_conventional", model: "", brand: "", serial_number: "",
  location: "", responsible: "", maintenance_freq_months: 6, calibration_freq_months: 12, qa_freq_months: 12,
  status: "operational", references_norm: "", notes: "", clinical_service: "",
};

function EquipmentForm({ initial, onSave, onClose }: {
  initial: Partial<Equipment>; onSave: (d: Partial<Equipment>, authPdf: File | null) => Promise<void>; onClose: () => void;
}) {
  const [form, setForm] = useState<Partial<Equipment>>(initial);
  const [saving, setSaving] = useState(false);
  const [authPdf, setAuthPdf] = useState<File | null>(null);
  const reader = useAuthorizationReader();
  const set = (k: keyof Equipment, v: unknown) => setForm(f => ({ ...f, [k]: v }));

  async function pickPdf(file: File | null) {
    setAuthPdf(file);
    if (!file) { reader.reset(); return; }
    const f = await reader.read(file);
    if (f) {
      setForm(prev => ({
        ...prev,
        authorization_number: f.authorization_number ?? prev.authorization_number,
        authorization_date: f.authorization_date ?? prev.authorization_date,
        authorization_expiry: f.authorization_expiry ?? prev.authorization_expiry,
        authorizing_entity: f.authorizing_entity ?? prev.authorizing_entity,
        installation_category: f.installation_category ?? prev.installation_category,
        brand: prev.brand || f.brand || prev.brand,
        model: prev.model || f.model || prev.model,
        serial_number: prev.serial_number || f.serial_number || prev.serial_number,
      }));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try { await onSave(form, authPdf); } finally { setSaving(false); }
  }

  const lbl = "block text-xs font-medium text-muted-foreground mb-1";
  const inp = "w-full border border-border bg-background text-foreground rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40";
  const d10 = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : "");

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-background rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-background px-6 py-4 border-b flex items-center justify-between">
          <h2 className="font-semibold text-foreground flex items-center gap-2">
            <Wrench size={18} className="text-primary" />
            {initial.id ? "Editar equipo" : "Nuevo equipo radiológico"}
          </h2>
          <button onClick={onClose}><X size={20} className="text-muted-foreground" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <section className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Servicio y equipo</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={lbl}>Servicio clínico *</label>
                <ClinicalServiceSelect required className={inp} value={form.clinical_service ?? ""} onChange={v => set("clinical_service", v)} />
              </div>
              <div>
                <label className={lbl}>Tipo de equipo</label>
                <select className={inp} value={form.category ?? "xray_conventional"} onChange={e => set("category", e.target.value)}>
                  {Object.entries(CAT_CFG).map(([v, c]) => <option key={v} value={v}>{c.label}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className={lbl}>Código interno *</label>
                <input required className={inp} value={form.equipment_code ?? ""} onChange={e => set("equipment_code", e.target.value)} placeholder="RX-IMG-01" />
              </div>
              <div className="col-span-2">
                <label className={lbl}>Nombre del equipo *</label>
                <input required className={inp} value={form.name ?? ""} onChange={e => set("name", e.target.value)} placeholder="Equipo de rayos X sala 1" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><label className={lbl}>Marca</label><input className={inp} value={form.brand ?? ""} onChange={e => set("brand", e.target.value)} /></div>
              <div><label className={lbl}>Modelo</label><input className={inp} value={form.model ?? ""} onChange={e => set("model", e.target.value)} /></div>
              <div><label className={lbl}>N° serie equipo</label><input className={inp} value={form.serial_number ?? ""} onChange={e => set("serial_number", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-4 gap-4">
              <div><label className={lbl}>N° serie tubo</label><input className={inp} value={form.tube_serial ?? ""} onChange={e => set("tube_serial", e.target.value)} /></div>
              <div><label className={lbl}>Año fabricación</label><input type="number" className={inp} value={form.manufacture_year ?? ""} onChange={e => set("manufacture_year", e.target.value)} /></div>
              <div><label className={lbl}>kVp máximo</label><input type="number" step="any" className={inp} value={form.kvp_max ?? ""} onChange={e => set("kvp_max", e.target.value)} /></div>
              <div><label className={lbl}>mA máximo</label><input type="number" step="any" className={inp} value={form.ma_max ?? ""} onChange={e => set("ma_max", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><label className={lbl}>Ubicación (sala / piso)</label><input className={inp} value={form.location ?? ""} onChange={e => set("location", e.target.value)} /></div>
              <div><label className={lbl}>Responsable</label><input className={inp} value={form.responsible ?? ""} onChange={e => set("responsible", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><label className={lbl}>Fecha adquisición</label><input type="date" className={inp} value={d10(form.acquisition_date)} onChange={e => set("acquisition_date", e.target.value)} /></div>
              <div><label className={lbl}>Fecha instalación</label><input type="date" className={inp} value={d10(form.installation_date)} onChange={e => set("installation_date", e.target.value)} /></div>
              <div><label className={lbl}>Vencimiento garantía</label><input type="date" className={inp} value={d10(form.warranty_expiry)} onChange={e => set("warranty_expiry", e.target.value)} /></div>
            </div>
          </section>

          <section className="space-y-4 rounded-lg border border-primary/30 bg-primary/5 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary flex items-center gap-1.5"><ShieldCheck size={14} />Autorización sanitaria de operación</p>
            <div className="space-y-2">
              <label className={lbl}>PDF de la autorización (se lee automáticamente)</label>
              <input type="file" accept="application/pdf,.pdf" className="text-xs" onChange={e => pickPdf(e.target.files?.[0] ?? null)} />
              {initial.id && !authPdf && <p className="text-[11px] text-muted-foreground">El PDF ya cargado se ve en la ficha del equipo. Si elige otro aquí, lo reemplaza.</p>}
              <ReadResult state={reader.state} />
              {authPdf && <LocalPdfPreview file={authPdf} height="45vh" />}
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><label className={lbl}>N° de autorización / resolución</label><input className={inp} value={form.authorization_number ?? ""} onChange={e => set("authorization_number", e.target.value)} /></div>
              <div><label className={lbl}>Fecha de emisión</label><input type="date" className={inp} value={d10(form.authorization_date)} onChange={e => set("authorization_date", e.target.value)} /></div>
              <div><label className={lbl}>Vigente hasta</label><input type="date" className={inp} value={d10(form.authorization_expiry)} onChange={e => set("authorization_expiry", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className={lbl}>Entidad que autoriza</label>
                <input className={inp} list="entidades-aut" value={form.authorizing_entity ?? ""} onChange={e => set("authorizing_entity", e.target.value)} />
                <datalist id="entidades-aut">
                  <option value="SEREMI de Salud Región de La Araucanía" />
                  <option value="CCHEN" />
                </datalist>
              </div>
              <div>
                <label className={lbl}>Categoría de instalación</label>
                <select className={inp} value={form.installation_category ?? ""} onChange={e => set("installation_category", e.target.value)}>
                  <option value="">—</option>
                  <option value="1ª">1ª categoría</option>
                  <option value="2ª">2ª categoría</option>
                  <option value="3ª">3ª categoría</option>
                </select>
              </div>
              <div><label className={lbl}>Titular de la autorización</label><input className={inp} value={form.authorization_holder ?? ""} onChange={e => set("authorization_holder", e.target.value)} /></div>
            </div>
          </section>

          <section className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Programa de mantención y control</p>
            <div className="grid grid-cols-3 gap-4">
              <div><label className={lbl}>Frecuencia mantención (meses)</label><input type="number" className={inp} value={form.maintenance_freq_months ?? 6} onChange={e => set("maintenance_freq_months", parseInt(e.target.value))} /></div>
              <div><label className={lbl}>Frecuencia calibración (meses)</label><input type="number" className={inp} value={form.calibration_freq_months ?? 12} onChange={e => set("calibration_freq_months", parseInt(e.target.value))} /></div>
              <div><label className={lbl}>Frecuencia control de calidad (meses)</label><input type="number" className={inp} value={form.qa_freq_months ?? 12} onChange={e => set("qa_freq_months", parseInt(e.target.value))} /></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><label className={lbl}>Próxima mantención</label><input type="date" className={inp} value={d10(form.next_maintenance)} onChange={e => set("next_maintenance", e.target.value)} /></div>
              <div><label className={lbl}>Próxima calibración</label><input type="date" className={inp} value={d10(form.next_calibration)} onChange={e => set("next_calibration", e.target.value)} /></div>
              <div><label className={lbl}>Próximo control de calidad</label><input type="date" className={inp} value={d10(form.next_qa)} onChange={e => set("next_qa", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={lbl}>Estado</label>
                <select className={inp} value={form.status ?? "operational"} onChange={e => set("status", e.target.value)}>
                  {Object.entries(STATUS_CFG).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
                </select>
              </div>
              <div><label className={lbl}>Referencias normativas</label><input className={inp} value={form.references_norm ?? ""} onChange={e => set("references_norm", e.target.value)} placeholder="DS 3/1985; DS 133/1984…" /></div>
            </div>
            <div>
              <label className={lbl}>Notas</label>
              <textarea className={inp} rows={2} value={form.notes ?? ""} onChange={e => set("notes", e.target.value)} />
            </div>
          </section>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm border rounded hover:bg-muted/50">Cancelar</button>
            <button type="submit" disabled={saving || reader.state.kind === "reading"} className="px-4 py-2 text-sm bg-primary text-primary-foreground rounded hover:opacity-90 disabled:opacity-50">
              {saving ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EquipmentPage() {
  const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
  const [stats, setStats]   = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterSvc, setFilterSvc] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [filterSt, setFilterSt]   = useState("");
  const [showForm, setShowForm]   = useState(false);
  const [editing, setEditing]     = useState<Equipment | null>(null);
  const [error, setError]         = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const params = new URLSearchParams();
    if (filterCat) params.set("category", filterCat);
    if (filterSt)  params.set("status", filterSt);
    try {
      const r = await fetch(`/api/equipment?${params}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setEquipmentList(d.equipment ?? []);
      setStats(d.stats ?? null);
      setError("");
    } catch { setError("Error cargando equipos"); }
    setLoading(false);
  }, [filterCat, filterSt]);

  useEffect(() => { load(); }, [load]);

  async function handleSave(form: Partial<Equipment>, authPdf: File | null) {
    const r = await fetch("/api/equipment", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form)
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { alert(d.error ?? "Error"); return; }
    const id = form.id ?? d?.id;
    if (authPdf && id) {
      try {
        // Reemplaza el PDF anterior de la autorización
        const prev = await fetch(`/api/module-pdfs?${new URLSearchParams({ module: "equipment", ownerType: "equipment_authorization", ownerId: String(id) })}`).then(x => x.json()).catch(() => ({ documents: [] }));
        await uploadPdfDocs({ module: "equipment", ownerType: "equipment_authorization", ownerId: String(id), files: [authPdf] });
        for (const doc of prev.documents ?? []) await fetch(`/api/module-pdfs?id=${doc.id}`, { method: "DELETE" });
      } catch (e) {
        alert(`El equipo se guardó, pero el PDF no se pudo subir: ${e instanceof Error ? e.message : "error"}`);
      }
    }
    setShowForm(false); setEditing(null); load();
  }

  async function handleDelete(id: number) {
    if (!confirm("¿Dar de baja este equipo?")) return;
    await fetch(`/api/equipment?id=${id}`, { method: "DELETE" });
    load();
  }

  // Conteo y agrupación por servicio clínico
  const serviceOf = (eq: Equipment) => matchClinicalService(eq.clinical_service) ?? (eq.clinical_service?.trim() || NO_SERVICE);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const eq of equipmentList) m.set(serviceOf(eq), (m.get(serviceOf(eq)) ?? 0) + 1);
    return m;
  }, [equipmentList]);
  const otherServices = [...counts.keys()].filter(s => s !== NO_SERVICE && !(CLINICAL_SERVICES as readonly string[]).includes(s));
  const visible = filterSvc ? equipmentList.filter(eq => serviceOf(eq) === filterSvc) : equipmentList;
  const groups = useMemo(() => {
    const order = [...CLINICAL_SERVICES, ...otherServices, NO_SERVICE];
    return order
      .map(s => ({ service: s, items: visible.filter(eq => serviceOf(eq) === s) }))
      .filter(g => g.items.length > 0);
  }, [visible, otherServices.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const num = (v?: string) => parseInt(v ?? "0") || 0;
  const maintDue = num(stats?.maintenance_due);
  const calDue   = num(stats?.calibration_due);
  const qaOver   = num(stats?.qa_overdue);
  const authExp  = num(stats?.auth_expired);
  const authSoon = num(stats?.auth_expiring);
  const authMiss = num(stats?.auth_missing);

  const chip = (active: boolean) =>
    `text-xs px-3 py-1.5 rounded-full border transition-colors ${active ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border text-foreground hover:bg-muted"}`;

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Zap size={28} className="text-primary" />
          <div>
            <h1 className="text-2xl font-bold text-foreground">Equipos radiológicos por servicio clínico</h1>
            <p className="text-sm text-muted-foreground">Equipos generadores de radiaciones ionizantes · autorización sanitaria de operación (DS 3/1985 · DS 133/1984)</p>
          </div>
        </div>
        <button
          onClick={() => { setEditing(null); setShowForm(true); }}
          className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg hover:opacity-90 text-sm font-medium"
        >
          <Plus size={16} />Agregar equipo
        </button>
      </div>

      {/* Alertas */}
      {(authExp > 0 || authSoon > 0 || authMiss > 0 || qaOver > 0 || maintDue > 0 || calDue > 0) && (
        <div className="mb-4 space-y-2">
          {authExp > 0 && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              <ShieldCheck size={18} className="text-red-600 mt-0.5 shrink-0" />
              <p className="text-sm text-red-800">{authExp} equipo{authExp > 1 ? "s" : ""} con autorización sanitaria de operación <b>vencida</b>. No debe operar sin autorización vigente.</p>
            </div>
          )}
          {authSoon > 0 && (
            <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
              <ShieldCheck size={18} className="text-amber-600 mt-0.5 shrink-0" />
              <p className="text-sm text-amber-800">{authSoon} autorización{authSoon > 1 ? "es" : ""} de operación vence{authSoon > 1 ? "n" : ""} en los próximos 90 días: inicie la renovación.</p>
            </div>
          )}
          {authMiss > 0 && (
            <div className="flex items-start gap-3 bg-muted border border-border rounded-lg px-4 py-3">
              <FileText size={18} className="text-muted-foreground mt-0.5 shrink-0" />
              <p className="text-sm text-foreground/80">{authMiss} equipo{authMiss > 1 ? "s" : ""} sin N° de autorización registrado.</p>
            </div>
          )}
          {qaOver > 0 && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              <AlertTriangle size={18} className="text-red-600 mt-0.5 shrink-0" />
              <p className="text-sm text-red-800">{qaOver} equipo{qaOver > 1 ? "s" : ""} con control de calidad vencido.</p>
            </div>
          )}
          {maintDue > 0 && (
            <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
              <Wrench size={18} className="text-amber-500 mt-0.5 shrink-0" />
              <p className="text-sm text-amber-800">{maintDue} equipo{maintDue > 1 ? "s" : ""} con mantención próxima (30 días).</p>
            </div>
          )}
          {calDue > 0 && (
            <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 rounded-lg px-4 py-3">
              <Zap size={18} className="text-blue-500 mt-0.5 shrink-0" />
              <p className="text-sm text-blue-800">{calDue} equipo{calDue > 1 ? "s" : ""} con calibración próxima (30 días).</p>
            </div>
          )}
        </div>
      )}

      {/* KPIs */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          {[
            { label: "Equipos activos",          value: stats.total,             color: "text-foreground" },
            { label: "Operativos",               value: stats.operational,       color: "text-green-700" },
            { label: "Autorización vigente",     value: stats.auth_valid ?? "0", color: "text-green-700" },
            { label: "Autorización por vencer",  value: stats.auth_expiring ?? "0", color: "text-amber-600" },
            { label: "Autorización vencida",     value: stats.auth_expired ?? "0",  color: "text-red-700" },
          ].map(k => (
            <div key={k.label} className="bg-background border border-border rounded-lg p-4 text-center shadow-sm">
              <p className={`text-2xl font-bold ${k.color}`}>{k.value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{k.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Servicios clínicos */}
      <div className="mb-4">
        <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5"><Building2 size={13} />Servicios clínicos</p>
        <div className="flex flex-wrap gap-2">
          <button className={chip(filterSvc === "")} onClick={() => setFilterSvc("")}>Todos ({equipmentList.length})</button>
          {[...CLINICAL_SERVICES, ...otherServices].map(s => (
            <button key={s} className={chip(filterSvc === s)} onClick={() => setFilterSvc(s)}>
              {s} ({counts.get(s) ?? 0})
            </button>
          ))}
          {(counts.get(NO_SERVICE) ?? 0) > 0 && (
            <button className={chip(filterSvc === NO_SERVICE)} onClick={() => setFilterSvc(NO_SERVICE)}>Sin servicio ({counts.get(NO_SERVICE)})</button>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3 mb-5">
        <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
          className="border border-border rounded-lg px-3 py-2 text-sm bg-background text-foreground">
          <option value="">Todos los tipos</option>
          {Object.entries(CAT_CFG).map(([v, c]) => <option key={v} value={v}>{c.label}</option>)}
        </select>
        <select value={filterSt} onChange={e => setFilterSt(e.target.value)}
          className="border border-border rounded-lg px-3 py-2 text-sm bg-background text-foreground">
          <option value="">Todos los estados</option>
          {Object.entries(STATUS_CFG).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
        </select>
        {(filterCat || filterSt || filterSvc) && (
          <button onClick={() => { setFilterCat(""); setFilterSt(""); setFilterSvc(""); }}
            className="text-xs text-muted-foreground hover:text-foreground/80 px-2">Limpiar filtros</button>
        )}
      </div>

      {error && <p className="text-red-600 mb-4 text-sm">{error}</p>}

      {loading ? (
        <div className="text-center py-16 text-muted-foreground">Cargando equipos…</div>
      ) : visible.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Wrench size={40} className="mx-auto mb-3 opacity-30" />
          <p>{filterSvc ? "Este servicio aún no tiene equipos registrados." : "No hay equipos registrados"}</p>
          <button onClick={() => { setEditing(null); setShowForm(true); }} className="mt-3 text-sm text-primary hover:underline">Agregar equipo</button>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(g => (
            <section key={g.service}>
              <h2 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                <Building2 size={15} className="text-primary" />
                {g.service === NO_SERVICE ? "Sin servicio asignado" : g.service}
                <span className="text-xs font-normal text-muted-foreground">({g.items.length})</span>
              </h2>
              <div className="space-y-3">
                {g.items.map(eq => (
                  <EquipmentCard
                    key={eq.id}
                    eq={eq}
                    onEdit={() => { setEditing(eq); setShowForm(true); }}
                    onDelete={() => handleDelete(eq.id)}
                    onPatched={() => load(true)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Panel de documentos del módulo */}
      <div className="mt-8">
        <ModulePdfPanel module="equipment" ownerType="module" title="Documentos generales del módulo" />
      </div>

      {showForm && (
        <EquipmentForm
          initial={editing ?? { ...EMPTY, clinical_service: filterSvc && filterSvc !== NO_SERVICE ? filterSvc : "" }}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditing(null); }}
        />
      )}
    </div>
  );
}
