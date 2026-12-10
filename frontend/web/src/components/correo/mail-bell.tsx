"use client";

/** Botón de correo de la barra superior: contador de no leídos y bandeja rápida. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, BellRing, Mail, PenSquare, RefreshCw } from "lucide-react";
import { useMail } from "./mail-notifier";
import { avatarTone, displayName, initials, relativeTime } from "./mail-utils";

const STATUS_TEXT: Record<string, string> = {
  scope: "El permiso actual de Gmail solo permite enviar. Falta autorizar la lectura.",
  invalid_grant: "Google dejó de aceptar la autorización de Gmail. Hay que renovarla.",
  no_config: "Faltan las credenciales de Gmail en Vercel.",
  error: "No se pudo consultar Gmail. Se reintentará en un minuto.",
};

export function MailBell() {
  const { enabled, status, unread, latest, refresh, lastCheck, desktopAlerts, enableDesktopAlerts } = useMail();
  const [open, setOpen] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!enabled || status === "forbidden") return null;
  const problem = status !== "ok" && status !== "idle";

  async function manualRefresh() {
    setSpinning(true);
    await refresh();
    setSpinning(false);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`relative flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          unread > 0 ? "border-accent/50 bg-accent-subtle text-accent hover:border-accent" : "border-border bg-background text-muted-foreground hover:border-accent hover:text-foreground"
        }`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Correo${unread > 0 ? `: ${unread} sin leer` : ""}`}
      >
        <Mail className="h-4 w-4" strokeWidth={2.1} />
        <span className="hidden sm:inline">Correo</span>
        {unread > 0 && (
          <span className="min-w-[1.25rem] rounded-full bg-accent px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
        {problem && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-surface bg-warning" aria-hidden />}
      </button>

      {open && (
        <div role="dialog" aria-label="Correos recibidos" className="absolute right-0 top-full z-40 mt-2 w-[380px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-lg border border-border bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Correo de Protección Radiológica</p>
              <p className="text-xs text-muted-foreground">
                {unread === 0 ? "Todo leído" : unread === 1 ? "1 conversación sin leer" : `${unread} conversaciones sin leer`}
                {lastCheck && ` · revisado ${relativeTime(new Date(lastCheck).toISOString())}`}
              </p>
            </div>
            <button
              type="button"
              onClick={manualRefresh}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Revisar ahora"
            >
              <RefreshCw className={`h-4 w-4 ${spinning ? "animate-spin" : ""}`} />
            </button>
          </div>

          {problem ? (
            <div className="flex gap-3 px-4 py-4 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <div>
                <p className="text-foreground">{STATUS_TEXT[status] ?? STATUS_TEXT.error}</p>
                <Link href="/correo" onClick={() => setOpen(false)} className="mt-1 inline-block font-medium text-accent hover:underline">
                  Ver cómo activarlo
                </Link>
              </div>
            </div>
          ) : latest.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Mail className="mx-auto h-6 w-6 text-muted-foreground/60" />
              <p className="mt-2 text-sm text-muted-foreground">No tienes correos sin leer en la bandeja de entrada.</p>
            </div>
          ) : (
            <ul className="max-h-[360px] divide-y divide-border overflow-y-auto">
              {latest.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      router.push(`/correo?hilo=${m.threadId}`);
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/60 focus-visible:bg-muted focus-visible:outline-none"
                  >
                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${avatarTone(m.from.email)}`}>
                      {initials(m.from)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">{displayName(m.from)}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{relativeTime(m.date)}</span>
                      </span>
                      <span className="block truncate text-sm text-foreground">{m.subject}</span>
                      <span className="block truncate text-xs text-muted-foreground">{m.snippet}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-elevated px-3 py-2.5">
            {desktopAlerts === "default" ? (
              <button type="button" onClick={enableDesktopAlerts} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                <BellRing className="h-3.5 w-3.5" /> Avisarme también en el escritorio
              </button>
            ) : (
              <span className="px-2 text-[11px] text-muted-foreground">
                {desktopAlerts === "granted" ? "Avisos de escritorio activados" : "Se revisa cada minuto"}
              </span>
            )}
            <div className="flex gap-1.5">
              <Link href="/correo?redactar=1" onClick={() => setOpen(false)} className="flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground hover:border-accent">
                <PenSquare className="h-3.5 w-3.5" /> Redactar
              </Link>
              <Link href="/correo" onClick={() => setOpen(false)} className="rounded-md bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-foreground hover:bg-accent/90">
                Abrir bandeja
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
