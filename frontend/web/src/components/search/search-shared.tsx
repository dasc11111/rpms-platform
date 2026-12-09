"use client";
/**
 * Piezas compartidas por todos los buscadores del RPMS: el hook que consulta
 * el motor (pantallas al instante + registros desde /api/search), el
 * resaltado de coincidencias, íconos por tipo y búsquedas recientes.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle, Atom, BadgeCheck, BookOpen, ClipboardCheck, ClipboardList, Droplets, FileText, FlaskConical,
  GraduationCap, HardHat, LayoutGrid, ListTree, MapPin, MonitorCog, Radio, Recycle, ShieldAlert, Syringe,
  Target, Truck, User, Waves, Zap, PanelsTopLeft, Scale,
} from "lucide-react";
import { highlightParts } from "@/lib/search/fuzzy";
import { searchCatalog, type CatalogEntry } from "@/lib/search/catalog";

export interface RecordHit {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  href: string;
  meta?: string;
  moduleSlug: string | null;
  moduleTitle: string | null;
  score: number;
  approximate: boolean;
}

export interface PageHit extends CatalogEntry {
  score: number;
}

export const RECORD_META: Record<string, { label: string; icon: LucideIcon }> = {
  worker: { label: "Trabajador", icon: User },
  dosimeter: { label: "Dosímetro", icon: Radio },
  document: { label: "Documento", icon: FileText },
  procedure: { label: "Procedimiento", icon: ClipboardList },
  instrument: { label: "Instrumento", icon: Waves },
  equipment: { label: "Equipo", icon: MonitorCog },
  installation: { label: "Autorización", icon: BadgeCheck },
  source: { label: "Fuente sellada", icon: Atom },
  i131: { label: "Paciente I‑131", icon: Syringe },
  incident: { label: "Incidente", icon: AlertTriangle },
  "rt-incident": { label: "Incidente RT", icon: Zap },
  spill: { label: "Derrame", icon: Droplets },
  capa: { label: "CAPA", icon: ClipboardCheck },
  plan: { label: "Plan de mejora", icon: Target },
  risk: { label: "Riesgo", icon: ShieldAlert },
  training: { label: "Capacitación", icon: GraduationCap },
  compliance: { label: "Requisito", icon: BookOpen },
  ppe: { label: "EPP", icon: HardHat },
  waste: { label: "Residuo", icon: Recycle },
  transport: { label: "Envío", icon: Truck },
  radionuclide: { label: "Radionúclido", icon: FlaskConical },
  "env-point": { label: "Punto ambiental", icon: MapPin },
  contamination: { label: "Contaminación", icon: Droplets },
  "linac-doc": { label: "Documento LINAC", icon: FileText },
  ordenamiento: { label: "Normativa", icon: Scale },
};

const FALLBACK_META = { label: "Registro", icon: FileText };
export function recordMeta(type: string): { label: string; icon: LucideIcon } {
  return RECORD_META[type] ?? FALLBACK_META;
}

export const KIND_META: Record<CatalogEntry["kind"], { label: string; icon: LucideIcon }> = {
  module: { label: "Módulo", icon: LayoutGrid },
  section: { label: "Subcategoría", icon: ListTree },
  page: { label: "Pantalla", icon: PanelsTopLeft },
};

/** Texto con las palabras coincidentes resaltadas. */
export function Highlight({ text, query, className }: { text: string; query: string; className?: string }) {
  const parts = useMemo(() => highlightParts(text, query), [text, query]);
  return (
    <span className={className}>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="rounded-[3px] bg-accent-subtle px-0.5 font-semibold text-accent">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </span>
  );
}

// ---- Búsquedas recientes (localStorage) -----------------------------------
const RECENT_KEY = "rpms.search.recent";
export function getRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}
export function pushRecent(q: string) {
  const t = q.trim();
  if (t.length < 2) return;
  try {
    const list = [t, ...getRecent().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* sin almacenamiento */
  }
}
export function clearRecent() {
  try {
    localStorage.removeItem(RECENT_KEY);
  } catch {
    /* ignore */
  }
}

// ---- Hook principal --------------------------------------------------------
type ApiResponse = { records: RecordHit[]; suggestion: string | null };
const responseCache = new Map<string, ApiResponse>();

export interface GlobalSearchState {
  pages: PageHit[];
  records: RecordHit[];
  suggestion: string | null;
  loading: boolean;
  /** true cuando la consulta tiene largo suficiente para buscar. */
  active: boolean;
}

/**
 * Consulta el motor global. Las pantallas/módulos se calculan en el navegador
 * (instantáneo) y los registros se piden a /api/search con antirrebote.
 */
export function useGlobalSearch(
  query: string,
  opts: { moduleSlug?: string | null; onlyModule?: boolean; limit?: number; pageLimit?: number; enabled?: boolean; delay?: number } = {},
): GlobalSearchState {
  const { moduleSlug = null, onlyModule = false, limit = 30, pageLimit = 8, enabled = true, delay = 220 } = opts;
  const q = query.trim();
  const active = enabled && q.length >= 2;

  const pages = useMemo<PageHit[]>(
    () => (active ? searchCatalog(q, { moduleSlug, onlyModule, limit: pageLimit }).map((r) => ({ ...r.item, score: r.score })) : []),
    [active, q, moduleSlug, onlyModule, pageLimit],
  );

  const [data, setData] = useState<ApiResponse>({ records: [], suggestion: null });
  const [loading, setLoading] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!active) {
      setData({ records: [], suggestion: null });
      setLoading(false);
      return;
    }
    const params = new URLSearchParams({ q, limit: String(limit) });
    if (moduleSlug) params.set("module", moduleSlug);
    if (onlyModule) params.set("scope", "module");
    const key = params.toString();
    const hit = responseCache.get(key);
    if (hit) {
      setData(hit);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = setTimeout(() => {
      ctrl.current?.abort();
      const c = new AbortController();
      ctrl.current = c;
      fetch(`/api/search?${key}`, { signal: c.signal })
        .then((r) => (r.ok ? r.json() : { records: [], suggestion: null }))
        .then((j) => {
          const v: ApiResponse = { records: Array.isArray(j.records) ? j.records : [], suggestion: j.suggestion ?? null };
          if (responseCache.size > 80) responseCache.clear();
          responseCache.set(key, v);
          setData(v);
          setLoading(false);
        })
        .catch((e) => {
          if ((e as Error)?.name !== "AbortError") {
            setData({ records: [], suggestion: null });
            setLoading(false);
          }
        });
    }, delay);
    return () => clearTimeout(t);
  }, [active, q, moduleSlug, onlyModule, limit, delay]);

  return { pages, records: active ? data.records : [], suggestion: active ? data.suggestion : null, loading: active && loading, active };
}

/** Agrupa registros por módulo conservando el orden de relevancia. */
export function groupByModule(records: RecordHit[]): { slug: string; title: string; items: RecordHit[] }[] {
  const map = new Map<string, { slug: string; title: string; items: RecordHit[] }>();
  for (const r of records) {
    const slug = r.moduleSlug ?? "otros";
    if (!map.has(slug)) map.set(slug, { slug, title: r.moduleTitle ?? "Otros registros", items: [] });
    map.get(slug)!.items.push(r);
  }
  return Array.from(map.values());
}
