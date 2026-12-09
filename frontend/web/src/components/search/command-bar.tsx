"use client";
/**
 * Buscador principal (Ctrl/⌘ K o "/"): busca en todo el sistema — módulos,
 * subcategorías, pantallas y registros — con coincidencias aproximadas,
 * sugerencias mientras se escribe y "¿Quisiste decir…?".
 */
import { Command } from "cmdk";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, Clock, CornerDownLeft, Loader2, Search, SearchX, Sparkles, X } from "lucide-react";
import { MODULES, moduleForPath } from "@/lib/modules";
import {
  Highlight, KIND_META, RECORD_META, recordMeta, clearRecent, getRecent, groupByModule, pushRecent, useGlobalSearch,
} from "@/components/search/search-shared";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const itemCls =
  "group flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-sm text-foreground data-[selected=true]:bg-accent-subtle aria-selected:bg-accent-subtle";

export function CommandBar({ open, onOpenChange }: Props) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const current = useMemo(() => moduleForPath(pathname), [pathname]);
  const [query, setQuery] = useState("");
  const [onlyModule, setOnlyModule] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  const { pages, records, suggestion, loading, active } = useGlobalSearch(query, {
    moduleSlug: current?.slug ?? null,
    onlyModule: onlyModule && !!current,
    limit: 24,
    pageLimit: 7,
    enabled: open,
  });

  // Atajos: Ctrl/⌘+K en cualquier lugar, "/" fuera de campos de texto.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
        return;
      }
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (!open && e.key === "/" && !typing) {
        e.preventDefault();
        onOpenChange(true);
      }
      if (open && e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Abrir desde otros componentes: window.dispatchEvent(new CustomEvent("rpms:open-search", { detail: { q } }))
  useEffect(() => {
    const onOpen = (e: Event) => {
      const q = (e as CustomEvent<{ q?: string }>).detail?.q;
      if (q) setQuery(q);
      onOpenChange(true);
    };
    window.addEventListener("rpms:open-search", onOpen);
    return () => window.removeEventListener("rpms:open-search", onOpen);
  }, [onOpenChange]);

  useEffect(() => {
    if (open) setRecent(getRecent());
    else {
      setQuery("");
      setOnlyModule(false);
    }
  }, [open]);

  function go(href: string) {
    pushRecent(query);
    onOpenChange(false);
    router.push(href);
  }

  if (!open) return null;

  const groups = groupByModule(records);
  const nothing = active && !loading && pages.length === 0 && records.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[hsl(var(--sidebar)/0.45)] px-3 pt-[10vh] backdrop-blur-[2px]"
      onMouseDown={() => onOpenChange(false)}
      role="presentation"
    >
      <div
        className="flex max-h-[78vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-surface-elevated shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Buscar en todo el sistema"
      >
        <Command label="Buscar en todo el sistema" shouldFilter={false} loop className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
            {loading ? (
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-accent" />
            ) : (
              <Search className="h-5 w-5 shrink-0 text-accent" strokeWidth={2.25} />
            )}
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder="Buscar módulos, pantallas, trabajadores, equipos, documentos…"
              className="min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted-foreground outline-none"
              data-rpms-linker="off"
              autoFocus
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} className="rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Borrar búsqueda">
                <X className="h-4 w-4" />
              </button>
            )}
            <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">Esc</kbd>
          </div>

          {current && (
            <div className="flex items-center gap-1.5 border-b border-border bg-surface px-4 py-2 text-xs">
              <span className="text-muted-foreground">Buscar en</span>
              <button
                type="button"
                onClick={() => setOnlyModule(false)}
                className={`rounded-full border px-2.5 py-0.5 font-medium transition ${!onlyModule ? "border-accent bg-accent text-accent-foreground" : "border-border text-foreground hover:border-accent"}`}
              >
                Todo el sistema
              </button>
              <button
                type="button"
                onClick={() => setOnlyModule(true)}
                className={`rounded-full border px-2.5 py-0.5 font-medium transition ${onlyModule ? "border-accent bg-accent text-accent-foreground" : "border-border text-foreground hover:border-accent"}`}
              >
                Solo {current.short}
              </button>
            </div>
          )}

          <Command.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {!active && (
              <>
                {recent.length > 0 && (
                  <Command.Group
                    heading={
                      <span className="flex items-center justify-between">
                        Búsquedas recientes
                        <button type="button" onClick={() => { clearRecent(); setRecent([]); }} className="normal-case text-[11px] font-normal text-muted-foreground hover:text-accent">
                          Borrar
                        </button>
                      </span>
                    }
                  >
                    {recent.map((r) => (
                      <Command.Item key={`recent-${r}`} value={`recent-${r}`} onSelect={() => setQuery(r)} className={itemCls}>
                        <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="flex-1 truncate">{r}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                <Command.Group heading="Módulos">
                  <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
                    {MODULES.map((m) => {
                      const Icon = m.icon;
                      return (
                        <Command.Item key={m.slug} value={`mod-${m.slug}`} onSelect={() => go(`/modulos/${m.slug}`)} className={itemCls}>
                          <Icon className="h-4 w-4 shrink-0 text-accent" />
                          <span className="truncate">{m.title}</span>
                        </Command.Item>
                      );
                    })}
                  </div>
                </Command.Group>
                <p className="px-2.5 pb-1 pt-3 text-xs text-muted-foreground">
                  Escribe al menos 2 letras. No importan las tildes ni los errores de tipeo: «dosimetira», «yodo» o «12345678» también encuentran resultados.
                </p>
              </>
            )}

            {active && suggestion && (
              <Command.Item value="suggestion" onSelect={() => setQuery(suggestion)} className={itemCls}>
                <Sparkles className="h-4 w-4 shrink-0 text-accent" />
                <span className="text-muted-foreground">
                  ¿Quisiste decir <span className="font-semibold text-accent">{suggestion}</span>?
                </span>
              </Command.Item>
            )}

            {pages.length > 0 && (
              <Command.Group heading="Ir a">
                {pages.map((p) => {
                  const Icon = KIND_META[p.kind].icon;
                  return (
                    <Command.Item key={p.id} value={p.id} onSelect={() => go(p.href)} className={itemCls}>
                      <Icon className="h-4 w-4 shrink-0 text-accent" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <Highlight text={p.title} query={query} className="truncate font-medium" />
                        <span className="truncate text-xs text-muted-foreground">
                          {p.kind === "module" ? p.hint : p.breadcrumb}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {KIND_META[p.kind].label}
                      </span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            )}

            {groups.map((g) => (
              <Command.Group key={g.slug} heading={`Registros en ${g.title}`}>
                {g.items.map((r) => {
                  const meta = recordMeta(r.type);
                  const Icon = meta.icon;
                  return (
                    <Command.Item key={r.id} value={r.id} onSelect={() => go(r.href)} className={itemCls}>
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground group-data-[selected=true]:text-accent" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <Highlight text={r.title} query={query} className="truncate font-medium" />
                        <span className="truncate text-xs text-muted-foreground">
                          <span className="font-medium text-foreground/70">{meta.label}</span>
                          {r.subtitle ? ` · ${r.subtitle}` : ""}
                        </span>
                      </span>
                      {r.meta && (
                        <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{r.meta}</span>
                      )}
                    </Command.Item>
                  );
                })}
              </Command.Group>
            ))}

            {active && records.length === 0 && loading && pages.length > 0 && (
              <div className="flex items-center gap-2 px-2.5 py-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando registros…
              </div>
            )}

            {nothing && (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <SearchX className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-foreground">Nada coincide con «{query}»{onlyModule && current ? ` en ${current.short}` : ""}.</p>
                <p className="text-xs text-muted-foreground">
                  {onlyModule ? "Prueba en todo el sistema o con otra palabra." : "Prueba con menos palabras, un RUN o un código."}
                </p>
                {onlyModule && (
                  <button type="button" onClick={() => setOnlyModule(false)} className="mt-1 rounded-md border border-accent px-3 py-1 text-xs font-medium text-accent hover:bg-accent-subtle">
                    Buscar en todo el sistema
                  </button>
                )}
              </div>
            )}

            {active && (pages.length > 0 || records.length > 0) && (
              <Command.Item value="see-all" onSelect={() => go(`/search?q=${encodeURIComponent(query.trim())}`)} className={`${itemCls} mt-1 border-t border-border pt-2.5`}>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-accent" />
                <span className="flex-1 text-accent">Ver todos los resultados de «{query.trim()}»</span>
              </Command.Item>
            )}
          </Command.List>

          <div className="flex items-center gap-4 border-t border-border bg-surface px-4 py-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1"><kbd className="rounded border border-border px-1">↑</kbd><kbd className="rounded border border-border px-1">↓</kbd> moverse</span>
            <span className="flex items-center gap-1"><CornerDownLeft className="h-3 w-3" /> abrir</span>
            <span className="ml-auto hidden sm:inline">Ctrl K o / para abrir desde cualquier pantalla</span>
          </div>
        </Command>
      </div>
    </div>
  );
}
