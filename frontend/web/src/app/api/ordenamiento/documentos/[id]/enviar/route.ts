import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { asegurarEsquema, obtenerDocumento } from "@/lib/ordenamiento";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LIMITE_ADJUNTO = 20 * 1024 * 1024; // Gmail acepta hasta 25 MB codificados

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * POST /api/ordenamiento/documentos/:id/enviar
 * { destinatarios: [{ email, nombre? }], mensaje?, enviado_por? } — envía el PDF adjunto.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await asegurarEsquema();
  const id = Number((await params).id);
  const b = await req.json().catch(() => ({}));
  const doc = await obtenerDocumento(id);
  if (!doc || !doc.blob_url) return NextResponse.json({ error: "Documento sin archivo." }, { status: 404 });

  const destinatarios: { email: string; nombre?: string }[] = (Array.isArray(b.destinatarios) ? b.destinatarios : [])
    .map((d: { email?: unknown; nombre?: unknown }) => ({ email: String(d.email ?? "").trim(), nombre: String(d.nombre ?? "").trim() }))
    .filter((d: { email: string }) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))
    .slice(0, 20);
  if (!destinatarios.length) return NextResponse.json({ error: "Indique al menos un correo válido." }, { status: 400 });
  const mensaje = String(b.mensaje ?? "").trim().slice(0, 4000);
  const por = String(b.enviado_por ?? "").trim() || "Usuario RPMS";

  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const res = await fetch(doc.blob_url, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
  if (!res.ok) return NextResponse.json({ error: "No se pudo leer el archivo." }, { status: 502 });
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > LIMITE_ADJUNTO) {
    return NextResponse.json({ error: `El PDF pesa ${(buf.length / 1048576).toFixed(1)} MB y supera el máximo de 20 MB que admite el correo.` }, { status: 413 });
  }
  let nombreArchivo = doc.archivo_nombre || `${doc.titulo}.pdf`;
  if (!/\.pdf$/i.test(nombreArchivo)) nombreArchivo += ".pdf";

  const resultados: { email: string; ok: boolean; error?: string }[] = [];
  for (const d of destinatarios) {
    const saludo = d.nombre ? `Estimado/a <strong>${esc(d.nombre)}</strong>:` : "Estimado/a:";
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#10282e;">
        <div style="background:#0b2b33;padding:20px 28px;">
          <div style="color:#fff;font-weight:700;font-size:17px;">RPMS · Protección Radiológica</div>
          <div style="color:#9fc3c9;font-size:12px;">Hospital Dr. Hernán Henríquez Aravena — Temuco</div>
        </div>
        <div style="padding:24px 28px;background:#fff;border:1px solid #d8e2e5;">
          <p>${saludo}</p>
          <p>Le hacemos llegar adjunto el siguiente documento del Ordenamiento Nuclear y Radiológico:</p>
          <p style="background:#e6f3f4;border-left:4px solid #007481;padding:10px 14px;"><strong>${esc(doc.titulo)}</strong></p>
          ${mensaje ? `<p style="white-space:pre-wrap;">${esc(mensaje)}</p>` : ""}
          <p style="color:#5b6f74;font-size:12px;">Enviado por ${esc(por)} desde el sistema RPMS.</p>
        </div>
      </div>`;
    const r = await sendEmail({
      to: d.email,
      subject: `[RPMS] Documento: ${doc.titulo}`,
      html,
      text: `${d.nombre ? `Estimado/a ${d.nombre}:` : "Estimado/a:"}\n\nAdjunto: ${doc.titulo}\n\n${mensaje}`,
      attachments: [{ filename: nombreArchivo, content: buf, contentType: "application/pdf" }],
    });
    resultados.push({ email: d.email, ok: r.ok, error: r.ok ? undefined : r.error });
    await sql.query(
      `INSERT INTO ord_envios (doc_id, titulo, destinatario, nombre, mensaje, enviado_por, ok, error) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, doc.titulo, d.email, d.nombre || null, mensaje || null, por, r.ok, r.ok ? null : String(r.error ?? "").slice(0, 500)],
    );
  }
  const fallidos = resultados.filter((r) => !r.ok);
  if (fallidos.length === resultados.length) {
    return NextResponse.json({ error: "No se pudo enviar el correo: " + (fallidos[0]?.error ?? ""), resultados }, { status: 502 });
  }
  return NextResponse.json({ ok: true, resultados });
}
