import Link from "next/link";
import { AlertOctagon, ArrowRight, Download, Info } from "lucide-react";
import { computePrPerformance, KPI_CATEGORIES, type KpiStatus } from "@/lib/pr-kpis";
import { MODULES } from "@/lib/modules";
import { KpiTile, STATUS_STYLE } from "@/components/desempeno/kpi-tile";
import { DoseTrendChart } from "@/components/desempeno/dose-trend-chart";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

function scoreBand(score: number | null): { label: string; color: string; text: string } {
  if (score === null) return { label: "Sin datos suficientes", color: "hsl(var(--muted-foreground))", text: "text-muted-foreground" };
  if (score >= 85) return { label: "Desempeño sobresaliente", color: "hsl(var(--success))", text: "text-success" };
  if (score >= 70) return { label: "Desempeño adecuado", color: "hsl(var(--accent))", text: "text-accent" };
  if (score >= 50) return { label: "Requiere atención", color: "hsl(var(--warning))", text: "text-warning" };
  return { label: "Desempeño crítico", color: "hsl(var(--danger))", text: "text-danger" };
}

function ScoreGauge({ score }: { score: number | null }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const v = score ?? 0;
  const band = scoreBand(score);
  return (
    <svg viewBox="0 0 128 128" className="h-36 w-36" role="img" aria-label={`Índice de desempeño PR ${score ?? "sin datos"} de 100`}>
      <circle cx="64" cy="64" r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="12" />
      <circle
        cx="64" cy="64" r={r} fill="none" stroke={band.color} strokeWidth="12" strokeLinecap="round"
        strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 64 64)"
      />
      <text x="64" y="62" textAnchor="middle" className="fill-foreground" style={{ fontSize: 30, fontWeight: 600 }}>
        {score ?? "—"}
      </text>
      <text x="64" y="82" textAnchor="middle" className="fill-muted-foreground" style={{ fontSize: 11 }}>
        de 100
      </text>
    </svg>
  );
}

export default async function PanelDesempenoPR() {
  const perf = await computePrPerformance();
  const band = scoreBand(perf.score);
  const computed = new Date(perf.computedAt).toLocaleString("es-CL", {
    dateStyle: "long", timeStyle: "short", timeZone: "America/Santiago",
  });
  const overLimit = perf.criticalWorkers.filter((w) => w.body12m > 20 || w.lens12m > 20 || w.skin12m > 500);
  const priorities = perf.kpis.filter((k) => k.status === "red").concat(perf.kpis.filter((k) => k.status === "yellow"));
  const order: KpiStatus[] = ["green", "yellow", "red", "none"];

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 p-4 md:p-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Programa de Protección Radiológica</p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Panel de Desempeño PR</h1>
          <p className="text-sm text-muted-foreground">
            Hospital Dr. Hernán Henríquez Aravena · calculado el {computed}
            {perf.period && <> · dosimetría al {perf.period.label}</>}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/indicators" className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm hover:border-accent">
            <Download className="h-4 w-4" /> Indicadores detallados
          </Link>
          <Link href="/management-report" className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90">
            Informe de gestión <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Alerta de límite de dosis */}
      {overLimit.length > 0 && (
        <div className="flex gap-3 rounded-lg border border-danger/40 bg-danger-subtle p-4">
          <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
          <div className="text-sm">
            <p className="font-semibold text-danger">
              {overLimit.length === 1 ? "1 trabajador supera" : `${overLimit.length} trabajadores superan`} un límite de dosis anual (12 meses móviles)
            </p>
            <p className="mt-0.5 text-foreground/80">
              Verifique la lectura con el servicio de dosimetría, investigue la causa y, si se confirma, notifique a la autoridad (GSR Part 3 §3.83; DS 3/1985).
            </p>
            <ul className="mt-2 space-y-0.5">
              {overLimit.map((w) => (
                <li key={w.rut}>
                  <Link href={`/dosimetry/worker-history?rut=${encodeURIComponent(w.rut)}`} className="font-medium text-foreground underline-offset-2 hover:underline">
                    {w.name || w.rut}
                  </Link>
                  <span className="text-muted-foreground">
                    {w.service ? ` · ${w.service}` : ""} · Hp(10) {w.body12m} mSv · Hp(3) {w.lens12m} mSv · Hp(0,07) {w.skin12m} mSv
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Índice global + prioridades */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_1fr]">
        <section className="flex items-center gap-5 rounded-lg border border-border bg-surface p-5 shadow-sm">
          <ScoreGauge score={perf.score} />
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Índice global de desempeño</p>
            <p className={cn("text-lg font-semibold", band.text)}>{band.label}</p>
            <ul className="space-y-1 text-sm">
              {order.map((s) => (
                <li key={s} className="flex items-center gap-2">
                  <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_STYLE[s].dot)} />
                  <span className="w-6 tabular-nums font-medium">{perf.counts[s]}</span>
                  <span className="text-muted-foreground">{STATUS_STYLE[s].label}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Prioridades de acción</h2>
            <span className="text-xs text-muted-foreground">{priorities.length} indicadores fuera de meta</span>
          </div>
          {priorities.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todos los indicadores con datos están dentro de meta.</p>
          ) : (
            <ul className="divide-y divide-border">
              {priorities.slice(0, 6).map((k) => (
                <li key={k.id}>
                  <Link href={k.href} className="flex items-center gap-3 py-2 text-sm hover:text-accent">
                    <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", STATUS_STYLE[k.status].dot)} />
                    <span className="flex-1 truncate">{k.name}</span>
                    <span className="shrink-0 tabular-nums font-medium">
                      {k.value === null ? "—" : k.value.toLocaleString("es-CL")} {k.unit}
                    </span>
                    <span className="hidden shrink-0 text-xs text-muted-foreground md:inline">meta {k.target}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Tendencia de dosis */}
      <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Exposición ocupacional por trimestre</h2>
            <p className="text-xs text-muted-foreground">Dosis efectiva Hp(10) del período, por trabajador (últimos 8 trimestres)</p>
          </div>
          <Link href="/dosimetry/stats" className="text-xs font-medium text-accent hover:underline">Ver estadísticas de dosis →</Link>
        </div>
        <DoseTrendChart data={perf.doseSeries} />
      </section>

      {/* KPIs por categoría */}
      {KPI_CATEGORIES.map((cat) => {
        const list = perf.kpis.filter((k) => k.category === cat);
        if (!list.length) return null;
        return (
          <section key={cat} className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{cat}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {list.map((k) => <KpiTile key={k.id} k={k} />)}
            </div>
          </section>
        );
      })}

      {/* Módulos */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Módulos del sistema</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {MODULES.filter((m) => m.slug !== "desempeno").map((m) => {
            const Icon = m.icon;
            const count = m.sections.reduce((s, x) => s + x.links.length, 0);
            return (
              <Link key={m.slug} href={`/modulos/${m.slug}`}
                className="group flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 shadow-sm transition hover:border-accent/60 hover:shadow-md">
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent-subtle text-accent">
                  <Icon className="h-5 w-5" />
                </span>
                <p className="text-sm font-semibold text-foreground">{m.title}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground">{m.description}</p>
                <p className="mt-auto text-[11px] text-muted-foreground">{count} herramientas</p>
              </Link>
            );
          })}
        </div>
      </section>

      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Índice global: promedio de los indicadores con datos (conforme = 100, en alerta = 60, no conforme = 0). Límites de dosis según OIEA GSR Part 3
        (Anexo III) y niveles de referencia según OIEA GSG‑7. Los indicadores se calculan en tiempo real desde los registros del sistema.
      </p>
    </div>
  );
}
