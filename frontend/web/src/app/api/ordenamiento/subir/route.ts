import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";

export const dynamic = "force-dynamic";

/**
 * POST /api/ordenamiento/subir — entrega al navegador un permiso temporal para
 * subir un PDF directo a Vercel Blob (permite archivos de más de 4,5 MB).
 * El registro del documento se hace después con POST /api/ordenamiento/documentos.
 */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith("ordenamiento/")) throw new Error("Ruta no permitida");
        return {
          allowedContentTypes: ["application/pdf"],
          maximumSizeInBytes: 100 * 1024 * 1024,
          addRandomSuffix: true,
        };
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
