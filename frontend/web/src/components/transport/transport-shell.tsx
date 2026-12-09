"use client";

/**
 * Encabezado y navegación común de «Transporte de material radiactivo».
 * El panel es la entrada principal; el resto de pantallas son subsecciones.
 */
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { Plus, Truck } from "lucide-react";

const SECCIONES: { href: string; label: string; exacta?: boolean }[] = [
  { href: "/transport", label: "Panel", exacta: true },
  { href: "/transport/envios", label: "Registro de envíos" },
  { href: "/transport/dispatch-documents", label: "Guías de despacho" },
  { href: "/transport/authorization", label: "Autorización CCHEN" },
  { href: "/transport/oprs", label: "OPR" },
  { href: "/transport/drivers", label: "Conductores" },
  { href: "/transport/radionuclides", label: "Radionúclidos" },
];

export function TransportShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/transport";
  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-sidebar text-sidebar-foreground">
            <Truck className="h-6 w-6" strokeWidth={1.8} />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Transporte de material radiactivo</h1>
            <p className="text-sm text-muted-foreground">
              Envíos de radiofármacos de Medicina Nuclear por vía terrestre · DS N° 12/1985 y OIEA SSR-6 (Rev. 1)
            </p>
          </div>
        </div>
        {pathname.startsWith("/transport/envios") ? null : <Link
          href="/transport/envios?nuevo=1"
          className="inline-flex items-center gap-2 rounded-md bg-accent px-3.5 py-2 text-sm font-semibold text-accent-foreground shadow-sm hover:bg-accent/90"
        >
          <Plus className="h-4 w-4" />Registrar envío
        </Link>}
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Secciones de transporte">
        {SECCIONES.map((s) => {
          const activa = s.exacta ? pathname === s.href : pathname === s.href || pathname.startsWith(s.href + "/");
          return (
            <Link
              key={s.href}
              href={s.href}
              aria-current={activa ? "page" : undefined}
              className={clsx(
                "-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors",
                activa ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </Link>
          );
        })}
      </nav>

      <div>{children}</div>
    </div>
  );
}
