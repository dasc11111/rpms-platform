"use client";

/**
 * Navegación única del módulo Radioterapia. Reemplaza las dos aplicaciones
 * con pestañas internas (LINAC: 18 pestañas; SIGR: 15, que además incrustaba
 * la de LINAC completa) y las 19 páginas sueltas que repetían esas pestañas.
 *
 * Las funciones siguen el ciclo de vida del equipo (OIEA SSG‑46, TRS‑430,
 * AAPM TG‑142): equipo → puesta en servicio → control de calidad →
 * mantenimiento → protección radiológica → eventos → auditoría.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { Zap } from "lucide-react";

type Sub = { href: string; label: string };
type Tab = { href: string; label: string; sub?: Sub[] };

export const RT_TABS: Tab[] = [
  { href: "/radioterapia", label: "Panel" },
  {
    href: "/linac", label: "Equipo",
    sub: [
      { href: "/linac", label: "Ficha técnica" },
      { href: "/linac/authorizations", label: "Autorizaciones" },
      { href: "/linac/uso-clinico", label: "Uso clínico" },
    ],
  },
  {
    href: "/linac/acceptance", label: "Puesta en servicio",
    sub: [
      { href: "/linac/acceptance", label: "1 · Aceptación" },
      { href: "/linac/commissioning", label: "2 · Comisionamiento" },
      { href: "/linac/beamdata", label: "3 · Datos de haz" },
      { href: "/linac/baseline", label: "4 · Línea base oficial" },
    ],
  },
  {
    href: "/linac/qc", label: "Control de calidad",
    sub: [
      { href: "/linac/qc", label: "Plan TG‑142 y registro" },
      { href: "/linac/trends", label: "Tendencias" },
      { href: "/linac/alerts", label: "Alertas" },
      { href: "/linac/criteria", label: "Criterios y tolerancias" },
      { href: "/linac/instrument-validation", label: "Instrumentos" },
    ],
  },
  { href: "/linac/maintenance", label: "Mantenimiento" },
  {
    href: "/radioterapia/proteccion", label: "Protección radiológica",
    sub: [
      { href: "/radioterapia/proteccion", label: "Programa y cumplimiento" },
      { href: "/radioterapia/proteccion/verificacion", label: "Verificación de seguridad" },
      { href: "/radioterapia/proteccion/levantamiento", label: "Levantamiento radiométrico" },
      { href: "/radioterapia/blindaje", label: "Búnker y blindaje" },
      { href: "/radioterapia/personal", label: "Personal y dosimetría" },
    ],
  },
  {
    href: "/radioterapia/incidentes", label: "Eventos y riesgos",
    sub: [
      { href: "/radioterapia/incidentes", label: "Incidentes y cuasi incidentes" },
      { href: "/radioterapia/riesgos", label: "Matriz de riesgos" },
      { href: "/radioterapia/acciones", label: "Acciones correctivas (CAPA)" },
    ],
  },
  { href: "/radioterapia/auditorias", label: "Auditorías" },
  { href: "/radioterapia/capacitacion", label: "Capacitación" },
  {
    href: "/linac/documents", label: "Documentos",
    sub: [
      { href: "/linac/documents", label: "Documentos" },
      { href: "/linac/history", label: "Historial de cambios" },
      { href: "/linac/export", label: "Exportar e informe" },
    ],
  },
];

function coincide(path: string, href: string): boolean {
  if (href === "/radioterapia" || href === "/linac") return path === href;
  return path === href || path.startsWith(href + "/");
}

/** Pestaña activa: la que contiene la sub‑ruta más específica. */
function tabActivo(path: string): Tab | undefined {
  let mejor: { t: Tab; len: number } | null = null;
  for (const t of RT_TABS) {
    for (const h of [t.href, ...(t.sub ?? []).map((s) => s.href)]) {
      if (coincide(path, h) && (!mejor || h.length > mejor.len)) mejor = { t, len: h.length };
    }
  }
  return mejor?.t;
}

export function RtNav() {
  const path = usePathname() ?? "";
  const tab = tabActivo(path);
  const sub = tab?.sub;
  const subActivo = sub ? [...sub].sort((a, b) => b.href.length - a.href.length).find((s) => coincide(path, s.href)) : null;
  return (
    <div className="mx-auto max-w-[1400px] px-4 pt-4 md:px-6 print:hidden">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Zap className="h-4 w-4 text-accent" /> Radioterapia · Acelerador lineal
      </div>
      <nav className="mt-2 flex gap-1 overflow-x-auto border-b border-border" aria-label="Radioterapia">
        {RT_TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={tab?.href === t.href ? "page" : undefined}
            className={clsx("-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab?.href === t.href ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </nav>
      {sub ? (
        <nav className="mt-3 flex flex-wrap gap-1.5" aria-label={tab?.label}>
          {sub.map((s) => (
            <Link key={s.href} href={s.href} aria-current={subActivo?.href === s.href ? "page" : undefined}
              className={clsx("rounded-full px-3 py-1 text-xs font-medium transition-colors",
                subActivo?.href === s.href ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
              {s.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
