/**
 * Ruta de chat del Asistente IA experto de RPMS.
 *
 * 1. Consultas directas (persona, RUN, dosímetro, vencimientos, ranking de
 *    dosis, indicadores, "¿dónde…?") → respuesta INSTANTÁNEA del motor local
 *    con datos reales (gratis, sin IA externa).
 * 2. Preguntas abiertas → modelo de IA con herramientas de solo lectura, si
 *    hay uno configurado (Gemini gratis vía GEMINI_API_KEY o Ajustes; Claude
 *    vía ANTHROPIC_API_KEY o Ajustes).
 * 3. Sin modelo, o si el modelo falla → motor local (buscador global,
 *    normativa y base de conocimiento).
 *
 * Respuesta: JSON { reply, provider, tools, ms }.
 */
import { NextRequest, NextResponse } from "next/server";
import { buildSystemPrompt } from "@/lib/assistant/system-prompt";
import { getModuleLabel } from "@/lib/assistant/modules";
import { esConsultaDirecta, respuestaLocal } from "@/lib/assistant/engine";
import { askLlm, getLlmConfig } from "@/lib/assistant/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface RequestBody {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  module?: string;
}

export async function POST(request: NextRequest) {
  let body: RequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const { messages, module: modulePath } = body;
  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json({ error: "Se requieren mensajes" }, { status: 400 });
  }

  const moduleLabel = modulePath ? getModuleLabel(modulePath) : undefined;
  const pregunta = String([...messages].reverse().find((m) => m.role === "user")?.content ?? "").slice(0, 2000);
  const t0 = Date.now();

  // 1. Consulta directa → respuesta inmediata con datos reales
  const cfg = await getLlmConfig();
  if (!cfg || esConsultaDirecta(pregunta)) {
    try {
      const r = await respuestaLocal(pregunta, moduleLabel);
      return NextResponse.json(r);
    } catch (err) {
      console.error("[asistente] motor local:", err);
      if (!cfg) return NextResponse.json({ reply: "No pude consultar los datos en este momento. Intenta de nuevo en unos segundos.", provider: "local", tools: [], ms: Date.now() - t0 });
    }
  }

  // 2. Modelo de IA con herramientas
  if (cfg) {
    // El historial debe empezar con un mensaje del usuario (se omite el saludo inicial)
    const history = messages
      .slice(-16)
      .map((m) => ({ role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), content: String(m.content ?? "").slice(0, 6000) }))
      .filter((m) => m.content.trim());
    while (history.length && history[0]!.role !== "user") history.shift();
    try {
      const a = await askLlm(cfg, buildSystemPrompt(moduleLabel), history);
      return NextResponse.json({ reply: a.text, provider: cfg.provider, model: a.model, tools: a.tools, ms: Date.now() - t0 });
    } catch (err) {
      console.warn("[asistente] modelo IA falló, se usa el motor local:", (err as Error)?.message);
    }
  }

  // 3. Respaldo local
  const r = await respuestaLocal(pregunta, moduleLabel);
  return NextResponse.json(r);
}
