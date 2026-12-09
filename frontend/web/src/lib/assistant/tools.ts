/**
 * Herramientas de consulta del Asistente IA (solo servidor, SOLO LECTURA).
 *
 * Cada herramienta ejecuta consultas SELECT sobre las tablas reales del RPMS
 * (ver memoria del proyecto: dosimetry_quarterly, workers, dosimeters,
 * equipment, cchen_installations, calibrations, sealed_sources, …) o reutiliza
 * el buscador global (lib/search) y la biblioteca normativa (lib/ordenamiento).
 *
 * Todas devuelven Markdown compacto con enlaces internos ([texto](/ruta)),
 * listo para mostrarse en el widget o para entregarse a un modelo de IA como
 * resultado de herramienta. Ninguna modifica datos.
 */
import { sql } from "@/lib/db";
import { searchCatalog } from "@/lib/search/catalog";
import { searchRecords, type RecordHit } from "@/lib/search/records";
import { fold, rutKey } from "@/lib/search/text";
import { servicioClinico } from "@/lib/dosimeter-returns-shared";
import { buscarParaBusquedaGlobal } from "@/lib/ordenamiento";
import { WORKER_QUARTER_CTE } from "@/lib/dosimetry-doses";
import { MODULES } from "@/lib/modules";

type Row = Record<string, any>;

export interface ToolResult {
  /** Markdown listo para mostrar. */
  markdown: string;
  /** true si la herramienta encontró algo útil. */
  found: boolean;
}

// ─── utilidades ──────────────────────────────────────────────────────────────

async function rows(text: string, params: unknown[] = []): Promise<Row[]> {
  try {
    const r = (await sql.query(text, params)) as unknown as Row[];
    return Array.isArray(r) ? r : [];
  } catch (err) {
    console.warn("[asistente] consulta falló:", (err as Error)?.message);
    return [];
  }
}

const num = (v: unknown): number => {
  const x = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(x) ? x : 0;
};
const mSv = (v: unknown) => `${num(v).toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} mSv`;

export function fmtFecha(d: unknown): string {
  if (!d) return "—";
  const s = String(d);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? s : dt.toLocaleDateString("es-CL", { timeZone: "UTC" });
}

/** Días desde hoy hasta la fecha (negativo = vencido). */
export function diasHasta(d: unknown, hoy = new Date()): number | null {
  if (!d) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d instanceof Date ? d.toISOString() : String(d));
  if (!m) return null;
  const t = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!);
  const h = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate());
  return Math.round((t - h) / 86400000);
}

function estadoVenc(dias: number | null): string {
  if (dias === null) return "sin fecha";
  if (dias < 0) return `🔴 vencido hace ${-dias} d`;
  if (dias <= 30) return `🟠 vence en ${dias} d`;
  if (dias <= 90) return `🟡 vence en ${dias} d`;
  return `🟢 vigente (${dias} d)`;
}

/**
 * Cuerpo del RUN sin puntos ni DV, en SQL (igual que rutKey en JS). Agrupa
 * variantes como "16.284.816-" y "16.284.816-K" o RUN sin guion.
 */
const RUT_SQL = (col: string) =>
  `ltrim(regexp_replace(CASE WHEN strpos(${col}, '-') > 0 THEN split_part(${col}, '-', 1) ELSE left(regexp_replace(upper(${col}), '[^0-9K]', '', 'g'), -1) END, '[^0-9]', '', 'g'), '0')`;

const md = (s: string) => String(s ?? "").replace(/[\[\]|]/g, " ").trim();

const TIPO_LABEL: Record<string, string> = {
  worker: "Trabajador", dosimeter: "Dosímetro", document: "Documento", procedure: "Procedimiento",
  instrument: "Instrumento", equipment: "Equipo", source: "Fuente sellada", i131: "Paciente I‑131",
  incident: "Incidente", "rt-incident": "Incidente RT", spill: "Derrame", capa: "CAPA", plan: "Plan de mejora",
  risk: "Riesgo", training: "Capacitación", compliance: "Requisito normativo", ppe: "EPP", waste: "Residuo",
  transport: "Transporte", radionuclide: "Radionúclido", "env-point": "Punto ambiental",
  contamination: "Contaminación", "linac-doc": "Documento LINAC", installation: "Autorización CCHEN",
  ordenamiento: "Normativa",
};

// ─── 1. Buscador global ──────────────────────────────────────────────────────

export async function buscarSistema(q: string, limite = 8): Promise<ToolResult> {
  const consulta = q.trim().slice(0, 120);
  if (consulta.length < 2) return { markdown: "Consulta demasiado corta.", found: false };
  const paginas = searchCatalog(consulta, { limit: 4 }).map((r) => r.item);
  let registros: RecordHit[] = [];
  try {
    registros = (await searchRecords(consulta, { limit: limite })).hits;
  } catch {
    registros = [];
  }
  let normas: Awaited<ReturnType<typeof buscarParaBusquedaGlobal>> = [];
  try {
    normas = await buscarParaBusquedaGlobal(consulta, 3);
  } catch {
    normas = [];
  }
  const out: string[] = [];
  if (registros.length) {
    out.push(`**Registros encontrados para "${md(consulta)}":**`);
    for (const r of registros.slice(0, limite)) {
      out.push(`- [${md(r.title)}](${r.href}) · ${TIPO_LABEL[r.type] ?? r.type}${r.subtitle ? ` · ${md(r.subtitle)}` : ""}${r.meta ? ` · _${md(r.meta)}_` : ""}`);
    }
  }
  if (normas.length) {
    out.push("", "**En la normativa (Ordenamiento):**");
    for (const n of normas) out.push(`- [${md(n.title)}](${n.href}) · ${md(n.meta)}`);
  }
  if (paginas.length) {
    out.push("", "**Pantallas relacionadas:**");
    for (const p of paginas) out.push(`- [${md(p.title)}](${p.href}) · ${md(p.breadcrumb)}`);
  }
  if (!out.length) return { markdown: `No encontré nada para "${md(consulta)}" en el sistema.`, found: false };
  out.push("", `[Ver todos los resultados](/search?q=${encodeURIComponent(consulta)})`);
  return { markdown: out.join("\n"), found: registros.length + normas.length + paginas.length > 0 };
}

// ─── 2. Ficha de trabajador ──────────────────────────────────────────────────

async function encontrarTrabajadores(q: string): Promise<Row[]> {
  const limpio = q.trim();
  const digitos = limpio.replace(/[^0-9kK]/g, "");
  // RUT: coincidencia directa en SQL
  if (/^\d{6,9}[0-9kK]?$/.test(digitos) && /\d{6,}/.test(limpio)) {
    const key = limpio.includes("-") ? rutKey(limpio) : digitos.replace(/[kK]$/, "").replace(/^0+/, "");
    const r = await rows(`SELECT * FROM workers WHERE ${RUT_SQL("rut")} = ANY($1::text[]) ORDER BY status = 'active' DESC LIMIT 5`, [
      [key, rutKey(limpio)],
    ]);
    if (r.length) return r;
  }
  // Nombre: índice difuso del buscador global (tolera tildes y errores)
  let hits: RecordHit[] = [];
  try {
    hits = (await searchRecords(limpio, { limit: 40 })).hits.filter((h) => h.type === "worker");
  } catch {
    hits = [];
  }
  if (!hits.length) return [];
  const top = hits[0]!.score;
  const ids = hits
    .filter((h) => h.score >= top - 0.12 && !h.approximate)
    .concat(hits[0]!.approximate ? [hits[0]!] : [])
    .slice(0, 6)
    .map((h) => Number(h.id.replace("worker-", "")))
    .filter(Number.isFinite);
  if (!ids.length) return [];
  const r = await rows(`SELECT * FROM workers WHERE id = ANY($1::int[])`, [ids]);
  return ids.map((id) => r.find((x) => Number(x.id) === id)).filter(Boolean) as Row[];
}

export async function fichaTrabajador(q: string): Promise<ToolResult> {
  const lista = await encontrarTrabajadores(q);
  if (!lista.length) {
    return { markdown: `No encontré trabajadores que coincidan con "${md(q)}". Prueba con el RUN o con nombre y apellido.`, found: false };
  }
  if (lista.length > 1) {
    const out = [`Encontré **${lista.length} trabajadores** que coinciden con "${md(q)}":`];
    for (const w of lista) {
      out.push(`- [${md(w.name)}](/workers/${w.id}) · ${md(w.rut ?? "")} · ${md(w.service ?? "")} · ${md(w.role ?? "")}${w.status === "inactive" ? " · _inactivo_" : ""}`);
    }
    out.push("", "Indícame cuál (por ejemplo con el RUN) y te muestro su ficha y dosis.");
    return { markdown: out.join("\n"), found: true };
  }
  const w = lista[0]!;
  const key = rutKey(String(w.rut ?? ""));
  const [dosis, dosimetros, examenes, capac] = await Promise.all([
    rows(
      `SELECT year, quarter, MAX(COALESCE(dose_body,0)) AS body, MAX(COALESCE(dose_lens,0)) AS lens, MAX(COALESCE(dose_skin,0)) AS skin,
              MAX(level) AS level, MAX(NULLIF(TRIM(departamento),'')) AS dep
         FROM dosimetry_quarterly WHERE ${RUT_SQL("worker_rut")} = $1 AND year IS NOT NULL AND quarter IS NOT NULL
        GROUP BY year, quarter ORDER BY year DESC, quarter DESC LIMIT 8`,
      [key],
    ),
    rows(
      `SELECT code, type, status, quarter, period_year, delivery_date FROM dosimeters WHERE ${RUT_SQL("worker_rut")} = $1
        ORDER BY period_year DESC NULLS LAST, updated_at DESC NULLS LAST LIMIT 4`,
      [key],
    ),
    rows(
      `SELECT exam_type, exam_date, next_exam_date, result FROM medical_exams
        WHERE (${RUT_SQL("worker_rut")} = $1 OR worker_id = $2) AND active IS DISTINCT FROM false ORDER BY exam_date DESC NULLS LAST LIMIT 2`,
      [key, w.id],
    ),
    rows(
      `SELECT s.title, s.session_date, p.cert_expiry, p.passed FROM training_participants p JOIN training_sessions s ON s.id = p.session_id
        WHERE ${RUT_SQL("p.rut")} = $1 ORDER BY s.session_date DESC NULLS LAST LIMIT 3`,
      [key],
    ),
  ]);

  const out: string[] = [];
  out.push(`### ${md(w.name)}`);
  out.push(`- **RUN:** ${md(w.rut ?? "—")} · **Estado:** ${w.status === "inactive" ? "Inactivo" : "Activo"}`);
  out.push(`- **Servicio:** ${md(w.service ?? "—")}${w.unit ? ` · ${md(w.unit)}` : ""} · **Cargo:** ${md(w.role ?? "—")}`);
  if (w.category || w.estamento) out.push(`- **Categoría:** ${md(w.category ?? "—")}${w.estamento ? ` · **Estamento:** ${md(w.estamento)}` : ""}`);
  if (w.authorization_number || w.authorization_expiry_date) {
    const exp = /^\d{4}-\d{2}-\d{2}/.test(String(w.authorization_expiry_date ?? "")) ? String(w.authorization_expiry_date) : null;
    out.push(`- **Autorización de desempeño:** ${md(w.authorization_number ?? "s/n")} · vence ${fmtFecha(exp ?? w.authorization_expiry_date)}${exp ? ` (${estadoVenc(diasHasta(exp))})` : ""}`);
  } else {
    out.push(`- **Autorización de desempeño:** sin registrar`);
  }
  if (w.course_pr_completed != null) out.push(`- **Curso PR:** ${w.course_pr_completed ? `aprobado${w.course_pr_date ? ` (${fmtFecha(w.course_pr_date)})` : ""}` : "pendiente"}`);

  if (dosimetros.length) {
    const d = dosimetros[0]!;
    out.push(`- **Dosímetro actual:** ${md(d.code ?? "—")}${d.type ? ` (${md(d.type)})` : ""}${d.quarter ? ` · ${md(d.quarter)}${d.period_year ? `-${d.period_year}` : ""}` : ""} · ${md(d.status ?? "")}`);
  }

  if (dosis.length) {
    const ult = dosis[0]!;
    const ultimos4 = dosis.slice(0, 4);
    const suma12 = ultimos4.reduce((s, r) => s + num(r.body), 0);
    const anio = dosis.filter((r) => Number(r.year) === Number(ult.year)).reduce((s, r) => s + num(r.body), 0);
    out.push("", "**Dosimetría (Hp(10) cuerpo entero, dosimetry_quarterly):**");
    out.push(`- Último trimestre **${ult.quarter}T ${ult.year}**: ${mSv(ult.body)}${num(ult.lens) ? ` · cristalino ${mSv(ult.lens)}` : ""}${num(ult.skin) ? ` · piel ${mSv(ult.skin)}` : ""}${ult.level === "investigacion" ? " · ⚠️ **nivel de investigación**" : ult.level === "intervencion" ? " · ⚠️ **nivel de intervención**" : ""}`);
    out.push(`- Acumulado ${ult.year}: **${mSv(anio)}** · últimos 4 trimestres: **${mSv(suma12)}** (límite POE 20 mSv/año)`);
    out.push(`- Historial: ${dosis.slice(0, 6).map((r) => `${r.quarter}T${String(r.year).slice(2)} ${num(r.body).toFixed(2)}`).join(" · ")}`);
    if (suma12 >= 20) out.push(`- ⚠️ Supera el límite anual de 20 mSv en los últimos 12 meses: verificar lectura e investigar.`);
    else if (suma12 >= 6) out.push(`- ⚠️ Sobre 6 mSv en 12 meses (umbral de categoría A, 3/10 del límite).`);
  } else {
    out.push("", "**Dosimetría:** sin lecturas en dosimetry_quarterly para este RUN.");
  }
  if (examenes.length) {
    const e = examenes[0]!;
    out.push(`- **Examen médico:** ${md(e.exam_type ?? "")} ${fmtFecha(e.exam_date)}${e.next_exam_date ? ` · próximo ${fmtFecha(e.next_exam_date)} (${estadoVenc(diasHasta(e.next_exam_date))})` : ""}`);
  }
  if (capac.length) {
    out.push(`- **Capacitaciones:** ${capac.map((c) => `${md(c.title)} (${fmtFecha(c.session_date)})`).join("; ")}`);
  }
  out.push("", `[Abrir ficha](/workers/${w.id}) · [Historial de dosis](/dosimetry/worker-history?rut=${encodeURIComponent(String(w.rut ?? ""))}) · [Devolución de dosímetros](/dosimetry/returns?q=${encodeURIComponent(String(w.rut ?? ""))})`);
  return { markdown: out.join("\n"), found: true };
}

// ─── 3. Resumen de dosis del personal ────────────────────────────────────────

export async function resumenDosis(opts: { year?: number; quarter?: number; servicio?: string; top?: number } = {}): Promise<ToolResult> {
  if (opts.year || !opts.servicio) return resumenDosisPeriodo(opts);
  // Con servicio y sin período: el último trimestre con lecturas de ese servicio.
  const periodos = await rows(
    `SELECT year, quarter, COUNT(DISTINCT worker_rut)::int AS n FROM dosimetry_quarterly
      WHERE year IS NOT NULL AND quarter IS NOT NULL GROUP BY year, quarter ORDER BY year DESC, quarter DESC LIMIT 8`,
  );
  const maxN = Math.max(0, ...periodos.map((p) => num(p.n)));
  let ultimo: ToolResult | null = null;
  for (const p of periodos.filter((x) => num(x.n) >= maxN * 0.3).slice(0, 4)) {
    const r = await resumenDosisPeriodo({ ...opts, year: Number(p.year), quarter: opts.quarter ?? Number(p.quarter) });
    if (r.found) return r;
    ultimo = ultimo ?? r;
  }
  return ultimo ?? resumenDosisPeriodo(opts);
}

async function resumenDosisPeriodo(opts: { year?: number; quarter?: number; servicio?: string; top?: number } = {}): Promise<ToolResult> {
  const periodos = await rows(
    `SELECT year, quarter, COUNT(DISTINCT worker_rut)::int AS n FROM dosimetry_quarterly
      WHERE year IS NOT NULL AND quarter IS NOT NULL GROUP BY year, quarter ORDER BY year DESC, quarter DESC LIMIT 12`,
  );
  if (!periodos.length) return { markdown: "No hay lecturas dosimétricas cargadas (dosimetry_quarterly).", found: false };
  let year = opts.year;
  let quarter = opts.quarter;
  if (!year) {
    // último trimestre con una carga razonable (evita trimestres recién iniciados con pocas filas)
    const maxN = Math.max(...periodos.map((p) => num(p.n)));
    const p = periodos.find((x) => num(x.n) >= maxN * 0.3) ?? periodos[0]!;
    year = Number(p.year);
    quarter = quarter ?? Number(p.quarter);
  }
  const top = Math.min(Math.max(opts.top ?? 8, 3), 20);
  const servicio = opts.servicio?.trim() || null;
  const params: unknown[] = [year];
  let filtroQ = "";
  if (quarter) {
    params.push(quarter);
    filtroQ = ` AND wq.quarter = $${params.length}`;
  }
  // Servicio: el laboratorio casi nunca trae "departamento"; se completa con la
  // ficha del trabajador y la asignación de dosímetros, y se normaliza al catálogo.
  const per = await rows(
    `WITH wq AS (${WORKER_QUARTER_CTE})
     SELECT wq.worker_rut, MAX(wq.worker_name) AS name, SUM(wq.dose) AS dose,
            COALESCE(MAX(wq.departamento), MAX(w.service), MAX(d.service)) AS dep
       FROM wq
       LEFT JOIN workers w ON ${RUT_SQL("w.rut")} = ${RUT_SQL("wq.worker_rut")}
       LEFT JOIN LATERAL (SELECT service FROM dosimeters x WHERE ${RUT_SQL("x.worker_rut")} = ${RUT_SQL("wq.worker_rut")} AND COALESCE(x.service,'') <> '' LIMIT 1) d ON true
      WHERE wq.year = $1${filtroQ}
      GROUP BY wq.worker_rut`,
    params,
  );
  const plano = (v: unknown) => fold(String(v ?? "")).trim();
  const lista = per
    .map((r): Row & { dose: number; servicio: string } => ({ ...r, dose: num(r.dose), servicio: servicioClinico(r.dep) ?? "Sin servicio" }))
    .filter((r) => !servicio || plano(r.servicio).includes(plano(servicio)) || plano(r.dep).includes(plano(servicio)));
  if (!lista.length) {
    return { markdown: `No hay lecturas para ${quarter ? `${quarter}T ` : ""}${year}${servicio ? ` en "${md(servicio)}"` : ""}.`, found: false };
  }
  const umbral = quarter ? 1.6 : 6;
  const n = lista.length;
  const coll = lista.reduce((t, r) => t + r.dose, 0);
  const max = Math.max(...lista.map((r) => r.dose));
  const conDosis = lista.filter((r) => r.dose > 0).length;
  const sobre = lista.filter((r) => r.dose >= umbral).length;
  const ranking = [...lista].sort((a, b) => b.dose - a.dose).slice(0, top);
  const periodo = quarter ? `${quarter}T ${year}` : `año ${year}`;
  const out = [
    `### Dosis del personal · ${periodo}${servicio ? ` · ${md(servicio)}` : ""}`,
    `- **POE con lectura:** ${n} (${conDosis} con dosis > 0)`,
    `- **Dosis media:** ${mSv(coll / n)} · **máxima:** ${mSv(max)} · **colectiva:** ${coll.toFixed(2)} mSv·persona`,
    `- **Sobre ${quarter ? "nivel de investigación (≥ 1,6 mSv/trim)" : "6 mSv/año (umbral categoría A)"}:** ${sobre}`,
    "",
    `**Mayores dosis (Hp(10)):**`,
  ];
  ranking.forEach((r, i) => {
    out.push(`${i + 1}. [${md(r.name ?? r.worker_rut)}](/dosimetry/worker-history?rut=${encodeURIComponent(String(r.worker_rut))}) · ${md(r.servicio)} · **${mSv(r.dose)}**`);
  });
  if (!servicio) {
    const porServ = new Map<string, number>();
    for (const r of lista) porServ.set(r.servicio, (porServ.get(r.servicio) ?? 0) + 1);
    out.push("", "**POE por servicio:** " + [...porServ.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${md(k)} ${v}`).join(" · "));
  }
  const disp = periodos.slice(0, 6).map((p) => `${p.quarter}T${p.year}`).join(", ");
  out.push("", `Trimestres disponibles: ${disp}. [Dosis trimestral](/dosimetry/quarterly) · [Estadísticas](/dosimetry/stats)`);
  return { markdown: out.join("\n"), found: true };
}

// ─── 4. Vencimientos ─────────────────────────────────────────────────────────

export type AmbitoVenc = "todo" | "autorizaciones" | "equipos" | "calibraciones" | "fuentes" | "examenes" | "capacitacion" | "cchen";

export async function vencimientos(opts: { dias?: number; ambito?: AmbitoVenc } = {}): Promise<ToolResult> {
  const dias = Math.min(Math.max(opts.dias ?? 90, 7), 730);
  const amb = opts.ambito ?? "todo";
  const quiere = (k: AmbitoVenc) => amb === "todo" || amb === k;
  type Item = { tipo: string; nombre: string; fecha: string; dias: number; href: string };
  const items: Item[] = [];
  const add = (tipo: string, nombre: string, fecha: unknown, href: string) => {
    const d = diasHasta(fecha);
    if (d === null || d > dias) return;
    items.push({ tipo, nombre, fecha: String(fecha), dias: d, href });
  };
  const tareas: Promise<void>[] = [];
  if (quiere("autorizaciones")) {
    tareas.push(
      rows(
        `SELECT id, name, rut, authorization_expiry_date AS f FROM workers WHERE status IS DISTINCT FROM 'inactive'
           AND authorization_expiry_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' AND authorization_expiry_date::date <= CURRENT_DATE + $1::int
         ORDER BY authorization_expiry_date LIMIT 200`,
        [dias],
      ).then((r) => r.forEach((x) => add("Autorización de desempeño", `${x.name} (${x.rut})`, x.f, `/workers/${x.id}`))),
    );
  }
  if (quiere("equipos")) {
    tareas.push(
      rows(
        `SELECT id, name, brand, model, clinical_service, authorization_number, authorization_expiry AS f, next_maintenance, next_qa
           FROM equipment WHERE active IS DISTINCT FROM false AND COALESCE(status,'') <> 'retired'`,
      ).then((r) =>
        r.forEach((x) => {
          const n = [x.name, x.brand, x.model].filter(Boolean).join(" ");
          add("Resolución SEREMI equipo", `${n} · ${x.clinical_service ?? ""}`, x.f, `/equipment?q=${encodeURIComponent(x.authorization_number || x.name || "")}`);
          add("Mantención equipo", n, x.next_maintenance, `/equipment`);
          add("Control de calidad equipo", n, x.next_qa, `/equipment`);
        }),
      ),
    );
  }
  if (quiere("cchen") || quiere("equipos")) {
    tareas.push(
      rows(`SELECT authorization_number, practice, clinical_service, expiry_date AS f FROM cchen_installations WHERE active IS DISTINCT FROM false`).then((r) =>
        r.forEach((x) => add("Autorización CCHEN instalación", `${x.authorization_number ?? ""} ${x.practice ?? ""} ${x.clinical_service ?? ""}`, x.f, `/equipment?q=${encodeURIComponent(x.authorization_number ?? "")}`)),
      ),
    );
  }
  if (quiere("calibraciones")) {
    tareas.push(
      rows(
        `SELECT DISTINCT ON (i.id) i.id, i.name, i.code, i.serial_number, c.expiry_date AS f FROM instruments i
           JOIN calibrations c ON c.instrument_id = i.id ORDER BY i.id, c.expiry_date DESC NULLS LAST`,
      ).then((r) => r.forEach((x) => add("Calibración instrumento", `${x.name ?? ""} ${x.code ?? x.serial_number ?? ""}`, x.f, `/instruments/${x.id}`))),
    );
  }
  if (quiere("fuentes")) {
    tareas.push(
      rows(`SELECT id, radionuclide, serial_number, next_leak_test_date AS f FROM sealed_sources WHERE COALESCE(status,'') NOT IN ('disposed','retirada','dada_de_baja')`).then((r) =>
        r.forEach((x) => add("Prueba de fuga fuente sellada", `${x.radionuclide ?? ""} S/N ${x.serial_number ?? "—"}`, x.f, `/sealed-sources`)),
      ),
    );
  }
  if (quiere("examenes")) {
    tareas.push(
      rows(
        `SELECT DISTINCT ON (COALESCE(worker_rut, worker_name)) worker_name, worker_rut, next_exam_date AS f FROM medical_exams
          WHERE active IS DISTINCT FROM false AND next_exam_date IS NOT NULL ORDER BY COALESCE(worker_rut, worker_name), exam_date DESC NULLS LAST`,
      ).then((r) => r.forEach((x) => add("Examen médico POE", `${x.worker_name ?? ""} ${x.worker_rut ?? ""}`, x.f, `/medical-exams`))),
    );
  }
  if (quiere("capacitacion")) {
    tareas.push(
      rows(
        `SELECT DISTINCT ON (p.rut) p.worker_name, p.rut, p.cert_expiry AS f FROM training_participants p
          WHERE p.cert_expiry IS NOT NULL ORDER BY p.rut, p.cert_expiry DESC`,
      ).then((r) => r.forEach((x) => add("Certificado de capacitación", `${x.worker_name ?? ""} ${x.rut ?? ""}`, x.f, `/training`))),
    );
  }
  await Promise.all(tareas);
  items.sort((a, b) => a.dias - b.dias);
  if (!items.length) {
    return { markdown: `No hay vencimientos${amb !== "todo" ? ` de ${amb}` : ""} en los próximos ${dias} días ni vencidos registrados. Revisa que las fechas estén cargadas en cada módulo. [Vencimientos](/expiries)`, found: false };
  }
  const vencidos = items.filter((i) => i.dias < 0).length;
  const out = [`### Vencimientos (próximos ${dias} días${amb !== "todo" ? ` · ${amb}` : ""})`, `**${items.length}** ítems · **${vencidos} vencidos** · ${items.length - vencidos} por vencer`, ""];
  for (const i of items.slice(0, 25)) out.push(`- ${estadoVenc(i.dias)} · **${md(i.tipo)}** · [${md(i.nombre)}](${i.href}) · ${fmtFecha(i.fecha)}`);
  if (items.length > 25) out.push(`- … y ${items.length - 25} más.`);
  out.push("", "[Ver vencimientos](/expiries)");
  return { markdown: out.join("\n"), found: true };
}

// ─── 5. Equipos y autorizaciones ─────────────────────────────────────────────

export async function equipos(q?: string): Promise<ToolResult> {
  const filtro = (q ?? "").trim();
  const params: unknown[] = [];
  let where = "active IS DISTINCT FROM false";
  if (filtro) {
    params.push(`%${filtro}%`);
    where += ` AND translate(lower(concat_ws(' ', name, brand, model, serial_number, clinical_service, location, equipment_type_label, authorization_number, equipment_code)),'áéíóú','aeiou') LIKE translate(lower($1),'áéíóú','aeiou')`;
  }
  const [eq, inst] = await Promise.all([
    rows(
      `SELECT id, name, brand, model, serial_number, clinical_service, regulator, authorization_number, authorization_expiry, status, equipment_type_label
         FROM equipment WHERE ${where} ORDER BY clinical_service NULLS LAST, name LIMIT 40`,
      params,
    ),
    rows(`SELECT authorization_number, practice, installation_type, clinical_service, expiry_date, status FROM cchen_installations WHERE active IS DISTINCT FROM false ORDER BY expiry_date NULLS LAST LIMIT 20`),
  ]);
  const out: string[] = [];
  if (eq.length) {
    out.push(`### Equipos${filtro ? ` que coinciden con "${md(filtro)}"` : ""} (${eq.length})`);
    let servicio = "";
    for (const e of eq) {
      if ((e.clinical_service ?? "Sin servicio") !== servicio) {
        servicio = e.clinical_service ?? "Sin servicio";
        out.push(`**${md(servicio)}**`);
      }
      const nombre = [e.name, e.brand, e.model].filter(Boolean).join(" ");
      const aut = e.authorization_number ? `Aut. ${md(e.authorization_number)}${e.authorization_expiry ? ` · ${estadoVenc(diasHasta(e.authorization_expiry))}` : ""}` : "sin autorización registrada";
      out.push(`- [${md(nombre)}](/equipment?q=${encodeURIComponent(e.serial_number || e.name || "")})${e.serial_number ? ` · S/N ${md(e.serial_number)}` : ""} · ${aut}`);
    }
  } else {
    out.push(filtro ? `No hay equipos registrados que coincidan con "${md(filtro)}".` : "Aún no hay equipos registrados en [Equipos y autorizaciones](/equipment) (los de demostración se eliminaron).");
  }
  if (inst.length && !filtro) {
    out.push("", "**Autorizaciones CCHEN de instalación (1ª categoría):**");
    for (const i of inst) out.push(`- ${md(i.authorization_number ?? "s/n")} · ${md(i.practice ?? i.installation_type ?? "")} · ${md(i.clinical_service ?? "")} · ${i.expiry_date ? estadoVenc(diasHasta(i.expiry_date)) : "sin fecha"}`);
  }
  out.push("", "[Equipos y autorizaciones](/equipment)");
  return { markdown: out.join("\n"), found: eq.length + inst.length > 0 };
}

// ─── 6. Normativa (Ordenamiento Nuclear y Radiológico) ───────────────────────

export async function normativa(q: string): Promise<ToolResult> {
  let res: Awaited<ReturnType<typeof buscarParaBusquedaGlobal>> = [];
  try {
    res = await buscarParaBusquedaGlobal(q, 5);
  } catch {
    res = [];
  }
  if (!res.length) return { markdown: `No encontré "${md(q)}" en la biblioteca normativa. [Abrir Ordenamiento](/ordenamiento)`, found: false };
  const out = [`**Normativa que menciona "${md(q)}":**`];
  for (const n of res) {
    out.push(`- [${md(n.title)}](${n.href}) · ${md(n.subtitle)} · _${md(n.meta)}_`);
    const frag = String(n.snippet ?? "").replace(/\s+/g, " ").trim();
    if (frag) out.push(`  > ${md(frag.slice(0, 240))}${frag.length > 240 ? "…" : ""}`);
  }
  out.push("", `[Buscar en Ordenamiento](/ordenamiento?q=${encodeURIComponent(q)})`);
  return { markdown: out.join("\n"), found: true };
}

// ─── 7. Indicadores del Panel de Desempeño PR ────────────────────────────────

export async function indicadoresPR(): Promise<ToolResult> {
  try {
    const { computePrPerformance } = await import("@/lib/pr-kpis");
    const p = await computePrPerformance();
    const out = [
      `### Panel de Desempeño PR${p.period ? ` · ${p.period.label}` : ""}`,
      `**Índice global:** ${p.score ?? "—"}/100 · 🟢 ${p.counts.green} · 🟡 ${p.counts.yellow} · 🔴 ${p.counts.red} · sin datos ${p.counts.none}`,
      "",
    ];
    const icon = { green: "🟢", yellow: "🟡", red: "🔴", none: "⚪" } as const;
    const orden = { red: 0, yellow: 1, green: 2, none: 3 } as const;
    for (const k of [...p.kpis].sort((a, b) => orden[a.status] - orden[b.status]).slice(0, 14)) {
      out.push(`- ${icon[k.status]} [${md(k.name)}](${k.href}): **${k.value ?? "—"}${k.unit ? ` ${k.unit}` : ""}** · ${md(k.detail)} · meta ${md(k.target)}`);
    }
    if (p.criticalWorkers.length) {
      out.push("", "**POE con mayor dosis 12 meses:** " + p.criticalWorkers.slice(0, 5).map((c) => `${md(c.name)} ${c.body12m.toFixed(2)} mSv`).join(" · "));
    }
    out.push("", "[Abrir Panel de Desempeño](/)");
    return { markdown: out.join("\n"), found: true };
  } catch (err) {
    console.warn("[asistente] indicadores:", err);
    return { markdown: "No pude calcular los indicadores ahora. [Abrir Panel de Desempeño](/)", found: false };
  }
}

// ─── 8. Navegación: ¿dónde está…? ────────────────────────────────────────────

export function dondeEsta(q: string): ToolResult {
  const r = searchCatalog(q, { limit: 6 }).map((x) => x.item);
  if (!r.length) return { markdown: `No encontré una pantalla para "${md(q)}". [Ver todos los módulos](/modulos/desempeno)`, found: false };
  const out = [`**Dónde encontrarlo:**`];
  for (const p of r) out.push(`- [${md(p.title)}](${p.href}) · ${md(p.breadcrumb)}${p.hint ? ` · _${md(p.hint).slice(0, 90)}_` : ""}`);
  return { markdown: out.join("\n"), found: true };
}

/** Mapa de todos los módulos (para el prompt experto y para "¿qué módulos hay?"). */
export function mapaModulos(detalle = false): string {
  const out: string[] = [];
  for (const m of MODULES) {
    out.push(`- **${m.title}** ([abrir](/modulos/${m.slug})): ${m.description}`);
    if (detalle) {
      for (const s of m.sections) out.push(`  - ${s.title}: ${s.links.map((l) => `${l.label} (${l.href})`).join("; ")}`);
    }
  }
  return out.join("\n");
}

// ─── 9. Dosímetro por código ─────────────────────────────────────────────────

export async function dosimetro(codigo: string): Promise<ToolResult> {
  const c = codigo.trim().toUpperCase();
  const [asig, lab] = await Promise.all([
    rows(`SELECT code, type, status, worker_name, worker_rut, service, quarter, period_year, delivery_date, actual_return_date FROM dosimeters WHERE upper(code) LIKE $1 ORDER BY period_year DESC NULLS LAST LIMIT 5`, [`%${c}%`]),
    rows(
      `SELECT worker_name, worker_rut, year, quarter, dose_body, dose_body_code, tipo FROM dosimetry_quarterly
        WHERE upper(COALESCE(dosimeter_number, dosimetro, '')) LIKE $1 ORDER BY year DESC, quarter DESC LIMIT 5`,
      [`%${c}%`],
    ),
  ]);
  if (!asig.length && !lab.length) return { markdown: `No encontré el dosímetro "${md(c)}". [Dosímetros](/dosimeters)`, found: false };
  const out = [`### Dosímetro ${md(c)}`];
  for (const a of asig) {
    out.push(`- Asignado a **${md(a.worker_name ?? "—")}** (${md(a.worker_rut ?? "")}) · ${md(a.service ?? "")} · ${md(a.type ?? "")} · ${a.quarter ? `${md(a.quarter)}-${a.period_year ?? ""}` : ""} · ${md(a.status ?? "")}${a.actual_return_date ? ` · devuelto ${fmtFecha(a.actual_return_date)}` : ""}`);
  }
  const COD: Record<string, string> = { NR: "no recibido por el laboratorio", NU: "no usado", DD: "dañado" };
  for (const l of lab) {
    const code = String(l.dose_body_code ?? "").toUpperCase();
    out.push(`- Laboratorio ${l.quarter}T ${l.year}: ${COD[code] ? `**${code}** (${COD[code]})` : mSv(l.dose_body)} · ${md(l.worker_name ?? "")} · ${md(l.tipo ?? "")}`);
  }
  out.push("", `[Devolución de dosímetros](/dosimetry/returns?q=${encodeURIComponent(c)}) · [Dosímetros](/dosimeters?q=${encodeURIComponent(c)})`);
  return { markdown: out.join("\n"), found: true };
}

// ─── 10. Resumen general / conteos ───────────────────────────────────────────

export async function resumenSistema(): Promise<ToolResult> {
  const r = await rows(`SELECT
      (SELECT COUNT(*) FROM workers WHERE status IS DISTINCT FROM 'inactive')::int AS poe,
      (SELECT COUNT(*) FROM dosimeters)::int AS dosimetros,
      (SELECT MAX(year*10+quarter) FROM dosimetry_quarterly)::int AS ultq,
      (SELECT COUNT(*) FROM equipment WHERE active IS DISTINCT FROM false)::int AS equipos,
      (SELECT COUNT(*) FROM ord_documentos)::int AS normas,
      (SELECT COUNT(*) FROM documents)::int AS documentos,
      (SELECT COUNT(*) FROM i131_administrations)::int AS i131,
      (SELECT COUNT(*) FROM residuos_decaimiento WHERE eliminado IS NOT TRUE)::int AS residuos`);
  const a = r[0];
  if (!a) return { markdown: "No pude leer el resumen del sistema.", found: false };
  const servicios = await rows(`SELECT COALESCE(NULLIF(TRIM(service),''),'Sin servicio') AS s, COUNT(*)::int AS n FROM workers WHERE status IS DISTINCT FROM 'inactive' GROUP BY 1 ORDER BY 2 DESC LIMIT 12`);
  const ult = a.ultq ? `${a.ultq % 10}T ${Math.floor(a.ultq / 10)}` : "—";
  const out = [
    "### Resumen del sistema RPMS",
    `- [Trabajadores POE activos](/workers): **${a.poe}**`,
    `- [Dosímetros asignados](/dosimeters): **${a.dosimetros}** · última lectura de laboratorio: **${ult}**`,
    `- [Equipos registrados](/equipment): **${a.equipos}**`,
    `- [Normas en Ordenamiento](/ordenamiento): **${a.normas}** · [Documentos](/documents): **${a.documentos}**`,
    `- [Administraciones I‑131](/i131): **${a.i131}** · [Residuos en bodega](/residuos): **${a.residuos}**`,
  ];
  if (servicios.length) out.push("", "**POE por servicio:** " + servicios.map((s) => `${md(s.s)} ${s.n}`).join(" · "));
  return { markdown: out.join("\n"), found: true };
}

// ─── Catálogo de herramientas (para modelos de IA con llamadas a funciones) ──

export interface ToolSpec {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, { type: string; description: string; enum?: string[] }>; required?: string[] };
}

export const TOOL_SPECS: ToolSpec[] = [
  {
    name: "buscar_sistema",
    description: "Búsqueda global difusa en todo el RPMS: trabajadores, dosímetros, equipos, documentos, procedimientos, fuentes, pacientes I-131, residuos, incidentes, capacitaciones, normativa y pantallas. Úsala ante cualquier búsqueda rápida.",
    parameters: { type: "object", properties: { q: { type: "string", description: "Texto a buscar" } }, required: ["q"] },
  },
  {
    name: "ficha_trabajador",
    description: "Ficha de un trabajador POE por nombre o RUN: servicio, cargo, autorización de desempeño, dosímetro, dosis trimestrales y acumuladas, examen médico, capacitaciones.",
    parameters: { type: "object", properties: { q: { type: "string", description: "Nombre, apellido o RUN" } }, required: ["q"] },
  },
  {
    name: "resumen_dosis",
    description: "Estadística de dosis del personal (Hp10 cuerpo entero) de un trimestre o año: media, máxima, colectiva, POE sobre umbrales y ranking de mayores dosis. Opcionalmente filtrada por servicio.",
    parameters: {
      type: "object",
      properties: {
        year: { type: "number", description: "Año (por defecto el último con lecturas)" },
        quarter: { type: "number", description: "Trimestre 1-4 (omitir para el año completo)" },
        servicio: { type: "string", description: "Servicio/departamento (opcional)" },
        top: { type: "number", description: "Cantidad del ranking (3-20)" },
      },
    },
  },
  {
    name: "vencimientos",
    description: "Lista lo vencido y lo que vence pronto: autorizaciones de desempeño de POE, resoluciones SEREMI de equipos, autorizaciones CCHEN, calibraciones, pruebas de fuga, exámenes médicos y certificados de capacitación.",
    parameters: {
      type: "object",
      properties: {
        dias: { type: "number", description: "Horizonte en días (por defecto 90)" },
        ambito: { type: "string", description: "Filtrar por tipo", enum: ["todo", "autorizaciones", "equipos", "calibraciones", "fuentes", "examenes", "capacitacion", "cchen"] },
      },
    },
  },
  {
    name: "equipos",
    description: "Equipos generadores de radiación por servicio clínico con su resolución SEREMI / autorización CCHEN y vigencia.",
    parameters: { type: "object", properties: { q: { type: "string", description: "Filtro opcional: servicio, marca, modelo, serie o N° de autorización" } } },
  },
  {
    name: "normativa",
    description: "Busca en el texto completo de la biblioteca normativa (Ordenamiento Nuclear y Radiológico: leyes, decretos, normas técnicas, guías OIEA/ICRP) y devuelve documentos, páginas y fragmentos.",
    parameters: { type: "object", properties: { q: { type: "string", description: "Tema o término normativo" } }, required: ["q"] },
  },
  {
    name: "indicadores_pr",
    description: "Indicadores del Panel de Desempeño PR (índice global 0-100, semáforos por KPI y POE con mayor dosis).",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "donde_esta",
    description: "Indica en qué módulo y pantalla del RPMS se hace algo (registrar, importar, consultar), con enlace.",
    parameters: { type: "object", properties: { q: { type: "string", description: "Lo que el usuario quiere hacer o encontrar" } }, required: ["q"] },
  },
  {
    name: "dosimetro",
    description: "Estado de un dosímetro por código (p. ej. XA02340087I): a quién está asignado y lecturas o códigos del laboratorio (NR, NU, DD).",
    parameters: { type: "object", properties: { codigo: { type: "string", description: "Código del dosímetro" } }, required: ["codigo"] },
  },
  {
    name: "resumen_sistema",
    description: "Conteos generales del sistema: POE activos por servicio, dosímetros, equipos, normas, documentos, I-131, residuos.",
    parameters: { type: "object", properties: {} },
  },
];

export async function runTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
  const s = (k: string) => (typeof args[k] === "string" ? (args[k] as string) : args[k] != null ? String(args[k]) : "");
  const n = (k: string) => (args[k] != null && Number.isFinite(Number(args[k])) ? Number(args[k]) : undefined);
  switch (name) {
    case "buscar_sistema": return buscarSistema(s("q"));
    case "ficha_trabajador": return fichaTrabajador(s("q"));
    case "resumen_dosis": return resumenDosis({ year: n("year"), quarter: n("quarter"), servicio: s("servicio") || undefined, top: n("top") });
    case "vencimientos": return vencimientos({ dias: n("dias"), ambito: (s("ambito") || "todo") as AmbitoVenc });
    case "equipos": return equipos(s("q") || undefined);
    case "normativa": return normativa(s("q"));
    case "indicadores_pr": return indicadoresPR();
    case "donde_esta": return dondeEsta(s("q"));
    case "dosimetro": return dosimetro(s("codigo"));
    case "resumen_sistema": return resumenSistema();
    default: return { markdown: `Herramienta desconocida: ${name}`, found: false };
  }
}
