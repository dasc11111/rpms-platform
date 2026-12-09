"use client";

import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";

export function GraficoI131({ serie }: { serie: { mes: string; n: number; mci: number }[] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer>
        <ComposedChart data={serie} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
          <YAxis yAxisId="n" allowDecimals={false} tick={{ fontSize: 11 }} />
          <YAxis yAxisId="mci" orientation="right" tick={{ fontSize: 11 }} unit=" mCi" width={70} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar yAxisId="n" dataKey="n" name="Terapias" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
          <Line yAxisId="mci" dataKey="mci" name="Actividad total (mCi)" stroke="hsl(var(--warning))" strokeWidth={2} dot={{ r: 3 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
