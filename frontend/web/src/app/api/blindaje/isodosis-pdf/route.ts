import { NextRequest, NextResponse } from "next/server";
import { normalizarMapaExtraido, PROMPT_EXTRACCION_ISODOSIS } from "@/lib/blindaje-isodosis-extraccion";

// Lectura OPCIONAL con IA del mapa de isodosis del PDF de un tomografo. La
// lectura gratuita (texto del PDF y digitalizador) ocurre en el navegador; esta
// ruta solo se usa si hay una IA configurada: Google Gemini con clave propia
// (GEMINI_API_KEY, nivel gratuito de Google AI Studio) o Vercel AI Gateway. El navegador envia el texto del PDF y la imagen
// de las paginas del mapa; la respuesta se valida y el usuario la revisa antes
// de usarla en el calculo.

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MODELO = process.env.AI_GATEWAY_MODEL_ISODOSIS || "anthropic/claude-sonnet-5.5";
const MODELO_GEMINI = process.env.GEMINI_MODEL_ISODOSIS || "gemini-flash-latest";

function proveedor(request: NextRequest): { tipo: "gemini"; clave: string } | { tipo: "gateway"; clave: string } | null {
  const gemini = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (gemini) return { tipo: "gemini", clave: gemini };
  // El gateway solo se ofrece si se configuro explicitamente (clave o RPMS_AI_GATEWAY=1): sin tarjeta registrada en Vercel responde 403.
  const gw = process.env.AI_GATEWAY_API_KEY || (process.env.RPMS_AI_GATEWAY === "1" ? request.headers.get("x-vercel-oidc-token") || process.env.VERCEL_OIDC_TOKEN : null);
  return gw ? { tipo: "gateway", clave: gw } : null;
}

/** Indica al navegador si hay una IA configurada (sin revelar claves). */
export async function GET(request: NextRequest) {
  const p = proveedor(request);
  return NextResponse.json({ ok: true, ia: p ? p.tipo : null });
}

async function leerConGemini(clave: string, prompt: string, imagenes: string[]): Promise<{ salida: string; modelo: string }> {
  const parts = [
    { text: prompt },
    ...imagenes.map((url) => {
      const [cab, datos] = url.split(",", 2);
      return { inline_data: { mime_type: cab!.slice(5, cab!.indexOf(";")), data: datos } };
    }),
  ];
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODELO_GEMINI)}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": clave, "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { temperature: 0, maxOutputTokens: 4000, responseMimeType: "application/json" } }),
  });
  if (!res.ok) {
    const detalle = await res.text().catch(() => "");
    console.error("[blindaje/isodosis-pdf] gemini", res.status, detalle.slice(0, 500));
    throw new Error(
      res.status === 429
        ? "Se alcanzó el límite gratuito de Gemini por ahora; intente en un minuto o mañana."
        : res.status === 400 || res.status === 401 || res.status === 403
          ? "Google Gemini rechazó la clave (GEMINI_API_KEY). Revise que la clave de Google AI Studio sea correcta."
          : res.status === 404
            ? `El modelo ${MODELO_GEMINI} no está disponible para esta clave; configure GEMINI_MODEL_ISODOSIS.`
            : "Google Gemini no respondió correctamente.",
    );
  }
  const j = await res.json();
  const salida = (j?.candidates?.[0]?.content?.parts || []).map((x: { text?: string }) => x.text || "").join("");
  return { salida, modelo: j?.modelVersion || MODELO_GEMINI };
}
const MAX_IMAGENES = 5;
const MAX_TEXTO = 30_000;

export async function POST(request: NextRequest) {
  const prov = proveedor(request);
  if (!prov) {
    return NextResponse.json(
      { ok: false, error: "No hay una IA configurada en este servidor. Use la lectura del texto del PDF o el digitalizador, que son gratuitos." },
      { status: 503 },
    );
  }
  const token = prov.clave;
  const body = await request.json().catch(() => null);
  const imagenes: string[] = Array.isArray(body?.imagenes)
    ? body.imagenes.filter((x: unknown) => typeof x === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(x)).slice(0, MAX_IMAGENES)
    : [];
  const texto = typeof body?.texto === "string" ? body.texto.slice(0, MAX_TEXTO) : "";
  const nombre = typeof body?.nombre === "string" ? body.nombre.slice(0, 120) : "documento.pdf";
  if (imagenes.length === 0 && !texto.trim()) {
    return NextResponse.json({ ok: false, error: "El PDF no tiene páginas legibles." }, { status: 400 });
  }

  const prompt = `${PROMPT_EXTRACCION_ISODOSIS}\n\nArchivo: ${nombre}\n\nTexto extraído de las páginas enviadas:\n${texto || "(sin texto: PDF escaneado)"}`;
  const contenido = [
    { type: "text", text: prompt },
    ...imagenes.map((url) => ({ type: "image_url", image_url: { url } })),
  ];

  if (prov.tipo === "gemini") {
    try {
      const { salida, modelo } = await leerConGemini(prov.clave, prompt, imagenes);
      return NextResponse.json({ ok: true, mapa: normalizarMapaExtraido(salida), modelo });
    } catch (e) {
      return NextResponse.json({ ok: false, error: (e as Error)?.message || "No se pudo leer el PDF." }, { status: 502 });
    }
  }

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
