"use client";

/**
 * Programa TECDOC‑602 didáctico: por tipo de equipo, cada prueba con su
 * esquema, procedimiento, criterio y el POE del servicio en PDF (con vista
 * previa antes de subir y visor embebido).
 */
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import { ChevronDown, ChevronRight, ClipboardCheck, ExternalLink, GraduationCap } from "lucide-react";
import {
  TIPOS_EQUIPO, FRECUENCIAS, ORDEN_FRECUENCIAS, pruebasDeTipo, prueba as buscarPrueba, toleranciasEfectivas,
  type Prueba, type TipoEquipo,
} from "@/lib/qc-tecdoc";
import { Guia } from "./registrar";
import { PdfConVistaPrevia } from "./pdf-vista-previa";

const ETAPAS = [
  { t: "1 · Aceptación", d: "Al recibir el equipo o tras una reparación mayor: se comprueba que cumple la especificación del fabricante (el TECDOC recomienda que lo haga un físico con el proveedor presente)." },
  { t: "2 · Referencia", d: "Con el equipo aceptado se miden los valores de línea base (sensibilidad, fondo, resolución, uniformidad…) contra los que se compararán los controles de rutina." },
  { t: "3 · Rutina", d: "Controles operacionales diarios antes de los pacientes y controles periódicos; los resultados se comparan con la línea base y la tolerancia, y se registra la acción correctiva." },
];

export function ProgramaQC() {
  const sp = useSearchParams();
  const router = useRouter();
  const pr = sp.get("prueba") ? buscarPrueba(sp.get("prueba")!) : null;
  const tipo = (sp.get("tipo") as TipoEquipo) ?? pr?.tipos[0] ?? "gammacamara";
  const [abierta, setAbierta] = React.useState<string | null>(pr?.codigo ?? null);
  const t = TIPOS_EQUIPO.find((x) => x.id === tipo) ?? TIPOS_EQUIPO[0]!;
  const pruebas = pruebasDeTipo(t.id);

  React.useEffect(() => {
    if (pr) document.getElementById(`p-${pr.codigo}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [pr]);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 md:px-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Programa y procedimientos</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Qué controla el OIEA IAEA‑TECDOC‑602 en cada equipo, con qué frecuencia y cómo. Cada prueba tiene un esquema del montaje y un
          espacio para el procedimiento operativo (POE) del servicio en PDF.
        </p>
      </div>

      <section className="grid gap-3 md:grid-cols-3">
        {ETAPAS.map((e) => (
          <div key={e.t} className="rounded-lg border border-border bg-surface p-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground"><GraduationCap className="h-4 w-4 text-primary" />{e.t}</p>
            <p className="mt-1 text-sm text-muted-foreground">{e.d}</p>
          </div>
        ))}
      </section>

      <details className="rounded-lg border border-border bg-surface p-4">
        <summary className="cursor-pointer text-sm font-semibold">Programa de garantía de calidad del servicio (documento general)</summary>
        <div className="mt-3">
          <PdfConVistaPrevia module="qc-tecdoc" ownerType="programa" ownerId="general" titulo="Programa de GC de instrumentos" unico
            vacio="Sube el programa de garantía de calidad de medicina nuclear del hospital. Verás la vista previa antes de confirmar." />
        </div>
      </details>

      <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="space-y-1 lg:sticky lg:top-4 lg:self-start" aria-label="Tipos de equipo">
          {TIPOS_EQUIPO.map((x) => (
            <button key={x.id} onClick={() => router.replace(`/quality-control/programa?tipo=${x.id}`)}
              className={clsx("block w-full rounded-md px-3 py-2 text-left text-sm", x.id === t.id ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
              <span className="block font-medium">{x.corto}</span>
              <span className={clsx("block text-xs", x.id === t.id ? "text-primary-foreground/80" : "text-muted-foreground")}>{x.capitulo} · {pruebasDeTipo(x.id).length} pruebas</span>
            </button>
          ))}
        </nav>

        <div className="space-y-5">
          <div className="rounded-lg border border-border bg-surface p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-primary">{t.capitulo}</p>
            <h2 className="text-lg font-semibold text-foreground">{t.nombre}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t.descripcion} Fuente de referencia habitual: {t.fuenteRef}.</p>
            {t.id === "spect" ? <p className="mt-2 text-sm text-muted-foreground">Incluye todos los controles de la gammacámara planar más los específicos de tomografía (cap. 8).</p> : null}
            {t.id === "petct" ? <p className="mt-2 rounded-md bg-warning-subtle px-3 py-2 text-sm text-warning">El TECDOC‑602 (1991) no cubre PET/CT. Estas pruebas siguen la guía OIEA Human Health Series No. 1 y la especificación del fabricante.</p> : null}
            {t.id === "activimetro" ? (
              <p className="mt-2 text-sm text-muted-foreground">Precisión/exactitud, linealidad, fondo y geometría se registran en el <Link href="/quality-control/activimetro" className="font-medium text-primary hover:underline">módulo del activímetro (Anexo QA 08)</Link>; aquí se agregan la inspección y la reproducibilidad diaria (2.4.1).</p>
            ) : null}
          </div>

          {ORDEN_FRECUENCIAS.map((fr) => {
            const items = pruebas.filter((p) => p.frecuencia === fr);
            if (!items.length) return null;
            return (
              <section key={fr}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{FRECUENCIAS[fr].label} <span className="font-normal normal-case">· {FRECUENCIAS[fr].nota}</span></h3>
                <div className="space-y-2">
                  {items.map((p) => <TarjetaPrueba key={p.codigo} p={p} abierta={abierta === p.codigo} onToggle={() => setAbierta(abierta === p.codigo ? null : p.codigo)} />)}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TarjetaPrueba({ p, abierta, onToggle }: { p: Prueba; abierta: boolean; onToggle: () => void }) {
  return (
    <article id={`p-${p.codigo}`} className={clsx("scroll-mt-4 rounded-lg border bg-surface", abierta ? "border-primary/40" : "border-border")}>
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={abierta}>
        {abierta ? <ChevronDown className="h-4 w-4 text-primary" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        <span className="min-w-0 flex-1">
          <span className="text-sm font-semibold text-foreground">{p.nombre}</span>
          {p.bloqueante ? <span className="ml-1.5 rounded bg-danger/10 px-1 text-[10px] font-medium text-danger">crítica</span> : null}
          <span className="block text-xs text-muted-foreground">TECDOC {p.seccion} · {p.criterio}</span>
        </span>
      </button>
      {abierta ? (
        <div className="grid gap-5 border-t border-border p-4 xl:grid-cols-[400px_minmax(0,1fr)]">
          <div className="space-y-3">
            <p className="text-sm">{p.objetivo}</p>
            <Guia p={p} tol={toleranciasEfectivas(p, null)} />
            {p.externo ? (
              <Link href={p.externo.href} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Registrar en el módulo del activímetro <ExternalLink className="h-4 w-4" /></Link>
            ) : (
              <Link href={`/quality-control/registrar`} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"><ClipboardCheck className="h-4 w-4 text-primary" />Registrar esta prueba</Link>
            )}
          </div>
          <div>
            <PdfConVistaPrevia module="qc-tecdoc" ownerType="procedimiento" ownerId={p.codigo} titulo="Procedimiento operativo (POE) del servicio" unico
              descripcion={`POE ${p.nombre}`} alto="70vh"
              vacio="Aún no hay POE para esta prueba. Súbelo en PDF: verás la vista previa antes de confirmar y luego quedará visible aquí para todo el equipo." />
          </div>
        </div>
      ) : null}
    </article>
  );
}
