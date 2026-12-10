import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { b64urlToBuffer, getThread, listThreads, parseAddressList, sendMail, GmailError } from "@/lib/gmail";

const b64url = (s: string) => Buffer.from(s).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

const thread = {
  id: "t1",
  messages: [
    {
      id: "m1",
      threadId: "t1",
      labelIds: ["INBOX", "UNREAD"],
      snippet: "Hola Diego &amp; equipo",
      internalDate: "1765300000000",
      payload: {
        mimeType: "multipart/mixed",
        headers: [
          { name: "From", value: '"Pérez, Ana" <Ana.Perez@hospital.cl>' },
          { name: "To", value: "proteccionradiologica.hhha@gmail.com, otro@x.cl" },
          { name: "Subject", value: "Informe dosimetría" },
          { name: "Message-ID", value: "<abc@mail.hospital.cl>" },
        ],
        parts: [
          {
            mimeType: "multipart/related",
            parts: [
              { mimeType: "text/plain", body: { data: b64url("Hola Diego") } },
              { mimeType: "text/html", body: { data: b64url('<p>Hola <img src="cid:logo1"></p>') } },
              { mimeType: "image/png", filename: "logo.png", headers: [{ name: "Content-ID", value: "<logo1>" }], body: { attachmentId: "a-logo", size: 10 } },
            ],
          },
          { mimeType: "application/pdf", filename: "informe.pdf", headers: [{ name: "Content-Disposition", value: "attachment" }], body: { attachmentId: "a-pdf", size: 2048 } },
        ],
      },
    },
  ],
};

describe("gmail", () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  beforeEach(() => {
    process.env.GMAIL_CLIENT_ID = "id";
    process.env.GMAIL_CLIENT_SECRET = "secret";
    process.env.GMAIL_REFRESH_TOKEN = "refresh";
    calls.length = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.includes("oauth2.googleapis.com")) return json({ access_token: "tok", expires_in: 3600 });
      if (url.includes("/attachments/a-logo")) return json({ data: b64url("PNGDATA") });
      if (url.includes("/threads/t1")) return json(thread);
      if (url.includes("/threads?")) return json({ threads: [{ id: "t1" }], nextPageToken: "p2" });
      if (url.endsWith("/messages/send")) return json({ id: "sent1", threadId: "t1" });
      return json({ error: { message: "no" } }, 404);
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("separa direcciones con comas entre comillas", () => {
    expect(parseAddressList('"Pérez, Ana" <Ana@X.cl>, b@y.cl')).toEqual([
      { name: "Pérez, Ana", email: "ana@x.cl" },
      { name: "", email: "b@y.cl" },
    ]);
  });

  it("lista conversaciones con remitente, no leído y adjuntos", async () => {
    const r = await listThreads({ folder: "inbox" });
    expect(r.nextPageToken).toBe("p2");
    expect(r.threads[0]).toMatchObject({ id: "t1", subject: "Informe dosimetría", unread: true, hasAttachments: true, snippet: "Hola Diego & equipo" });
    expect(r.threads[0]?.from[0]?.email).toBe("ana.perez@hospital.cl");
  });

  it("abre la conversación, incrusta imágenes cid y deja solo los adjuntos reales", async () => {
    const t = await getThread("t1");
    const m = t.messages[0]!;
    expect(m.html).toContain("data:image/png;base64,");
    expect(m.text).toBe("Hola Diego");
    expect(m.attachments.map((a) => a.filename)).toEqual(["informe.pdf"]);
    expect(m.messageIdHeader).toBe("<abc@mail.hospital.cl>");
  });

  it("envía la respuesta en el mismo hilo con In-Reply-To", async () => {
    const r = await sendMail({ to: "ana@x.cl", subject: "RE: Informe", html: "<p>ok</p>", text: "ok", threadId: "t1", inReplyTo: "<abc@mail.hospital.cl>", references: "<abc@mail.hospital.cl>" });
    expect(r.threadId).toBe("t1");
    const sent = calls.find((c) => c.url.endsWith("/messages/send"))!;
    const body = JSON.parse(String(sent.init?.body));
    expect(body.threadId).toBe("t1");
    const raw = b64urlToBuffer(body.raw).toString("utf8");
    expect(raw).toMatch(/In-Reply-To: <abc@mail\.hospital\.cl>/);
    expect(raw.replace(/\r?\n\s+/g, " ")).toMatch(/From: [^\n]*<proteccionradiologica\.hhha@gmail\.com>/);
  });

  it("explica cuando el token no tiene permiso de lectura", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      url.includes("oauth2") ? json({ access_token: "tok2", expires_in: 3600 }) : json({ error: { message: "Request had insufficient authentication scopes.", status: "PERMISSION_DENIED" } }, 403),
    ));
    await expect(listThreads({ folder: "inbox" })).rejects.toBeInstanceOf(GmailError);
    await expect(listThreads({ folder: "inbox" })).rejects.toMatchObject({ code: "scope" });
  });
});
