"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SeccionRt, Esqueleto, EstadoVacio } from "@/components/radioterapia/rt-contexto";
import type { PoeRT } from "@/lib/rt-personal";

const fecha = (s: string | null) => (s ? s.split("-").reverse().join("-") : "—");

export default function Page() {
  const [datos, setDatos] = useState<{ poe: PoeRT[]; limites: { anual: number; investigacion: number } } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/radioterapia/personal").then((r) => r.json()).then((d) => (d.ok ? setDatos(d) : setError(d.error))).catch(() => setError("No se pudo cargar."));
  }, []);
  const hoy = new Date().toISOString().slice(0, 10);
  return (
    <SeccionRt titulo="Personal y dosimetría" guia={{
      que: "Personal ocupacionalmente expuesto (POE) del servicio con su dosis de los últimos 12 meses y la vigencia de su capacitación. Los datos se leen de Trabajadores, Dosimetría y Capacitación: no se ingresan de nuevo aquí.",
      cuando: "Revisar cada vez que llega el informe trimestral del laboratorio de dosimetría.",
      pasos: ["Si falta una persona, asigne el servicio 'Radioterapia' en Trabajadores.", "Una dosis de 12 meses sobre 6 mSv se investiga (nivel de investigación del servicio).", "El límite legal es 20 mSv/año promedio en 5 años (50 mSv en un año)."],
      normas: ["DS 3/1985 MINSAL", "OIEA GSR Part 3 · GSG‑7"],
    }}>
      {error ? <p className="text-sm text-danger">{error}</p> : !datos ? <Esqueleto /> : datos.poe.length === 0 ? (
        <EstadoVacio titulo="No hay POE de radioterapia en el sistema" texto="Ningún trabajador tiene asignado el servicio Radioterapia y no hay lecturas de dosimetría de ese departamento. Asígnelo en la ficha del trabajador para verlo aquí." accion={{ href: "/workers", label: "Ir a Trabajadores" }} />
      ) : (
        <section className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr><th className="px-4 py-2 font-medium">Trabajador</th><th className="px-2 py-2 font-medium">Cargo</th><th className="px-2 py-2 font-medium">Cat.</th>
                <th className="px-2 py-2 text-right font-medium">Último trimestre</th><th className="px-2 py-2 text-right font-medium">Dosis 12 meses</th><th className="px-2 py-2 font-medium">Capacitación vence</th><th className="px-4 py-2" /></tr>
            </thead>
            <tbody>
              {datos.poe.map((p) => {
                const d = p.dosis12;
                const cls = d == null ? "text-muted-foreground" : d > datos.limites.investigacion ? "text-danger font-semibold" : "text-foreground";
                const capVenc = p.capacitacionVence && p.capacitacionVence < hoy;
                return (
                  <tr key={p.rut} className="border-t border-border">
                    <td className="px-4 py-2"><span className="font-medium text-foreground">{p.nombre}</span><span className="block text-xs text-muted-foreground">{p.rut}{p.activo ? "" : " · inactivo"}</span></td>
                    <td className="px-2 py-2 text-foreground">{p.cargo ?? "—"}</td>
                    <td className="px-2 py-2 text-foreground">{p.categoria ?? "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-foreground">{p.ultimoTrimestre ? `${(p.dosisUltimo ?? 0).toFixed(2)} mSv` : "—"}<span className="block text-xs text-muted-foreground">{p.ultimoTrimestre ?? "sin lectura"}</span></td>
                    <td className={"px-2 py-2 text-right tabular-nums " + cls}>{d == null ? "—" : `${d.toFixed(2)} mSv`}</td>
                    <td className={"px-2 py-2 tabular-nums " + (capVenc ? "text-danger" : "text-foreground")}>{fecha(p.capacitacionVence)}</td>
                    <td className="px-4 py-2 text-right"><Link href={`/dosimetry/worker-history?rut=${encodeURIComponent(p.rut)}`} className="text-xs font-medium text-accent hover:underline">Historial</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </SeccionRt>
  );
}
