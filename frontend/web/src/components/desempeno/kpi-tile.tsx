import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus } from "lucide-react";
import type { Kpi, KpiStatus } from "@/lib/pr-kpis";
import { cn } from "@/lib/utils";

export const STATUS_STYLE: Record<KpiStatus, { dot: string; ring: string; label: string; text: string }> = {
  green: { dot: "bg-success", ring: "border-l-success", label: "Conforme", text: "text-success" },
  yellow: { dot: "bg-warning", ring: "border-l-warning", label: "En alerta", text: "text-warning" },
  red: { dot: "bg-danger", ring: "border-l-danger", label: "No conforme", text: "text-danger" },
  none: { dot: "bg-muted-foreground/40", ring: "border-l-border", label: "Sin datos", text: "text-muted-foreground" },
};

const fmt = (v: number) =>
  v.toLocaleString("es-CL", { maximumFractionDigits: Math.abs(v) < 1 ? 3 : Math.abs(v) < 100 ? 2 : 1 });

function Trend({ k }: { k: Kpi }) {
  if (k.value === null || k.previous === null || k.previous === undefined) return null;
  const diff = k.value - k.previous;
  if (Math.abs(diff) < 1e-9) {
    return <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground"><Minus className="h-3 w-3" />igual que hace 1 año</span>;
  }
  const better = k.lowerIsBetter ? diff < 0 : diff > 0;
  const Icon = diff > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-[11px] font-medium", better ? "text-success" : "text-danger")}>
      <Icon className="h-3 w-3" />
      {fmt(k.previous)} hace 1 año
    </span>
  );
}

export function KpiTile({ k }: { k: Kpi }) {
  const st = STATUS_STYLE[k.status];
  return (
    <Link
      href={k.href}
      className={cn(
        "group flex flex-col gap-2 rounded-lg border border-border border-l-4 bg-surface p-4 shadow-sm transition hover:shadow-md hover:border-accent/50",
        st.ring,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium leading-snug text-foreground">{k.name}</p>
        <span className={cn("mt-0.5 inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold uppercase tracking-wide", st.text)}>
          <span className={cn("h-2 w-2 rounded-full", st.dot)} />
          {st.label}
        </span>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
          {k.value === null ? "—" : fmt(k.value)}
        </span>
        {k.value !== null && <span className="text-xs text-muted-foreground">{k.unit}</span>}
      </div>
      <p className="text-xs text-muted-foreground">{k.detail}</p>
      <Trend k={k} />
      <div className="mt-auto flex items-end justify-between gap-2 border-t border-border/60 pt-2">
        <div className="min-w-0">
          <p className="text-[11px] text-foreground/80"><span className="text-muted-foreground">Meta:</span> {k.target}</p>
          <p className="truncate text-[10px] text-muted-foreground" title={k.reference}>{k.reference}</p>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-accent" />
      </div>
    </Link>
  );
}
