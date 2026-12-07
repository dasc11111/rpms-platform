import { NextRequest, NextResponse } from "next/server";
import { normalizarMapaExtraido, PROMPT_EXTRACCION_ISODOSIS } from "@/lib/blindaje-isodosis-extraccion";

// Lee el mapa de isodosis del PDF de un tomografo con un modelo de vision a
// traves de Vercel AI Gateway. El navegador envia el texto del PDF y la imagen
// de las paginas del mapa; la respuesta se valida y el usuario la revisa antes
// de usarla en el calculo.

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MODELO = process.env.AI_GATEWAY_MODEL_ISODOSIS || "anthropic/claude-sonnet-5.5";
const MAX_IMAGENES = 5;
const MAX_TEXTO = 30_000;

export async function POST(request: NextRequest) {
  const token = process.env.AI_GATEWAY_API_KEY || request.headers.get("x-vercel-oidc-token") || process.env.VERCEL_OIDC_TOKEN;
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "La lectura automática no está disponible en este servidor (falta la conexión con Vercel AI Gateway). Ingrese los puntos a mano." },
      { status: 503 },
    );
  }
  const body = await request.json().catch(() => null);
  const imagenes: string[] = Array.isArray(body?.imagenes)
    ? body.imagenes.filter((x: unknown) => typeof x === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(x)).slice(0, MAX_IMAGENES)
    : [];
  const texto = typeof body?.texto === "string" ? body.texto.slice(0, MAX_TEXTO) : "";
  const nombre = typeof body?.nombre === "string" ? body.nombre.slice(0, 120) : "documento.pdf";
  if (imagenes.length === 0 && !texto.trim()) {
    return NextResponse.json({ ok: false, error: "El PDF no tiene páginas legibles." }, { status: 400 });
  }

  const contenido = [
    { type: "text", text: `${PROMPT_EXTRACCION_ISODOSIS}\n\nArchivo: ${nombre}\n\nTexto extraído de las páginas enviadas:\n${texto || "(sin texto: PDF escaneado)"}` },
    ...imagenes.map((url) => ({ type: "image_url", image_url: { url } })),
  ];

  try {
    const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODELO, max_tokens: 4000, temperature: 0, messages: [{ role: "user", content: contenido }] }),
    });
    if (!res.ok) {
      const detalle = await res.text().catch(() => "");
      console.error("[blindaje/isodosis-pdf] gateway", res.status, detalle.slice(0, 500));
      let tipo = "";
      try {
        tipo = String(JSON.parse(detalle)?.error?.type || "");
      } catch {}
      const msg =
        tipo === "customer_verification_required"
          ? "Vercel AI Gateway pide registrar una tarjeta de crédito en la cuenta de Vercel para usar el crédito gratuito (Vercel → AI Gateway → Add credit card). Mientras tanto, ingrese los puntos a mano."
          : res.status === 401 || res.status === 403
          ? "Vercel AI Gateway rechazó la autenticación. Revise que AI Gateway esté habilitado para el proyecto."
          : res.status === 402
            ? "Vercel AI Gateway no tiene créditos disponibles."
            : res.status === 429
              ? "Demasiadas solicitudes al lector; intente en un minuto."
              : "El lector automático no respondió correctamente.";
      return NextResponse.json({ ok: false, error: msg }, { status: 502 });
    }
    const j = await res.json();
    const salida: string = j?.choices?.[0]?.message?.content ?? "";
    const mapa = normalizarMapaExtraido(typeof salida === "string" ? salida : JSON.stringify(salida));
    return NextResponse.json({ ok: true, mapa, modelo: j?.model || MODELO });
  } catch (e) {
    console.error("[blindaje/isodosis-pdf]", e);
    return NextResponse.json({ ok: false, error: (e as Error)?.message || "No se pudo leer el PDF." }, { status: 500 });
  }
}
