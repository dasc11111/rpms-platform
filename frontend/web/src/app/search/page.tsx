"use client";
/**
 * Búsqueda global: resultados completos del motor de búsqueda del RPMS, con
 * filtros por módulo y por tipo. Comparte el motor con el buscador principal
 * (Ctrl K), los buscadores de cada módulo y los de cada pantalla.
 */
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, SearchX, Sparkles, X } from "lucide-react";
import { MODULES } from "@/lib/modules";
import {
  Highlight, KIND_META, RECORD_META, recordMeta, getRecent, pushRecent, useGlobalSearch, type PageHit, type RecordHit,
} from "@/components/search/search-shared";

const EXAMPLES = ["dosimetría", "activímetro", "yodo", "residuos en bodega", "delantal plomado", "calibración"];

function SearchContent() {
  const sp = useSearchParams();
  const router = useRouter();
  const [query, setQuery] = useState(sp.get("q") ?? "");
  const [moduleFilter, setModuleFilter] = useState<string | null>(sp.get("module"));
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => setRecent(getRecent()), []);

  // Mantener la URL sincronizada (compartible) sin recargar.
  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (query.trim()) p.set("q", query.trim());
      if (moduleFilter) p.set("module", moduleFilter);
      router.replace(p.toString() ? `/search?${p}` : "/search", { scroll: false });
      if (query.trim().length >= 2) pushRecent(query);
    }, 600);
    return () => clearTimeout(t);
  }, [query, moduleFilter, router]);

  const { pages, records, loading, suggestion, active } = useGlobalSearch(query, { limit: 100, pageLimit: 20 });

  const moduleCounts = useMemo(() => {
    const c = new Map<string, number>();
    for (const p of pages) c.set(p.moduleSlug, (c.get(p.moduleSlug) ?? 0) + 1);
    for (const r of records) if (r.moduleSlug) c.set(r.moduleSlug, (c.get(r.moduleSlug) ?? 0) + 1);
    return c;
  }, [pages, records]);

  const typeCounts = useMemo(() => {
    const c = new Map<string, number>();
    if (pages.length) c.set("__pages", pages.filter((p) => !moduleFilter || p.moduleSlug === moduleFilter).length);
    for (const r of records) if (!moduleFilter || r.moduleSlug === moduleFilter) c.set(r.type, (c.get(r.type) ?? 0) + 1);
    return c;
  }, [pages, records, moduleFilter]);

  const shownPages: PageHit[] = pages.filter((p) => (!moduleFilter || p.moduleSlug === moduleFilter) && (!typeFilter || typeFilter === "__pages"));
  const shownRecords: RecordHit[] = records.filter((r) => (!moduleFilter || r.moduleSlug === moduleFilter) && (!typeFilter || typeFilter === r.type));
  const total = shownPages.length + shownRecords.length;

  const chip = (on: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
      on ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-foreground hover:border-accent"
    }`;

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Búsqueda en todo el sistema</h1>
        <p className="text-sm text-muted-foreground">
          Encuentra módulos, pantallas y registros aunque escribas sin tildes, con errores o con otra palabra para lo mismo.
        </p>
      </div>

      <label className="relative block" data-rpms-linker="off">
        <span className="sr-only">Buscar</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-accent" />
        {loading && <Loader2 className="absolute right-11 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nombre, RUN, código, equipo, documento, radionúclido…"
          className="h-12 w-full rounded-lg border border-border bg-surface-elevated pl-12 pr-11 text-base shadow-sm outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-ring"
        />
        {query && (
          <button type="button" onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Borrar">
            <X className="h-4 w-4" />
          </button>
        )}
      </label>

      {!active && (
        <div className="space-y-4">
          {recent.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Recientes:</span>
              {recent.map((r) => (
                <button key={r} type="button" className={chip(false)} onClick={() => setQuery(r)}>{r}</button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Prueba con:</span>
            {EXAMPLES.map((r) => (
              <button key={r} type="button" className={chip(false)} onClick={() => setQuery(r)}>{r}</button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {MODULES.map((m) => {
              const Icon = m.icon;
              return (
                <Link key={m.slug} href={`/modulos/${m.slug}`} className="flex items-start gap-3 rounded-lg border border-border bg-surface p-3 hover:border-accent">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                  <span>
                    <span className="block text-sm font-medium text-foreground">{m.title}</span>
                    <span className="line-clamp-2 text-xs text-muted-foreground">{m.description}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {active && (
        <>
          {suggestion && (
            <button type="button" onClick={() => setQuery(suggestion)} className="flex items-center gap-2 text-sm text-muted-foreground">
              <Sparkles className="h-4 w-4 text-accent" />
              ¿Quisiste decir <span className="font-semibold text-accent hover:underline">{suggestion}</span>?
            </button>
          )}

          {moduleCounts.size > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por módulo">
                <button type="button" className={chip(!moduleFilter)} onClick={() => { setModuleFilter(null); setTypeFilter(null); }}>
                  Todos los módulos <span className="opacity-75">{pages.length + records.length}</span>
                </button>
                {MODULES.filter((m) => moduleCounts.has(m.slug)).map((m) => (
                  <button key={m.slug} type="button" className={chip(moduleFilter === m.slug)} onClick={() => { setModuleFilter(m.slug); setTypeFilter(null); }}>
                    {m.short} <span className="opacity-75">{moduleCounts.get(m.slug)}</span>
                  </button>
                ))}
              </div>
              {typeCounts.size > 1 && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por tipo">
                  <button type="button" className={chip(!typeFilter)} onClick={() => setTypeFilter(null)}>Todo</button>
                  {Array.from(typeCounts.entries()).filter(([, n]) => n > 0).map(([t, n]) => (
                    <button key={t} type="button" className={chip(typeFilter === t)} onClick={() => setTypeFilter(t)}>
                      {t === "__pages" ? "Pantallas y módulos" : RECORD_META[t]?.label ?? t} <span className="opacity-75">{n}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {!loading && total === 0 && (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
              <SearchX className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-foreground">Nada coincide con «{query}».</p>
              <p className="text-xs text-muted-foreground">Prueba con menos palabras, un RUN sin puntos o el código del equipo.</p>
            </div>
          )}

          {shownPages.length > 0 && (
            <section className="space-y-1">
              <h2 className="text-sm font-semibold text-foreground">Pantallas y módulos</h2>
              <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
                {shownPages.map((p) => {
                  const Icon = KIND_META[p.kind].icon;
                  return (
                    <li key={p.id}>
                      <Link href={p.href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent-subtle">
                        <Icon className="h-4 w-4 shrink-0 text-accent" />
                        <span className="min-w-0 flex-1">
                          <Highlight text={p.title} query={query} className="block truncate text-sm font-medium text-foreground" />
                          <span className="block truncate text-xs text-muted-foreground">{p.kind === "module" ? p.hint : p.breadcrumb}</span>
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{KIND_META[p.kind].label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {shownRecords.length > 0 && (
            <section className="space-y-1">
              <h2 className="text-sm font-semibold text-foreground">Registros <span className="font-normal text-muted-foreground">({shownRecords.length})</span></h2>
              <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
                {shownRecords.map((r) => {
                  const meta = recordMeta(r.type);
                  const Icon = meta.icon;
                  return (
                    <li key={r.id}>
                      <Link href={r.href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent-subtle">
                        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          <Highlight text={r.title} query={query} className="block truncate text-sm font-medium text-foreground" />
                          <span className="block truncate text-xs text-muted-foreground">
                            <span className="font-medium text-foreground/70">{meta.label}</span>
                            {r.subtitle ? ` · ${r.subtitle}` : ""}
                          </span>
                        </span>
                        <span className="hidden shrink-0 text-right text-[11px] text-muted-foreground sm:block">
                          {r.moduleTitle}
                          {r.meta && <span className="block">{r.meta}</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Cargando búsqueda…</div>}>
      <SearchContent />
    </Suspense>
  );
}
