"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, ClipboardList, Mail, Settings, UserCog } from "lucide-react";
import { MAIL_ROLES } from "@/components/correo/mail-utils";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/auth/auth-provider";
import { MODULES, isLinkActive, moduleForPath } from "@/lib/modules";

const SUPER_ADMIN_NAV = [
  { href: "/admin/users", label: "Administración de usuarios", icon: UserCog },
  { href: "/admin/audit", label: "Auditoría del sistema", icon: ClipboardList },
];

/**
 * Menú lateral agrupado en 10 módulos. El módulo de la pantalla actual se
 * despliega automáticamente; los demás se pueden abrir con la flecha.
 */
export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const current = moduleForPath(pathname);
  const [open, setOpen] = useState<string | null>(current?.slug ?? null);

  useEffect(() => {
    if (current) setOpen(current.slug);
  }, [current?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const footerLinks = [
    ...(user && MAIL_ROLES.includes(user.role) ? [{ href: "/correo", label: "Correo", icon: Mail }] : []),
    { href: "/settings", label: "Ajustes", icon: Settings },
    ...(user?.role === "super_admin" ? SUPER_ADMIN_NAV : []),
  ];

  return (
    <aside className="hidden w-[248px] shrink-0 border-r border-sidebar bg-sidebar lg:flex lg:flex-col">
      <div className="flex h-14 items-center border-b border-white/10 px-2">
        <Image
          src="/assets/logo-proteccion-radiologica.png"
          alt="Protección Radiológica - Hospital Dr. Hernán Henríquez Aravena"
          width={200}
          height={48}
          className="h-10 w-auto object-contain"
          priority
        />
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3 scrollbar-thin" aria-label="Módulos">
        {MODULES.map((m) => {
          const Icon = m.icon;
          const isCurrent = current?.slug === m.slug;
          const isOpen = open === m.slug;
          return (
            <div key={m.slug}>
              <div
                className={cn(
                  "flex items-center rounded-md text-sm transition-colors",
                  isCurrent ? "bg-white/10 text-sidebar-foreground" : "text-sidebar-muted hover:bg-white/10 hover:text-sidebar-foreground",
                )}
              >
                <Link
                  href={m.slug === "desempeno" ? "/" : `/modulos/${m.slug}`}
                  className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2"
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
                  <span className={cn("truncate", isCurrent && "font-semibold")}>{m.short}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : m.slug)}
                  className="rounded p-1.5 hover:bg-white/10"
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Contraer" : "Desplegar"} ${m.title}`}
                >
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-180")} />
                </button>
              </div>
              {isOpen && (
                <div className="mb-2 ml-4 mt-0.5 border-l border-white/10 pl-2">
                  {m.sections.map((s) => (
                    <div key={s.title} className="py-1">
                      <p className="px-2 pb-0.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-muted/70">{s.title}</p>
                      {s.links.map((l) => {
                        const active = isLinkActive(pathname, l.href);
                        return (
                          <Link
                            key={l.href}
                            href={l.href}
                            className={cn(
                              "block truncate rounded px-2 py-1 text-[13px] text-sidebar-muted transition-colors hover:bg-white/10 hover:text-sidebar-foreground",
                              active && "bg-sidebar-active font-medium text-sidebar-active-foreground hover:bg-sidebar-active",
                            )}
                            title={l.label}
                          >
                            {l.label}
                          </Link>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="space-y-0.5 border-t border-white/10 px-2 py-2">
        {footerLinks.map((l) => {
          const Icon = l.icon;
          const active = pathname === l.href || pathname.startsWith(l.href + "/");
          return (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-sidebar-muted transition-colors hover:bg-white/10 hover:text-sidebar-foreground",
                active && "bg-sidebar-active font-medium text-sidebar-active-foreground",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span className="truncate">{l.label}</span>
            </Link>
          );
        })}
      </div>

      {user && (
        <div className="border-t border-white/10 px-3 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sidebar-active text-[10px] font-semibold text-sidebar-active-foreground">
              {user.name?.charAt(0).toUpperCase() ?? "U"}
            </div>
            <div className="flex flex-col overflow-hidden">
              <span className="truncate text-[11px] font-medium text-sidebar-foreground">{user.name}</span>
              <span className="truncate text-[10px] capitalize text-sidebar-muted">{user.role?.replace("_", " ")}</span>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
