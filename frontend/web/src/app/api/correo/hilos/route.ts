/** GET /api/correo/hilos?folder=inbox&q=&page= — lista de conversaciones. */
import { NextRequest, NextResponse } from "next/server";
import { listThreads, type Folder } from "@/lib/gmail";
import { mailError, requireMailAccess } from "@/lib/correo-auth";

export const dynamic = "force-dynamic";

const FOLDERS: Folder[] = ["inbox", "unread", "starred", "sent", "all", "trash"];

export async function GET(req: NextRequest) {
  const auth = await requireMailAccess(req);
  if (auth instanceof NextResponse) return auth;
  const sp = req.nextUrl.searchParams;
  const folder = (FOLDERS.includes(sp.get("folder") as Folder) ? sp.get("folder") : "inbox") as Folder;
  try {
    const data = await listThreads({
      folder,
      q: (sp.get("q") ?? "").slice(0, 200),
      pageToken: sp.get("page") ?? undefined,
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return mailError(err);
  }
}
