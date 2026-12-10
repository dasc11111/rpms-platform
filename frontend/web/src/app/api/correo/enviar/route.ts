/**
 * POST /api/correo/enviar (multipart/form-data)
 *
 * Campos:
 *   mode        "new" | "reply" | "replyAll" | "forward"
 *   to, cc, bcc direcciones separadas por coma
 *   subject     asunto
 *   body        texto escrito en RPMS
 *   sourceId    id del correo de Gmail que se responde o reenvía
 *   files       adjuntos (máx. ~4 MB en total por el límite de Vercel)
 *
 * La respuesta queda en el mismo hilo de Gmail (threadId + In-Reply-To +
 * References), así el remitente la ve como respuesta normal.
 */
import { NextRequest, NextResponse } from "next/server";
import {
  escapeHtml, formatAddress, getAttachment, getMessageMeta, parseAddressList, plainToHtml,
  sendMail, signatureHtml, SIGNATURE_TEXT,
} from "@/lib/gmail";
import { mailError, requireMailAccess } from "@/lib/correo-auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

function cleanList(raw: string | null): string {
  if (!raw) return "";
  const list = parseAddressList(raw.replace(/;/g, ","));
  const bad = list.filter((a) => !EMAIL_RE.test(a.email));
  if (bad.length) throw new Error(`Dirección no válida: ${bad.map((b) => b.email).join(", ")}`);
  return list.map(formatAddress).join(", ");
}

function fechaLarga(iso: string) {
  return new Date(iso).toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "long", timeStyle: "short" });
}

export async function POST(req: NextRequest) {
  const auth = await requireMailAccess(req);
  if (auth instanceof NextResponse) return auth;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "El envío es demasiado grande (máximo ~4 MB con adjuntos)." }, { status: 413 });
  }

  const mode = String(form.get("mode") || "new");
  const body = String(form.get("body") || "").trim();
  let subject = String(form.get("subject") || "").trim();
  const sourceId = String(form.get("sourceId") || "");

  let to: string, cc: string, bcc: string;
  try {
    to = cleanList(form.get("to") as string | null);
    cc = cleanList(form.get("cc") as string | null);
    bcc = cleanList(form.get("bcc") as string | null);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  if (!to) return NextResponse.json({ error: "Indica al menos un destinatario." }, { status: 400 });
  if (!body && mode !== "forward") return NextResponse.json({ error: "Escribe el mensaje antes de enviar." }, { status: 400 });

  const attachments: Array<{ filename: string; content: Buffer; contentType?: string }> = [];
  for (const f of form.getAll("files")) {
    if (typeof f === "object" && "arrayBuffer" in f && f.size > 0) {
      attachments.push({ filename: f.name, content: Buffer.from(await f.arrayBuffer()), contentType: f.type || undefined });
    }
  }

  try {
    let threadId: string | undefined;
    let inReplyTo: string | undefined;
    let references: string | undefined;
    let quotedHtml = "";
    let quotedText = "";

    if (sourceId && mode !== "new") {
      const src = await getMessageMeta(sourceId);
      const h = (n: string) => src.message.payload?.headers?.find((x) => x.name.toLowerCase() === n.toLowerCase())?.value ?? "";
      const srcSubject = h("Subject");
      const srcFrom = h("From");
      const srcDate = new Date(Number(src.message.internalDate ?? Date.now())).toISOString();
      const srcMsgId = h("Message-ID") || h("Message-Id");
      const originalHtml = src.html || `<pre style="white-space:pre-wrap;font-family:inherit">${escapeHtml(src.text)}</pre>`;

      if (mode === "forward") {
        if (!subject) subject = /^(rv|fwd?):/i.test(srcSubject) ? srcSubject : `RV: ${srcSubject}`;
        quotedHtml = `<div style="margin-top:16px;font-family:Arial,sans-serif;font-size:13px;color:#4a5d66">---------- Mensaje reenviado ----------<br>
De: ${escapeHtml(srcFrom)}<br>Fecha: ${escapeHtml(fechaLarga(srcDate))}<br>Asunto: ${escapeHtml(srcSubject)}<br>Para: ${escapeHtml(h("To"))}</div><br>${originalHtml}`;
        quotedText = `\n\n---------- Mensaje reenviado ----------\nDe: ${srcFrom}\nFecha: ${fechaLarga(srcDate)}\nAsunto: ${srcSubject}\n\n${src.text}`;
        // Los adjuntos del correo original viajan con el reenvío.
        let total = attachments.reduce((s, a) => s + a.content.length, 0);
        for (const a of src.attachments.filter((x) => !x.inline)) {
          if (total + a.size > 20_000_000) break;
          total += a.size;
          attachments.push({ filename: a.filename, content: await getAttachment(src.message.id, a.attachmentId), contentType: a.mimeType });
        }
      } else {
        threadId = src.message.threadId;
        inReplyTo = srcMsgId || undefined;
        references = [h("References"), srcMsgId].filter(Boolean).join(" ") || undefined;
        if (!subject) subject = /^re:/i.test(srcSubject) ? srcSubject : `RE: ${srcSubject}`;
        quotedHtml = `<div style="margin-top:16px;font-family:Arial,sans-serif;font-size:13px;color:#4a5d66">El ${escapeHtml(fechaLarga(srcDate))}, ${escapeHtml(srcFrom)} escribió:</div>
<blockquote style="margin:6px 0 0 0;padding-left:12px;border-left:3px solid #c9d6dc">${originalHtml}</blockquote>`;
        quotedText = `\n\nEl ${fechaLarga(srcDate)}, ${srcFrom} escribió:\n${src.text.split("\n").map((l) => `> ${l}`).join("\n")}`;
      }
    }

    if (!subject) return NextResponse.json({ error: "Escribe un asunto." }, { status: 400 });

    const html = `${plainToHtml(body)}${signatureHtml()}${quotedHtml}`;
    const text = `${body}\n\n${SIGNATURE_TEXT}${quotedText}`;
    const sent = await sendMail({ to, cc, bcc, subject, html, text, threadId, inReplyTo, references, attachments });

    try {
      await sql`
        INSERT INTO email_log (recipient, subject, template, status, message_id)
        VALUES (${[to, cc].filter(Boolean).join(", ")}, ${subject}, ${`bandeja:${mode}`}, 'sent', ${sent.id})
      `;
    } catch { /* el registro es secundario */ }

    return NextResponse.json({ ok: true, id: sent.id, threadId: sent.threadId });
  } catch (err) {
    return mailError(err);
  }
}
