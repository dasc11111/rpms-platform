"use client";

/**
 * Bandeja de correo de Protección Radiológica (proteccionradiologica.hhha@gmail.com).
 * Carpetas · lista de conversaciones · lectura con respuesta en línea.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle, Archive, ArrowLeft, Download, Eye, FileText, Forward, Inbox, Loader2, Mail, MailOpen,
  Paperclip, PenSquare, RefreshCw, Reply, ReplyAll, Search, Send, Star, Trash2, Undo2, X,
} from "lucide-react";
import { useMail } from "./mail-notifier";
import { Composer, type ComposeDraft } from "./composer";
import { MailFrame } from "./mail-frame";
import {
  MAILBOX, addressLine, avatarTone, displayName, formatBytes, initials, longDate, shortDate, type Address,
} from "./mail-utils";

type Folder = "inbox" | "unread" | "starred" | "sent" | "all" | "trash";

interface ThreadSummary {
  id: string;
  subject: string;
  snippet: string;
  from: Address[];
  to: Address[];
  date: string;
  unread: boolean;
  starred: boolean;
  count: number;
  hasAttachments: boolean;
  labels: string[];
}

interface Attachment {
  attachmentId: string;
  messageId: string;
  filename: string;
  mimeType: string;
  size: number;
}

interface FullMessage {
  id: string;
  threadId: string;
  from: Address[];
  to: Address[];
  cc: Address[];
  replyTo: Address[];
  subject: string;
  date: string;
  unread: boolean;
  sent: boolean;
  html: string;
  text: string;
  attachments: Attachment[];
  snippet: string;
}

interface Thread {
  id: string;
  subject: string;
  messages: FullMessage[];
  labels: string[];
}

const FOLDERS: { id: Folder; label: string; icon: typeof Inbox }[] = [
  { id: "inbox", label: "Recibidos", icon: Inbox },
  { id: "unread", label: "No leídos", icon: Mail },
  { id: "starred", label: "Destacados", icon: Star },
  { id: "sent", label: "Enviados", icon: Send },
  { id: "all", label: "Todos", icon: MailOpen },
  { id: "trash", label: "Papelera", icon: Trash2 },
];

const EMPTY_TEXT: Record<Folder, string> = {
  inbox: "No hay correos en la bandeja de entrada.",
  unread: "Leíste todo. Los correos nuevos aparecerán aquí y en la barra superior.",
  starred: "Destaca un correo con la estrella para encontrarlo rápido aquí.",
  sent: "Aún no hay correos enviados.",
  all: "No hay correos.",
  trash: "La papelera está vacía.",
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Error ${res.status}`) as Error & { code?: string };
    err.code = data?.code;
    throw err;
  }
  return data as T;
}

function Avatar({ a, size = "md" }: { a?: Address; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "h-8 w-8 text-[11px]" : "h-10 w-10 text-xs";
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${dim} ${avatarTone(a?.email ?? "?")}`}>
      {initials(a)}
    </span>
  );
}

// ─── Pantalla de configuración (cuando Gmail no permite leer) ───────────────

const CONNECTION_TEXT: Record<string, string> = {
  ok: "Gmail quedó conectado. Ya puedes leer y responder desde aquí.",
  cancelada: "Cancelaste la autorización en Google. No se cambió nada.",
  otra_cuenta: `Autorizaste otra cuenta de Google. Vuelve a intentarlo eligiendo ${MAILBOX}.`,
  sin_permiso: "Google no entregó el permiso de lectura. Vuelve a intentarlo y deja marcada la casilla de Gmail.",
  sin_refresh: "Google no entregó un permiso permanente. Vuelve a intentarlo.",
  vencida: "La autorización tardó demasiado. Vuelve a intentarlo.",
  error: "Google rechazó la autorización. Vuelve a intentarlo en unos minutos.",
  sin_config: "Faltan las credenciales de Gmail en Vercel.",
};

function SetupNotice({ code, message, onRetry }: { code?: string; message: string; onRetry: () => void }) {
  const [manual, setManual] = useState(false);
  const expired = code === "invalid_grant";
  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <div className="rounded-lg border border-warning/40 bg-warning-subtle/60 p-5">
        <div className="flex gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {code === "forbidden" ? "Sin acceso a esta bandeja" : expired ? "Hay que renovar la conexión con Gmail" : "Falta autorizar la lectura del correo"}
            </h2>
            <p className="mt-1 text-sm text-foreground">{message}</p>
          </div>
        </div>
      </div>
      {code !== "forbidden" && (
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-foreground">
          <p>
            El sistema ya envía correos desde <strong>{MAILBOX}</strong>. Para recibirlos y responderlos aquí, Google debe
            autorizar también la lectura. Pulsa el botón, entra con esa cuenta y acepta. Se hace una sola vez.
          </p>
          <a
            href="/api/correo/oauth/iniciar"
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground shadow-sm hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Mail className="h-4 w-4" /> Conectar Gmail
          </a>
          <p className="text-xs text-muted-foreground">
            Si Google muestra “Google no verificó esta app”, pulsa Configuración avanzada y luego Ir a la app: es la aplicación propia del hospital.
          </p>
          <button type="button" onClick={() => setManual((v) => !v)} className="text-xs font-medium text-accent hover:underline">
            {manual ? "Ocultar el método manual" : "Prefiero hacerlo a mano en Vercel"}
          </button>
          {manual && (
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              <li>
                Abre <a className="font-medium text-accent hover:underline" href="https://developers.google.com/oauthplayground" target="_blank" rel="noreferrer">OAuth 2.0 Playground</a>,
                pulsa el engranaje, marca <em>Use your own OAuth credentials</em> y pega el Client ID y Client Secret que están en Vercel.
              </li>
              <li>En el paso 1 escribe <code className="rounded bg-muted px-1">https://mail.google.com/</code>, pulsa <em>Authorize APIs</em> y entra con {MAILBOX}.</li>
              <li>En el paso 2 pulsa <em>Exchange authorization code for tokens</em> y copia el <em>Refresh token</em>.</li>
              <li>En Vercel reemplaza <code className="rounded bg-muted px-1">GMAIL_REFRESH_TOKEN</code> por el nuevo y vuelve a desplegar.</li>
            </ol>
          )}
        </div>
      )}
      <button type="button" onClick={onRetry} className="mt-6 flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium hover:border-accent">
        <RefreshCw className="h-4 w-4" /> Volver a comprobar
      </button>
    </div>
  );
}

// ─── Vista previa de adjuntos ────────────────────────────────────────────────

function attachmentUrl(a: Attachment, download = false) {
  const p = new URLSearchParams({ msg: a.messageId, att: a.attachmentId, name: a.filename, type: a.mimeType });
  if (download) p.set("dl", "1");
  return `/api/correo/adjunto?${p}`;
}

const PREVIEWABLE = /^(application\/pdf|image\/(png|jpe?g|gif|webp)|text\/plain)$/i;

function AttachmentList({ items, onPreview }: { items: Attachment[]; onPreview: (a: Attachment) => void }) {
  if (!items.length) return null;
  return (
    <div className="mt-4 border-t border-dashed border-border pt-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Paperclip className="h-3.5 w-3.5" /> {items.length === 1 ? "1 adjunto" : `${items.length} adjuntos`}
      </p>
      <ul className="flex flex-wrap gap-2">
        {items.map((a) => (
          <li key={a.attachmentId} className="flex items-center overflow-hidden rounded-md border border-border bg-surface-elevated text-xs">
            <span className="flex items-center gap-2 px-2.5 py-1.5">
              <FileText className="h-4 w-4 text-accent" />
              <span className="max-w-[200px] truncate font-medium text-foreground">{a.filename}</span>
              <span className="text-muted-foreground">{formatBytes(a.size)}</span>
            </span>
            {PREVIEWABLE.test(a.mimeType) && (
              <button type="button" onClick={() => onPreview(a)} className="border-l border-border px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Ver ${a.filename}`}>
                <Eye className="h-3.5 w-3.5" />
              </button>
            )}
            <a href={attachmentUrl(a, true)} className="border-l border-border px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Descargar ${a.filename}`}>
              <Download className="h-3.5 w-3.5" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PreviewModal({ a, onClose }: { a: Attachment; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  const isImage = a.mimeType.startsWith("image/");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4" onClick={onClose}>
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg bg-surface shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <p className="truncate text-sm font-semibold">{a.filename}</p>
          <div className="flex items-center gap-1">
            <a href={attachmentUrl(a, true)} className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
              <Download className="h-3.5 w-3.5" /> Descargar
            </a>
            <button type="button" onClick={onClose} className="rounded p-1.5 text-muted-foreground hover:bg-muted" aria-label="Cerrar vista previa">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto bg-muted/50">
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={attachmentUrl(a)} alt={a.filename} className="mx-auto max-h-full max-w-full object-contain p-4" />
          ) : (
            <iframe src={attachmentUrl(a)} title={a.filename} className="h-full w-full border-0 bg-white" />
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Un mensaje dentro de la conversación ───────────────────────────────────

function MessageCard({
  m, expanded, onToggle, onPreview, onReply,
}: {
  m: FullMessage;
  expanded: boolean;
  onToggle: () => void;
  onPreview: (a: Attachment) => void;
  onReply: (m: FullMessage, mode: "reply" | "replyAll" | "forward") => void;
}) {
  const sender = m.from[0];
  if (!expanded) {
    return (
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-3 rounded-lg border border-border bg-surface px-4 py-2.5 text-left hover:border-accent/50">
        <Avatar a={sender} size="sm" />
        <span className="w-40 shrink-0 truncate text-sm font-medium text-foreground">{m.sent ? "Yo" : displayName(sender)}</span>
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{m.snippet}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{shortDate(m.date)}</span>
      </button>
    );
  }
  const recipients = [...m.to, ...m.cc];
  return (
    <article className={`rounded-lg border bg-surface ${m.sent ? "border-accent/30" : "border-border"}`}>
      <header className="flex items-start gap-3 px-5 pt-4">
        <Avatar a={sender} />
        <button type="button" onClick={onToggle} className="min-w-0 flex-1 text-left">
          <p className="text-sm">
            <span className="font-semibold text-foreground">{m.sent ? "Yo" : displayName(sender)}</span>{" "}
            <span className="text-muted-foreground">&lt;{sender?.email}&gt;</span>
          </p>
          <p className="truncate text-xs text-muted-foreground" title={addressLine(recipients)}>
            para {recipients.length ? recipients.map((r) => (r.email === MAILBOX ? "mí" : displayName(r))).join(", ") : "—"}
          </p>
        </button>
        <div className="flex shrink-0 items-center gap-0.5">
          <span className="mr-2 hidden text-xs text-muted-foreground md:inline" title={longDate(m.date)}>{shortDate(m.date)}</span>
          <button type="button" onClick={() => onReply(m, "reply")} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Responder a este mensaje" title="Responder">
            <Reply className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => onReply(m, "forward")} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Reenviar este mensaje" title="Reenviar">
            <Forward className="h-4 w-4" />
          </button>
        </div>
      </header>
      <div className="px-5 pb-4 pt-3 md:pl-[4.25rem]">
        <MailFrame html={m.html} text={m.text} title={`Mensaje de ${displayName(sender)}`} />
        <AttachmentList items={m.attachments} onPreview={onPreview} />
      </div>
    </article>
  );
}

// ─── Aplicación ──────────────────────────────────────────────────────────────

export function CorreoApp() {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh: refreshBell, unread: unreadInbox } = useMail();

  const [folder, setFolder] = useState<Folder>((params.get("carpeta") as Folder) || "inbox");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [nextPage, setNextPage] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<{ message: string; code?: string } | null>(null);

  const selectedId = params.get("hilo");
  const [thread, setThread] = useState<Thread | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<Attachment | null>(null);

  const [draft, setDraft] = useState<ComposeDraft | null>(params.get("redactar") ? { mode: "new", to: "", cc: "", subject: "" } : null);
  const [flash, setFlash] = useState<string | null>(null);
  const [conexion, setConexion] = useState<string | null>(params.get("conexion"));
  const composerRef = useRef<HTMLDivElement>(null);

  const setUrl = useCallback(
    (hilo: string | null) => {
      const p = new URLSearchParams();
      if (hilo) p.set("hilo", hilo);
      if (folder !== "inbox") p.set("carpeta", folder);
      router.replace(`/correo${p.toString() ? `?${p}` : ""}`, { scroll: false });
    },
    [router, folder],
  );

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const p = new URLSearchParams({ folder });
      if (appliedQuery) p.set("q", appliedQuery);
      const data = await api<{ threads: ThreadSummary[]; nextPageToken: string | null }>(`/api/correo/hilos?${p}`);
      setThreads(data.threads);
      setNextPage(data.nextPageToken);
    } catch (e) {
      setListError({ message: (e as Error).message, code: (e as { code?: string }).code });
      setThreads([]);
    } finally {
      setLoadingList(false);
    }
  }, [folder, appliedQuery]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // Cuando la campana detecta correos nuevos, la lista se actualiza sola.
  const prevUnread = useRef(unreadInbox);
  useEffect(() => {
    if (unreadInbox > prevUnread.current && (folder === "inbox" || folder === "unread") && !appliedQuery) loadList();
    prevUnread.current = unreadInbox;
  }, [unreadInbox, folder, appliedQuery, loadList]);

  async function loadMore() {
    if (!nextPage) return;
    setLoadingMore(true);
    try {
      const p = new URLSearchParams({ folder, page: nextPage });
      if (appliedQuery) p.set("q", appliedQuery);
      const data = await api<{ threads: ThreadSummary[]; nextPageToken: string | null }>(`/api/correo/hilos?${p}`);
      setThreads((t) => [...t, ...data.threads.filter((x) => !t.some((y) => y.id === x.id))]);
      setNextPage(data.nextPageToken);
    } catch { /* se puede reintentar con el mismo botón */ } finally {
      setLoadingMore(false);
    }
  }

  // Abrir conversación: se carga completa y se marca como leída.
  useEffect(() => {
    if (!selectedId) {
      setThread(null);
      return;
    }
    let cancelled = false;
    setLoadingThread(true);
    setThreadError(null);
    api<Thread>(`/api/correo/hilos/${selectedId}`)
      .then((t) => {
        if (cancelled) return;
        setThread(t);
        const last = t.messages[t.messages.length - 1];
        setExpanded(new Set([...t.messages.filter((m) => m.unread).map((m) => m.id), last?.id].filter(Boolean) as string[]));
        if (t.messages.some((m) => m.unread)) {
          api(`/api/correo/hilos/${t.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "read" }) })
            .then(() => refreshBell())
            .catch(() => {});
          setThreads((list) => list.map((x) => (x.id === t.id ? { ...x, unread: false } : x)));
        }
      })
      .catch((e) => !cancelled && setThreadError((e as Error).message))
      .finally(() => !cancelled && setLoadingThread(false));
    return () => {
      cancelled = true;
    };
  }, [selectedId, refreshBell]);

  function showFlash(text: string) {
    setFlash(text);
    setTimeout(() => setFlash(null), 3500);
  }

  async function act(action: "unread" | "star" | "unstar" | "archive" | "inbox" | "trash" | "untrash", id = thread?.id) {
    if (!id) return;
    try {
      await api(`/api/correo/hilos/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      refreshBell();
      if (action === "star" || action === "unstar") {
        const starred = action === "star";
        setThreads((l) => l.map((x) => (x.id === id ? { ...x, starred } : x)));
        setThread((t) => (t && t.id === id ? { ...t, labels: starred ? [...t.labels, "STARRED"] : t.labels.filter((l) => l !== "STARRED") } : t));
        return;
      }
      const msg: Record<string, string> = {
        unread: "Marcado como no leído",
        archive: "Archivado",
        inbox: "Movido a Recibidos",
        trash: "Enviado a la papelera",
        untrash: "Recuperado de la papelera",
      };
      showFlash(msg[action] ?? "Listo");
      if (action === "unread") setThreads((l) => l.map((x) => (x.id === id ? { ...x, unread: true } : x)));
      else setThreads((l) => l.filter((x) => x.id !== id));
      if (id === thread?.id) setUrl(null);
    } catch (e) {
      showFlash((e as Error).message);
    }
  }

  function startReply(m: FullMessage, mode: "reply" | "replyAll" | "forward") {
    const sender = (m.replyTo.length ? m.replyTo : m.from)[0];
    let to = "";
    let cc = "";
    if (mode === "reply") {
      to = m.sent ? m.to.map((a) => a.email).join(", ") : sender?.email ?? "";
    } else if (mode === "replyAll") {
      const mine = (a: Address) => a.email === MAILBOX;
      const toList = m.sent ? m.to : [sender, ...m.to.filter((a) => !mine(a) && a.email !== sender?.email)];
      to = toList.filter(Boolean).map((a) => a!.email).join(", ");
      cc = m.cc.filter((a) => !mine(a)).map((a) => a.email).join(", ");
    }
    setDraft({
      mode,
      to,
      cc,
      subject: mode === "forward" ? `RV: ${m.subject.replace(/^(rv|fwd?):\s*/i, "")}` : /^re:/i.test(m.subject) ? m.subject : `RE: ${m.subject}`,
      sourceId: m.id,
      context: `${mode === "forward" ? "Reenviando" : "Respondiendo a"} ${displayName(m.from[0])} · ${shortDate(m.date)}`,
    });
    setTimeout(() => composerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }

  async function onSent(_threadId: string) {
    const wasReply = draft?.mode === "reply" || draft?.mode === "replyAll";
    setDraft(null);
    showFlash("Correo enviado");
    if (wasReply && thread) {
      try {
        const t = await api<Thread>(`/api/correo/hilos/${thread.id}`);
        setThread(t);
        const lastId = t.messages[t.messages.length - 1]?.id;
        if (lastId) setExpanded((s) => new Set([...s, lastId]));
      } catch { /* la conversación se recarga al volver a abrirla */ }
    } else if (folder === "sent") {
      loadList();
    }
  }

  const lastMessage = thread?.messages[thread.messages.length - 1];
  const lastReceived = useMemo(() => [...(thread?.messages ?? [])].reverse().find((m) => !m.sent) ?? lastMessage, [thread, lastMessage]);
  const isStarred = thread?.labels.includes("STARRED");
  const inTrash = thread?.labels.includes("TRASH");
  const inInbox = thread?.labels.includes("INBOX");
  const showReader = !!selectedId || (draft?.mode === "new");

  const conexionBanner = conexion && CONNECTION_TEXT[conexion] ? (
    <div className={`flex items-center justify-between gap-3 border-b px-4 py-2.5 text-sm ${conexion === "ok" ? "border-success/30 bg-success-subtle text-success" : "border-warning/30 bg-warning-subtle text-foreground"}`} role="status">
      <span>{CONNECTION_TEXT[conexion]}</span>
      <button type="button" onClick={() => { setConexion(null); router.replace("/correo", { scroll: false }); }} className="rounded p-1 hover:bg-black/5" aria-label="Cerrar aviso">
        <X className="h-4 w-4" />
      </button>
    </div>
  ) : null;

  if (listError && ["scope", "invalid_grant", "no_config", "forbidden"].includes(listError.code ?? "")) {
    return (
      <>
        {conexionBanner}
        <SetupNotice code={listError.code} message={listError.message} onRetry={loadList} />
      </>
    );
  }

  const toolbarBtn = "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <>
    {conexionBanner}
    <div className="flex h-[calc(100vh-3.5rem)] min-h-[520px] overflow-hidden bg-background">
      {/* Carpetas */}
      <nav className="hidden w-[208px] shrink-0 flex-col border-r border-border bg-surface px-3 py-4 md:flex" aria-label="Carpetas de correo">
        <button
          type="button"
          onClick={() => {
            setDraft({ mode: "new", to: "", cc: "", subject: "" });
            setUrl(null);
          }}
          className="mb-4 flex items-center justify-center gap-2 rounded-md bg-accent px-3 py-2.5 text-sm font-semibold text-accent-foreground shadow-sm hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <PenSquare className="h-4 w-4" /> Redactar
        </button>
        <ul className="space-y-0.5">
          {FOLDERS.map((f) => {
            const Icon = f.icon;
            const active = folder === f.id;
            return (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => {
                    setFolder(f.id);
                    setAppliedQuery("");
                    setQuery("");
                    router.replace(f.id === "inbox" ? "/correo" : `/correo?carpeta=${f.id}`, { scroll: false });
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm ${active ? "bg-accent-subtle font-semibold text-accent" : "text-foreground hover:bg-muted"}`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="h-4 w-4" />
                  <span className="flex-1 text-left">{f.label}</span>
                  {f.id === "inbox" && unreadInbox > 0 && <span className="text-xs font-semibold">{unreadInbox}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-auto border-t border-border pt-3 text-[11px] leading-snug text-muted-foreground">
          <p className="font-medium text-foreground">Cuenta conectada</p>
          <p className="break-all">{MAILBOX}</p>
          <p className="mt-1">Los cambios se reflejan también en Gmail.</p>
        </div>
      </nav>

      {/* Lista de conversaciones */}
      <section className={`w-full shrink-0 flex-col border-r border-border bg-surface md:w-[360px] xl:w-[400px] ${showReader ? "hidden lg:flex" : "flex"}`} aria-label="Conversaciones">
        <div className="border-b border-border p-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedQuery(query.trim());
            }}
            className="flex items-center gap-2 rounded-md border border-border bg-background px-2.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-ring/30"
            role="search"
          >
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar correos: remitente, asunto, texto…"
              className="h-9 flex-1 bg-transparent text-sm focus:outline-none"
              data-rpms-linker="off"
              aria-label="Filtrar correos"
            />
            {appliedQuery && (
              <button type="button" onClick={() => { setQuery(""); setAppliedQuery(""); }} className="text-muted-foreground hover:text-foreground" aria-label="Quitar filtro">
                <X className="h-4 w-4" />
              </button>
            )}
          </form>
          <div className="mt-2 flex items-center justify-between">
            {/* Carpetas en pantallas pequeñas */}
            <select
              value={folder}
              onChange={(e) => setFolder(e.target.value as Folder)}
              className="rounded-md border border-border bg-surface px-2 py-1 text-xs md:hidden"
              aria-label="Carpeta"
            >
              {FOLDERS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
            <p className="hidden text-xs text-muted-foreground md:block">
              {FOLDERS.find((f) => f.id === folder)?.label}
              {appliedQuery && <> · filtrado por “{appliedQuery}”</>}
            </p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setDraft({ mode: "new", to: "", cc: "", subject: "" })} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted md:hidden" aria-label="Redactar">
                <PenSquare className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => { loadList(); refreshBell(); }} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Actualizar lista">
                <RefreshCw className={`h-4 w-4 ${loadingList ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loadingList && threads.length === 0 ? (
            <ul className="divide-y divide-border" aria-busy="true">
              {Array.from({ length: 8 }).map((_, i) => (
                <li key={i} className="flex gap-3 px-4 py-3.5">
                  <span className="h-10 w-10 animate-pulse rounded-full bg-muted" />
                  <span className="flex-1 space-y-2">
                    <span className="block h-3 w-1/3 animate-pulse rounded bg-muted" />
                    <span className="block h-3 w-3/4 animate-pulse rounded bg-muted" />
                    <span className="block h-3 w-2/3 animate-pulse rounded bg-muted" />
                  </span>
                </li>
              ))}
            </ul>
          ) : listError ? (
            <div className="p-6 text-sm">
              <p className="text-danger">{listError.message}</p>
              <button type="button" onClick={loadList} className="mt-2 font-medium text-accent hover:underline">Reintentar</button>
            </div>
          ) : threads.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <Inbox className="mx-auto h-8 w-8 text-muted-foreground/50" />
              <p className="mt-3 text-sm text-muted-foreground">{appliedQuery ? `Ningún correo coincide con “${appliedQuery}”.` : EMPTY_TEXT[folder]}</p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {threads.map((t) => {
                const who = folder === "sent" ? t.to : t.from;
                const active = t.id === selectedId;
                return (
                  <li key={t.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => { setDraft(null); setUrl(t.id); }}
                      className={`flex w-full gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                        active ? "bg-accent-subtle" : t.unread ? "bg-surface hover:bg-muted/60" : "bg-surface-elevated/40 hover:bg-muted/60"
                      }`}
                    >
                      {t.unread && <span className="absolute left-0 top-0 h-full w-[3px] bg-accent" aria-hidden />}
                      <Avatar a={who[0]} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className={`truncate text-sm ${t.unread ? "font-bold text-foreground" : "font-medium text-foreground/85"}`}>
                            {folder === "sent" ? "Para: " : ""}
                            {who.slice(0, 2).map(displayName).join(", ") || "—"}
                            {t.count > 1 && <span className="ml-1 font-normal text-muted-foreground">{t.count}</span>}
                          </span>
                          <span className={`ml-auto shrink-0 text-[11px] ${t.unread ? "font-semibold text-accent" : "text-muted-foreground"}`}>{shortDate(t.date)}</span>
                        </span>
                        <span className={`block truncate text-sm ${t.unread ? "font-semibold text-foreground" : "text-foreground/80"}`}>{t.subject}</span>
                        <span className="flex items-center gap-1.5">
                          <span className="block min-w-0 flex-1 truncate text-xs text-muted-foreground">{t.snippet}</span>
                          {t.hasAttachments && <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Con adjuntos" />}
                          {t.starred && <Star className="h-3.5 w-3.5 shrink-0 fill-warning text-warning" aria-label="Destacado" />}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {nextPage && (
                <li className="p-3 text-center">
                  <button type="button" onClick={loadMore} disabled={loadingMore} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:border-accent disabled:opacity-60">
                    {loadingMore ? "Cargando…" : "Cargar más correos"}
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>
      </section>

      {/* Lectura y respuesta */}
      <section className={`w-0 min-w-0 flex-1 flex-col ${showReader ? "flex" : "hidden lg:flex"}`} aria-label="Lectura">
        {draft?.mode === "new" ? (
          <div className="flex h-full flex-col">
            <div className="border-b border-border bg-surface px-3 py-2 lg:hidden">
              <button type="button" onClick={() => setDraft(null)} className={toolbarBtn}><ArrowLeft className="h-4 w-4" /> Volver</button>
            </div>
            <div className="mx-auto w-full max-w-3xl flex-1 p-4 md:p-6">
              <div className="h-full overflow-hidden rounded-lg border border-border shadow-sm">
                <Composer draft={draft} variant="panel" onClose={() => setDraft(null)} onSent={onSent} />
              </div>
            </div>
          </div>
        ) : !selectedId ? (
          <div className="flex h-full flex-col items-center justify-center px-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-subtle">
              <Mail className="h-6 w-6 text-accent" />
            </span>
            <p className="mt-4 text-base font-semibold text-foreground">Selecciona un correo para leerlo</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Desde aquí puedes responder, reenviar con adjuntos o archivar. Los correos nuevos se avisan en el botón Correo de la barra superior.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1 border-b border-border bg-surface px-3 py-2">
              <button type="button" onClick={() => setUrl(null)} className={`${toolbarBtn} lg:hidden`} aria-label="Volver a la lista">
                <ArrowLeft className="h-4 w-4" />
              </button>
              {lastReceived && (
                <>
                  <button type="button" onClick={() => startReply(lastReceived, "reply")} className={toolbarBtn}><Reply className="h-4 w-4" /> Responder</button>
                  <button type="button" onClick={() => startReply(lastReceived, "replyAll")} className={toolbarBtn}><ReplyAll className="h-4 w-4" /> <span className="hidden sm:inline">Responder a todos</span></button>
                  <button type="button" onClick={() => startReply(lastReceived, "forward")} className={toolbarBtn}><Forward className="h-4 w-4" /> <span className="hidden sm:inline">Reenviar</span></button>
                </>
              )}
              <span className="mx-1 h-5 w-px bg-border" aria-hidden />
              <button type="button" onClick={() => act(isStarred ? "unstar" : "star")} className={toolbarBtn} aria-label={isStarred ? "Quitar destacado" : "Destacar"} title={isStarred ? "Quitar destacado" : "Destacar"}>
                <Star className={`h-4 w-4 ${isStarred ? "fill-warning text-warning" : ""}`} />
              </button>
              <button type="button" onClick={() => act("unread")} className={toolbarBtn} aria-label="Marcar como no leído" title="Marcar como no leído"><Mail className="h-4 w-4" /></button>
              {inTrash ? (
                <button type="button" onClick={() => act("untrash")} className={toolbarBtn}><Undo2 className="h-4 w-4" /> Recuperar</button>
              ) : (
                <>
                  {inInbox ? (
                    <button type="button" onClick={() => act("archive")} className={toolbarBtn} aria-label="Archivar" title="Archivar (sale de Recibidos, queda en Todos)"><Archive className="h-4 w-4" /></button>
                  ) : (
                    <button type="button" onClick={() => act("inbox")} className={toolbarBtn} aria-label="Mover a Recibidos" title="Mover a Recibidos"><Inbox className="h-4 w-4" /></button>
                  )}
                  <button type="button" onClick={() => act("trash")} className={`${toolbarBtn} hover:text-danger`} aria-label="Eliminar" title="Enviar a la papelera"><Trash2 className="h-4 w-4" /></button>
                </>
              )}
            </div>

            <div className="flex-1 overflow-y-auto">
              {loadingThread && !thread ? (
                <div className="flex h-40 items-center justify-center text-sm text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Abriendo correo…</div>
              ) : threadError ? (
                <p className="p-6 text-sm text-danger">{threadError}</p>
              ) : thread ? (
                <div className="mx-auto max-w-4xl space-y-3 px-4 pb-24 pt-5 md:px-6">
                  <h1 className="px-1 text-xl font-semibold leading-snug text-foreground">{thread.subject}</h1>
                  {thread.messages.length > 3 && expanded.size < thread.messages.length && (
                    <button type="button" onClick={() => setExpanded(new Set(thread.messages.map((m) => m.id)))} className="px-1 text-xs font-medium text-accent hover:underline">
                      Expandir los {thread.messages.length} mensajes
                    </button>
                  )}
                  {thread.messages.map((m) => (
                    <MessageCard
                      key={m.id}
                      m={m}
                      expanded={expanded.has(m.id)}
                      onToggle={() => setExpanded((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })}
                      onPreview={setPreview}
                      onReply={startReply}
                    />
                  ))}

                  <div ref={composerRef} className="pt-1">
                    {draft ? (
                      <Composer draft={draft} onClose={() => setDraft(null)} onSent={onSent} />
                    ) : lastReceived ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button type="button" onClick={() => startReply(lastReceived, "reply")} className="flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium hover:border-accent">
                          <Reply className="h-4 w-4 text-accent" /> Responder
                        </button>
                        <button type="button" onClick={() => startReply(lastReceived, "replyAll")} className="flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium hover:border-accent">
                          <ReplyAll className="h-4 w-4 text-accent" /> Responder a todos
                        </button>
                        <button type="button" onClick={() => startReply(lastReceived, "forward")} className="flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium hover:border-accent">
                          <Forward className="h-4 w-4 text-accent" /> Reenviar
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </>
        )}
      </section>

      {preview && <PreviewModal a={preview} onClose={() => setPreview(null)} />}
      {flash && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center" role="status">
          <div className="rpms-mail-toast rounded-md bg-sidebar px-4 py-2.5 text-sm font-medium text-sidebar-foreground shadow-lg">{flash}</div>
        </div>
      )}
    </div>
    </>
  );
}
