/**
 * Índice de registros de la base de datos para el buscador global (solo servidor).
 *
 * Las tablas del RPMS son pequeñas (cientos de filas), así que en vez de
 * depender de extensiones de Postgres (pg_trgm/unaccent no están instaladas
 * en Neon) se cargan los campos buscables una vez, se indexan en memoria y se
 * puntúan con el motor difuso. El índice se refresca cada 2 minutos.
 * Cada consulta es tolerante a fallos: si una tabla no existe, se omite.
 */
import { sql } from "@/lib/db";
import { indexDoc, prepareQuery, rank, type IndexedDoc, type SearchField } from "./fuzzy";
import { moduleOfHref } from "./catalog";
import { looksNumeric, rutKey } from "./text";

export type RecordType =
  | "worker" | "dosimeter" | "document" | "procedure" | "instrument" | "equipment" | "source"
  | "i131" | "incident" | "rt-incident" | "spill" | "capa" | "plan" | "risk" | "training"
  | "compliance" | "ppe" | "waste" | "transport" | "radionuclide" | "env-point" | "contamination"
  | "linac-doc" | "installation" | "ordenamiento";

export interface RecordEntry {
  id: string;
  type: RecordType;
  title: string;
  subtitle: string;
  href: string;
  meta?: string;
  moduleSlug: string | null;
  moduleTitle: string | null;
}

type Row = Record<string, any>;

interface Source {
  type: RecordType;
  sql: string;
  map: (r: Row) => { entry: Omit<RecordEntry, "type" | "moduleSlug" | "moduleTitle">; fields: SearchField[]; rut?: string };
}

const q = (v: unknown) => encodeURIComponent(String(v ?? "").trim());
const fmtDate = (d: unknown) => {
  if (!d) return "";
  const dt = new Date(String(d));
  return Number.isNaN(dt.getTime()) ? String(d) : dt.toLocaleDateString("es-CL", { timeZone: "UTC" });
};
const join = (...parts: unknown[]) => parts.filter((p) => p !== null && p !== undefined && String(p).trim() !== "").join(" · ");

const SOURCES: Source[] = [
  {
    type: "worker",
    sql: `SELECT id, name, rut, dv, role, service, unit, category, estamento, email, status FROM workers LIMIT 3000`,
    map: (r) => ({
      entry: {
        id: `worker-${r.id}`,
        title: r.name ?? `Trabajador #${r.id}`,
        subtitle: join(r.service, r.rut ? `${r.rut}${r.dv ? "-" + r.dv : ""}` : null, r.role),
        href: `/workers/${r.id}`,
        meta: r.status === "inactive" ? "Inactivo" : r.status === "suspended" ? "Suspendido" : "Activo",
      },
      fields: [
        { text: r.name, weight: 1 },
        { text: join(r.rut, r.email), weight: 0.9 },
        { text: join(r.service, r.unit, r.role, r.category, r.estamento), weight: 0.5 },
      ],
      rut: r.rut,
    }),
  },
  {
    type: "dosimeter",
    sql: `SELECT DISTINCT ON (code) id, code, type, status, worker_name, worker_rut, service FROM dosimeters WHERE code IS NOT NULL ORDER BY code, updated_at DESC NULLS LAST LIMIT 3000`,
    map: (r) => ({
      entry: { id: `dosimeter-${r.id}`, title: `Dosímetro ${r.code}`, subtitle: join(r.worker_name, r.service, r.type), href: `/dosimeters?q=${q(r.code)}`, meta: r.status },
      fields: [
        { text: `${r.code} dosimetro`, weight: 1 },
        { text: join(r.worker_name, r.worker_rut), weight: 0.7 },
        { text: join(r.service, r.type), weight: 0.4 },
      ],
      rut: r.worker_rut,
    }),
  },
  {
    type: "document",
    sql: `SELECT d.id, d.original_name, d.doc_code, d.doc_type, d.subcategory, d.source_organism, d.description, d.keywords, c.name AS category_name
          FROM documents d LEFT JOIN document_categories c ON c.id = d.category_id LIMIT 3000`,
    map: (r) => {
      const name = String(r.original_name ?? `Documento #${r.id}`).replace(/\.(pdf|docx?|xlsx?)$/i, "");
      return {
        entry: { id: `doc-${r.id}`, title: name, subtitle: join(r.category_name, r.doc_code, r.source_organism), href: `/documents?q=${q(r.doc_code || name)}`, meta: r.doc_type },
        fields: [
          { text: name, weight: 1 },
          { text: join(r.doc_code, r.keywords), weight: 0.85 },
          { text: join(r.category_name, r.subcategory, r.doc_type, r.source_organism), weight: 0.55 },
          { text: String(r.description ?? "").slice(0, 400), weight: 0.4 },
        ],
      };
    },
  },
  {
    type: "procedure",
    sql: `SELECT id, code, title, category, service, status, description FROM procedures LIMIT 2000`,
    map: (r) => ({
      entry: { id: `proc-${r.id}`, title: r.title ?? r.code, subtitle: join(r.code, r.category, r.service), href: `/procedures?q=${q(r.code || r.title)}`, meta: r.status },
      fields: [{ text: r.title, weight: 1 }, { text: r.code, weight: 0.9 }, { text: join(r.category, r.service, String(r.description ?? "").slice(0, 300)), weight: 0.45 }],
    }),
  },
  {
    type: "instrument",
    sql: `SELECT id, code, name, brand, model, serial_number, service, location, status, radionuclide FROM instruments LIMIT 2000`,
    map: (r) => ({
      entry: { id: `instrument-${r.id}`, title: join(r.name, r.model ? `(${r.model})` : null).replace(" · (", " ("), subtitle: join(r.code, r.serial_number ? `S/N ${r.serial_number}` : null, r.service || r.location), href: `/instruments/${r.id}`, meta: r.status },
      fields: [{ text: r.name, weight: 1 }, { text: join(r.code, r.serial_number, r.brand, r.model), weight: 0.85 }, { text: join(r.service, r.location, r.radionuclide), weight: 0.45 }],
    }),
  },
  {
    type: "equipment",
    sql: `SELECT id, equipment_code, name, brand, model, serial_number, clinical_service, location, authorization_number, equipment_type_label, status, active FROM equipment WHERE active IS DISTINCT FROM false LIMIT 2000`,
    map: (r) => ({
      entry: { id: `equipment-${r.id}`, title: join(r.name, r.brand, r.model).replace(/ · /g, " "), subtitle: join(r.clinical_service, r.serial_number ? `S/N ${r.serial_number}` : null, r.authorization_number ? `Aut. ${r.authorization_number}` : null), href: `/equipment?q=${q(r.serial_number || r.equipment_code || r.name)}`, meta: r.equipment_type_label || r.status },
      fields: [{ text: join(r.name, r.equipment_type_label), weight: 1 }, { text: join(r.equipment_code, r.serial_number, r.brand, r.model, r.authorization_number), weight: 0.85 }, { text: join(r.clinical_service, r.location), weight: 0.5 }],
    }),
  },
  {
    type: "installation",
    sql: `SELECT id, authorization_number, practice, installation_type, clinical_service, expiry_date, status FROM cchen_installations LIMIT 500`,
    map: (r) => ({
      entry: { id: `inst-${r.id}`, title: `Autorización CCHEN ${r.authorization_number ?? ""}`.trim(), subtitle: join(r.practice, r.installation_type, r.clinical_service, r.expiry_date ? `vence ${fmtDate(r.expiry_date)}` : null), href: `/equipment?q=${q(r.authorization_number)}`, meta: r.status },
      fields: [{ text: `autorizacion cchen ${r.authorization_number ?? ""}`, weight: 1 }, { text: join(r.practice, r.installation_type, r.clinical_service), weight: 0.6 }],
    }),
  },
  {
    type: "source",
    sql: `SELECT id, source_id_cchen, serial_number, radionuclide, manufacturer, model, location, purpose, status FROM sealed_sources LIMIT 1000`,
    map: (r) => ({
      entry: { id: `source-${r.id}`, title: `Fuente ${r.radionuclide ?? ""} ${r.serial_number ? "S/N " + r.serial_number : ""}`.trim(), subtitle: join(r.source_id_cchen, r.location, r.purpose), href: `/sealed-sources?q=${q(r.serial_number || r.radionuclide)}`, meta: r.status },
      fields: [{ text: `fuente sellada ${r.radionuclide ?? ""}`, weight: 1 }, { text: join(r.serial_number, r.source_id_cchen, r.manufacturer, r.model), weight: 0.85 }, { text: join(r.location, r.purpose), weight: 0.45 }],
    }),
  },
  {
    type: "i131",
    sql: `SELECT id, paciente_nombre, paciente_run, ficha_clinica, diagnostico, radiofarmaco, dosis_administrada, admin_date, tipo_procedimiento FROM i131_administrations ORDER BY admin_date DESC NULLS LAST LIMIT 3000`,
    map: (r) => ({
      entry: { id: `i131-${r.id}`, title: r.paciente_nombre ?? `Paciente #${r.id}`, subtitle: join(r.paciente_run, r.radiofarmaco || "I-131", r.dosis_administrada ? `${r.dosis_administrada} mCi` : null, r.diagnostico ? String(r.diagnostico).slice(0, 40) : null), href: `/i131?q=${q(r.paciente_run || r.paciente_nombre)}`, meta: fmtDate(r.admin_date) },
      fields: [{ text: r.paciente_nombre, weight: 1 }, { text: join(r.paciente_run, r.ficha_clinica), weight: 0.9 }, { text: join("i131 paciente", r.diagnostico, r.tipo_procedimiento), weight: 0.4 }],
      rut: r.paciente_run,
    }),
  },
  {
    type: "incident",
    sql: `SELECT id, description, category, severity, location, person_involved, status, event_date FROM nm_incidents ORDER BY event_date DESC NULLS LAST LIMIT 1000`,
    map: (r) => ({
      entry: { id: `incident-${r.id}`, title: String(r.description ?? `Incidente #${r.id}`).slice(0, 90), subtitle: join(fmtDate(r.event_date), r.location, r.severity), href: `/incidents?q=${q(String(r.description ?? "").split(" ").slice(0, 3).join(" "))}`, meta: r.status },
      fields: [{ text: String(r.description ?? "").slice(0, 300), weight: 1 }, { text: join("incidente", r.category, r.location, r.person_involved), weight: 0.6 }],
    }),
  },
  {
    type: "rt-incident",
    sql: `SELECT id, event, description, category, severity, status, incident_date FROM rt_incidents ORDER BY incident_date DESC NULLS LAST LIMIT 1000`,
    map: (r) => ({
      entry: { id: `rtinc-${r.id}`, title: String(r.event || r.description || `Incidente RT #${r.id}`).slice(0, 90), subtitle: join("Radioterapia", fmtDate(r.incident_date), r.severity), href: `/linac/incidents`, meta: r.status },
      fields: [{ text: join(r.event, String(r.description ?? "").slice(0, 300)), weight: 1 }, { text: join("incidente radioterapia linac", r.category), weight: 0.5 }],
    }),
  },
  {
    type: "spill",
    sql: `SELECT id, description, location, service_area, radionuclide, severity, status, event_date FROM spill_events LIMIT 500`,
    map: (r) => ({
      entry: { id: `spill-${r.id}`, title: `Derrame ${r.radionuclide ?? ""} — ${r.location ?? ""}`.trim(), subtitle: join(fmtDate(r.event_date), r.service_area, r.severity), href: `/spills`, meta: r.status },
      fields: [{ text: join("derrame", r.radionuclide, r.location), weight: 1 }, { text: join(r.service_area, String(r.description ?? "").slice(0, 200)), weight: 0.5 }],
    }),
  },
  {
    type: "capa",
    sql: `SELECT id, capa_code, title, source, severity, status, responsible FROM capa_records LIMIT 1000`,
    map: (r) => ({
      entry: { id: `capa-${r.id}`, title: r.title ?? r.capa_code, subtitle: join(r.capa_code, r.source, r.responsible), href: `/capa?q=${q(r.capa_code || r.title)}`, meta: r.status },
      fields: [{ text: r.title, weight: 1 }, { text: r.capa_code, weight: 0.9 }, { text: join("capa no conformidad", r.source, r.responsible), weight: 0.45 }],
    }),
  },
  {
    type: "plan",
    sql: `SELECT id, plan_code, title, responsible, status FROM improvement_plans WHERE active IS DISTINCT FROM false LIMIT 500`,
    map: (r) => ({
      entry: { id: `plan-${r.id}`, title: r.title ?? r.plan_code, subtitle: join(r.plan_code, r.responsible), href: `/improvement-plans?q=${q(r.plan_code || r.title)}`, meta: r.status },
      fields: [{ text: r.title, weight: 1 }, { text: join(r.plan_code, "plan de mejora", r.responsible), weight: 0.6 }],
    }),
  },
  {
    type: "risk",
    sql: `SELECT id, risk_code, title, area, risk_level, hazard, status FROM radiological_risks WHERE active IS DISTINCT FROM false LIMIT 500`,
    map: (r) => ({
      entry: { id: `risk-${r.id}`, title: r.title ?? r.risk_code, subtitle: join(r.risk_code, r.area, r.risk_level ? `Nivel ${r.risk_level}` : null), href: `/risks?q=${q(r.risk_code || r.title)}`, meta: r.status },
      fields: [{ text: r.title, weight: 1 }, { text: join(r.risk_code, "riesgo", r.area, r.hazard), weight: 0.55 }],
    }),
  },
  {
    type: "training",
    sql: `SELECT id, session_code, title, category, trainer, session_date, status FROM training_sessions WHERE active IS DISTINCT FROM false LIMIT 1000`,
    map: (r) => ({
      entry: { id: `training-${r.id}`, title: r.title ?? r.session_code, subtitle: join(r.session_code, fmtDate(r.session_date), r.trainer), href: `/training?q=${q(r.title)}`, meta: r.status },
      fields: [{ text: r.title, weight: 1 }, { text: join(r.session_code, "capacitacion", r.category, r.trainer), weight: 0.55 }],
    }),
  },
  {
    type: "compliance",
    sql: `SELECT id, regulation, article, requirement, category, status FROM compliance_requirements WHERE active IS DISTINCT FROM false LIMIT 2000`,
    map: (r) => ({
      entry: { id: `compliance-${r.id}`, title: String(r.requirement ?? "").slice(0, 100) || `${r.regulation} ${r.article ?? ""}`, subtitle: join(r.regulation, r.article, r.category), href: `/compliance?q=${q(r.article || r.regulation)}`, meta: r.status },
      fields: [{ text: String(r.requirement ?? "").slice(0, 300), weight: 1 }, { text: join(r.regulation, r.article, r.category), weight: 0.75 }],
    }),
  },
  {
    type: "ppe",
    sql: `SELECT id, ppe_code, ppe_type, description, brand, model, serial_number, location, assigned_to_name, status, condition FROM ppe_radiation_items WHERE active IS DISTINCT FROM false LIMIT 2000`,
    map: (r) => ({
      entry: { id: `ppe-${r.id}`, title: join(r.ppe_type, r.ppe_code).replace(" · ", " "), subtitle: join(r.location, r.assigned_to_name, r.serial_number ? `S/N ${r.serial_number}` : null), href: `/ppe-radiation?q=${q(r.ppe_code || r.serial_number)}`, meta: r.condition || r.status },
      fields: [{ text: join(r.ppe_type, r.description), weight: 1 }, { text: join(r.ppe_code, r.serial_number, r.brand, r.model), weight: 0.85 }, { text: join("epp", r.location, r.assigned_to_name), weight: 0.5 }],
    }),
  },
  {
    type: "waste",
    sql: `SELECT id, tipo, radionuclido, n_etiqueta, n_lote, ubicacion, fecha_eliminacion, eliminado FROM residuos_decaimiento WHERE activo IS DISTINCT FROM false ORDER BY n_etiqueta DESC NULLS LAST LIMIT 3000`,
    map: (r) => ({
      entry: { id: `waste-${r.id}`, title: `Residuo etiqueta N° ${r.n_etiqueta ?? r.id}`, subtitle: join(r.radionuclido, r.tipo, r.ubicacion, r.fecha_eliminacion ? `elimina ${fmtDate(r.fecha_eliminacion)}` : null), href: `/residuos/registro?q=${q(r.n_etiqueta)}`, meta: r.eliminado ? "Eliminado" : "En bodega" },
      fields: [{ text: `residuo etiqueta ${r.n_etiqueta ?? ""}`, weight: 1 }, { text: join(r.radionuclido, r.tipo, r.n_lote), weight: 0.7 }, { text: r.ubicacion, weight: 0.4 }],
    }),
  },
  {
    type: "transport",
    sql: `SELECT id, transport_date, correlative_number, material_code, driver_name, opr_name, it_value FROM transport_shipments ORDER BY transport_date DESC NULLS LAST LIMIT 2000`,
    map: (r) => ({
      entry: { id: `transport-${r.id}`, title: `Envío N° ${r.correlative_number ?? r.id} — ${r.material_code ?? ""}`.trim(), subtitle: join(fmtDate(r.transport_date), r.driver_name, r.opr_name ? `OPR ${r.opr_name}` : null, r.it_value != null ? `IT ${r.it_value}` : null), href: `/transport?q=${q(r.correlative_number)}` },
      fields: [{ text: `envio transporte ${r.correlative_number ?? ""} ${r.material_code ?? ""}`, weight: 1 }, { text: join(r.driver_name, r.opr_name), weight: 0.7 }],
    }),
  },
  {
    type: "radionuclide",
    sql: `SELECT code, name, symbol, half_life_days, unit, tipo_emision FROM radionuclides WHERE active IS DISTINCT FROM false LIMIT 500`,
    map: (r) => ({
      entry: { id: `rn-${r.code}`, title: join(r.symbol || r.code, r.name).replace(" · ", " — "), subtitle: join(r.half_life_days != null ? `T½ ${Number(r.half_life_days).toLocaleString("es-CL")} d` : null, r.tipo_emision), href: `/radionuclides?q=${q(r.code)}` },
      fields: [{ text: join(r.code, r.symbol, r.name), weight: 1 }, { text: join("radionuclido isotopo", r.tipo_emision), weight: 0.4 }],
    }),
  },
  {
    type: "env-point",
    sql: `SELECT id, point_code, name, location, point_type FROM environmental_monitoring_points WHERE active IS DISTINCT FROM false LIMIT 500`,
    map: (r) => ({
      entry: { id: `env-${r.id}`, title: r.name ?? r.point_code, subtitle: join(r.point_code, r.location, r.point_type), href: `/environmental-monitoring` },
      fields: [{ text: r.name, weight: 1 }, { text: join(r.point_code, r.location, "punto monitoreo ambiental"), weight: 0.6 }],
    }),
  },
  {
    type: "contamination",
    sql: `SELECT area, sala, dependencia, COUNT(*)::int AS n, MAX(monitor_date) AS ultima FROM contamination_records GROUP BY area, sala, dependencia ORDER BY n DESC LIMIT 500`,
    map: (r) => {
      const place = r.sala || r.dependencia || r.area || "Sin sala";
      return {
        entry: { id: `cont-${place}-${r.area ?? ""}`, title: `Contaminación — ${place}`, subtitle: join(r.area, `${r.n} mediciones`, r.ultima ? `última ${fmtDate(r.ultima)}` : null), href: `/contamination?q=${q(place)}` },
        fields: [{ text: join(r.sala, r.dependencia), weight: 1 }, { text: join("contaminacion frotis", r.area), weight: 0.55 }],
      };
    },
  },
  {
    type: "linac-doc",
    sql: `SELECT id, title, category, file_name FROM linac_documents WHERE is_current IS DISTINCT FROM false LIMIT 1000`,
    map: (r) => ({
      entry: { id: `linacdoc-${r.id}`, title: r.title ?? r.file_name, subtitle: join("LINAC", r.category), href: `/linac/documents` },
      fields: [{ text: r.title, weight: 1 }, { text: join(r.file_name, r.category, "linac documento"), weight: 0.55 }],
    }),
  },
];

interface Indexed {
  docs: IndexedDoc<RecordEntry>[];
  ruts: { key: string; entry: RecordEntry }[];
  vocabulary: Set<string>;
}

const TTL_MS = 2 * 60 * 1000;
let cache: { at: number; data: Promise<Indexed> } | null = null;

async function loadSource(s: Source): Promise<{ s: Source; rows: Row[] }> {
  try {
    const res = await sql.query(s.sql);
    return { s, rows: (res as unknown as Row[]) ?? [] };
  } catch {
    return { s, rows: [] };
  }
}

async function build(): Promise<Indexed> {
  const loaded = await Promise.all(SOURCES.map(loadSource));
  const docs: IndexedDoc<RecordEntry>[] = [];
  const ruts: Indexed["ruts"] = [];
  const vocabulary = new Set<string>();
  for (const { s, rows } of loaded) {
    for (const r of rows) {
      try {
        const m = s.map(r);
        const mod = moduleOfHref(m.entry.href);
        const entry: RecordEntry = { ...m.entry, type: s.type, moduleSlug: mod?.slug ?? null, moduleTitle: mod?.title ?? null };
        const d = indexDoc(entry, m.fields);
        docs.push(d);
        if (m.rut) ruts.push({ key: rutKey(m.rut), entry });
        for (const f of d.fields.slice(0, 1)) for (const t of f.norm.split(" ")) if (t.length >= 4 && !/\d/.test(t)) vocabulary.add(t);
      } catch {
        /* fila con datos inesperados: se omite */
      }
    }
  }
  return { docs, ruts, vocabulary };
}

export function getRecordIndex(): Promise<Indexed> {
  const now = Date.now();
  if (!cache || now - cache.at > TTL_MS) {
    const data = build();
    cache = { at: now, data };
    data.catch(() => {
      cache = null;
    });
  }
  return cache.data;
}

export interface RecordHit extends RecordEntry {
  score: number;
  approximate: boolean;
}

/** Busca registros. `moduleSlug` prioriza (o con `onlyModule`, limita) a un módulo. */
export async function searchRecords(
  query: string,
  opts: { moduleSlug?: string | null; onlyModule?: boolean; limit?: number } = {},
): Promise<{ hits: RecordHit[]; vocabulary: Set<string> }> {
  const idx = await getRecordIndex();
  const pool = opts.onlyModule && opts.moduleSlug ? idx.docs.filter((d) => d.item.moduleSlug === opts.moduleSlug) : idx.docs;
  const ranked = rank(pool, prepareQuery(query), {
    minScore: 0.4,
    boost: (e) => (opts.moduleSlug && e.moduleSlug === opts.moduleSlug ? 1.15 : 1),
  });
  const hits: RecordHit[] = ranked.map((r) => ({ ...r.item, score: r.score, approximate: r.approximate }));

  // Búsqueda por RUN: compara el cuerpo numérico sin puntos ni guion.
  if (looksNumeric(query)) {
    const digits = query.replace(/[^0-9]/g, "");
    const withDv = rutKey(query);
    const seen = new Set(hits.map((h) => h.id));
    for (const r of idx.ruts) {
      if (!r.key) continue;
      if (r.key.includes(digits) || (withDv.length >= 6 && r.key === withDv)) {
        if (opts.onlyModule && opts.moduleSlug && r.entry.moduleSlug !== opts.moduleSlug) continue;
        if (seen.has(r.entry.id)) continue;
        seen.add(r.entry.id);
        hits.unshift({ ...r.entry, score: 2, approximate: false });
      }
    }
  }
  return { hits: hits.slice(0, opts.limit ?? 30), vocabulary: idx.vocabulary };
}
