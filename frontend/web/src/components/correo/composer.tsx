"use client";

/** Redactar, responder, responder a todos y reenviar. */
import { useEffect, useRef, useState } from "react";
import { Loader2, Paperclip, Send, Trash2, X } from "lucide-react";
import { formatBytes } from "./mail-utils";

export type ComposeMode = "new" | "reply" | "replyAll" | "forward";

export interface ComposeDraft {
  mode: ComposeMode;
  to: string;
  cc: string;
  subject: string;
  sourceId?: string;
  /** Texto que se muestra como contexto ("Respondiendo a …"). */
  context?: string;
}

const TITLES: Record<ComposeMode, string> = {
  new: "Correo nuevo",
  reply: "Responder",
  replyAll: "Responder a todos",
  forward: "Reenviar",
};

const MAX_UPLOAD = 4 * 1024 * 1024;

export function Composer({
  draft,
  onClose,
  onSent,
  variant = "inline",
}: {
  draft: ComposeDraft;
  onClose: () => void;
  onSent: (threadId: string) => void;
  variant?: "inline" | "panel";
}) {
  const [to, setTo] = useState(draft.to);
  const [cc, setCc] = useState(draft.cc);
  const [bcc, setBcc] = useState("");
  const [showCc, setShowCc] = useState(!!draft.cc);
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const toRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTo(draft.to);
    setCc(draft.cc);
    setShowCc(!!draft.cc);
    setSubject(draft.subject);
    setError(null);
    (draft.mode === "reply" || draft.mode === "replyAll" ? bodyRef : toRef).current?.focus();
  }, [draft]);

  const total = files.reduce((s, f) => s + f.size, 0);

  async function send() {
    setError(null);
    if (!to.trim()) return setError("Indica al menos un destinatario.");
    if (!body.trim() && draft.mode !== "forward") return setError("Escribe el mensaje antes de enviar.");
    if (total > MAX_UPLOAD) return setError(`Los adjuntos suman ${formatBytes(total)}. El máximo por envío es 4 MB.`);
    setSending(true);
    try {
      const fd = new FormData();
      fd.set("mode", draft.mode);
      fd.set("to", to);
      fd.set("cc", cc);
      fd.set("bcc", bcc);
      fd.set("subject", subject);
      fd.set("body", body);
      if (draft.sourceId) fd.set("sourceId", draft.sourceId);
      files.forEach((f) => fd.append("files", f));
      const res = await fetch("/api/correo/enviar", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
      setBody("");
      setFiles([]);
      onSent(data.threadId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const field = "w-full bg-transparent py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none";

  return (
    <div
      className={
        variant === "panel"
          ? "flex h-full flex-col bg-surface"
          : "rounded-lg border border-accent/40 bg-surface shadow-sm ring-1 ring-accent/10"
      }
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          if (!sending) send();
        }
      }}
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{TITLES[draft.mode]}</p>
          {draft.context && <p className="truncate text-xs text-muted-foreground">{draft.context}</p>}
        </div>
        <button type="button" onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Cerrar sin enviar">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="divide-y divide-border px-4">
        <label className="flex items-center gap-3">
          <span className="w-14 shrink-0 text-xs text-muted-foreground">Para</span>
          <input ref={toRef} value={to} onChange={(e) => setTo(e.target.value)} className={field} placeholder="correo@ejemplo.cl, otro@ejemplo.cl" data-rpms-linker="off" />
          {!showCc && (
            <button type="button" onClick={() => setShowCc(true)} className="shrink-0 text-xs font-medium text-accent hover:underline">
              CC / CCO
            </button>
          )}
        </label>
        {showCc && (
          <>
            <label className="flex items-center gap-3">
              <span className="w-14 shrink-0 text-xs text-muted-foreground">CC</span>
              <input value={cc} onChange={(e) => setCc(e.target.value)} className={field} data-rpms-linker="off" />
            </label>
            <label className="flex items-center gap-3">
              <span className="w-14 shrink-0 text-xs text-muted-foreground">CCO</span>
              <input value={bcc} onChange={(e) => setBcc(e.target.value)} className={field} data-rpms-linker="off" />
            </label>
          </>
        )}
        <label className="flex items-center gap-3">
          <span className="w-14 shrink-0 text-xs text-muted-foreground">Asunto</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className={field} data-rpms-linker="off" />
        </label>
      </div>

      <textarea
        ref={bodyRef}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={variant === "panel" ? 14 : 7}
        placeholder={draft.mode === "forward" ? "Agrega un comentario (opcional)" : "Escribe tu mensaje"}
        className={`w-full resize-y border-t border-border bg-transparent px-4 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none ${variant === "panel" ? "flex-1" : ""}`}
      />

      <p className="px-4 pb-2 text-[11px] text-muted-foreground">
        Se agrega tu firma de Oficial de Protección Radiológica
        {draft.mode === "reply" || draft.mode === "replyAll" ? " y el mensaje original citado." : draft.mode === "forward" ? ", el mensaje original y sus adjuntos." : "."}
      </p>

      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2 px-4 pb-3">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-1.5 rounded-md border border-border bg-surface-elevated px-2 py-1 text-xs">
              <Paperclip className="h-3 w-3 text-muted-foreground" />
              <span className="max-w-[180px] truncate">{f.name}</span>
              <span className="text-muted-foreground">{formatBytes(f.size)}</span>
              <button type="button" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} aria-label={`Quitar ${f.name}`} className="text-muted-foreground hover:text-danger">
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="mx-4 mb-3 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">{error}</p>}

      <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={send}
            disabled={sending}
            className="flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {sending ? "Enviando…" : "Enviar"}
          </button>
          <span className="ml-2 hidden text-[11px] text-muted-foreground md:inline">Ctrl + Enter</span>
        </div>
        <div className="flex items-center gap-1">
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              setFiles((x) => [...x, ...list]);
              e.target.value = "";
            }}
          />
          <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
            <Paperclip className="h-4 w-4" /> Adjuntar
          </button>
          <button type="button" onClick={onClose} className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-danger" aria-label="Descartar borrador">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
