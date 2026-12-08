"use client";

import { useState } from "react";
import { ClipboardCheck, ClipboardList, LayoutDashboard, MapPin, Search, Settings2, Table2 } from "lucide-react";
import { ContaminationSearchPanel, EMPTY_FILTERS, type ContaminationFilters } from "./contamination-search-panel";
import { ContaminationDashboard } from "./contamination-dashboard";
import { ContaminationRecordsTable } from "./contamination-records-table";
import { ContaminationFormModal } from "./contamination-form-modal";
import { ContaminationLimitsPanel } from "./contamination-limits-panel";
import { ContaminationPointsPanel } from "./contamination-points-panel";
import { RoomClearanceApp } from "./room-clearance-app";
import { AreaSurveillance } from "./area-surveillance";
import type { ContaminationRecord } from "@/lib/contamination";

type Tab = "vigilancia" | "dashboard" | "registros" | "liberacion";

export function ContaminationApp() {
  const [tab, setTab] = useState<Tab>("vigilancia");
  const [filters, setFilters] = useState<ContaminationFilters>(EMPTY_FILTERS);
  const [searchOpen, setSearchOpen] = useState(false);
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [pointsOpen, setPointsOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ContaminationRecord | null>(null);

  function bump() {
    setVersion((v) => v + 1);
  }

  function openNew() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(record: ContaminationRecord) {
    setEditing(record);
    setModalOpen(true);
  }

  return (
    <div className="mx-auto max-w-[1400px] p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold">Registro de contaminación</h1>
          <p className="text-xs text-muted-foreground">
            Vigilancia radiológica de área en Medicina Nuclear: laboratorio y sala de pacientes, con cálculo de
            Bq/cm², niveles de registro, investigación e intervención, e historial.
          </p>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button
            onClick={() => setPointsOpen((s) => !s)}
            className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${
              pointsOpen ? "border-accent bg-accent-subtle" : "border-border hover:bg-muted"
            }`}
          >
            <MapPin className="h-4 w-4" /> Puntos de medición
          </button>
          <button
            onClick={() => setLimitsOpen((s) => !s)}
            className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${
              limitsOpen ? "border-accent bg-accent-subtle" : "border-border hover:bg-muted"
            }`}
          >
            <Settings2 className="h-4 w-4" /> Límites
          </button>
          <button
            onClick={() => setSearchOpen((s) => !s)}
            className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${
              searchOpen ? "border-accent bg-accent-subtle" : "border-border hover:bg-muted"
            }`}
          >
            <Search className="h-4 w-4" /> Buscar
          </button>
        </div>
      </div>

      <div className="mb-4 flex gap-1 rounded-md border border-border bg-surface p-1 text-sm print:hidden">
        <button
          onClick={() => setTab("vigilancia")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded px-3 py-1.5 ${
            tab === "vigilancia" ? "bg-accent text-accent-foreground" : "hover:bg-muted"
          }`}
        >
          <ClipboardList className="h-4 w-4" /> Vigilancia de área
        </button>
        <button
          onClick={() => setTab("dashboard")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded px-3 py-1.5 ${
            tab === "dashboard" ? "bg-accent text-accent-foreground" : "hover:bg-muted"
          }`}
        >
          <LayoutDashboard className="h-4 w-4" /> Dashboard
        </button>
        <button
          onClick={() => setTab("registros")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded px-3 py-1.5 ${
            tab === "registros" ? "bg-accent text-accent-foreground" : "hover:bg-muted"
          }`}
        >
          <Table2 className="h-4 w-4" /> Registros
        </button>
        <button
          onClick={() => setTab("liberacion")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded px-3 py-1.5 ${
            tab === "liberacion" ? "bg-accent text-accent-foreground" : "hover:bg-muted"
          }`}
        >
          <ClipboardCheck className="h-4 w-4" /> Liberación de Sala
        </button>
      </div>

      <ContaminationPointsPanel open={pointsOpen} />

      <ContaminationLimitsPanel open={limitsOpen} />

      <ContaminationSearchPanel
        open={searchOpen}
        filters={filters}
        onChange={setFilters}
        onClear={() => setFilters(EMPTY_FILTERS)}
      />

      {tab === "vigilancia" ? (
        <AreaSurveillance onSaved={bump} />
      ) : tab === "dashboard" ? (
        <ContaminationDashboard filters={filters} version={version} />
      ) : tab === "registros" ? (
        <ContaminationRecordsTable filters={filters} version={version} onNew={openNew} onEdit={openEdit} onChanged={bump} />
      ) : (
        <RoomClearanceApp />
      )}

      <ContaminationFormModal open={modalOpen} onClose={() => setModalOpen(false)} record={editing} onSaved={bump} />
    </div>
  );
}
