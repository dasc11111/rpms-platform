"use client";

/**
 * Instrumentos de dosimetría del servicio, leídos del inventario general de
 * Instrumentos (con su última calibración). Antes esta página esperaba una
 * lista que la API nunca devolvía y quedaba vacía.
 */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SeccionRt, Esqueleto, EstadoVacio } from "@/components/radioterapia/rt-contexto";

const fecha = (s: unknown) => (s ? String(s).slice(0, 10).split("-").reverse().join("-") : "—");
const esRT = (i: any) => /radioter|b[uú]nker|linac|acelerador/i.test(`${i.service ?? ""} ${i.location ?? ""} ${i.name ?? ""}`);

export default function Page() {
  const [lista, setLista] = useState<any[] | null>(null);
  const [soloRT, setSoloRT] = useState(true);
  const [q, setQ] = useState("");
  useEffect(() => {
    fetch("/api/instruments").then((r) => r.json()).then((d) => setLista(d.instruments || [])).catch(() => setLista([]));
  }, []);
  const hoy = new Date().toISOString().slice(0, 10);
  const hayRT = (lista ?? []).some(esRT);
  const filas = useMemo(() => (lista ?? [])
    .filter((i) => !soloRT || !hayRT || esRT(i))
    .filter((i) => !q || `${i.code} ${i.name} ${i.brand} ${i.model} ${i.serial_number}`.toLowerCase().includes(q.toLowerCase())), [lista, soloRT, q, hayRT]);

  return (
    <SeccionRt titulo="Instrumentos de medición" guia={{
      que: "Cámaras de ionización, electrómetros, arreglos de detectores y monitores usados en el CC y la PR del acelerador, con el estado de su calibración. Se administran en el módulo Instrumentos; aquí solo se consultan.",
      cuando: "Antes de cada medición de referencia: una medición con instrumento vencido no es trazable.",
      pasos: ["Registre o actualice el instrumento y su certificado en Instrumentos.", "Asigne el servicio 'Radioterapia' para que aparezca en este filtro.", "Al registrar un CC, elija el instrumento: el sistema avisa si está vencido."],
      normas: ["OIEA TRS‑398 / TRS‑469 (calibración en LSCD)", "Recalibración de cámara y electrómetro: cada 2 años como máximo"],
    }} derecha={<Link href="/instruments" className="rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground hover:bg-muted">Abrir Instrumentos</Link>}>
      {lista === null ? <Esqueleto /> : lista.length === 0 ? (
        <EstadoVacio titulo="No hay instrumentos en el inventario" texto="Registre cámaras, electrómetros y monitores en el módulo Instrumentos con su certificado de calibración." accion={{ href: "/instruments", label: "Ir a Instrumentos" }} />
      ) : (
        <section className="rounded-lg border border-border bg-surface">
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2.5">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por código, nombre, marca o serie" className="w-full max-w-sm rounded-md border border-border bg-background px-2.5 py-1.5 text-sm" data-rpms-linker="off" />
            {hayRT ? (
              <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={soloRT} onChange={(e) => setSoloRT(e.target.checked)} /> Solo radioterapia</label>
            ) : <span className="text-xs text-muted-foreground">Ningún instrumento tiene asignado el servicio Radioterapia: se muestran todos.</span>}
            <span className="ml-auto text-xs text-muted-foreground">{filas.length} instrumento(s)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr><th className="px-4 py-2 font-medium">Instrumento</th><th className="px-2 py-2 font-medium">Marca / modelo / serie</th><th className="px-2 py-2 font-medium">Servicio</th><th className="px-2 py-2 font-medium">Última calibración</th><th className="px-2 py-2 font-medium">Vence</th><th className="px-4 py-2 font-medium">Estado</th></tr>
              </thead>
              <tbody>
                {filas.map((i) => {
                  const v = i.last_calibration_expiry ? String(i.last_calibration_expiry).slice(0, 10) : null;
                  const dias = v ? Math.round((Date.parse(v) - Date.parse(hoy)) / 86400000) : null;
                  const est = !v ? { l: "Sin calibración", c: "bg-muted text-muted-foreground" } : dias! < 0 ? { l: `Vencida hace ${-dias!} d`, c: "bg-danger/10 text-danger" } : dias! <= 60 ? { l: `Vence en ${dias} d`, c: "bg-warning/15 text-warning" } : { l: "Vigente", c: "bg-success/10 text-success" };
                  return (
                    <tr key={i.id} className="border-t border-border">
                      <td className="px-4 py-2"><span className="font-medium text-foreground">{i.name}</span><span className="block text-xs text-muted-foreground">{i.code}{i.type_name ? ` · ${i.type_name}` : ""}</span></td>
                      <td className="px-2 py-2 text-foreground">{[i.brand, i.model].filter(Boolean).join(" ") || "—"}<span className="block text-xs text-muted-foreground">{i.serial_number || ""}</span></td>
                      <td className="px-2 py-2 text-foreground">{i.service || "—"}</td>
                      <td className="px-2 py-2 tabular-nums text-foreground">{fecha(i.last_calibration_date)}<span className="block text-xs text-muted-foreground">{i.last_calibration_certificate || ""}</span></td>
                      <td className="px-2 py-2 tabular-nums text-foreground">{fecha(v)}</td>
                      <td className="px-4 py-2"><span className={"rounded px-1.5 py-0.5 text-xs font-medium " + est.c}>{est.l}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </SeccionRt>
  );
}
