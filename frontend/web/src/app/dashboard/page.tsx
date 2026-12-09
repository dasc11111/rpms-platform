"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Activity, AlertTriangle, Atom, Award, Bell, Biohazard, ChevronRight,
  Flame, GraduationCap, Radio, RefreshCw, ShieldCheck, Tag, Trash2,
  TrendingDown, Users, Wrench, CheckCircle2, XCircle, AlertCircle,
  Radiation, Stethoscope, Zap,
} from "lucide-react";

// ── types ──────────────────────────────────────────────────────────────────
interface DosePoint { month: string; avg_dose: number; max_dose: number; records: number }
interface IncidentPoint { month: string; count: number; ines_1_plus: number }
interface DashData {
  generated_at: string;
  year: number;
  program_score: number;
  program_status: "good" | "attention" | "warning" | "critical";
  health: { status: "danger" | "warning" | "ok"; danger_signals: number; warning_signals: number };
  critical_alerts: { type: string; message: string; severity: string }[];
  workers: { active: number; suspended: number; inactive: number; expired_auth: number; expiring_soon: number };
  dosimetry: { workers_this_month: number; collective_dose: number; avg_dose: number; max_dose: number; above_annual_limit: number };
  instruments: { total: number; calibrated: number; expired: number; expiring_soon: number };
  incidents: { last_30_days: number; high_severity: number; open: number; high_severity_30d: number };
  compliance: { total: number; compliant: number; overdue: number; pending: number; critical_pending: number; pct: number };
  training: { pending_renewals: number; completed_this_year: number; workers_with_pending: number };
  sources: { total: number; in_use: number; stored: number; decommissioned: number; isotopes: number };
  waste: { total: number; pending_auth: number; in_storage: number; regulated: number };
  notifications: { unread: number; danger: number; warning: number };
  i131: { last_24h: number; last_30_days: number; hospitalized_now: number };
  emergency: { active_plans: number; overdue_drills: number };
  equipment: { total: number; radiodiagnostico: number; medicina_nuclear: number; auth_vigente: number; auth_vencida: number; auth_expiring_soon: number; out_of_service: number };
  alara: { total_evaluations: number; completed: number; in_progress: number; pending: number; high_priority_pending: number; avg_dose_reduction_pct: number };
  contamination: { total_checks: number; contaminated: number; clean: number; last_30_days: number; contaminated_last_7d: number; last_check_date: string | null };
  dose_history: DosePoint[];
  incident_history: IncidentPoint[];
}

// Si un bloque del resumen falla en el servidor llega como null; se rellena con
// ceros para que la página no se caiga al leer d.workers.active, etc.
const ZERO_SECTIONS: Record<string, Record<string, unknown>> = {
  workers: { active: 0, suspended: 0, inactive: 0, expired_auth: 0, expiring_soon: 0 },
  dosimetry: { workers_this_month: 0, collective_dose: 0, avg_dose: 0, max_dose: 0, above_annual_limit: 0 },
  instruments: { total: 0, calibrated: 0, expired: 0, expiring_soon: 0 },
  incidents: { last_30_days: 0, high_severity: 0, open: 0, high_severity_30d: 0 },
  compliance: { total: 0, compliant: 0, overdue: 0, pending: 0, critical_pending: 0, pct: 0 },
  training: { pending_renewals: 0, completed_this_year: 0, workers_with_pending: 0 },
  sources: { total: 0, in_use: 0, stored: 0, decommissioned: 0, isotopes: 0 },
  waste: { total: 0, pending_auth: 0, in_storage: 0, regulated: 0 },
  notifications: { unread: 0, danger: 0, warning: 0 },
  i131: { last_24h: 0, last_30_days: 0, hospitalized_now: 0 },
  emergency: { active_plans: 0, overdue_drills: 0 },
  equipment: { total: 0, radiodiagnostico: 0, medicina_nuclear: 0, auth_vigente: 0, auth_vencida: 0, auth_expiring_soon: 0, out_of_service: 0 },
  alara: { total_evaluations: 0, completed: 0, in_progress: 0, pending: 0, high_priority_pending: 0, avg_dose_reduction_pct: 0 },
  contamination: { total_checks: 0, contaminated: 0, clean: 0, last_30_days: 0, contaminated_last_7d: 0, last_check_date: null },
};

function withDefaults(raw: Record<string, unknown>): DashData {
  const out: Record<string, unknown> = { critical_alerts: [], dose_history: [], incident_history: [], ...raw };
  for (const [k, zero] of Object.entries(ZERO_SECTIONS)) {
    const v = (raw[k] ?? {}) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...zero };
    for (const key of Object.keys(zero)) {
      const val = v[key];
      if (val !== null && val !== undefined) merged[key] = typeof zero[key] === "number" ? Number(val) || 0 : val;
    }
    out[k] = { ...v, ...merged };
  }
  return out as unknown as DashData;
}

// ── helpers ────────────────────────────────────────────────────────────────
const SCORE_CFG = {
  good:      { label: "Óptimo",    color: "text-emerald-600", bg: "bg-emerald-50 border-emerald-200", ring: "stroke-emerald-500" },
  attention: { label: "Atención",  color: "text-amber-600",   bg: "bg-amber-50   border-amber-200",   ring: "stroke-amber-500"   },
  warning:   { label: "Alerta",    color: "text-orange-600",  bg: "bg-orange-50  border-orange-200",  ring: "stroke-orange-500"  },
  critical:  { label: "Crítico",   color: "text-red-600",     bg: "bg-red-50     border-red-200",     ring: "stroke-red-500"     },
};
const ALERT_CFG = {
  critical: { icon: XCircle,       bg: "bg-red-50    border-red-200",    text: "text-red-700",    badge: "bg-red-100    text-red-800"    },
  warning:  { icon: AlertCircle,   bg: "bg-amber-50  border-amber-200",  text: "text-amber-700",  badge: "bg-amber-100  text-amber-800"  },
  info:     { icon: Bell,          bg: "bg-blue-50   border-blue-200",   text: "text-blue-700",   badge: "bg-blue-100   text-blue-800"   },
};

function fmtMonth(ym: string) {
  const [y, m] = ym.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("es-CL", { month: "short", year: "2-digit" });
}
function fmtTs(iso: string) {
  return new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
}

// ── MiniBar chart ──────────────────────────────────────────────────────────
function MiniBar({ data, keys, colors }: { data: Array<Record<string,number|string>>; keys: string[]; colors: string[] }) {
  if (!data.length) return <p className="text-xs text-muted-foreground text-center py-4">Sin datos</p>;
  const maxVal = Math.max(...data.flatMap(d => keys.map(k => Number(d[k] ?? 0))), 1);
  return (
    <div className="flex items-end gap-1 h-16">
      {data.map((d, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
          <div className="flex items-end gap-0.5 w-full" style={{ height: 48 }}>
            {keys.map((k, ki) => {
              const h = Math.max(2, Math.round((Number(d[k] ?? 0) / maxVal) * 48));
              return <div key={k} className={`flex-1 rounded-sm ${colors[ki]}`} style={{ height: h }} title={`${k}: ${d[k]}`} />;
            })}
          </div>
          <span className="text-[9px] text-muted-foreground">{fmtMonth(String(d.month))}</span>
        </div>
      ))}
    </div>
  );
}

// ── ScoreDial ──────────────────────────────────────────────────────────────
function ScoreDial({ score, status }: { score: number; status: keyof typeof SCORE_CFG }) {
  const cfg = SCORE_CFG[status];
  const r = 36; const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={96} height={96} className="-rotate-90">
        <circle cx={48} cy={48} r={r} fill="none" stroke="currentColor" strokeWidth={8} className="text-muted/30" />
        <circle cx={48} cy={48} r={r} fill="none" strokeWidth={8} strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" className={cfg.ring} />
      </svg>
      <div className="-mt-16 flex flex-col items-center">
        <span className={`text-2xl font-bold ${cfg.color}`}>{score}</span>
        <span className="text-[10px] text-muted-foreground">/ 100</span>
      </div>
      <span className={`mt-8 text-xs font-semibold px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.color}`}>
        {cfg.label}
      </span>
    </div>
  );
}

// ── ModuleCard ─────────────────────────────────────────────────────────────
function ModuleCard({ icon: Icon, label, kpis, href, hasIssue }: {
  icon: React.ComponentType<{className?:string}>;
  label: string;
  kpis: Array<{ label: string; value: string | number; alert?: boolean }>;
  href: string;
  hasIssue?: boolean;
}) {
  return (
    <Link href={href} className={`block rounded-lg border p-4 hover:shadow-md transition-shadow ${hasIssue ? "border-red-300 bg-red-50/40" : "border-border bg-surface"}`}>
      <div className="flex items-center gap-2 mb-3">
        <Icon className={`h-4 w-4 ${hasIssue ? "text-red-500" : "text-accent"}`} />
        <span className="text-sm font-semibold">{label}</span>
        {hasIssue && <span className="ml-auto h-2 w-2 rounded-full bg-red-500 animate-pulse" />}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        {kpis.map(k => (
          <div key={k.label}>
            <p className={`text-lg font-bold leading-none ${k.alert ? "text-red-600" : ""}`}>{k.value}</p>
            <p className="text-[10px] text-muted-foreground leading-tight">{k.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-1 text-xs text-accent">
        <span>Ver módulo</span><ChevronRight className="h-3 w-3" />
      </div>
    </Link>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch("/api/dashboard/summary");
      if (res.ok) setData(withDefaults(await res.json()));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Auto-refresh cada 5 minutos
  useEffect(() => {
    const interval = setInterval(() => load(true), 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [load]);

  if (loading) return (
    <div className="flex h-full items-center justify-center">
      <div className="animate-spin h-6 w-6 border-2 border-accent border-t-transparent rounded-full" />
    </div>
  );
  if (!data) return <p className="p-8 text-muted-foreground">Error cargando datos.</p>;

  const d = data;
  const criticalCount = d.critical_alerts.filter(a => a.severity === "critical").length;
  const warningCount  = d.critical_alerts.filter(a => a.severity === "warning").length;

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Dashboard Ejecutivo PR</h1>
          <p className="text-sm text-muted-foreground">
            Año {d.year} · Actualizado {fmtTs(d.generated_at)}
            {refreshing && <span className="ml-2 text-accent animate-pulse">actualizando…</span>}
          </p>
        </div>
        <button onClick={() => load()} className="flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
          <RefreshCw className="h-4 w-4" />
          Actualizar
        </button>
      </div>

      {/* Score + resumen alertas */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        {/* Dial */}
        <div className="sm:col-span-1 flex flex-col items-center justify-center rounded-lg border border-border bg-surface p-4">
          <p className="mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Score Programa PR</p>
          <ScoreDial score={d.program_score} status={d.program_status} />
        </div>

        {/* KPIs rápidos */}
        <div className="sm:col-span-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Alertas críticas",   value: criticalCount,            sub: "requieren acción inmediata", alert: criticalCount > 0 },
            { label: "Advertencias",        value: warningCount,             sub: "revisar en breve",           alert: warningCount > 0  },
            { label: "Trabajadores activos",value: d.workers.active,         sub: `${d.workers.expired_auth} auth. vencida`              },
            { label: "Incidentes 30d",      value: d.incidents.last_30_days, sub: `${d.incidents.open} abiertos`, alert: d.incidents.high_severity_30d > 0 },
            { label: "Dosis prom.",         value: `${d.dosimetry.avg_dose.toFixed(2)} mSv`, sub: `máx ${d.dosimetry.max_dose.toFixed(2)} mSv` },
            { label: "Fuentes activas",     value: d.sources.total,          sub: `${d.sources.in_use} en uso`                          },
            { label: "Capacitaciones año",  value: d.training.completed_this_year, sub: `${d.training.pending_renewals} renovaciones pendientes` },
            { label: "Residuos en bodega",  value: d.waste.in_storage,       sub: `${d.waste.pending_auth} pendientes autorización`,   alert: d.waste.pending_auth > 0 },
          ].map(k => (
            <div key={k.label} className={`rounded-lg border p-3 ${k.alert ? "border-red-300 bg-red-50" : "border-border bg-surface"}`}>
              <p className={`text-2xl font-bold ${k.alert ? "text-red-600" : ""}`}>{k.value}</p>
              <p className="text-xs font-medium leading-tight">{k.label}</p>
              <p className="text-[10px] text-muted-foreground leading-tight">{k.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Alertas críticas */}
      {d.critical_alerts.length > 0 && (
        <div className="rounded-lg border border-border bg-surface p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Bell className="h-4 w-4 text-accent" />
            Alertas del Programa ({d.critical_alerts.length})
            {criticalCount > 0 && <span className="ml-1 rounded-full bg-red-100 px-1.5 text-[10px] font-bold text-red-700">{criticalCount} críticas</span>}
          </h2>
          <div className="flex flex-col gap-2">
            {d.critical_alerts.map((a, i) => {
              const sev = (a.severity === "critical" || a.severity === "warning") ? a.severity : "info";
              const cfg = ALERT_CFG[sev as keyof typeof ALERT_CFG];
              const Icon = cfg.icon;
              return (
                <div key={i} className={`flex items-center gap-3 rounded-md border px-3 py-2 ${cfg.bg}`}>
                  <Icon className={`h-4 w-4 shrink-0 ${cfg.text}`} />
                  <div className="flex-1 min-w-0">
                    <span className={`text-xs font-medium ${cfg.text}`}>{a.message}</span>
                  </div>
                  <span className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${cfg.badge}`}>{a.type}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {d.critical_alerts.length === 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          <p className="text-sm text-emerald-700 font-medium">Sin alertas activas — Programa PR en estado óptimo</p>
        </div>
      )}

      {/* Módulos */}
      <div>
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Estado por Módulo</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">

          {/* ALARA */}
          <ModuleCard icon={TrendingDown} label="ALARA" href="/alara"
            hasIssue={d.alara.high_priority_pending > 0}
            kpis={[
              { label: "Evaluaciones",      value: d.alara.total_evaluations },
              { label: "Alta prioridad pend.", value: d.alara.high_priority_pending, alert: d.alara.high_priority_pending > 0 },
              { label: "En progreso",       value: d.alara.in_progress },
              { label: "Red. dosis prom.",  value: `${d.alara.avg_dose_reduction_pct.toFixed(1)}%` },
            ]} />

          {/* Contaminación */}
          <ModuleCard icon={Biohazard} label="Contaminación" href="/contamination"
            hasIssue={d.contamination.contaminated_last_7d > 0}
            kpis={[
              { label: "Controles 30d",     value: d.contamination.last_30_days },
              { label: "Contaminados 7d",   value: d.contamination.contaminated_last_7d, alert: d.contamination.contaminated_last_7d > 0 },
              { label: "Total contaminados",value: d.contamination.contaminated, alert: d.contamination.contaminated > 0 },
              { label: "Limpios",           value: d.contamination.clean },
            ]} />

          {/* Cumplimiento NS-06 */}
          <ModuleCard icon={ShieldCheck} label="Cumplimiento NS-06" href="/compliance"
            hasIssue={d.compliance.overdue > 0 || d.compliance.critical_pending > 0}
            kpis={[
              { label: "Cumplimiento",      value: `${d.compliance.pct}%` },
              { label: "Vencidos",          value: d.compliance.overdue, alert: d.compliance.overdue > 0 },
              { label: "Críticos pend.",    value: d.compliance.critical_pending, alert: d.compliance.critical_pending > 0 },
              { label: "Total ítems",       value: d.compliance.total },
            ]} />

          {/* Dosimetría */}
          <ModuleCard icon={Activity} label="Dosimetría" href="/dosimetry"
            hasIssue={d.dosimetry.above_annual_limit > 0}
            kpis={[
              { label: "Trabajadores último trimestre", value: d.dosimetry.workers_this_month },
              { label: "Sobre límite anual",value: d.dosimetry.above_annual_limit, alert: d.dosimetry.above_annual_limit > 0 },
              { label: "Dosis prom.",       value: `${d.dosimetry.avg_dose.toFixed(2)} mSv` },
              { label: "Dosis colect.",     value: `${d.dosimetry.collective_dose.toFixed(1)} mSv` },
            ]} />

          {/* Emergencias */}
          <ModuleCard icon={Zap} label="Emergencias" href="/emergency"
            hasIssue={d.emergency.overdue_drills > 0}
            kpis={[
              { label: "Planes activos",    value: d.emergency.active_plans },
              { label: "Simulacros atras.", value: d.emergency.overdue_drills, alert: d.emergency.overdue_drills > 0 },
            ]} />

          {/* Equipos */}
          <ModuleCard icon={Stethoscope} label="Equipos Radiológicos" href="/equipment"
            hasIssue={d.equipment.auth_vencida > 0 || d.equipment.out_of_service > 0}
            kpis={[
              { label: "Total equipos",     value: d.equipment.total },
              { label: "Auth. vencida",     value: d.equipment.auth_vencida, alert: d.equipment.auth_vencida > 0 },
              { label: "Auth. por vencer",  value: d.equipment.auth_expiring_soon, alert: d.equipment.auth_expiring_soon > 0 },
              { label: "Fuera servicio",    value: d.equipment.out_of_service, alert: d.equipment.out_of_service > 0 },
            ]} />

          {/* Fuentes Radiactivas */}
          <ModuleCard icon={Atom} label="Fuentes Radiact." href="/sources"
            hasIssue={false}
            kpis={[
              { label: "Total fuentes",     value: d.sources.total },
              { label: "En uso",            value: d.sources.in_use },
              { label: "Almacenadas",       value: d.sources.stored },
              { label: "Isótopos distintos",value: d.sources.isotopes },
            ]} />

          {/* I-131 */}
          <ModuleCard icon={Radiation} label="I-131" href="/i131"
            hasIssue={d.i131.hospitalized_now > 0}
            kpis={[
              { label: "Tratamientos 24h",  value: d.i131.last_24h },
              { label: "Hospitalizados",    value: d.i131.hospitalized_now, alert: d.i131.hospitalized_now > 0 },
              { label: "Tratamientos 30d",  value: d.i131.last_30_days },
            ]} />

          {/* Incidentes */}
          <ModuleCard icon={Flame} label="Incidentes" href="/incidents"
            hasIssue={d.incidents.high_severity_30d > 0 || d.incidents.open > 0}
            kpis={[
              { label: "Últimos 30 días",   value: d.incidents.last_30_days },
              { label: "Alta gravedad 30d", value: d.incidents.high_severity_30d, alert: d.incidents.high_severity_30d > 0 },
              { label: "Abiertos",          value: d.incidents.open, alert: d.incidents.open > 0 },
              { label: "Total alta grav.",  value: d.incidents.high_severity, alert: d.incidents.high_severity > 0 },
            ]} />

          {/* Instrumentos */}
          <ModuleCard icon={Wrench} label="Instrumentos" href="/instruments"
            hasIssue={d.instruments.expired > 0}
            kpis={[
              { label: "Total",             value: d.instruments.total },
              { label: "Calibrados",        value: d.instruments.calibrated },
              { label: "Vencidos",          value: d.instruments.expired, alert: d.instruments.expired > 0 },
              { label: "Por vencer",        value: d.instruments.expiring_soon, alert: d.instruments.expiring_soon > 0 },
            ]} />

          {/* Capacitaciones */}
          <ModuleCard icon={GraduationCap} label="Capacitaciones" href="/training"
            hasIssue={d.training.pending_renewals > 0}
            kpis={[
              { label: "Completadas año",   value: d.training.completed_this_year },
              { label: "Reno. pendientes",  value: d.training.pending_renewals, alert: d.training.pending_renewals > 0 },
              { label: "Trab. con pend.",   value: d.training.workers_with_pending, alert: d.training.workers_with_pending > 0 },
            ]} />

          {/* Trabajadores */}
          <ModuleCard icon={Users} label="Trabajadores" href="/workers"
            hasIssue={d.workers.expired_auth > 0}
            kpis={[
              { label: "Activos",           value: d.workers.active },
              { label: "Auth. vencida",     value: d.workers.expired_auth, alert: d.workers.expired_auth > 0 },
              { label: "Por vencer 30d",    value: d.workers.expiring_soon, alert: d.workers.expiring_soon > 0 },
              { label: "Suspendidos",       value: d.workers.suspended, alert: d.workers.suspended > 0 },
            ]} />

          {/* Residuos */}
          <ModuleCard icon={Trash2} label="Residuos" href="/residuos"
            hasIssue={d.waste.pending_auth > 0}
            kpis={[
              { label: "Total activos",     value: d.waste.total },
              { label: "En bodega",         value: d.waste.in_storage },
              { label: "Pend. autorización",value: d.waste.pending_auth, alert: d.waste.pending_auth > 0 },
              { label: "Regulados",         value: d.waste.regulated },
            ]} />

        </div>
      </div>

      {/* Tendencias */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Dosis últimos 6 meses */}
        <div className="rounded-lg border border-border bg-surface p-4">
          <h3 className="mb-1 text-sm font-semibold flex items-center gap-2">
            <Activity className="h-4 w-4 text-accent" />
            Dosis últimos 6 trimestres
          </h3>
          <p className="mb-3 text-[10px] text-muted-foreground">Promedio y máximo mensual (mSv)</p>
          <MiniBar data={d.dose_history} keys={["avg_dose","max_dose"]} colors={["bg-accent/70","bg-orange-400/80"]} />
          <div className="mt-2 flex gap-3 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-accent/70 inline-block" />Promedio</span>
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-orange-400/80 inline-block" />Máximo</span>
          </div>
        </div>

        {/* Incidentes últimos 6 meses */}
        <div className="rounded-lg border border-border bg-surface p-4">
          <h3 className="mb-1 text-sm font-semibold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-accent" />
            Incidentes últimos 6 meses
          </h3>
          <p className="mb-3 text-[10px] text-muted-foreground">Total e INES ≥1 por mes</p>
          <MiniBar data={d.incident_history} keys={["count","ines_1_plus"]} colors={["bg-orange-400/70","bg-red-500/80"]} />
          <div className="mt-2 flex gap-3 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-orange-400/70 inline-block" />Total</span>
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-red-500/80 inline-block" />INES ≥1</span>
          </div>
        </div>
      </div>

      {/* Accesos rápidos */}
      <div className="rounded-lg border border-border bg-surface p-4">
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Accesos Rápidos</h2>
        <div className="flex flex-wrap gap-2">
          {[
            { href: "/alara",              label: "ALARA",                icon: TrendingDown  },
            { href: "/alerts",             label: "Alertas",              icon: Bell          },
            { href: "/compliance",         label: "Cumplimiento NS-06",   icon: ShieldCheck   },
            { href: "/contamination",      label: "Contaminación",        icon: Biohazard     },
            { href: "/dosimetry",          label: "Dosimetría",           icon: Activity      },
            { href: "/emergency",          label: "Emergencias",          icon: Zap           },
            { href: "/equipment",          label: "Equipos",              icon: Stethoscope   },
            { href: "/expiries",           label: "Vencimientos",         icon: Award         },
            { href: "/sources",            label: "Fuentes Radiact.",     icon: Atom          },
            { href: "/i131",               label: "I-131",                icon: Radiation     },
            { href: "/incidents",          label: "Incidentes",           icon: Flame         },
            { href: "/instruments",        label: "Instrumentos",         icon: Wrench        },
            { href: "/logbook",            label: "Libro Novedades",      icon: Tag           },
            { href: "/regulatory-reports", label: "Reportes CCHEN",       icon: Radio         },
            { href: "/training",           label: "Capacitación",         icon: GraduationCap },
            { href: "/workers",            label: "Trabajadores",         icon: Users         },
            { href: "/residuos",   label: "Residuos",             icon: Trash2        },
          ].map(l => {
            const Icon = l.icon;
            return (
              <Link key={l.href} href={l.href} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted transition-colors">
                <Icon className="h-3.5 w-3.5 text-accent" />{l.label}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Normativa */}
      <div className="rounded-md bg-muted/40 px-4 py-2 text-[10px] text-muted-foreground">
        Normativa: DS 3/1985 Capítulos I-X · CCHEN Reglamento Informe Anual · IAEA GSR Part 3 (2014) · IAEA Safety Standards Series · DS 594/1999 (Ambientes Ocupacionales)
      </div>
    </div>
  );
}
