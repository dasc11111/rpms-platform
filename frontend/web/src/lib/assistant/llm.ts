/**
 * Modelos de IA opcionales con llamadas a herramientas (function calling).
 *
 * - Google Gemini: capa GRATUITA con clave de Google AI Studio (sin tarjeta).
 *   Clave en la variable GEMINI_API_KEY o en Ajustes › Asistente IA.
 * - Anthropic Claude: de pago (ANTHROPIC_API_KEY o Ajustes).
 *
 * El modelo recibe el prompt experto y las herramientas de solo lectura de
 * tools.ts; nunca ejecuta SQL libre ni modifica datos.
 */
import { sql } from "@/lib/db";
import { TOOL_SPECS, runTool } from "./tools";

export type Provider = "gemini" | "anthropic";

export interface LlmConfig {
  provider: Provider;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
}

const GEMINI_MODELS = ["gemini-flash-latest", "gemini-3.5-flash-lite", "gemini-2.5-flash"];
const ANTHROPIC_DEFAULT = "claude-haiku-5-5";

let cfgCache: { at: number; cfg: LlmConfig | null } | null = null;

/** Configuración efectiva: variables de entorno primero, luego Ajustes (tabla assistant_settings). */
export async function getLlmConfig(): Promise<LlmConfig | null> {
  if (cfgCache && Date.now() - cfgCache.at < 60_000) return cfgCache.cfg;
  let row: Record<string, any> | undefined;
  try {
    const r = (await sql.query(`SELECT provider, model, api_key, temperature, max_tokens FROM assistant_settings WHERE id = 1`)) as unknown as Record<string, any>[];
    row = r[0];
  } catch {
    row = undefined;
  }
  const temperature = row?.temperature != null ? Number(row.temperature) : 0.3;
  const maxTokens = row?.max_tokens != null ? Math.max(400, Number(row.max_tokens)) : 1200;
  const dbProvider = String(row?.provider ?? "");
  const dbKey = typeof row?.api_key === "string" && row.api_key.trim() ? row.api_key.trim() : "";
  const dbModel = typeof row?.model === "string" ? row.model.trim() : "";

  let cfg: LlmConfig | null = null;
  if (dbProvider === "local") cfg = null; // el usuario eligió solo motor local
  else if (process.env.ANTHROPIC_API_KEY && dbProvider !== "gemini")
    cfg = { provider: "anthropic", apiKey: process.env.ANTHROPIC_API_KEY, model: process.env.ANTHROPIC_MODEL || (dbProvider === "anthropic" && dbModel) || ANTHROPIC_DEFAULT, temperature, maxTokens };
  else if (process.env.GEMINI_API_KEY)
    cfg = { provider: "gemini", apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || (dbProvider === "gemini" && dbModel) || GEMINI_MODELS[0]!, temperature, maxTokens };
  else if (dbKey && dbProvider === "gemini") cfg = { provider: "gemini", apiKey: dbKey, model: dbModel || GEMINI_MODELS[0]!, temperature, maxTokens };
  else if (dbKey && dbProvider === "anthropic") cfg = { provider: "anthropic", apiKey: dbKey, model: dbModel || ANTHROPIC_DEFAULT, temperature, maxTokens };
  cfgCache = { at: Date.now(), cfg };
  return cfg;
}

export function invalidateLlmConfig() {
  cfgCache = null;
}

type Msg = { role: "user" | "assistant"; content: string };

export interface LlmAnswer {
  text: string;
  tools: string[];
  model: string;
}

const MAX_STEPS = 5;
const TIMEOUT_MS = 25_000;

// ─── Gemini ──────────────────────────────────────────────────────────────────

function geminiTools() {
  return [
    {
      functionDeclarations: TOOL_SPECS.map((t) =>
        Object.keys(t.parameters.properties).length
          ? { name: t.name, description: t.description, parameters: t.parameters }
          : { name: t.name, description: t.description },
      ),
    },
  ];
}

async function geminiOnce(cfg: LlmConfig, model: string, system: string, history: Msg[]): Promise<LlmAnswer> {
  const contents: any[] = history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const used: string[] = [];
  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        tools: geminiTools(),
        generationConfig: { temperature: cfg.temperature, maxOutputTokens: cfg.maxTokens },
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Gemini ${model} HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    const data = await res.json();
    const content = data?.candidates?.[0]?.content;
    const parts: any[] = Array.isArray(content?.parts) ? content.parts : [];
    const calls = parts.filter((p) => p?.functionCall?.name);
    if (!calls.length) {
      const text = parts.map((p) => (typeof p?.text === "string" && !p.thought ? p.text : "")).join("").trim();
      if (!text) throw new Error(`Gemini ${model}: respuesta vacía`);
      return { text, tools: used, model };
    }
    contents.push({ role: "model", parts });
    const responses = await Promise.all(
      calls.map(async (c) => {
        used.push(c.functionCall.name);
        const r = await runTool(c.functionCall.name, c.functionCall.args ?? {});
        return { functionResponse: { name: c.functionCall.name, response: { resultado: r.markdown } } };
      }),
    );
    contents.push({ role: "user", parts: responses });
  }
  throw new Error("Gemini: demasiados pasos de herramientas");
}

async function gemini(cfg: LlmConfig, system: string, history: Msg[]): Promise<LlmAnswer> {
  const models = [cfg.model, ...GEMINI_MODELS.filter((m) => m !== cfg.model)];
  let last: unknown;
  for (const m of models) {
    try {
      return await geminiOnce(cfg, m, system, history);
    } catch (err) {
      last = err;
      const msg = String((err as Error)?.message ?? "");
      // Clave inválida o sin cuota: no tiene sentido probar otro modelo
      if (/HTTP (400|401|403)\b/.test(msg) && !/not found|NOT_FOUND|not supported/i.test(msg)) break;
    }
  }
  throw last instanceof Error ? last : new Error("Gemini no disponible");
}

// ─── Anthropic ───────────────────────────────────────────────────────────────

async function anthropic(cfg: LlmConfig, system: string, history: Msg[]): Promise<LlmAnswer> {
  const messages: any[] = history.map((m) => ({ role: m.role, content: m.content }));
  const used: string[] = [];
  const tools = TOOL_SPECS.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));
  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ model: cfg.model, max_tokens: cfg.maxTokens, temperature: cfg.temperature, system, messages, tools }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Anthropic HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    const data = await res.json();
    const blocks: any[] = Array.isArray(data?.content) ? data.content : [];
    const calls = blocks.filter((b) => b?.type === "tool_use");
    if (data?.stop_reason !== "tool_use" || !calls.length) {
      const text = blocks.filter((b) => b?.type === "text").map((b) => b.text).join("").trim();
      if (!text) throw new Error("Anthropic: respuesta vacía");
      return { text, tools: used, model: cfg.model };
    }
    messages.push({ role: "assistant", content: blocks });
    const results = await Promise.all(
      calls.map(async (c) => {
        used.push(c.name);
        const r = await runTool(c.name, c.input ?? {});
        return { type: "tool_result", tool_use_id: c.id, content: r.markdown };
      }),
    );
    messages.push({ role: "user", content: results });
  }
  throw new Error("Anthropic: demasiados pasos de herramientas");
}

export async function askLlm(cfg: LlmConfig, system: string, history: Msg[]): Promise<LlmAnswer> {
  return cfg.provider === "anthropic" ? anthropic(cfg, system, history) : gemini(cfg, system, history);
}
