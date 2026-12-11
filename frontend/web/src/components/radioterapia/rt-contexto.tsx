"use client";

/**
 * Piezas comunes de las páginas de Radioterapia: cabecera didáctica (qué es,
 * cuándo se hace y qué norma lo pide), selector del acelerador y de la
 * instalación (recordados entre páginas) y estados vacíos con el primer paso.
 */
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BookOpen, ChevronDown } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";

const CLAVE_LINAC = "rpms.rt.linac";
const CLAVE_INST = "rpms.rt.instalacion";

function leer(clave: string): number | null {
  try { const v = Number(localStorage.getItem(clave)); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; }
}
function guardar(clave: string, v: number) {
  try { localStorage.setItem(clave, String(v)); } catch { /* sin almacenamiento */ }
}

export function useUnidadLinac() {
  const [unidades, setUnidades] = useState<any[]>([]);
  const [id, setIdState] = useState<number | null>(null);
  const [cargando, setCargando] = useState(true);
  const recargar = useCallback(async () => {
    try {
      const res = await fetch("/api/linac");
      const data = await res.json();
      const lista: any[] = data.ok ? data.units || [] : [];
      setUnidades(lista);
      setIdState((actual) => {
        const pref = actual ?? leer(CLAVE_LINAC);
        return lista.some((u) => u.id === pref) ? pref : lista[0]?.id ?? null;
      });
    } finally { setCargando(false); }
  }, []);
  useEffect(() => { recargar(); }, [recargar]);
  const setId = (v: number) => { setIdState(v); guardar(CLAVE_LINAC, v); };
  return { unidades, id, unidad: unidades.find((u) => u.id === id) ?? null, setId, recargar, cargando };
}

export function useInstalacionRt() {
  const [instalaciones, setInstalaciones] = useState<any[]>([]);
  const [id, setIdState] = useState<number | null>(null);
  const [cargando, setCargando] = useState(true);
  const recargar = useCallback(async () => {
    try {
      const res = await fetch("/api/radioterapia");
      const data = await res.json();
      const lista: any[] = data.ok ? data.facilities || [] : [];
      setInstalaciones(lista);
      setIdState((actual) => {
        const pref = actual ?? leer(CLAVE_INST);
        return lista.some((f) => f.id === pref) ? pref : lista[0]?.id ?? null;
      });
    } finally { setCargando(false); }
  }, []);
  useEffect(() => { recargar(); }, [recargar]);
  const setId = (v: number) => { setIdState(v); guardar(CLAVE_INST, v); };
  return { instalaciones, id, instalacion: instalaciones.find((f) => f.id === id) ?? null, setId, recargar, cargando };
}

export function nombreLinac(u: any): string {
  if (!u) return "Acelerador";
  return [u.brand, u.model].filter(Boolean).join(" ") + (u.room ? ` · ${u.room}` : "");
}

const selectCls = "rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground";

export function SelectorLinac({ ctx }: { ctx: ReturnType<typeof useUnidadLinac> }) {
  if (ctx.unidades.length <= 1) {
    return ctx.unidad ? <span className="rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground">{nombreLinac(ctx.unidad)}</span> : null;
  }
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      Acelerador
      <select className={selectCls} value={ctx.id ?? ""} onChange={(e) => ctx.setId(Number(e.target.value))}>
        {ctx.unidades.map((u) => <option key={u.id} value={u.id}>{nombreLinac(u)}</option>)}
      </select>
    </label>
  );
}

export function SelectorInstalacion({ ctx }: { ctx: ReturnType<typeof useInstalacionRt> }) {
  if (ctx.instalaciones.length <= 1) {
    return ctx.instalacion ? <span className="rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground">{ctx.instalacion.name}</span> : null;
  }
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      Instalación
      <select className={selectCls} value={ctx.id ?? ""} onChange={(e) => ctx.setId(Number(e.target.value))}>
        {ctx.instalaciones.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
    </label>
  );
}

export interface Guia {
  /** Qué es, en una frase. */
  que: string;
  /** Cuándo o cada cuánto se hace. */
  cuando?: string;
  /** Pasos prácticos. */
  pasos?: string[];
  /** Normas de referencia. */
  normas?: string[];
}

/** Cabecera de página con guía rápida plegable. */
export function SeccionRt({ titulo, guia, derecha, children }: { titulo: string; guia?: Guia; derecha?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1400px] space-y-4 px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-xl font-semibold text-foreground">{titulo}</h1>
          {guia ? <p className="mt-1 text-sm text-muted-foreground">{guia.que}</p> : null}
        </div>
        {derecha ? <div className="flex flex-wrap items-center gap-2">{derecha}</div> : null}
      </div>
      {guia && (guia.cuando || guia.pasos?.length || guia.normas?.length) ? (
        <details className="group rounded-lg border border-accent/25 bg-accent/5 px-4 py-2 text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-foreground">
            <BookOpen className="h-4 w-4 text-accent" /> Guía rápida
            <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-2 grid gap-3 pb-1 md:grid-cols-3">
            {guia.cuando ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cuándo</p>
                <p className="mt-1 text-foreground">{guia.cuando}</p>
              </div>
            ) : null}
            {guia.pasos?.length ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cómo</p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-foreground">{guia.pasos.map((p) => <li key={p}>{p}</li>)}</ol>
              </div>
            ) : null}
            {guia.normas?.length ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Referencias</p>
                <ul className="mt-1 space-y-0.5 text-foreground">{guia.normas.map((n) => <li key={n}>{n}</li>)}</ul>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}
      {children}
    </div>
  );
}

export function EstadoVacio({ titulo, texto, accion }: { titulo: string; texto: string; accion?: { href: string; label: string } }) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-surface p-6 text-center">
      <p className="font-medium text-foreground">{titulo}</p>
      <p className="mx-auto mt-1 max-w-xl text-sm text-muted-foreground">{texto}</p>
      {accion ? (
        <Link href={accion.href} className="mt-3 inline-flex rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:opacity-90">{accion.label}</Link>
      ) : null}
    </div>
  );
}

/** Página que trabaja sobre un acelerador concreto. */
export function PaginaLinac({ titulo, guia, children }: {
  titulo: string; guia?: Guia;
  children: (p: { unitId: number; unit: any; actorEmail: string | null; recargar: () => void }) => ReactNode;
}) {
  const { user } = useAuth();
  const ctx = useUnidadLinac();
  return (
    <SeccionRt titulo={titulo} guia={guia} derecha={<SelectorLinac ctx={ctx} />}>
      {ctx.cargando ? <Esqueleto /> : ctx.id ? children({ unitId: ctx.id, unit: ctx.unidad, actorEmail: user?.email || null, recargar: ctx.recargar }) : (
        <EstadoVacio titulo="Aún no hay un acelerador registrado" texto="El hospital aún no tiene acelerador propio. Cuando se instale, regístrelo aquí (marca, modelo, serie y sala): todas las pruebas, mantenciones y documentos quedan asociados a él. Mientras tanto, la ruta de habilitación está en el Panel." accion={{ href: "/linac", label: "Registrar acelerador" }} />
      )}
    </SeccionRt>
  );
}

/** Página que trabaja sobre la instalación (servicio) de radioterapia. */
export function PaginaInstalacion({ titulo, guia, children }: {
  titulo: string; guia?: Guia;
  children: (p: { facilityId: number; facility: any; actorEmail: string | null }) => ReactNode;
}) {
  const { user } = useAuth();
  const ctx = useInstalacionRt();
  return (
    <SeccionRt titulo={titulo} guia={guia} derecha={<SelectorInstalacion ctx={ctx} />}>
      {ctx.cargando ? <Esqueleto /> : ctx.id ? children({ facilityId: ctx.id, facility: ctx.instalacion, actorEmail: user?.email || null }) : (
        <EstadoVacio titulo="Aún no hay una instalación de radioterapia registrada" texto="El hospital aún no tiene servicio de radioterapia. Cuando se habilite, registre la instalación en la ficha técnica: agrupa búnkeres, dispositivos de seguridad, incidentes, auditorías y capacitación." accion={{ href: "/linac", label: "Ir a la ficha técnica" }} />
      )}
    </SeccionRt>
  );
}

export function Esqueleto() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Cargando">
      <div className="h-24 animate-pulse rounded-lg bg-muted" />
      <div className="h-64 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}
