"use client";

/**
 * Notificación centralizada de correos entrantes.
 *
 * Consulta /api/correo/resumen cada minuto (solo con la pestaña visible y sin
 * renovar la sesión), muestra un aviso bajo la barra superior cuando llega un
 * correo nuevo, puede avisar con notificación del sistema operativo y pone el
 * número de no leídos en el título de la pestaña.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Mail, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { MAIL_ROLES, avatarTone, displayName, initials, type Address } from "./mail-utils";

export interface MailItem {
  id: string;
  threadId: string;
  from: Address;
  subject: string;
  snippet: string;
  date: string;
}

export type MailStatus = "idle" | "ok" | "scope" | "invalid_grant" | "no_config" | "forbidden" | "error";

interface MailCtx {
  enabled: boolean;
  status: MailStatus;
  unread: number;
  latest: MailItem[];
  lastCheck: number | null;
  refresh: () => Promise<void>;
  desktopAlerts: NotificationPermission | "unsupported";
  enableDesktopAlerts: () => Promise<void>;
}

const Ctx = createContext<MailCtx>({
  enabled: false,
  status: "idle",
  unread: 0,
  latest: [],
  lastCheck: null,
  refresh: async () => {},
  desktopAlerts: "unsupported",
  enableDesktopAlerts: async () => {},
});

export const useMail = () => useContext(Ctx);

const POLL_MS = 60_000;
const SEEN_KEY = "rpms-correo-vistos";

function loadSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"));
  } catch {
    return new Set();
  }
}
function saveSeen(s: Set<string>) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(s).slice(-200)));
  } catch { /* almacenamiento lleno o bloqueado */ }
}

export function MailProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const enabled = !!user && MAIL_ROLES.includes(user.role);
  const [status, setStatus] = useState<MailStatus>("idle");
  const [unread, setUnread] = useState(0);
  const [latest, setLatest] = useState<MailItem[]>([]);
  const [lastCheck, setLastCheck] = useState<number | null>(null);
  const [toasts, setToasts] = useState<MailItem[]>([]);
  const [desktopAlerts, setDesktopAlerts] = useState<NotificationPermission | "unsupported">("unsupported");
  const firstRun = useRef(true);
  const busy = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) setDesktopAlerts(Notification.permission);
  }, []);

  const refresh = useCallback(async () => {
    if (!enabled || busy.current) return;
    busy.current = true;
    try {
      const res = await fetch("/api/correo/resumen", { cache: "no-store", headers: { "x-rpms-poll": "1" } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus((data?.code as MailStatus) || "error");
        return;
      }
      setStatus("ok");
      setUnread(data.unread ?? 0);
      const items: MailItem[] = data.latest ?? [];
      setLatest(items);
      setLastCheck(Date.now());

      const seen = loadSeen();
      const fresh = items.filter((m) => !seen.has(m.id));
      items.forEach((m) => seen.add(m.id));
      saveSeen(seen);
      // En la primera consulta solo se registran los existentes, sin avisar.
      if (!firstRun.current && fresh.length) {
        setToasts((t) => [...fresh.slice(0, 3), ...t].slice(0, 3));
        if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
          for (const m of fresh.slice(0, 3)) {
            const n = new Notification(`Correo de ${displayName(m.from)}`, { body: m.subject, tag: m.id, icon: "/favicon.ico" });
            n.onclick = () => {
              window.focus();
              window.location.href = `/correo?hilo=${m.threadId}`;
            };
          }
        }
      }
      firstRun.current = false;
    } catch {
      setStatus("error");
    } finally {
      busy.current = false;
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, refresh]);

  // Número de no leídos en el título de la pestaña.
  useEffect(() => {
    if (!enabled) return;
    const apply = () => {
      const base = document.title.replace(/^\(\d+\+?\)\s*/, "");
      document.title = unread > 0 ? `(${unread > 99 ? "99+" : unread}) ${base}` : base;
    };
    apply();
    const obs = new MutationObserver(() => {
      if (unread > 0 && !/^\(\d+\+?\)/.test(document.title)) apply();
    });
    const t = document.querySelector("title");
    if (t) obs.observe(t, { childList: true });
    return () => obs.disconnect();
  }, [unread, enabled]);

  // Los avisos se cierran solos a los 9 s.
  useEffect(() => {
    if (!toasts.length) return;
    const id = setTimeout(() => setToasts((t) => t.slice(0, -1)), 9000);
    return () => clearTimeout(id);
  }, [toasts]);

  const enableDesktopAlerts = useCallback(async () => {
    if (!("Notification" in window)) return;
    setDesktopAlerts(await Notification.requestPermission());
  }, []);

  const value = useMemo(
    () => ({ enabled, status, unread, latest, lastCheck, refresh, desktopAlerts, enableDesktopAlerts }),
    [enabled, status, unread, latest, lastCheck, refresh, desktopAlerts, enableDesktopAlerts],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed right-4 top-16 z-50 flex w-[340px] max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
          {toasts.map((m) => (
            <div
              key={m.id}
              className="rpms-mail-toast pointer-events-auto flex items-start gap-3 rounded-lg border border-border border-l-4 border-l-accent bg-surface p-3 shadow-lg"
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${avatarTone(m.from.email)}`}>
                {initials(m.from)}
              </span>
              <Link
                href={`/correo?hilo=${m.threadId}`}
                onClick={() => setToasts((t) => t.filter((x) => x.id !== m.id))}
                className="min-w-0 flex-1 focus-visible:outline-none"
              >
                <p className="flex items-center gap-1.5 text-xs font-medium text-accent">
                  <Mail className="h-3.5 w-3.5" /> Correo nuevo
                </p>
                <p className="truncate text-sm font-semibold text-foreground">{displayName(m.from)}</p>
                <p className="truncate text-sm text-foreground">{m.subject}</p>
                <p className="line-clamp-1 text-xs text-muted-foreground">{m.snippet}</p>
              </Link>
              <button
                type="button"
                onClick={() => setToasts((t) => t.filter((x) => x.id !== m.id))}
                className="rounded p-1 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Cerrar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </Ctx.Provider>
  );
}
