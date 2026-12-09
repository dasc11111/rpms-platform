"use client";
import {
  Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { DoseQuarterPoint } from "@/lib/pr-kpis";
import { TRIMESTRES, parseTrimestre } from "@/lib/trimestres";
import { TrimestreLeyenda, TrimestreTick } from "@/components/dosimetry/trimestre";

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
    <div className="h-[284px] w-full">
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 14, left: -8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="label" tick={<TrimestreTick />} interval={0} tickLine={false} axisLine={false} />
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
          <Bar yAxisId="c" dataKey="collective" name="Dosis colectiva" fill="#CBD5DC" radius={[3, 3, 0, 0]} maxBarSize={44} isAnimationActive={false}>
            {data.map((d) => {
              const t = TRIMESTRES[parseTrimestre(d.quarter) ?? 1];
              return <Cell key={`${d.year}-${d.quarter}`} fill={t.fill} fillOpacity={0.55} stroke={t.strong} strokeOpacity={0.8} />;
            })}
          </Bar>
          <Line yAxisId="d" type="monotone" dataKey="max" name="Dosis máxima trimestral" stroke={WARN} strokeWidth={2} dot={{ r: 3 }} />
          <Line yAxisId="d" type="monotone" dataKey="mean" name="Dosis media trimestral" stroke={ACCENT} strokeWidth={2} dot={{ r: 3 }} />
          <ReferenceLine yAxisId="d" y={1.6} stroke={WARN} strokeDasharray="4 4"
            label={{ value: "Nivel de investigación 1,6 mSv", position: "insideTopRight", fontSize: 10, fill: WARN }} />
        </ComposedChart>
      </ResponsiveContainer>
      <TrimestreLeyenda className="mt-1 justify-center" />
    </div>
  );
}
