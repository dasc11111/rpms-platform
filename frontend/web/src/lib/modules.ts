/**
 * Mapa de módulos del sistema RPMS.
 *
 * Las ~170 pantallas existentes se agrupan en 10 módulos por afinidad
 * técnica (física médica / protección radiológica). La agrupación es solo de
 * navegación: cada pantalla conserva su ruta y su tabla en la base de datos,
 * por lo que no se pierde ni se mueve ningún dato ya cargado.
 */
import type { LucideIcon } from "lucide-react";
import {
  Gauge, Users, Radar, Wrench, CheckSquare, Zap, Atom, Recycle, ShieldCheck, Scale, Library,
} from "lucide-react";

export interface ModuleLink {
  href: string;
  label: string;
  hint?: string;
}

export interface ModuleSection {
  title: string;
  links: ModuleLink[];
}

export interface AppModule {
  slug: string;
  title: string;
  short: string;
  description: string;
  icon: LucideIcon;
  /** Ruta principal del módulo (pantalla que se abre al pulsarlo). */
  home: string;
  sections: ModuleSection[];
}

export const MODULES: AppModule[] = [
  {
    slug: "desempeno",
    title: "Panel de Desempeño PR",
    short: "Desempeño PR",
    description: "Indicadores clave del programa de protección radiológica, alertas, vencimientos y reportes de gestión.",
    icon: Gauge,
    home: "/",
    sections: [
      {
        title: "Indicadores",
        links: [
          { href: "/", label: "Panel de Desempeño PR", hint: "KPIs con semáforo e índice global" },
          { href: "/indicators", label: "Indicadores detallados (NS‑06.0)" },
          { href: "/panel-operativo", label: "Resumen operativo POE", hint: "Autorizaciones, servicios y alertas de dosímetros" },
          { href: "/dashboard", label: "Resumen ejecutivo" },
        ],
      },
      {
        title: "Alertas y seguimiento",
        links: [
          { href: "/alerts", label: "Alertas del sistema" },
          { href: "/correo", label: "Correo", hint: "Bandeja de entrada, responder y redactar" },
          { href: "/notifications", label: "Notificaciones" },
          { href: "/expiries", label: "Vencimientos" },
          { href: "/search", label: "Búsqueda global" },
        ],
      },
      {
        title: "Informes",
        links: [
          { href: "/management-report", label: "Informe de gestión" },
          { href: "/annual-report", label: "Informe anual integrado" },
          { href: "/reports", label: "Reportes" },
        ],
      },
    ],
  },
  {
    slug: "poe-dosimetria",
    title: "POE y Dosimetría",
    short: "POE y Dosimetría",
    description: "Personal ocupacionalmente expuesto: registro, dosimetría externa e interna, salud ocupacional y formación.",
    icon: Users,
    home: "/workers",
    sections: [
      {
        title: "Personal expuesto",
        links: [
          { href: "/workers", label: "Trabajadores POE" },
          { href: "/workers/inactive", label: "Trabajadores inactivos" },
          { href: "/encargado-pr", label: "Portal Encargado PR" },
          { href: "/special-surveillance", label: "Vigilancia especial (embarazo/lactancia)" },
          { href: "/medical-exams", label: "Exámenes médicos" },
          { href: "/training", label: "Capacitación" },
          { href: "/contractors", label: "Contratistas POE externos" },
        ],
      },
      {
        title: "Dosimetría externa",
        links: [
          { href: "/dosimetria", label: "Dosimetría POE (registros)" },
          { href: "/dosimetry/quarterly", label: "Registros trimestrales" },
          { href: "/dosimetry/worker-history", label: "Historial de dosis individual" },
          { href: "/dosimetry/annual-summary", label: "Resumen anual de dosis" },
          { href: "/dosimetry/stats", label: "Estadísticas de dosis" },
          { href: "/personal-dosimetry", label: "Dosimetría personal" },
          { href: "/alara", label: "Programa ALARA" },
        ],
      },
      {
        title: "Dosímetros y carga de datos",
        links: [
          { href: "/dosimeters", label: "Dosímetros" },
          { href: "/dosimeters/alerts", label: "Alertas de dosímetros" },
          { href: "/dosimeters/stats", label: "Estadísticas de dosímetros" },
          { href: "/dosimetry/entrega", label: "Entrega de dosímetros" },
          { href: "/dosimetry/returns", label: "Devolución de dosímetros (panel)" },
          { href: "/dosimetry/returns/registro", label: "Lista de devolución" },
          { href: "/dosimetry/returns/no-usados", label: "Dosímetros no usados" },
          { href: "/dosimetry/returns/no-devueltos", label: "No devueltos y seguimiento" },
          { href: "/dosimetry/late-returns", label: "Devueltos fuera de plazo" },
          { href: "/dosimetry/import-quarterly", label: "Importar planilla CCHEN" },
          { href: "/dosimetry/import-pdf", label: "Importar PDF de dosis" },
          { href: "/dosimetry/manual", label: "Ingreso manual de dosis" },
          { href: "/dosimetry/documents", label: "Documentos de dosimetría" },
          { href: "/dosimetry/export", label: "Exportar informe de dosis" },
        ],
      },
      {
        title: "Dosimetría interna",
        links: [
          { href: "/internal-dosimetry", label: "Dosimetría interna" },
          { href: "/personal-contamination", label: "Contaminación personal" },
        ],
      },
    ],
  },
  {
    slug: "vigilancia",
    title: "Vigilancia Radiológica",
    short: "Vigilancia",
    description: "Vigilancia del lugar de trabajo: tasas de dosis, contaminación superficial, zonas clasificadas, acceso y dosis al público.",
    icon: Radar,
    home: "/contamination",
    sections: [
      {
        title: "Contaminación superficial",
        links: [
          { href: "/contamination", label: "Registros de contaminación" },
          { href: "/contamination/measurement-points", label: "Puntos de medición" },
          { href: "/contamination/limits", label: "Límites por radionúclido" },
          { href: "/contamination/stats", label: "Estadísticas" },
          { href: "/contamination/export", label: "Exportar" },
          { href: "/spills", label: "Derrames radiactivos" },
        ],
      },
      {
        title: "Monitoreo de área y ambiental",
        links: [
          { href: "/area-monitoring", label: "Monitoreo de área" },
          { href: "/environmental-monitoring", label: "Monitoreo ambiental" },
          { href: "/public-dose", label: "Dosis a miembros del público" },
        ],
      },
      {
        title: "Zonas",
        links: [
          { href: "/classified-zones", label: "Zonas clasificadas" },
          { href: "/zone-access", label: "Control de acceso" },
          { href: "/ppe-radiation", label: "EPP radiológico" },
          { href: "/ppe-radiation/inventario", label: "EPP radiológico: inventario y QR" },
        ],
      },
    ],
  },
  {
    slug: "instrumentacion",
    title: "Instrumentación y Equipos",
    short: "Instrumentación",
    description: "Monitores de radiación y equipos generadores: inventario, calibración trazable, mantención y proveedores.",
    icon: Wrench,
    home: "/instruments",
    sections: [
      {
        title: "Instrumentos de medición",
        links: [
          { href: "/instruments", label: "Instrumentos" },
          { href: "/instruments/calibrations", label: "Estado de calibraciones" },
          { href: "/instruments/maintenances", label: "Estado de mantenciones" },
          { href: "/instruments/operational-check", label: "Verificación operacional" },
          { href: "/instruments-maintenance", label: "Calibraciones y mantenciones" },
          { href: "/calibrations-overview", label: "Resumen de calibraciones" },
          { href: "/maintenances-overview", label: "Resumen de mantenciones" },
          { href: "/waste-calibration", label: "Calibración de detectores (residuos)" },
        ],
      },
      {
        title: "Equipos radiológicos",
        links: [
          { href: "/equipment", label: "Equipos radiológicos" },
          { href: "/equipment-calibration", label: "Calibración y control de calidad de equipos" },
        ],
      },
      {
        title: "Proveedores",
        links: [
          { href: "/service-providers", label: "Proveedores de servicio PR" },
          { href: "/vendors", label: "Proveedores" },
        ],
      },
    ],
  },
  {
    slug: "control-calidad",
    title: "Control de Calidad",
    short: "Control de Calidad",
    description: "Programa OIEA TECDOC‑602 para activímetro, contadores, sonda de captación, gammacámara, SPECT y PET/CT: controles diarios, líneas base, tolerancias, tendencias y POE. El CC del acelerador está en Radioterapia.",
    icon: CheckSquare,
    home: "/quality-control",
    sections: [
      {
        title: "Medicina nuclear",
        links: [
          { href: "/quality-control", label: "Panel de control de calidad", hint: "Qué toca hoy y si cada equipo está apto" },
          { href: "/quality-control/registrar", label: "Registrar control", hint: "Guiado, con evaluación en vivo" },
          { href: "/quality-control/historial", label: "Historial y tendencias" },
          { href: "/quality-control/equipos", label: "Equipos y líneas base" },
          { href: "/quality-control/programa", label: "Programa y procedimientos", hint: "TECDOC‑602 con esquemas y POE en PDF" },
        ],
      },
    ],
  },
  {
    slug: "radioterapia",
    title: "Radioterapia",
    short: "Radioterapia",
    description: "Acelerador lineal y servicio de radioterapia: puesta en servicio, control de calidad TG‑142, mantención, protección radiológica, eventos y auditorías.",
    icon: Zap,
    home: "/radioterapia",
    sections: [
      {
        // Una entrada por función. Las sub‑vistas se abren como pestañas
        // dentro de cada función (components/radioterapia/rt-nav.tsx).
        title: "Radioterapia",
        links: [
          { href: "/radioterapia", label: "Panel de Radioterapia", hint: "¿Apto para tratar?, vencimientos, PR y eventos abiertos" },
          { href: "/linac", label: "Equipo", hint: "Ficha técnica, autorizaciones y uso clínico" },
          { href: "/linac/acceptance", label: "Puesta en servicio", hint: "Aceptación, comisionamiento, datos de haz y línea base" },
          { href: "/linac/qc", label: "Control de calidad LINAC", hint: "Plan TG‑142, registro, tendencias, alertas e instrumentos" },
          { href: "/linac/maintenance", label: "Mantenimiento LINAC" },
          { href: "/radioterapia/proteccion", label: "Protección radiológica", hint: "Programa CCHEN NS‑04.0, verificación de seguridad, levantamiento radiométrico, blindaje y personal" },
          { href: "/radioterapia/incidentes", label: "Eventos y riesgos", hint: "Incidentes, matriz de riesgos y CAPA" },
          { href: "/radioterapia/auditorias", label: "Auditorías de radioterapia" },
          { href: "/radioterapia/capacitacion", label: "Capacitación de radioterapia" },
          { href: "/linac/documents", label: "Documentos de radioterapia", hint: "Documentos, historial y exportación" },
        ],
      },
    ],
  },
  {
    slug: "medicina-nuclear",
    title: "Medicina Nuclear y Terapia",
    short: "Medicina Nuclear",
    description: "Diagnóstico y terapia con radionúclidos: I‑131, PET/CT, radiofarmacia y liberación de salas y pacientes.",
    icon: Atom,
    home: "/nuclear-medicine",
    sections: [
      {
        // Una entrada por función. Las sub‑vistas (estadísticas, exportar,
        // alertas…) se abren como pestañas dentro de cada función.
        title: "Medicina nuclear",
        links: [
          { href: "/nuclear-medicine", label: "Panel de Medicina Nuclear", hint: "Indicadores, alertas y estado del activímetro" },
          { href: "/i131", label: "Terapia con I‑131", hint: "Panel clínico, registros, retratamientos y actividad acumulada" },
          { href: "/petct", label: "PET/CT", hint: "Exámenes, estadísticas y alertas" },
          { href: "/radiopharmacy", label: "Radiofarmacia" },
          { href: "/room-clearance", label: "Liberación de salas", hint: "Contaminación de laboratorio y sala" },
          { href: "/room-release", label: "Alta de habitación I‑131", hint: "Acta de liberación de habitación hospitalizada" },
          { href: "/nuclear-medicine/patients", label: "Pacientes y tratamientos" },
          { href: "/nuclear-medicine/incidents", label: "Incidentes MN" },
          { href: "/nuclear-medicine/references", label: "Referencias técnicas" },
          { href: "/nuclear-medicine/decaimiento", label: "Calculadora de decaimiento", hint: "Calculadora, curva medida diaria (p. ej. Mo‑99) y comparación semanal, mensual y anual" },
          { href: "/radionuclides", label: "Catálogo de radionúclidos" },
        ],
      },
      {
        title: "Seguridad del laboratorio (CCHEN NS‑06.0)",
        links: [
          { href: "/nuclear-medicine/ns06", label: "Cumplimiento NS‑06.0", hint: "Matriz de requisitos, brechas, evidencia PDF y dosis vs límites de diseño" },
          { href: "/nuclear-medicine/ns06/instalacion", label: "Instalación y verificación", hint: "Plano del laboratorio, verificación diaria/mensual/anual y levantamiento a 30 cm" },
          { href: "/nuclear-medicine/ns06/recepcion", label: "Recepción de bultos e inventario", hint: "Actividad, integridad, frotis, categoría SSR‑6 e inventario con decaimiento" },
          { href: "/nuclear-medicine/ns06/egreso", label: "Egreso de pacientes con I‑131", hint: "Dosis a cuidador y público (5/1 mSv), constancia e instrucciones" },
        ],
      },
      {
        title: "Control de calidad",
        links: [
          { href: "/quality-control/activimetro", label: "Control de calidad del activímetro", hint: "TECDOC‑602 · Anexo QA 08" },
        ],
      },
    ],
  },
  {
    slug: "fuentes-residuos",
    title: "Fuentes, Residuos y Transporte",
    short: "Fuentes y Residuos",
    description: "Ciclo de vida del material radiactivo: fuentes selladas, residuos y dispensa, y transporte según SSR‑6.",
    icon: Recycle,
    home: "/sources",
    sections: [
      {
        title: "Fuentes radiactivas",
        links: [
          { href: "/sources", label: "Fuentes radiactivas" },
          { href: "/sources/movements", label: "Movimientos IMAR" },
          { href: "/radioactive-sources", label: "Fuentes (registro normativo)" },
          { href: "/sealed-sources", label: "Fuentes selladas" },
          { href: "/leak-tests", label: "Pruebas de estanqueidad" },
        ],
      },
      {
        title: "Residuos radiactivos",
        links: [
          { href: "/residuos", label: "Dashboard de residuos" },
          { href: "/residuos/bodega", label: "Bodega por eliminar" },
          { href: "/residuos/registro", label: "Registro y etiquetas" },
          { href: "/residuos/formulas", label: "Fórmulas y parámetros" },
        ],
      },
      {
        title: "Transporte de material radiactivo",
        links: [
          { href: "/transport", label: "Panel de transporte", hint: "Envíos, cumplimiento SSR-6, categorías de bulto y autorización" },
          { href: "/transport/envios", label: "Registro de envíos" },
          { href: "/transport/dispatch-documents", label: "Guías de despacho" },
          { href: "/transport/authorization", label: "Autorización CCHEN de transporte" },
          { href: "/transport/oprs", label: "OPR de transporte" },
          { href: "/transport/drivers", label: "Conductores autorizados" },
          { href: "/transport/radionuclides", label: "Catálogo de radionúclidos" },
        ],
      },
    ],
  },
  {
    slug: "blindaje",
    title: "Blindaje y Diseño",
    short: "Blindaje",
    description: "Cálculo de blindajes NCRP 147 / 151 e IAEA SRS‑47 para LINAC, rayos X, TC, PET y braquiterapia.",
    icon: ShieldCheck,
    home: "/blindaje",
    sections: [
      {
        title: "Asistentes de cálculo",
        links: [
          { href: "/blindaje", label: "Asistentes guiados por modalidad" },
          { href: "/blindaje/avanzado", label: "Modo avanzado" },
          { href: "/shielding", label: "Calculadora de blindaje" },
        ],
      },
    ],
  },
  {
    slug: "gestion",
    title: "Gestión y Cumplimiento Regulatorio",
    short: "Gestión y Cumplimiento",
    description: "Sistema de gestión del programa PR: licencias e inspecciones CCHEN, auditorías, CAPA, riesgos, emergencias y documentos.",
    icon: Scale,
    home: "/radiation-program",
    sections: [
      {
        title: "Programa de protección radiológica",
        links: [
          { href: "/radiation-program", label: "Programa PR (PPR)" },
          { href: "/objectives", label: "Objetivos y plan anual" },
          { href: "/committee", label: "Comité PR — sesiones" },
          { href: "/committee-meetings", label: "Comité PR — actas" },
          { href: "/compliance", label: "Cumplimiento NS‑06.0" },
          { href: "/procedures", label: "Procedimientos" },
          { href: "/documents", label: "Biblioteca de documentos" },
          { href: "/logbook", label: "Libro de novedades" },
        ],
      },
      {
        title: "Regulador (CCHEN)",
        links: [
          { href: "/cchen-licenses", label: "Licencias CCHEN" },
          { href: "/operating-licenses", label: "Licencias de operación" },
          { href: "/licenses", label: "Autorizaciones CCHEN" },
          { href: "/cchen-inspections", label: "Inspecciones CCHEN (oficial)" },
          { href: "/inspections", label: "Inspecciones" },
          { href: "/cchen-communications", label: "Comunicaciones CCHEN" },
          { href: "/cchen-declarations", label: "Declaración anual de dosis" },
          { href: "/f01-cchen", label: "Formulario F‑01" },
          { href: "/regulatory-reports", label: "Reportes regulatorios" },
          { href: "/reports/annual-cchen", label: "Reporte anual CCHEN" },
        ],
      },
      {
        title: "Mejora continua",
        links: [
          { href: "/audits", label: "Auditorías internas PR" },
          { href: "/internal-audits", label: "Auditorías internas (gestión)" },
          { href: "/capa", label: "CAPA — no conformidades" },
          { href: "/improvement-plans", label: "Planes de mejora" },
          { href: "/changes", label: "Gestión de cambios" },
          { href: "/risks", label: "Riesgos radiológicos" },
        ],
      },
      {
        title: "Incidentes y emergencias",
        links: [
          { href: "/incidents", label: "Incidentes" },
          { href: "/emergency", label: "Plan de contingencia" },
          { href: "/emergency-drills", label: "Simulacros de emergencia" },
        ],
      },
    ],
  },  {
    slug: "ordenamiento",
    title: "Ordenamiento Nuclear y Radiológico",
    short: "Ordenamiento N y R",
    description: "Normativa vigente ordenada por jerarquía (leyes, decretos, normas técnicas, resoluciones y guías IAEA/ICRP), con buscador en el contenido, vista previa, descarga y envío por correo.",
    icon: Library,
    home: "/ordenamiento",
    sections: [
      {
        title: "Biblioteca normativa",
        links: [
          { href: "/ordenamiento", label: "Buscador y biblioteca", hint: "Busca en nombres y contenido de cada documento" },
          { href: "/ordenamiento/papelera", label: "Papelera y versiones anteriores" },
        ],
      },
    ],
  },
];

/** Todas las rutas con el módulo al que pertenecen. */
const ROUTE_INDEX: { href: string; module: AppModule }[] = MODULES.flatMap((m) =>
  m.sections.flatMap((s) => s.links.map((l) => ({ href: l.href, module: m }))),
);

/** Devuelve el módulo de una ruta (coincidencia por prefijo más largo). */
export function moduleForPath(pathname: string): AppModule | null {
  if (pathname.startsWith("/modulos/")) {
    const slug = pathname.split("/")[2];
    return MODULES.find((m) => m.slug === slug) ?? null;
  }
  let best: { href: string; module: AppModule } | null = null;
  for (const r of ROUTE_INDEX) {
    const match = r.href === "/" ? pathname === "/" : pathname === r.href || pathname.startsWith(r.href + "/");
    if (match && (!best || r.href.length > best.href.length)) best = r;
  }
  return best?.module ?? null;
}

/** true si el enlace corresponde exactamente a la pantalla actual (o una subruta sin enlace propio). */
export function isLinkActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (pathname === href) return true;
  if (!pathname.startsWith(href + "/")) return false;
  // Si existe un enlace más específico que también coincide, este no es el activo.
  return !ROUTE_INDEX.some((r) => r.href.length > href.length && (pathname === r.href || pathname.startsWith(r.href + "/")));
}
