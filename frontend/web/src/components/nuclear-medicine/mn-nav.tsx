"use client";

/**
 * Navegación única del módulo Medicina Nuclear: una pestaña por función (sin
 * repetidos) y, cuando corresponde, sub‑pestañas de la función activa.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { Atom } from "lucide-react";

type Tab = { href: string; label: string; match?: string[]; sub?: { href: string; label: string }[] };

export const MN_TABS: Tab[] = [
  { href: "/nuclear-medicine", label: "Panel" },
  {
    href: "/nuclear-medicine/ns06", label: "Cumplimiento NS‑06.0",
    sub: [
      { href: "/nuclear-medicine/ns06", label: "Matriz de requisitos" },
      { href: "/nuclear-medicine/ns06/instalacion", label: "Instalación y verificación" },
      { href: "/nuclear-medicine/ns06/recepcion", label: "Recepción e inventario" },
      { href: "/nuclear-medicine/ns06/egreso", label: "Egreso I‑131" },
    ],
  },
  {
    href: "/i131", label: "Terapia I‑131",
    sub: [
      { href: "/i131", label: "Panel" },
      { href: "/i131/registros", label: "Registros" },
      { href: "/i131/suggestions", label: "Listas de valores" },
    ],
  },
  {
    href: "/petct", label: "PET/CT",
    sub: [
      { href: "/petct", label: "Exámenes" },
      { href: "/petct/dashboard", label: "Estadísticas" },
      { href: "/petct/alerts", label: "Alertas" },
    ],
  },
  { href: "/radiopharmacy", label: "Radiofarmacia" },
  {
    href: "/room-clearance", label: "Liberación de salas",
    sub: [
      { href: "/room-clearance", label: "Evaluaciones" },
      { href: "/room-clearance/stats", label: "Estadísticas" },
    ],
  },
  { href: "/room-release", label: "Alta de habitación I‑131" },
  { href: "/nuclear-medicine/patients", label: "Pacientes" },
  { href: "/nuclear-medicine/incidents", label: "Incidentes" },
  { href: "/nuclear-medicine/references", label: "Referencias" },
  {
    href: "/nuclear-medicine/decaimiento", label: "Calculadora de decaimiento",
    sub: [
      { href: "/nuclear-medicine/decaimiento", label: "Calculadora" },
      { href: "/nuclear-medicine/decaimiento/curva", label: "Curva medida (diaria)" },
      { href: "/nuclear-medicine/decaimiento/historico", label: "Comparación semanal, mensual y anual" },
    ],
  },
  { href: "/radionuclides", label: "Radionúclidos" },
  { href: "/quality-control/activimetro", label: "Control de calidad activímetro" },
];

function activo(path: string, href: string): boolean {
  if (href === "/nuclear-medicine") return path === href;
  return path === href || path.startsWith(href + "/");
}

export function MnNav() {
  const path = usePathname() ?? "";
  if (path.includes("/label/")) return null; // rótulo imprimible
  // El tab más específico gana (p. ej. /nuclear-medicine/patients sobre /nuclear-medicine).
  const tab = [...MN_TABS].sort((a, b) => b.href.length - a.href.length).find((t) => activo(path, t.href));
  const sub = tab?.sub;
  const subActivo = sub ? [...sub].sort((a, b) => b.href.length - a.href.length).find((s) => path === s.href || path.startsWith(s.href + "/")) : null;
  return (
    <div className="mx-auto max-w-[1400px] px-4 pt-4 md:px-6 print:hidden">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Atom className="h-4 w-4 text-accent" /> Medicina Nuclear
      </div>
      <nav className="mt-2 flex gap-1 overflow-x-auto border-b border-border" aria-label="Medicina Nuclear">
        {MN_TABS.map((t) => (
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
