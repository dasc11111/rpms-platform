/**
 * Guarda el permiso de Gmail (refresh token) que se obtiene con el botón
 * "Conectar Gmail" de RPMS. Se cifra con AES-256-GCM usando una clave
 * derivada de AUTH_SECRET, así nunca queda en texto plano en la base.
 * Si no hay token guardado se usa GMAIL_REFRESH_TOKEN de Vercel.
 */
import crypto from "node:crypto";
import { sql } from "@/lib/db";

let ensured = false;
async function ensureTable() {
  if (ensured) return;
  await sql`
    CREATE TABLE IF NOT EXISTS gmail_oauth (
      id            INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      email         TEXT NOT NULL,
      refresh_token TEXT NOT NULL,
      scope         TEXT,
      connected_by  TEXT,
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  ensured = true;
}

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET no está configurado");
  return crypto.createHash("sha256").update(`rpms-gmail:${secret}`).digest();
}

export function encryptToken(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), enc.toString("base64")].join(".");
}

export function decryptToken(stored: string): string {
  const [v, iv, tag, data] = stored.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Formato de token desconocido");
  const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}

let cache: { at: number; value: { token: string; email: string; scope: string | null } | null } | null = null;

export async function getStoredGmailToken() {
  if (cache && Date.now() - cache.at < 60_000) return cache.value;
  let value: { token: string; email: string; scope: string | null } | null = null;
  try {
    await ensureTable();
    const rows = await sql`SELECT email, refresh_token, scope FROM gmail_oauth WHERE id = 1`;
    const r = rows[0];
    if (r) value = { token: decryptToken(String(r.refresh_token)), email: String(r.email), scope: r.scope ? String(r.scope) : null };
  } catch {
    value = null;
  }
  cache = { at: Date.now(), value };
  return value;
}

export async function saveGmailToken(opts: { email: string; refreshToken: string; scope: string; connectedBy: string }) {
  await ensureTable();
  const enc = encryptToken(opts.refreshToken);
  await sql`
    INSERT INTO gmail_oauth (id, email, refresh_token, scope, connected_by, updated_at)
    VALUES (1, ${opts.email}, ${enc}, ${opts.scope}, ${opts.connectedBy}, NOW())
    ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, refresh_token = EXCLUDED.refresh_token,
      scope = EXCLUDED.scope, connected_by = EXCLUDED.connected_by, updated_at = NOW()
  `;
  cache = null;
}

export function clearGmailTokenCache() {
  cache = null;
}
