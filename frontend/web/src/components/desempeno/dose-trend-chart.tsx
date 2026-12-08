"use client";
import {
  Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { DoseQuarterPoint } from "@/lib/pr-kpis";

const ACCENT = "hsl(var(--accent))";
const WARN = "hsl(var(--warning))";
const MUTED = "hsl(var(--muted-foreground))";

/** Tendencia trimestral de la exposición ocupacional (datos reales de dosimetry_quarterly). */
export function DoseTrendChart({ data }: { data: DoseQuarterPoint[] }) {
  if (!data.length) {
    return (
      <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
        Aún no hay registros trimestrales de dosis.
      </div>
    );
  }
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: MUTED }} tickLine={false} axisLine={false} />
          <YAxis yAxisId="d" tick={{ fontSize: 11, fill: MUTED }} tickLine={false} axisLine={false} width={44}
            tickFormatter={(v) => `${v}`} label={{ value: "mSv", angle: -90, position: "insideLeft", fontSize: 11, fill: MUTED }} />
          <YAxis yAxisId="c" orientation="right" tick={{ fontSize: 11, fill: MUTED }} tickLine={false} axisLine={false} width={44} />
          <Tooltip
            contentStyle={{ borderRadius: 8, border: "1px solid hsl(var(--border))", fontSize: 12 }}
            formatter={(v: number, name: string) => [name === "Dosis colectiva" ? `${v} mSv·persona` : `${v} mSv`, name]}
            labelFormatter={(l, p) => {
              const w = (p?.[0]?.payload as DoseQuarterPoint | undefined)?.workers;
              return `${l}${w ? ` · ${w} POE` : ""}`;
            }}
          />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: "hsl(var(--foreground))" }}>{v}</span>} />
          <Bar yAxisId="c" dataKey="collective" name="Dosis colectiva" fill="hsl(var(--accent) / 0.18)" stroke={ACCENT} strokeOpacity={0.4} radius={[3, 3, 0, 0]} />
          <Line yAxisId="d" type="monotone" dataKey="max" name="Dosis máxima trimestral" stroke={WARN} strokeWidth={2} dot={{ r: 3 }} />
          <Line yAxisId="d" type="monotone" dataKey="mean" name="Dosis media trimestral" stroke={ACCENT} strokeWidth={2} dot={{ r: 3 }} />
          <ReferenceLine yAxisId="d" y={1.6} stroke={WARN} strokeDasharray="4 4"
            label={{ value: "Nivel de investigación 1,6 mSv", position: "insideTopRight", fontSize: 10, fill: WARN }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
