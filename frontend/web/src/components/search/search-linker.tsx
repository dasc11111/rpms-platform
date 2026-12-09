"use client";
/**
 * Enlaza TODOS los buscadores de las pantallas con el buscador global.
 *
 * 1. Cuando alguien escribe en el buscador propio de una pantalla (tabla,
 *    listado, panel), aparece debajo un panel discreto "También en el
 *    sistema" con las pantallas y registros relacionados de otros módulos,
 *    priorizando el módulo actual. El filtro local de la pantalla sigue
 *    funcionando igual.
 * 2. Al abrir una pantalla con `?q=texto` (por ejemplo desde un resultado del
 *    buscador global), el texto se escribe solo en el buscador de esa
 *    pantalla, así el resultado queda filtrado y a la vista.
 *
 * Se detectan los campos con type="search" o cuyo placeholder empieza con
 * "Buscar", "Escriba para buscar" o "Filtrar". Para excluir uno: data-rpms-linker="off".
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowUpRight, Loader2, X } from "lucide-react";
import { moduleForPath } from "@/lib/modules";
import { Highlight, KIND_META, RECORD_META, recordMeta, pushRecent, useGlobalSearch } from "@/components/search/search-shared";

const PLACEHOLDER_RE = /^\s*(buscar|busque|escriba para buscar|filtrar|search)/i;

export function isLinkableSearchInput(el: Element | null): el is HTMLInputElement {
  if (!el || el.tagName !== "INPUT") return false;
  const input = el as HTMLInputElement;
  if (input.dataset.rpmsLinker === "off" || input.closest("[data-rpms-linker='off']")) return false;
  if (input.disabled || input.readOnly) return false;
  const type = (input.getAttribute("type") ?? "text").toLowerCase();
  if (type === "search") return true;
  if (type !== "text") return false;
  return PLACEHOLDER_RE.test(input.placeholder ?? "");
}

function findSearchInput(): HTMLInputElement | null {
  const main = document.querySelector("main") ?? document.body;
  const candidates = Array.from(main.querySelectorAll("input")).filter(isLinkableSearchInput);
  return candidates.find((c) => c.offsetParent !== null) ?? null;
}

/** Escribe en un input controlado por React y dispara su onChange. */
function setReactInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

export function SearchLinker() {
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const current = moduleForPath(pathname);
  const [target, setTarget] = useState<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [debounced, setDebounced] = useState("");
  const panelRef = useRef<HTMLDivElement | null>(null);

  // --- 1. Seguir el buscador local que tiene el foco -----------------------
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as Element;
      if (isLinkableSearchInput(el)) {
        setTarget(el);
        setQuery(el.value);
        setRect(el.getBoundingClientRect());
      }
    };
    const onInput = (e: Event) => {
      const el = e.target as Element;
      if (isLinkableSearchInput(el) && el === document.activeElement) {
        setTarget(el);
        setQuery(el.value);
        setRect(el.getBoundingClientRect());
      }
    };
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && panelRef.current?.contains(next)) return;
      // Pequeña espera para permitir clics dentro del panel.
      setTimeout(() => {
        if (panelRef.current?.contains(document.activeElement)) return;
        if (!isLinkableSearchInput(document.activeElement)) setTarget(null);
      }, 150);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTarget(null);
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("input", onInput, true);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    setTarget(null);
    setDismissed(null);
  }, [pathname]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 260);
    return () => clearTimeout(t);
  }, [query]);

  // Reposicionar al hacer scroll o cambiar el tamaño.
  useEffect(() => {
    if (!target) return;
    const update = () => setRect(target.getBoundingClientRect());
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [target]);

  // --- 2. Prellenar el buscador de la pantalla con ?q= ----------------------
  const qParam = searchParams?.get("q") ?? "";
  useEffect(() => {
    if (!qParam || pathname === "/search") return;
    let done = false;
    const tryFill = () => {
      if (done) return;
      const input = findSearchInput();
      if (input && input.value !== qParam) {
        done = true;
        setReactInputValue(input, qParam);
        input.classList.add("rpms-search-prefilled");
        input.scrollIntoView({ block: "center", behavior: "smooth" });
        setTimeout(() => input.classList.remove("rpms-search-prefilled"), 2400);
      } else if (input) {
        done = true;
      }
    };
    tryFill();
    const obs = new MutationObserver(tryFill);
    obs.observe(document.body, { childList: true, subtree: true });
    const stop = setTimeout(() => obs.disconnect(), 8000);
    return () => {
      obs.disconnect();
      clearTimeout(stop);
    };
  }, [pathname, qParam]);

  const visible = !!target && debounced.trim().length >= 2 && dismissed !== debounced.trim();
  const { pages, records, loading } = useGlobalSearch(debounced, {
    moduleSlug: current?.slug ?? null,
    limit: 8,
    pageLimit: 4,
    enabled: visible,
    delay: 0,
  });

  const shownPages = pages.filter((p) => p.href.split("#")[0] !== pathname).slice(0, 3);
  const shownRecords = records.slice(0, 5);
  const onNavigate = useCallback(() => {
    pushRecent(debounced);
    setTarget(null);
  }, [debounced]);

  if (!visible || !rect || typeof document === "undefined") return null;
  if (!loading && shownPages.length === 0 && shownRecords.length === 0) return null;

  const width = Math.min(Math.max(rect.width, 340), 440);
  const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
  const below = window.innerHeight - rect.bottom > 260;
  const style: React.CSSProperties = below
    ? { top: rect.bottom + 6, left, width }
    : { bottom: window.innerHeight - rect.top + 6, left, width };

  return createPortal(
    <div
      ref={panelRef}
      style={style}
      className="fixed z-40 overflow-hidden rounded-lg border border-border bg-surface-elevated shadow-xl"
      onMouseDown={(e) => e.preventDefault()}
      role="region"
      aria-label="Resultados relacionados en el sistema"
    >
      <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-1.5 text-xs">
        <span className="font-semibold text-foreground">También en el sistema</span>
        {loading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
        <button
          type="button"
          onClick={() => setDismissed(debounced.trim())}
          className="ml-auto rounded p-0.5 text-muted-foreground hover:bg-muted"
          aria-label="Ocultar sugerencias"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <ul className="max-h-72 overflow-y-auto py-1">
        {shownPages.map((p) => {
          const Icon = KIND_META[p.kind].icon;
          return (
            <li key={p.id}>
              <Link href={p.href} onClick={onNavigate} className="flex items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-accent-subtle focus:bg-accent-subtle focus:outline-none">
                <Icon className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span className="min-w-0 flex-1">
                  <Highlight text={p.title} query={debounced} className="block truncate font-medium" />
                  <span className="block truncate text-[11px] text-muted-foreground">{p.kind === "module" ? "Módulo" : p.breadcrumb}</span>
                </span>
              </Link>
            </li>
          );
        })}
        {shownRecords.map((r) => {
          const meta = recordMeta(r.type);
          const Icon = meta.icon;
          return (
            <li key={r.id}>
              <Link href={r.href} onClick={onNavigate} className="flex items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-accent-subtle focus:bg-accent-subtle focus:outline-none">
                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <Highlight text={r.title} query={debounced} className="block truncate font-medium" />
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {meta.label}
                    {r.moduleTitle ? ` en ${r.moduleTitle}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link
        href={`/search?q=${encodeURIComponent(debounced.trim())}`}
        onClick={onNavigate}
        className="flex items-center gap-1.5 border-t border-border px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent-subtle"
      >
        <ArrowUpRight className="h-3.5 w-3.5" />
        Ver todos los resultados
      </Link>
    </div>,
    document.body,
  );
}
