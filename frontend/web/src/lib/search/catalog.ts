/**
 * Catálogo navegable del sistema para el buscador: los 10 módulos, sus
 * subcategorías (secciones) y cada pantalla, generado desde `lib/modules.ts`.
 * Si se agrega una pantalla al menú, queda buscable automáticamente.
 */
import { MODULES, moduleForPath } from "@/lib/modules";
import { indexDoc, rank, type IndexedDoc, type PreparedQuery } from "./fuzzy";
import { tokenize } from "./text";

export type CatalogKind = "module" | "section" | "page";

export interface CatalogEntry {
  id: string;
  kind: CatalogKind;
  title: string;
  /** Ruta legible: "Módulo › Subcategoría". */
  breadcrumb: string;
  href: string;
  moduleSlug: string;
  moduleTitle: string;
  hint?: string;
}

/** Palabras clave adicionales por módulo (siglas y términos de uso diario). */
const MODULE_KEYWORDS: Record<string, string> = {
  desempeno: "kpi indicadores semaforo desempeño gestion panel inicio",
  "poe-dosimetria": "poe trabajadores personal expuesto dosimetria dosis tld dosimetros run",
  vigilancia: "contaminacion frotis tasa de dosis zonas acceso publico ambiental derrames epp",
  instrumentacion: "instrumentos detectores calibracion mantencion equipos rayos x seremi proveedores",
  "control-calidad": "control de calidad qc qa activimetro gammacamara spect pet/ct linac tecdoc",
  radioterapia: "radioterapia rt linac acelerador cml sigr braquiterapia",
  "medicina-nuclear": "medicina nuclear mn radiofarmacia radionuclidos i-131 yodo pet/ct liberacion de salas pacientes",
  "fuentes-residuos": "fuentes selladas residuos radiactivos decaimiento etiquetas bodega transporte bultos",
  blindaje: "blindaje barreras bunker ncrp 147 151 calculo plomo hormigon",
  gestion: "gestion normativa cchen ns-06 documentos procedimientos auditorias capa riesgos incidentes emergencia",
};

/** Palabras clave adicionales por pantalla (lo que la gente escribe para encontrarla). */
const ROUTE_KEYWORDS: Record<string, string> = {
  "/": "inicio home panel kpi indice global",
  "/workers": "personas funcionarios poe nomina listado run rut",
  "/special-surveillance": "embarazo embarazada lactancia gestante vigilancia",
  "/medical-exams": "examen medico salud ocupacional",
  "/training": "capacitacion curso formacion certificado",
  "/dosimetria": "dosis lecturas mensual trimestral",
  "/dosimetry/quarterly": "trimestre dosis cchen",
  "/dosimetry/worker-history": "historial dosis trabajador",
  "/dosimetry/import-quarterly": "importar planilla excel cchen",
  "/dosimetry/import-pdf": "importar pdf informe dosis",
  "/dosimeters": "dosimetro tld asignacion entrega devolucion",
  "/contamination": "frotis contaminacion superficial bq/cm2 monitoreo sala laboratorio",
  "/spills": "derrame contaminacion descontaminacion",
  "/classified-zones": "zona controlada supervisada señalizacion",
  "/ppe-radiation": "epp delantal plomado protector tiroides lentes plomados inspeccion qr",
  "/instruments": "detector geiger monitor contador camara de ionizacion survey",
  "/instruments/calibrations": "calibracion certificado factor vencimiento",
  "/equipment": "rayos x rx tomografo angiografo arco c mamografo resolucion seremi autorizacion cchen",
  "/quality-control/activimetro": "activimetro calibrador de dosis curiometro tecdoc 602 exactitud precision linealidad",
  "/quality-control": "control de calidad tecdoc 602 gammacamara spect pet ct contador de pozo sonda captacion uniformidad resolucion centro de rotacion suv chi cuadrado",
  "/quality-control/registrar": "registrar control de calidad diario flood fondo pico",
  "/quality-control/programa": "procedimientos poe programa garantia de calidad tecdoc 602",
  "/linac": "acelerador lineal linac cml",
  "/linac/qc": "control de calidad linac tg142 diario mensual anual",
  "/radioterapia": "radioterapia sigr incidentes riesgos",
  "/nuclear-medicine": "medicina nuclear mn",
  "/radiopharmacy": "radiofarmaco preparacion generador tecnecio mo-99 tc-99m",
  "/radionuclides": "isotopos periodo semidesintegracion vida media",
  "/i131": "yodo i-131 radioyodo tiroides administracion pacientes dosis terapia",
  "/i131/isolation": "aislamiento alta paciente i-131",
  "/petct": "pet/ct f-18 fdg examenes",
  "/room-clearance": "liberacion de sala habitacion i-131 tasa de dosis",
  "/room-release": "rotulo liberacion sala",
  "/sealed-sources": "fuente sellada cs-137 co-57 ba-133 calibracion",
  "/leak-tests": "estanqueidad frotis fuente sellada fuga",
  "/residuos": "residuos radiactivos desechos decaimiento eliminacion",
  "/residuos/bodega": "bodega almacen residuos pendientes eliminar",
  "/residuos/registro": "etiqueta rotulo residuo registro",
  "/transport": "transporte bulto indice de transporte it ssr-6 envio",
  "/transport/envios": "envios despacho transporte",
  "/blindaje": "blindaje asistente calculo barrera bunker sala rayos x tc pet braquiterapia",
  "/shielding": "blindaje calculadora plomo",
  "/compliance": "cumplimiento ns-06 normativa requisitos ds 3 ds 133",
  "/procedures": "procedimiento protocolo instructivo",
  "/documents": "documento pdf biblioteca normativa archivo",
  "/licenses": "autorizacion licencia cchen instalacion",
  "/capa": "no conformidad accion correctiva preventiva",
  "/risks": "riesgo matriz peligro",
  "/incidents": "incidente evento accidente notificacion",
  "/emergency": "emergencia contingencia plan",
  "/emergency-drills": "simulacro emergencia",
  "/alara": "alara optimizacion dosis",
  "/public-dose": "dosis publico poblacion",
  "/expiries": "vencimientos vence caducidad",
  "/search": "buscar busqueda",
};

function sectionAnchor(title: string): string {
  return tokenize(title, { keepStopwords: true }).join("-") || "seccion";
}

export function moduleSectionHref(moduleSlug: string, sectionTitle: string): string {
  return `/modulos/${moduleSlug}#${sectionAnchor(sectionTitle)}`;
}

export { sectionAnchor };

/** Construye todas las entradas del catálogo (módulos, secciones y pantallas). */
export function buildCatalog(): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  const seenHref = new Set<string>();
  for (const m of MODULES) {
    out.push({
      id: `module:${m.slug}`,
      kind: "module",
      title: m.title,
      breadcrumb: "Módulo",
      href: `/modulos/${m.slug}`,
      moduleSlug: m.slug,
      moduleTitle: m.title,
      hint: m.description,
    });
    for (const s of m.sections) {
      out.push({
        id: `section:${m.slug}:${s.title}`,
        kind: "section",
        title: s.title,
        breadcrumb: m.title,
        href: moduleSectionHref(m.slug, s.title),
        moduleSlug: m.slug,
        moduleTitle: m.title,
        hint: s.links.map((l) => l.label).join(" · "),
      });
      for (const l of s.links) {
        if (seenHref.has(l.href)) continue;
        seenHref.add(l.href);
        out.push({
          id: `page:${l.href}`,
          kind: "page",
          title: l.label,
          breadcrumb: `${m.title} › ${s.title}`,
          href: l.href,
          moduleSlug: m.slug,
          moduleTitle: m.title,
          hint: l.hint,
        });
      }
    }
  }
  return out;
}

let cached: { entries: CatalogEntry[]; docs: IndexedDoc<CatalogEntry>[] } | null = null;

function getIndex() {
  if (cached) return cached;
  const entries = buildCatalog();
  const docs = entries.map((e) =>
    indexDoc(e, [
      { text: e.title, weight: 1 },
      {
        text: [
          e.kind === "page" ? ROUTE_KEYWORDS[e.href] : null,
          e.kind === "module" ? MODULE_KEYWORDS[e.moduleSlug] : null,
        ]
          .filter(Boolean)
          .join(" "),
        weight: 0.8,
      },
      { text: e.breadcrumb === "Módulo" ? null : e.breadcrumb, weight: 0.55 },
      { text: e.hint, weight: e.kind === "section" ? 0.5 : 0.45 },
    ]),
  );
  cached = { entries, docs };
  return cached;
}

export function catalogEntries(): CatalogEntry[] {
  return getIndex().entries;
}

/** Busca módulos, subcategorías y pantallas. `moduleSlug` prioriza (o limita) a un módulo. */
export function searchCatalog(
  query: string | PreparedQuery,
  opts: { moduleSlug?: string | null; onlyModule?: boolean; limit?: number } = {},
) {
  const { docs } = getIndex();
  const pool = opts.onlyModule && opts.moduleSlug ? docs.filter((d) => d.item.moduleSlug === opts.moduleSlug) : docs;
  return rank(pool, query, {
    limit: opts.limit ?? 12,
    minScore: 0.35,
    boost: (e) =>
      (opts.moduleSlug && e.moduleSlug === opts.moduleSlug ? 1.15 : 1) *
      (e.kind === "page" ? 1 : e.kind === "module" ? 1.05 : 0.9),
  });
}

/** Vocabulario del catálogo (para "¿Quisiste decir…?"). */
export function catalogVocabulary(): Set<string> {
  const v = new Set<string>();
  for (const d of getIndex().docs) for (const f of d.fields) for (const t of f.norm.split(" ")) if (t.length >= 3) v.add(t);
  for (const k of Object.values(ROUTE_KEYWORDS)) for (const t of k.split(" ")) v.add(t);
  return v;
}

/** Módulo dueño de una ruta (para agrupar registros de la base de datos). */
export function moduleOfHref(href: string): { slug: string; title: string } | null {
  const m = moduleForPath(href.split(/[?#]/)[0] ?? href);
  return m ? { slug: m.slug, title: m.title } : null;
}
