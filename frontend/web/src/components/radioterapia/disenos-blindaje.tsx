"use client";

/** Diseños de búnker LINAC hechos en el módulo Blindaje (se leen, no se duplican). */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Boxes, ArrowRight } from "lucide-react";

export function DisenosBlindaje() {
  const [lista, setLista] = useState<any[] | null>(null);
  useEffect(() => {
    fetch("/api/blindaje/linac-designs").then((r) => r.json())
      .then((d) => setLista((d.designs || []).filter((x: any) => (x.modality || "linac") === "linac")))
      .catch(() => setLista([]));
  }, []);
  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground"><Boxes className="h-4 w-4 text-accent" /> Cálculos de blindaje del búnker (NCRP 151)</h2>
          <p className="text-xs text-muted-foreground">Vienen del módulo Blindaje: el cálculo se hace una sola vez allí y aquí se consulta.</p>
        </div>
        <Link href="/blindaje" className="inline-flex items-center gap-1 rounded-md border border-accent/40 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/5">
          Abrir asistente de blindaje <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {lista === null ? <div className="mt-3 h-10 animate-pulse rounded bg-muted" /> : lista.length ? (
        <ul className="mt-3 divide-y divide-border text-sm">
          {lista.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="font-medium text-foreground">{x.name}</span>
              {x.energy_mv ? <span className="text-muted-foreground">{x.energy_mv} MV</span> : null}
              <span className={"rounded px-1.5 py-0.5 text-xs font-medium " + (x.status === "borrador" ? "bg-warning/15 text-warning" : "bg-success/10 text-success")}>
                {x.status === "borrador" ? `Borrador · paso ${x.current_step ?? 1} de 7` : x.status}
              </span>
              <span className="ml-auto text-xs text-muted-foreground">Actualizado {String(x.updated_at ?? "").slice(0, 10).split("-").reverse().join("-")}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-muted-foreground">Aún no hay cálculos de búnker LINAC. Créelo en el asistente de blindaje.</p>}
    </section>
  );
}
