/**
 * Bandeja de correo de Protección Radiológica (Gmail API).
 *
 * Usa las mismas credenciales OAuth2 que ya envían correos desde RPMS
 * (GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN). Para leer la
 * bandeja el token debe incluir el permiso https://mail.google.com/ (o
 * gmail.modify + gmail.send). Si no lo tiene, Google responde 403 y la
 * pantalla explica cómo generar un token nuevo.
 *
 * Gmail es la fuente de verdad: no se copia ningún correo a la base de datos.
 */
import MailComposer from "nodemailer/lib/mail-composer";
import { getStoredGmailToken } from "@/lib/gmail-token-store";

export const MAILBOX_ADDRESS = "proteccionradiologica.hhha@gmail.com";
export const MAILBOX_FROM = `"Diego Solís · Oficial de Protección Radiológica" <${MAILBOX_ADDRESS}>`;

const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export type GmailErrorCode = "no_config" | "scope" | "invalid_grant" | "not_found" | "api";

export class GmailError extends Error {
  code: GmailErrorCode;
  status: number;
  constructor(code: GmailErrorCode, message: string, status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// ─── Token de acceso (se renueva solo, con caché por instancia) ─────────────

let cachedToken: { value: string; exp: number; refresh: string } | null = null;
let tokenSource: "rpms" | "vercel" = "vercel";

export function resetAccessToken() {
  cachedToken = null;
}

/** Permisos que tiene el token actual (para el diagnóstico, sin exponer el token). */
export async function tokenDiagnostics(): Promise<{ source: "rpms" | "vercel"; scopes: string[]; canRead: boolean; canSend: boolean }> {
  const token = await accessToken();
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`, { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as { scope?: string };
  const scopes = (data.scope ?? "").split(/\s+/).filter(Boolean);
  const has = (s: string) => scopes.includes(s);
  const full = has("https://mail.google.com/");
  return {
    source: tokenSource,
    scopes,
    canRead: full || has("https://www.googleapis.com/auth/gmail.modify") || has("https://www.googleapis.com/auth/gmail.readonly"),
    canSend: full || has("https://www.googleapis.com/auth/gmail.send") || has("https://www.googleapis.com/auth/gmail.modify") || has("https://www.googleapis.com/auth/gmail.compose"),
  };
}

async function accessToken(): Promise<string> {
  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  // Primero el permiso conectado desde RPMS (botón "Conectar Gmail"); si no hay, el de Vercel.
  const stored = await getStoredGmailToken();
  const refreshToken = stored?.token || process.env.GMAIL_REFRESH_TOKEN;
  tokenSource = stored?.token ? "rpms" : "vercel";
  if (cachedToken && cachedToken.refresh === refreshToken && cachedToken.exp > Date.now() + 60_000) return cachedToken.value;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new GmailError("no_config", "Faltan GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET o GMAIL_REFRESH_TOKEN en Vercel.", 503);
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!res.ok || !data.access_token) {
    if (data.error === "invalid_grant") {
      throw new GmailError("invalid_grant", "Google rechazó el token de actualización (venció o fue revocado). Hay que generar uno nuevo.", 503);
    }
    throw new GmailError("api", `No se pudo obtener acceso a Gmail: ${data.error_description || data.error || res.status}`, 502);
  }
  cachedToken = { value: data.access_token, exp: Date.now() + (data.expires_in ?? 3600) * 1000, refresh: refreshToken };
  return data.access_token;
}

async function gmail<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await accessToken();
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (res.status === 204) return {} as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg: string = data?.error?.message ?? `HTTP ${res.status}`;
    const reason: string = data?.error?.errors?.[0]?.reason ?? data?.error?.status ?? "";
    if (res.status === 403 && /insufficient|scope|PERMISSION_DENIED/i.test(msg + reason)) {
      throw new GmailError("scope", "El token de Gmail solo permite enviar. Para leer la bandeja necesita el permiso https://mail.google.com/.", 403);
    }
    if (res.status === 404) throw new GmailError("not_found", "El correo ya no existe en Gmail.", 404);
    if (res.status === 401) cachedToken = null;
    throw new GmailError("api", `Gmail respondió: ${msg}`, res.status >= 500 ? 502 : res.status);
  }
  return data as T;
}

// ─── Tipos de Gmail (solo lo que se usa) ─────────────────────────────────────

interface GHeader { name: string; value: string }
interface GPart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GHeader[];
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: GPart[];
}
interface GMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GPart;
}
interface GThread { id: string; snippet?: string; historyId?: string; messages?: GMessage[] }

// ─── Utilidades MIME ─────────────────────────────────────────────────────────

export function b64urlToBuffer(data: string): Buffer {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function header(part: GPart | undefined, name: string): string {
  const h = part?.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h?.value ?? "";
}

export interface Address { name: string; email: string }

/** "Ana Pérez <ana@x.cl>, b@y.cl" → [{name, email}] (respeta comas entre comillas). */
export function parseAddressList(value: string): Address[] {
  if (!value) return [];
  const out: Address[] = [];
  let buf = "";
  let quoted = false;
  let angle = false;
  for (const ch of value) {
    if (ch === '"') quoted = !quoted;
    if (ch === "<") angle = true;
    if (ch === ">") angle = false;
    if (ch === "," && !quoted && !angle) {
      out.push(parseAddress(buf));
      buf = "";
    } else buf += ch;
  }
  if (buf.trim()) out.push(parseAddress(buf));
  return out.filter((a) => a.email);
}

function parseAddress(raw: string): Address {
  const s = raw.trim();
  const m = s.match(/^(.*)<([^>]+)>\s*$/);
  if (m && m[1] !== undefined && m[2] !== undefined) return { name: m[1].trim().replace(/^"|"$/g, "").trim(), email: m[2].trim().toLowerCase() };
  return { name: "", email: s.replace(/^"|"$/g, "").toLowerCase() };
}

export interface AttachmentInfo {
  attachmentId: string;
  messageId: string;
  filename: string;
  mimeType: string;
  size: number;
  contentId?: string;
  inline: boolean;
}

function walk(part: GPart | undefined, fn: (p: GPart) => void) {
  if (!part) return;
  fn(part);
  part.parts?.forEach((p) => walk(p, fn));
}

function extractBodies(msg: GMessage) {
  let html = "";
  let text = "";
  const attachments: AttachmentInfo[] = [];
  walk(msg.payload, (p) => {
    const mime = (p.mimeType ?? "").toLowerCase();
    const disposition = header(p, "Content-Disposition").toLowerCase();
    const cid = header(p, "Content-ID").replace(/^<|>$/g, "");
    if (p.body?.attachmentId || (p.filename && p.filename.length > 0)) {
      if (p.body?.attachmentId) {
        attachments.push({
          attachmentId: p.body.attachmentId,
          messageId: msg.id,
          filename: p.filename || (cid ? `${cid}` : "adjunto"),
          mimeType: mime || "application/octet-stream",
          size: p.body.size ?? 0,
          contentId: cid || undefined,
          inline: !!cid && !disposition.startsWith("attachment"),
        });
      }
      return;
    }
    if (!p.body?.data) return;
    const decoded = b64urlToBuffer(p.body.data).toString("utf8");
    if (mime === "text/html" && !html) html = decoded;
    else if (mime === "text/plain" && !text) text = decoded;
  });
  return { html, text, attachments };
}

// ─── Carpetas ────────────────────────────────────────────────────────────────

export type Folder = "inbox" | "unread" | "starred" | "sent" | "all" | "trash";

const FOLDER_QUERY: Record<Folder, { labelIds?: string[]; q?: string }> = {
  inbox: { labelIds: ["INBOX"] },
  unread: { labelIds: ["INBOX", "UNREAD"] },
  starred: { labelIds: ["STARRED"] },
  sent: { labelIds: ["SENT"] },
  all: { q: "-in:chats -in:spam -in:trash" },
  trash: { labelIds: ["TRASH"] },
};

export interface ThreadSummary {
  id: string;
  subject: string;
  snippet: string;
  from: Address[];
  to: Address[];
  date: string;
  unread: boolean;
  starred: boolean;
  important: boolean;
  count: number;
  hasAttachments: boolean;
  labels: string[];
}

/** Ejecuta tareas con un máximo de solicitudes simultáneas (cuota de Gmail). */
async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx] as T);
      }
    }),
  );
  return out;
}

function decodeHtmlEntities(s: string) {
  return s
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function summarize(t: GThread, folder: Folder): ThreadSummary {
  const msgs = t.messages ?? [];
  // En "Enviados" interesa el último correo propio; en el resto, el último recibido.
  const last = msgs[msgs.length - 1];
  const fromMsgs = folder === "sent" ? msgs : msgs.filter((m) => !(m.labelIds ?? []).includes("SENT"));
  const senders: Address[] = [];
  for (const m of (fromMsgs.length ? fromMsgs : msgs)) {
    for (const a of parseAddressList(header(m.payload, "From"))) {
      if (!senders.some((s) => s.email === a.email)) senders.push(a);
    }
  }
  const labels = Array.from(new Set(msgs.flatMap((m) => m.labelIds ?? [])));
  return {
    id: t.id,
    subject: header(msgs[0]?.payload, "Subject") || "(sin asunto)",
    snippet: decodeHtmlEntities(last?.snippet ?? t.snippet ?? ""),
    from: senders,
    to: parseAddressList(header(last?.payload, "To")),
    date: new Date(Number(last?.internalDate ?? Date.now())).toISOString(),
    unread: msgs.some((m) => (m.labelIds ?? []).includes("UNREAD")),
    starred: labels.includes("STARRED"),
    important: labels.includes("IMPORTANT"),
    count: msgs.length,
    hasAttachments: msgs.some((m) => /multipart\/mixed/i.test(m.payload?.mimeType ?? "")),
    labels,
  };
}

export async function listThreads(opts: { folder: Folder; q?: string; pageToken?: string; max?: number }) {
  const f = FOLDER_QUERY[opts.folder] ?? FOLDER_QUERY.inbox;
  const params = new URLSearchParams({ maxResults: String(Math.min(opts.max ?? 25, 50)) });
  f.labelIds?.forEach((l) => params.append("labelIds", l));
  const q = [f.q, opts.q].filter(Boolean).join(" ").trim();
  if (q) params.set("q", q);
  if (opts.pageToken) params.set("pageToken", opts.pageToken);
  const list = await gmail<{ threads?: { id: string }[]; nextPageToken?: string; resultSizeEstimate?: number }>(`/threads?${params}`);
  const ids = (list.threads ?? []).map((t) => t.id);
  const threads = await pool(ids, 8, (id) =>
    gmail<GThread>(`/threads/${id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`),
  );
  return {
    threads: threads.map((t) => summarize(t, opts.folder)),
    nextPageToken: list.nextPageToken ?? null,
    estimate: list.resultSizeEstimate ?? 0,
  };
}

export interface FullMessage {
  id: string;
  threadId: string;
  from: Address[];
  to: Address[];
  cc: Address[];
  replyTo: Address[];
  subject: string;
  date: string;
  messageIdHeader: string;
  references: string;
  unread: boolean;
  sent: boolean;
  html: string;
  text: string;
  attachments: AttachmentInfo[];
  snippet: string;
}

const MAX_INLINE_BYTES = 1_500_000;

/** Reemplaza las imágenes incrustadas (cid:) por data: URIs para mostrarlas sin cookies. */
async function inlineCidImages(msg: GMessage, html: string, attachments: AttachmentInfo[]): Promise<string> {
  const cids = attachments.filter((a) => a.contentId && html.includes(`cid:${a.contentId}`) && a.size <= MAX_INLINE_BYTES);
  if (!cids.length) return html;
  let total = 0;
  for (const a of cids) {
    if (total + a.size > MAX_INLINE_BYTES * 3) break;
    total += a.size;
    try {
      const data = await getAttachment(msg.id, a.attachmentId);
      const uri = `data:${a.mimeType};base64,${data.toString("base64")}`;
      html = html.split(`cid:${a.contentId}`).join(uri);
    } catch { /* se deja la imagen rota antes que fallar todo el correo */ }
  }
  return html;
}

export async function getThread(id: string): Promise<{ id: string; subject: string; messages: FullMessage[]; labels: string[] }> {
  const t = await gmail<GThread>(`/threads/${encodeURIComponent(id)}?format=full`);
  const messages: FullMessage[] = [];
  for (const m of t.messages ?? []) {
    const { html, text, attachments } = extractBodies(m);
    const finalHtml = html ? await inlineCidImages(m, html, attachments) : "";
    const inlinedCids = new Set(attachments.filter((a) => a.contentId && html.includes(`cid:${a.contentId}`)).map((a) => a.attachmentId));
    messages.push({
      id: m.id,
      threadId: m.threadId,
      from: parseAddressList(header(m.payload, "From")),
      to: parseAddressList(header(m.payload, "To")),
      cc: parseAddressList(header(m.payload, "Cc")),
      replyTo: parseAddressList(header(m.payload, "Reply-To")),
      subject: header(m.payload, "Subject"),
      date: new Date(Number(m.internalDate ?? Date.now())).toISOString(),
      messageIdHeader: header(m.payload, "Message-ID") || header(m.payload, "Message-Id"),
      references: header(m.payload, "References"),
      unread: (m.labelIds ?? []).includes("UNREAD"),
      sent: (m.labelIds ?? []).includes("SENT"),
      html: finalHtml,
      text,
      attachments: attachments.filter((a) => !inlinedCids.has(a.attachmentId)),
      snippet: decodeHtmlEntities(m.snippet ?? ""),
    });
  }
  const labels = Array.from(new Set((t.messages ?? []).flatMap((m) => m.labelIds ?? [])));
  return { id: t.id, subject: messages[0]?.subject || "(sin asunto)", messages, labels };
}

export async function getAttachment(messageId: string, attachmentId: string): Promise<Buffer> {
  const r = await gmail<{ data?: string }>(`/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`);
  return b64urlToBuffer(r.data ?? "");
}

export async function getMessageMeta(messageId: string) {
  const m = await gmail<GMessage>(`/messages/${encodeURIComponent(messageId)}?format=full`);
  return { message: m, ...extractBodies(m) };
}

export type ThreadAction = "read" | "unread" | "star" | "unstar" | "archive" | "inbox" | "trash" | "untrash";

export async function modifyThread(id: string, action: ThreadAction) {
  const path = `/threads/${encodeURIComponent(id)}`;
  switch (action) {
    case "trash":
      return gmail(`${path}/trash`, { method: "POST" });
    case "untrash":
      return gmail(`${path}/untrash`, { method: "POST" });
  }
  const body: Record<ThreadAction, { addLabelIds?: string[]; removeLabelIds?: string[] }> = {
    read: { removeLabelIds: ["UNREAD"] },
    unread: { addLabelIds: ["UNREAD"] },
    star: { addLabelIds: ["STARRED"] },
    unstar: { removeLabelIds: ["STARRED"] },
    archive: { removeLabelIds: ["INBOX"] },
    inbox: { addLabelIds: ["INBOX"] },
    trash: {},
    untrash: {},
  };
  return gmail(`${path}/modify`, { method: "POST", body: JSON.stringify(body[action]) });
}

// ─── Resumen para la notificación de la barra superior ──────────────────────

export interface MailSummary {
  unread: number;
  latest: Array<{ id: string; threadId: string; from: Address; subject: string; snippet: string; date: string }>;
}

let summaryCache: { at: number; value: MailSummary } | null = null;

export function invalidateSummary() {
  summaryCache = null;
}

export async function getSummary(): Promise<MailSummary> {
  if (summaryCache && Date.now() - summaryCache.at < 25_000) return summaryCache.value;
  const label = await gmail<{ threadsUnread?: number }>(`/labels/INBOX`);
  const list = await gmail<{ messages?: { id: string }[] }>(`/messages?labelIds=INBOX&labelIds=UNREAD&maxResults=6`);
  const metas = await pool((list.messages ?? []).map((m) => m.id), 6, (id) =>
    gmail<GMessage>(`/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`),
  );
  const value: MailSummary = {
    unread: label.threadsUnread ?? 0,
    latest: metas.map((m) => ({
      id: m.id,
      threadId: m.threadId,
      from: parseAddressList(header(m.payload, "From"))[0] ?? { name: "", email: "" },
      subject: header(m.payload, "Subject") || "(sin asunto)",
      snippet: decodeHtmlEntities(m.snippet ?? ""),
      date: new Date(Number(m.internalDate ?? Date.now())).toISOString(),
    })),
  };
  summaryCache = { at: Date.now(), value };
  return value;
}

// ─── Envío (nuevo, respuesta o reenvío) ─────────────────────────────────────

export interface OutgoingMail {
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  html: string;
  text: string;
  threadId?: string;
  inReplyTo?: string;
  references?: string;
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
}

export async function sendMail(mail: OutgoingMail): Promise<{ id: string; threadId: string }> {
  const composer = new MailComposer({
    from: MAILBOX_FROM,
    to: mail.to,
    cc: mail.cc || undefined,
    bcc: mail.bcc || undefined,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    inReplyTo: mail.inReplyTo || undefined,
    references: mail.references || undefined,
    attachments: mail.attachments,
  });
  const raw: Buffer = await new Promise((resolve, reject) =>
    composer.compile().build((err: Error | null, msg: Buffer) => (err ? reject(err) : resolve(msg))),
  );
  const body: Record<string, string> = {
    raw: raw.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  };
  if (mail.threadId) body.threadId = mail.threadId;
  const r = await gmail<{ id: string; threadId: string }>(`/messages/send`, { method: "POST", body: JSON.stringify(body) });
  invalidateSummary();
  return r;
}

// ─── Utilidades de texto para respuestas ────────────────────────────────────

export function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Cuerpo de texto escrito en RPMS → HTML simple (respeta saltos de línea y enlaces). */
export function plainToHtml(text: string) {
  const esc = escapeHtml(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  return `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.55;color:#10232b">${esc.replace(/\n/g, "<br>")}</div>`;
}

export const SIGNATURE_TEXT = [
  "--",
  "Diego Solís Catalán · Tecnólogo Médico",
  "Oficial de Protección Radiológica",
  "Departamento de Prevención de Riesgos · Hospital Dr. Hernán Henríquez Aravena, Temuco",
  MAILBOX_ADDRESS,
].join("\n");

export function signatureHtml() {
  return `<div style="font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#4a5d66;margin-top:18px;border-top:1px solid #d5dde2;padding-top:10px">
<strong style="color:#007481">Diego Solís Catalán</strong> · Tecnólogo Médico<br>
Oficial de Protección Radiológica<br>
Departamento de Prevención de Riesgos · Hospital Dr. Hernán Henríquez Aravena, Temuco<br>
<a href="mailto:${MAILBOX_ADDRESS}" style="color:#007481">${MAILBOX_ADDRESS}</a></div>`;
}

export function formatAddress(a: Address) {
  return a.name ? `"${a.name.replace(/"/g, "")}" <${a.email}>` : a.email;
}
