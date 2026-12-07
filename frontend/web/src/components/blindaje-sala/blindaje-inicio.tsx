"use client";

import * as React from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { Button, Card, CardContent } from "@/components/ui";
import { disenoVacio } from "@/lib/blindaje-linac-wizard";
import { disenoSalaVacio, NOMBRE_NUEVO, type ModalidadSala } from "@/lib/blindaje-sala-wizard";
import { LinacWizardApp } from "../blindaje-linac/linac-wizard-app";
import { SalaWizardApp } from "./sala-wizard-app";

type Modalidad = "linac" | ModalidadSala;

interface FilaDiseno {
  id: number;
  name: string;
  modality: Modalidad | null;
  energy_mv: string | null;
  status: string;
  current_step: number;
  updated_at: string;
}

const TIPOS: { valor: Modalidad; titulo: string; texto: string; norma: string; pasos: number }[] = [
  { valor: "linac", titulo: "Búnker de acelerador lineal", texto: "Barreras primarias y secundarias, laberinto, puerta y neutrones.", norma: "NCRP 151 · IAEA SRS 47", pasos: 7 },
  { valor: "rx", titulo: "Rayos X y tomografía", texto: "Radiología general, tórax, R&F, mamografía, angiografía y TC (CTDI₁₀₀, DLP o isodosis).", norma: "NCRP 147", pasos: 6 },
  { valor: "mn", titulo: "Medicina nuclear", texto: "PET (captación y tomógrafo, 511 keV) y I-131 (laboratorio y sala de desechos).", norma: "AAPM TG-108 · TVL I-131", pasos: 6 },
  { valor: "braqui", titulo: "Braquiterapia", texto: "Alta y baja tasa con cobalto-60 o iridio-192, criterio semanal e instantáneo.", norma: "IAEA SRS 47 · NCRP 151", pasos: 6 },
];

const ETIQUETA: Record<Modalidad, string> = { linac: "Búnker LINAC", rx: "Rayos X / TC", mn: "Medicina nuclear", braqui: "Braquiterapia" };
const ESTADOS: Record<string, string> = { borrador: "Borrador", en_revision: "En revisión", aprobado: "Aprobado" };

export function BlindajeInicio() {
  const [lista, setLista] = React.useState<FilaDiseno[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [abierto, setAbierto] = React.useState<{ id: number; modalidad: Modalidad } | null>(null);
  const [creando, setCreando] = React.useState<Modalidad | null>(null);
  const [filtro, setFiltro] = React.useState<Modalidad | "todas">("todas");

  const cargar = React.useCallback(() => {
    fetch("/api/blindaje/linac-designs")
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) throw new Error(j.error);
        setLista(j.designs);
        setError(null);
      })
      .catch((e) => setError(e?.message || "No se pudieron cargar los diseños."));
  }, []);
  React.useEffect(() => { cargar(); }, [cargar]);

  const crear = async (m: Modalidad) => {
    setCreando(m);
    try {
      const data = m === "linac" ? { ...disenoVacio(), general: { ...disenoVacio().general, nombre: "Nuevo búnker LINAC" } } : disenoSalaVacio(m);
      const name = m === "linac" ? "Nuevo búnker LINAC" : NOMBRE_NUEVO[m];
      const j = await fetch("/api/blindaje/linac-designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, modality: m, energy_mv: m === "linac" ? disenoVacio().general.energiaMV : null, data }),
      }).then((r) => r.json());
      if (!j.ok) throw new Error(j.error);
      setAbierto({ id: j.design.id, modalidad: m });
    } catch (e) {
      setError((e as Error)?.message || "No se pudo crear el diseño.");
    } finally {
      setCreando(null);
    }
  };

  const eliminar = async (id: number, nombre: string) => {
    if (!window.confirm(`¿Eliminar el diseño «${nombre}»? Esta acción no se puede deshacer.`)) return;
    await fetch(`/api/blindaje/linac-designs?id=${id}`, { method: "DELETE" });
    cargar();
  };

  const volver = () => { setAbierto(null); cargar(); };

  if (abierto) {
    return abierto.modalidad === "linac"
      ? <LinacWizardApp key={abierto.id} disenoId={abierto.id} onVolver={volver} />
      : <SalaWizardApp key={abierto.id} disenoId={abierto.id} modalidad={abierto.modalidad} onVolver={volver} />;
  }

  const filas = (lista || []).filter((f) => filtro === "todas" || (f.modality || "linac") === filtro);

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-accent">Protección radiológica · Diseño de instalaciones</p>
        <h1 className="text-2xl font-semibold tracking-tight">Diseño de blindaje</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Elija el tipo de instalación y avance paso a paso: cada asistente explica qué hacer, calcula automáticamente con las fórmulas a la vista,
          muestra la sala en 3D y genera el registro de diseño en Excel o PDF.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TIPOS.map((t) => (
          <Card key={t.valor}>
            <CardContent className="flex h-full flex-col gap-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.norma}</div>
              <div className="font-semibold">{t.titulo}</div>
              <p className="flex-1 text-sm text-muted-foreground">{t.texto}</p>
              <Button onClick={() => crear(t.valor)} loading={creando === t.valor} disabled={creando !== null}>+ Nuevo diseño · {t.pasos} pasos</Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Mis diseños</h2>
            <div className="flex flex-wrap gap-1">
              {(["todas", "linac", "rx", "mn", "braqui"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFiltro(m)}
                  className={clsx("rounded-full border px-3 py-1 text-xs", filtro === m ? "border-accent bg-accent text-accent-foreground" : "border-border hover:bg-muted")}
                >
                  {m === "todas" ? "Todos" : ETIQUETA[m]}
                </button>
              ))}
            </div>
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
          {lista === null && !error && <p className="text-sm text-muted-foreground">Cargando…</p>}
          {lista && filas.length === 0 && <p className="text-sm text-muted-foreground">Aún no hay diseños{filtro !== "todas" ? " de este tipo" : ""}. Cree uno arriba para comenzar.</p>}
          {filas.length > 0 && (
            <div className="divide-y divide-border rounded-md border border-border">
              {filas.map((f) => {
                const m = (f.modality || "linac") as Modalidad;
                const total = m === "linac" ? 7 : 6;
                return (
                  <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <button type="button" className="text-left" onClick={() => setAbierto({ id: f.id, modalidad: m })}>
                      <div className="font-medium hover:underline">{f.name}</div>
                      <div className="text-xs text-muted-foreground">
                        <span className="mr-1 rounded bg-muted px-1.5 py-0.5 font-medium text-foreground">{ETIQUETA[m]}</span>
                        {m === "linac" && f.energy_mv ? `${f.energy_mv} MV · ` : ""}Paso {Math.min(f.current_step, total)} de {total} · {ESTADOS[f.status] || f.status} · actualizado {new Date(f.updated_at).toLocaleString("es-CL")}
                      </div>
                    </button>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setAbierto({ id: f.id, modalidad: m })}>Abrir</Button>
                      <Button size="sm" variant="ghost" onClick={() => eliminar(f.id, f.name)}>Eliminar</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        Los proyectos creados antes de estos asistentes siguen disponibles en el <Link className="underline" href="/blindaje/avanzado">módulo avanzado de blindaje</Link>.
      </p>
    </div>
  );
}
