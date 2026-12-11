"use client";

/**
 * Tendencias del CC: una mini‑gráfica por prueba con la deriva estimada por
 * regresión lineal y, si existe, el tiempo hasta alcanzar la tolerancia.
 * Detecta derivas lentas (p. ej. salida que baja 0,1 %/semana) antes de que
 * un control quede fuera de tolerancia.
 */
import { useEffect, useMemo, useState } from "react";
import { LineChart, Line, ResponsiveContainer, ReferenceArea, YAxis, Tooltip } from "recharts";
import { PaginaLinac, EstadoVacio, Esqueleto } from "@/components/radioterapia/rt-contexto";
import { evaluarFila, SEMAFORO_UI } from "@/lib/rt-qc";

function deriva(puntos: { t: number; y: number }[]) {
  if (puntos.length < 3) return null;
  const n = puntos.length;
  const mx = puntos.reduce((s, p) => s + p.t, 0) / n;
  const my = puntos.reduce((s, p) => s + p.y, 0) / n;
  const sxx = puntos.reduce((s, p) => s + (p.t - mx) ** 2, 0);
  if (sxx === 0) return null;
  const b = puntos.reduce((s, p) => s + (p.t - mx) * (p.y - my), 0) / sxx;
  return { pendiente: b, a: my - b * mx };
}

function Tendencias({ unitId }: { unitId: number }) {
  const [list, setList] = useState<any[] | null>(null);
  useEffect(() => { fetch("/api/linac/qc?linacId=" + unitId).then((r) => r.json()).then((d) => setList(d.tests || [])).catch(() => setList([])); }, [unitId]);
  const series = useMemo(() => {
    const g = new Map<string, any[]>();
    for (const r of list ?? []) {
      if (r.obtained_value == null || !Number.isFinite(parseFloat(r.obtained_value))) continue;
      const k = `${r.test_name}${r.energy ? ` · ${r.energy}` : ""}`;
      g.set(k, [...(g.get(k) ?? []), r]);
    }
    return Array.from(g.entries()).map(([nombre, filas]) => {
      filas.sort((a, b) => String(a.test_date).localeCompare(String(b.test_date)));
      const ult = filas[filas.length - 1];
      const ev = evaluarFila(ult);
      const e = parseFloat(ult.expected_value ?? ult.baseline_value);
      const pts = filas.map((f) => ({ t: Date.parse(String(f.test_date).slice(0, 10)) / 86400000, y: parseFloat(f.obtained_value) }));
      const reg = deriva(pts);
      let limite: [number, number] | null = null;
      if (Number.isFinite(e) && ev.tolerancia) limite = ev.modo === "relativa" ? [e * (1 - ev.tolerancia / 100), e * (1 + ev.tolerancia / 100)] : [e - ev.tolerancia, e + ev.tolerancia];
      let diasHastaLimite: number | null = null;
      if (reg && limite && Math.abs(reg.pendiente) > 1e-9) {
        const tUlt = pts[pts.length - 1]!.t;
        const yProy = reg.a + reg.pendiente * tUlt;
        const obj = reg.pendiente > 0 ? limite[1] : limite[0];
        const dd = (obj - yProy) / reg.pendiente;
        if (dd > 0 && dd < 730) diasHastaLimite = Math.round(dd);
      }
      const por30 = reg ? reg.pendiente * 30 : null;
      return { nombre, filas, ult, ev, limite, por30, diasHastaLimite, unidad: ult.unit, datos: filas.map((f) => ({ f: String(f.test_date).slice(0, 10), y: parseFloat(f.obtained_value) })) };
    }).sort((a, b) => (a.diasHastaLimite ?? 1e9) - (b.diasHastaLimite ?? 1e9));
  }, [list]);

  if (list === null) return <Esqueleto />;
  if (!series.length) return <EstadoVacio titulo="Aún no hay mediciones numéricas" texto="Registre controles con valor obtenido en Control de calidad para ver su tendencia." accion={{ href: "/linac/qc", label: "Ir a Control de calidad" }} />;
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {series.map((s) => (
        <section key={s.nombre} className="rounded-lg border border-border bg-surface p-3">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-medium text-foreground">{s.nombre}</h2>
            <span className={"shrink-0 rounded px-1.5 py-0.5 text-xs font-medium " + SEMAFORO_UI[s.ev.semaforo].chip}>{SEMAFORO_UI[s.ev.semaforo].label}</span>
          </div>
          <p className="text-xs text-muted-foreground">{s.filas.length} mediciones · última {String(s.ult.test_date).slice(0, 10).split("-").reverse().join("-")}</p>
          <div className="mt-2 h-24">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={s.datos} margin={{ top: 4, right: 4, left: 4, bottom: 4 }}>
                <YAxis hide domain={["auto", "auto"]} />
                <Tooltip contentStyle={{ fontSize: 12 }} labelFormatter={(_, p) => (p?.[0]?.payload?.f ?? "")} />
                {s.limite ? <ReferenceArea y1={s.limite[0]} y2={s.limite[1]} fill="hsl(var(--success))" fillOpacity={0.1} /> : null}
                <Line isAnimationActive={false} type="monotone" dataKey="y" name="Obtenido" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-xs text-foreground">
            {s.por30 === null ? "Se necesitan 3 mediciones para estimar la deriva." : `Deriva: ${s.por30 > 0 ? "+" : ""}${s.por30.toFixed(2)} ${s.ev.modo === "relativa" ? (s.unidad || "") : s.unidad || ""} cada 30 días.`}
            {s.diasHastaLimite !== null ? <span className="font-medium text-warning"> Alcanzaría la tolerancia en ~{s.diasHastaLimite} días.</span> : null}
          </p>
        </section>
      ))}
    </div>
  );
}

export default function Page() {
  return (
    <PaginaLinac titulo="Tendencias del control de calidad" guia={{
      que: "Evolución de cada prueba en el tiempo, con la franja de tolerancia y la deriva estimada. Las pruebas más próximas a salir de tolerancia aparecen primero.",
      cuando: "Revisión mensual del físico médico, y siempre que un control diario quede cerca del límite.",
      normas: ["AAPM TG‑142 §II.D (análisis de tendencias)", "AAPM TG‑218 (control estadístico de procesos)"],
    }}>
      {({ unitId }) => <Tendencias unitId={unitId} />}
    </PaginaLinac>
  );
}
