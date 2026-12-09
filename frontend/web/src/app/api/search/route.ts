/**
 * API del buscador global RPMS.
 *
 * GET /api/search?q=texto[&module=slug][&scope=module][&limit=30]
 *   - pages:    módulos, subcategorías y pantallas que coinciden.
 *   - records:  registros de la base de datos (trabajadores, dosímetros,
 *               documentos, equipos, fuentes, I‑131, residuos, etc.).
 *   - suggestion: "¿Quisiste decir…?" cuando la consulta parece mal escrita.
 * Búsqueda difusa: sin tildes, tolerante a errores de tipeo, por prefijo
 * mientras se escribe y con sinónimos del dominio (ver lib/search).
 */
import { NextRequest, NextResponse } from "next/server";
import { catalogVocabulary, searchCatalog } from "@/lib/search/catalog";
import { searchRecords } from "@/lib/search/records";
import { suggestCorrection } from "@/lib/search/fuzzy";
import { buscarParaBusquedaGlobal } from "@/lib/ordenamiento";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 120);
  const moduleSlug = sp.get("module") || null;
  const onlyModule = sp.get("scope") === "module" && !!moduleSlug;
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 30));

  if (q.length < 2) return NextResponse.json({ query: q, pages: [], records: [], suggestion: null });

  const pages = searchCatalog(q, { moduleSlug, onlyModule, limit: 12 }).map((r) => ({ ...r.item, score: r.score }));
  let records: Awaited<ReturnType<typeof searchRecords>>["hits"] = [];
  let vocabulary = new Set<string>();
  try {
    const res = await searchRecords(q, { moduleSlug, onlyModule, limit });
    records = res.hits;
    vocabulary = res.vocabulary;
  } catch {
    records = [];
  }

  // Ordenamiento Nuclear y Radiológico: búsqueda por nombre y contenido de las normas (PDF).
  if (!onlyModule || moduleSlug === "ordenamiento") {
    try {
      const normas = await buscarParaBusquedaGlobal(q, onlyModule ? limit : 6);
      const hits = normas.map((n, i) => ({
        id: n.id,
        type: "ordenamiento" as const,
        title: n.title,
        subtitle: n.subtitle,
        href: n.href,
        meta: n.meta,
        moduleSlug: "ordenamiento",
        moduleTitle: "Ordenamiento Nuclear y Radiológico",
        score: Math.max(0.5, 0.95 - i * 0.05),
        approximate: false,
      }));
      records = [...records, ...hits];
    } catch {
      /* el módulo aún no está importado: se ignora */
    }
  }

  let suggestion: string | null = null;
  const exactish = pages.filter((p) => p.score >= 0.85).length + records.filter((r) => !r.approximate).length;
  if (exactish < 3) {
    const vocab = new Set<string>([...catalogVocabulary(), ...vocabulary]);
    suggestion = suggestCorrection(q, vocab);
  }

  return NextResponse.json(
    { query: q, pages, records, suggestion },
    { headers: { "Cache-Control": "private, max-age=15" } },
  );
}
