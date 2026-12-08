"use client";

import { useState } from "react";
import { ClipboardList, LayoutDashboard, MapPin, Settings2 } from "lucide-react";
import { ContaminationLimitsPanel } from "./contamination-limits-panel";
import { ContaminationPointsPanel } from "./contamination-points-panel";
import { AreaSurveillance } from "./area-surveillance";
import { SurveillanceDashboard } from "./surveillance-dashboard";

type Tab = "vigilancia" | "dashboard";

export function ContaminationApp() {
  const [tab, setTab] = useState<Tab>("vigilancia");
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [pointsOpen, setPointsOpen] = useState(false);
  const [version, setVersion] = useState(0);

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
        </div>
      </div>

      <div className="mb-4 flex gap-1 rounded-md border border-border bg-surface p-1 text-sm print:hidden">
        <TabButton active={tab === "vigilancia"} onClick={() => setTab("vigilancia")}>
          <ClipboardList className="h-4 w-4" /> Vigilancia de área
        </TabButton>
        <TabButton active={tab === "dashboard"} onClick={() => setTab("dashboard")}>
          <LayoutDashboard className="h-4 w-4" /> Dashboard
        </TabButton>
      </div>

      <ContaminationPointsPanel open={pointsOpen} />
      <ContaminationLimitsPanel open={limitsOpen} />

      {tab === "vigilancia" ? (
        <AreaSurveillance onSaved={() => setVersion((v) => v + 1)} />
      ) : (
        <SurveillanceDashboard version={version} />
      )}
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded px-3 py-1.5 ${
        active ? "bg-accent text-accent-foreground" : "hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}
