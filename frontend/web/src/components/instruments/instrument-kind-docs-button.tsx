"use client";

/**
 * Botón para ver y cargar los PDF (certificados de calibración o informes de
 * mantención) de un instrumento desde las vistas de resumen.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, X } from "lucide-react";
import { InstrumentRecordDocs } from "@/components/instruments/instrument-record-docs";

type Kind = "calibration" | "maintenance";

interface Rec {
  id: number;
  date: string;
  extra: string;
}

const fmt = (v: unknown) => (v ? String(v).slice(0, 10).split("-").reverse().join("-") : "—");

export function InstrumentKindDocsButton({ instrumentId, kind, name }: { instrumentId: number; kind: Kind; name?: string }) {
  const [open, setOpen] = useState(false);
  const [recs, setRecs] = useState<Rec[] | null>(null);

  useEffect(() => {
    if (!open) return;
    const path = kind === "calibration" ? "calibrations" : "maintenances";
    fetch(`/api/instruments/${instrumentId}/${path}`)
      .then((r) => r.json())
      .then((j) => {
        const list = (kind === "calibration" ? j.calibrations : j.maintenances) ?? [];
        setRecs(
          list.map((r: Record<string, unknown>) =>
            kind === "calibration"
              ? { id: Number(r.id), date: fmt(r.calibration_date), extra: [r.certificate_number && `Cert. ${r.certificate_number}`, r.expiry_date && `vence ${fmt(r.expiry_date)}`].filter(Boolean).join(" · ") }
              : { id: Number(r.id), date: fmt(r.maintenance_date), extra: [r.maintenance_type, r.company].filter(Boolean).join(" · ") },
          ),
        );
      })
      .catch(() => setRecs([]));
  }, [open, instrumentId, kind]);

  const title = kind === "calibration" ? "Certificados de calibración" : "Informes de mantención";

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:border-primary hover:text-primary"
        title={`${title}: ver o cargar PDF`}
      >
        <FileText size={12} className="text-red-600" /> PDF
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-background p-5 text-left" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">{title}</h3>
                {name && <p className="text-xs text-muted-foreground">{name}</p>}
              </div>
              <button onClick={() => setOpen(false)} className="rounded p-1 hover:bg-muted"><X size={16} /></button>
            </div>
            {recs === null && <p className="text-xs text-muted-foreground">Cargando…</p>}
            {recs && recs.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No hay {kind === "calibration" ? "calibraciones" : "mantenciones"} registradas. Regístrela en la{" "}
                <Link href={`/instruments/${instrumentId}`} className="text-primary underline">ficha del instrumento</Link> adjuntando el PDF.
              </p>
            )}
            {recs && recs.length > 0 && (
              <ul className="divide-y divide-border rounded-md border border-border">
                {recs.map((r) => (
                  <li key={r.id} className="flex flex-col gap-1.5 px-3 py-2 text-xs sm:flex-row sm:items-center">
                    <div className="w-44 shrink-0">
                      <p className="font-medium">{r.date}</p>
                      {r.extra && <p className="text-muted-foreground">{r.extra}</p>}
                    </div>
                    <InstrumentRecordDocs ownerType={kind} ownerId={r.id} category={kind === "calibration" ? "certificado" : "informe_tecnico"} />
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[11px] text-muted-foreground">
              Para registrar una nueva {kind === "calibration" ? "calibración" : "mantención"} con su PDF, use la{" "}
              <Link href={`/instruments/${instrumentId}`} className="text-primary underline">ficha del instrumento</Link>.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
