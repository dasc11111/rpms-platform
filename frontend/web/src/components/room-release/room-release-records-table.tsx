"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Plus, Tag, RefreshCw, FileText, MoreVertical, Pencil, Trash2, Users } from "lucide-react";
import type { RoomReleaseRecord } from "@/lib/waste";
import { diasAislamiento, numeroActa } from "@/lib/alta-habitacion-plano";
import { fmtBq } from "@/lib/alta-habitacion";

function fechaCorta(v: string | null | undefined) {
  const s = String(v ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join("-") : s || "—";
}

/** Dictamen del acta a partir de los puntos guardados. */
function dictamen(r: RoomReleaseRecord) {
  const pts = (Array.isArray(r.puntos_medicion) ? r.puntos_medicion : []).filter((p) => p.cps != null);
  const cont = pts.filter((p) => p.observacion === "Contaminado");
  const max = pts.reduce<number | null>((m, p) => (m == null || Number(p.actividad_bq_cm2) > m ? Number(p.actividad_bq_cm2) : m), null);
  return { medidos: pts.length, contaminados: cont.length, max };
}

type MenuState = { id: number; top: number; left: number } | null;

export function RoomReleaseRecordsTable({
  version,
  onNew,
  onGenerateLabel,
  onEdit,
}: {
  version: number;
  onNew: () => void;
  onGenerateLabel: (record: RoomReleaseRecord) => void;
  onEdit: (record: RoomReleaseRecord) => void;
}) {
  const [rows, setRows] = useState<RoomReleaseRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [openMenu, setOpenMenu] = useState<MenuState>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/room-release?pageSize=100&sort=release_date&dir=desc")
      .then((res) => (res.ok ? res.json() : { rows: [], total: 0 }))
      .then((data) => {
        if (!active) return;
        setRows(data.rows ?? []);
        setTotal(data.total ?? 0);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [version]);

  // Elimina un Acta de Liberacion de Sala, previa confirmacion explicita del
  // usuario. Si el Acta ya tiene un rotulo de residuo generado, el servidor
  // rechaza el borrado (409) para evitar dejar referencias huerfanas.
  async function handleDelete(r: RoomReleaseRecord) {
    const ok = window.confirm(
      `¿Eliminar el Acta de Liberación de Sala de ${r.paciente_nombre} (Sala ${r.sala}, ${r.release_date})? Esta acción no se puede deshacer.`
    );
    if (!ok) return;
    setDeletingId(r.id);
    try {
      const res = await fetch(`/api/room-release/${r.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error ?? "No se pudo eliminar el Acta.");
        return;
      }
      setRows((prev) => prev.filter((row) => row.id !== r.id));
      setTotal((t) => Math.max(0, t - 1));
    } catch {
      alert("Error de red al eliminar el Acta.");
    } finally {
      setDeletingId(null);
    }
  }

  function toggleMenu(e: React.MouseEvent<HTMLButtonElement>, id: number) {
    if (openMenu?.id === id) {
      setOpenMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setOpenMenu({ id, top: rect.bottom + 4, left: Math.max(8, rect.right - 176) });
  }

  const activeRow = openMenu ? rows.find((r) => r.id === openMenu.id) ?? null : null;

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border p-3">
        <div className="text-sm font-medium">
          Actas de alta <span className="text-muted-foreground">({total})</span>
        </div>
        <div className="flex gap-2">
          <a
            href="/api/waste-labels/export?dataset=room-release&format=csv"
            className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
          <a
            href="/api/waste-labels/export?dataset=room-release&format=xlsx"
            className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" /> Excel
          </a>
          <button
            onClick={onNew}
            className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nueva Acta
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/30 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Acta</th>
              <th className="px-3 py-2 font-medium">Paciente</th>
              <th className="px-3 py-2 font-medium">Sala</th>
              <th className="px-3 py-2 text-right font-medium">Actividad</th>
              <th className="px-3 py-2 text-right font-medium">Máximo Bq/cm²</th>
              <th className="px-3 py-2 font-medium">Dictamen</th>
              <th className="px-3 py-2 font-medium"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const d = dictamen(r);
              const dias = diasAislamiento(r.admission_date, r.release_date);
              return (
              <tr key={r.id} className="border-t border-border align-top">
                <td className="px-3 py-2.5">
                  <p className="whitespace-nowrap font-semibold tabular-nums text-accent">{numeroActa(r.id, r.release_date)}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">{fechaCorta(r.release_date)}</p>
                </td>
                <td className="px-3 py-2.5">
                  <p className="font-medium">{r.paciente_nombre}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">{r.paciente_run ?? "Sin RUN"}{r.ficha_clinica ? `, ficha ${r.ficha_clinica}` : ""}</p>
                </td>
                <td className="px-3 py-2.5">
                  <p>{r.sala}{r.room_number ? ` ${r.room_number}` : ""}</p>
                  <p className="text-xs text-muted-foreground">{r.service}</p>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  <p>{r.actividad_administrada != null ? `${fmtBq(Number(r.actividad_administrada), 1)} mCi` : "—"}</p>
                  <p className="text-xs text-muted-foreground">{r.radionuclide_code}{dias != null ? `, ${dias} d de aislamiento` : ""}</p>
                </td>
                <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${d.contaminados ? "text-danger" : ""}`}>
                  {d.max == null ? "—" : fmtBq(d.max, 2)}
                </td>
                <td className="px-3 py-2.5">
                  {!d.medidos ? (
                    <span className="text-xs text-muted-foreground">Sin mediciones</span>
                  ) : d.contaminados ? (
                    <span className="whitespace-nowrap rounded bg-danger-subtle px-2 py-0.5 text-xs font-semibold text-danger">
                      Descontaminar ({d.contaminados} de {d.medidos})
                    </span>
                  ) : (
                    <span className="whitespace-nowrap rounded bg-success-subtle px-2 py-0.5 text-xs font-semibold text-success">Apta ({d.medidos} de {d.medidos})</span>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">Rótulo {r.waste_label_generated ? "generado" : "pendiente"}</p>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <a
                      href={`/api/room-release/${r.id}/acta?preview=1`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
                      title="Abrir el acta en PDF"
                    >
                      <FileText className="h-3.5 w-3.5" /> Acta
                    </a>
                    {!r.waste_label_generated && (
                      <button
                        onClick={() => onGenerateLabel(r)}
                        className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
                      >
                        <Tag className="h-3.5 w-3.5" /> Rótulo
                      </button>
                    )}
                    <button
                      onClick={(e) => toggleMenu(e, r.id)}
                      className="flex items-center rounded-md border border-border p-1.5 text-xs hover:bg-muted"
                      title="Más acciones"
                      aria-label="Más acciones"
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
            {rows.length === 0 && !loading && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                  No hay Actas de Liberación de Sala registradas.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                  <RefreshCw className="mx-auto h-4 w-4 animate-spin" />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {openMenu &&
        activeRow &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpenMenu(null)} />
            <div
              className="fixed z-50 w-44 overflow-hidden rounded-md border border-border bg-surface shadow-lg"
              style={{ top: openMenu.top, left: openMenu.left }}
            >
              <a
                href={`/api/room-release/${activeRow.id}/acta`}
                onClick={() => setOpenMenu(null)}
                className="flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted"
              >
                <Download className="h-3.5 w-3.5" /> Descargar PDF
              </a>
              {activeRow.paciente_run && (
                <a
                  href={`/nuclear-medicine/patients?run=${encodeURIComponent(activeRow.paciente_run)}`}
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted"
                  title="Ver trazabilidad del paciente (Pacientes y Tratamientos)"
                >
                  <Users className="h-3.5 w-3.5" /> Ver trazabilidad
                </a>
              )}
              <button
                onClick={() => {
                  setOpenMenu(null);
                  onEdit(activeRow);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-muted"
              >
                <Pencil className="h-3.5 w-3.5" /> Editar
              </button>
              <button
                disabled={deletingId === activeRow.id}
                onClick={() => {
                  setOpenMenu(null);
                  handleDelete(activeRow);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-danger hover:bg-danger/10 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </button>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
