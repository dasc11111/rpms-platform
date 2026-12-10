import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";

export const dynamic = "force-dynamic";

/**
 * POST /api/transport/dispatch-documents/subir — permiso temporal para que el navegador
 * suba la guía de despacho o la autorización de transporte directo a Vercel Blob (permite archivos de más de 4,5 MB).
 * El registro se hace después con POST /api/transport/dispatch-documents (JSON).
 */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith("transport/dispatch/") && !pathname.startsWith("transport/authorization/")) {
          throw new Error("Ruta no permitida");
        }
        return { maximumSizeInBytes: 50 * 1024 * 1024, addRandomSuffix: true };
      },
      onUploadCompleted: async () => {
        /* El registro lo hace el navegador al terminar la subida. */
      },
    });
    return NextResponse.json(json);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
