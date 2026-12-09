"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { Plus, Search } from "lucide-react";
import { I131SearchPanel, EMPTY_FILTERS, type I131Filters } from "./i131-search-panel";
import { I131Dashboard } from "./i131-dashboard";
import { I131RecordsTable } from "./i131-records-table";
import { I131FormModal } from "./i131-form-modal";
import { INDICACIONES, type Indicacion } from "@/lib/i131-analitica";
import type { I131Record } from "@/lib/i131";

export type VistaI131 = "panel" | "registros";

const CHIPS: { id: "" | Indicacion; nombre: string }[] = [
  { id: "", nombre: "Todas las indicaciones" },
  { id: "cdt", nombre: INDICACIONES.cdt.corto },
  { id: "hiper", nombre: INDICACIONES.hiper.corto },
  { id: "otra", nombre: INDICACIONES.otra.corto },
];

export function I131App({ vista = "panel" }: { vista?: VistaI131 }) {
  const [filters, setFilters] = useState<I131Filters>(EMPTY_FILTERS);
  const [searchOpen, setSearchOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<I131Record | null>(null);

  const bump = () => setVersion((v) => v + 1);
  const openNew = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (record: I131Record) => { setEditing(record); setModalOpen(true); };

  const anioActual = new Date().getFullYear();
  const anios = Array.from({ length: anioActual - 2023 + 1 }, (_, i) => String(anioActual - i));
  const filtrosActivos = Object.entries(filters).filter(([k, v]) => v && k !== "indicacion" && k !== "year").length;

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Terapia con I‑131</h1>
          <p className="text-sm text-muted-foreground">
            {vista === "panel"
              ? "Indicadores clínicos y de protección radiológica del libro de administraciones de radioyodo."
              : "Libro de administraciones: actividad prescrita vs administrada, retratamientos y verificación de seguridad."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSearchOpen((s) => !s)}
            className={clsx("flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm",
              searchOpen || filtrosActivos ? "border-accent bg-accent-subtle" : "border-border bg-surface hover:bg-muted")}
          >
            <Search className="h-4 w-4" /> Búsqueda avanzada{filtrosActivos ? ` (${filtrosActivos})` : ""}
          </button>
          <button onClick={openNew} className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            <Plus className="h-4 w-4" /> Nueva administración
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {CHIPS.map((c) => (
          <button key={c.id || "todas"} onClick={() => setFilters((f) => ({ ...f, indicacion: c.id }))}
            className={clsx("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
              filters.indicacion === c.id ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-muted-foreground hover:text-foreground")}>
            {c.id ? <span className="h-2 w-2 rounded-full" style={{ background: INDICACIONES[c.id].color }} /> : null}
            {c.nombre}
          </button>
        ))}
        <select value={filters.year} onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value, month: "" }))}
          className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium" aria-label="Año">
          <option value="">Todos los años</option>
          {anios.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <I131SearchPanel open={searchOpen} filters={filters} onChange={setFilters} onClear={() => setFilters(EMPTY_FILTERS)} />

      {vista === "panel" ? (
        <I131Dashboard filters={filters} version={version} />
      ) : (
        <I131RecordsTable filters={filters} version={version} onEdit={openEdit} onChanged={bump} />
      )}

      <I131FormModal open={modalOpen} onClose={() => setModalOpen(false)} record={editing} onSaved={bump} />
    </div>
  );
}
