import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { invalidateLlmConfig } from "@/lib/assistant/llm";

export const dynamic = "force-dynamic";

async function ensureTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS assistant_settings (
      id INT PRIMARY KEY DEFAULT 1,
      provider TEXT NOT NULL DEFAULT 'mock',
      model TEXT NOT NULL DEFAULT '',
      api_key TEXT,
      temperature NUMERIC NOT NULL DEFAULT 0.3,
      max_tokens INT NOT NULL DEFAULT 800,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT assistant_settings_singleton CHECK (id = 1)
    )
  `;
}

function shape(row: Record<string, unknown> | undefined) {
  return {
    provider: row?.provider && row.provider !== "mock" && row.provider !== "openai" ? row.provider : "auto",
    model: row?.model ?? "",
    temperature: row ? Number(row.temperature) : 0.3,
    maxTokens: row ? Number(row.max_tokens) : 800,
    hasApiKey: Boolean(row?.api_key),
    // Claves configuradas como variables de entorno en Vercel (tienen prioridad)
    env: { gemini: Boolean(process.env.GEMINI_API_KEY), anthropic: Boolean(process.env.ANTHROPIC_API_KEY) },
  };
}

export async function GET() {
  await ensureTable();
  const { rows } = await sql`SELECT * FROM assistant_settings WHERE id = 1`;
  return NextResponse.json(shape(rows[0]));
}

export async function POST(request: Request) {
  await ensureTable();
  const body: Record<string, unknown> = await request.json().catch(() => ({}));
  const provider = ["auto", "local", "gemini", "anthropic"].includes(String(body?.provider)) ? String(body?.provider) : "auto";
  const model = String(body?.model ?? "");
  const apiKey =
    typeof body?.apiKey === "string" && body.apiKey.trim() ? body.apiKey.trim() : null;
  const temperature = Number.isFinite(Number(body?.temperature)) ? Number(body.temperature) : 0.3;
  const maxTokens = Number.isFinite(Number(body?.maxTokens)) ? Number(body.maxTokens) : 800;

  await sql`
    INSERT INTO assistant_settings (id, provider, model, api_key, temperature, max_tokens, updated_at)
    VALUES (1, ${provider}, ${model}, ${apiKey}, ${temperature}, ${maxTokens}, now())
    ON CONFLICT (id) DO UPDATE SET
      provider = EXCLUDED.provider,
      model = EXCLUDED.model,
      api_key = COALESCE(EXCLUDED.api_key, assistant_settings.api_key),
      temperature = EXCLUDED.temperature,
      max_tokens = EXCLUDED.max_tokens,
      updated_at = now()
  `;
  if (body?.clearApiKey === true) await sql`UPDATE assistant_settings SET api_key = NULL WHERE id = 1`;
  invalidateLlmConfig();

  const { rows } = await sql`SELECT * FROM assistant_settings WHERE id = 1`;
  return NextResponse.json(shape(rows[0]));
}
