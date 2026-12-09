"use client";
/**
 * Buscador de un módulo: usa el mismo motor que el buscador principal, con
 * resultados del módulo primero y la opción de ampliar a todo el sistema.
 */
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2, Search, X } from "lucide-react";
import { Highlight, KIND_META, RECORD_META, recordMeta, pushRecent, useGlobalSearch } from "@/components/search/search-shared";

export function ModuleSearch({ moduleSlug, moduleShort }: { moduleSlug: string; moduleShort: string }) {
  const [query, setQuery] = useState("");
  const [everywhere, setEverywhere] = useState(false);
  const { pages, records, loading, suggestion, active } = useGlobalSearch(query, {
    moduleSlug,
    onlyModule: !everywhere,
    limit: 12,
    pageLimit: 8,
  });
  const empty = active && !loading && pages.length === 0 && records.length === 0;

  return (
    <div className="rounded-lg border border-border bg-surface p-3 shadow-sm" data-rpms-linker="off">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[240px] flex-1">
          <span className="sr-only">Buscar en {moduleShort}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-accent" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Buscar en ${moduleShort}: pantallas, registros, personas, códigos…`}
            className="h-10 w-full rounded-md border border-border bg-background pl-9 pr-9 text-sm outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-ring"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Borrar">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
        <div className="flex rounded-md border border-border p-0.5 text-xs" role="group" aria-label="Alcance de la búsqueda">
          <button type="button" onClick={() => setEverywhere(false)} className={`rounded px-2.5 py-1 font-medium ${!everywhere ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            Este módulo
          </button>
          <button type="button" onClick={() => setEverywhere(true)} className={`rounded px-2.5 py-1 font-medium ${everywhere ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            Todo el sistema
          </button>
        </div>
      </div>

      {active && (
        <div className="mt-3 space-y-1">
          {suggestion && (
            <button type="button" onClick={() => setQuery(suggestion)} className="px-1 text-xs text-muted-foreground">
              ¿Quisiste decir <span className="font-semibold text-accent underline-offset-2 hover:underline">{suggestion}</span>?
            </button>
          )}
          {loading && pages.length === 0 && (
            <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando…</p>
          )}
          {empty && (
            <p className="px-1 text-sm text-muted-foreground">
              Nada coincide con «{query}» {everywhere ? "en el sistema" : `en ${moduleShort}`}.{" "}
              {!everywhere && (
                <button type="button" onClick={() => setEverywhere(true)} className="font-medium text-accent hover:underline">Buscar en todo el sistema</button>
              )}
            </p>
          )}
          <ul className="divide-y divide-border">
            {pages.map((p) => {
              const Icon = KIND_META[p.kind].icon;
              return (
                <li key={p.id}>
                  <Link href={p.href} onClick={() => pushRecent(query)} className="flex items-center gap-3 px-1 py-2 text-sm hover:text-accent">
                    <Icon className="h-4 w-4 shrink-0 text-accent" />
                    <span className="min-w-0 flex-1">
                      <Highlight text={p.title} query={query} className="block truncate font-medium" />
                      <span className="block truncate text-xs text-muted-foreground">{p.kind === "module" ? "Módulo" : p.breadcrumb}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{KIND_META[p.kind].label}</span>
                  </Link>
                </li>
              );
            })}
            {records.map((r) => {
              const meta = recordMeta(r.type);
              const Icon = meta.icon;
              return (
                <li key={r.id}>
                  <Link href={r.href} onClick={() => pushRecent(query)} className="flex items-center gap-3 px-1 py-2 text-sm hover:text-accent">
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <Highlight text={r.title} query={query} className="block truncate font-medium" />
                      <span className="block truncate text-xs text-muted-foreground">{meta.label}{r.subtitle ? ` · ${r.subtitle}` : ""}</span>
                    </span>
                    {r.meta && <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{r.meta}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
          {(pages.length > 0 || records.length > 0) && (
            <Link href={`/search?q=${encodeURIComponent(query.trim())}${everywhere ? "" : `&module=${moduleSlug}`}`} className="inline-flex items-center gap-1 px-1 pt-1 text-xs font-medium text-accent hover:underline">
              <ArrowUpRight className="h-3.5 w-3.5" /> Ver todos los resultados
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
