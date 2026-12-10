"use client";
import { Bell, Bot, LogOut, Search } from "lucide-react";
import { useState, useEffect } from "react";
import { CommandBar } from "@/components/search/command-bar";
import { CopilotPanel } from "@/components/layout/copilot-panel";
import { useAuth } from "@/components/auth/auth-provider";
import { MailBell } from "@/components/correo/mail-bell";

export function Topbar() {
  const [open, setOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const { user, logout } = useAuth();

  // Poll alert count every 5 minutes
  useEffect(() => {
    async function fetchCount() {
      try {
        const res = await fetch("/api/alerts", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (Array.isArray(data?.alerts) ? data.alerts : []);
          setAlertCount(list.filter((a: { type: string }) => a.type === "danger" || a.type === "warning").length);
        }
      } catch { /* ignore */ }
    }
    fetchCount();
    const id = setInterval(fetchCount, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface/80 px-4 backdrop-blur">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-9 flex-1 max-w-xl items-center gap-2 rounded-md border border-border bg-background px-2.5 text-sm text-muted-foreground transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Buscar en todo el sistema (Ctrl K)"
        >
          <Search className="h-4 w-4 text-accent" strokeWidth={2.25} />
          <span className="flex-1 truncate text-left">Buscar en todo el sistema: módulos, pantallas, personas, equipos…</span>
          <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground md:inline">Ctrl K</kbd>
        </button>

        {/* Correo de Protección Radiológica: no leídos y bandeja rápida */}
        <MailBell />

        {/* Notification bell with dynamic count */}
        <button
          type="button"
          onClick={() => setCopilotOpen((v) => !v)}
          className="relative rounded-md p-2 text-muted-foreground hover:bg-muted"
          aria-label={`Notificaciones${alertCount > 0 ? ` (${alertCount})` : ""}`}
        >
          <Bell className="h-4 w-4" strokeWidth={2} />
          {alertCount > 0 && (
            <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-danger text-[9px] font-bold text-white leading-none">
              {alertCount > 9 ? "9+" : alertCount}
            </span>
          )}
        </button>

        {/* Copilot button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setCopilotOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-accent"
          >
            <Bot className="h-3.5 w-3.5" />
            Copilot
            {alertCount > 0 && (
              <span className="rounded-full bg-danger px-1 py-0.5 text-[9px] font-bold text-white leading-none">
                {alertCount > 9 ? "9+" : alertCount}
              </span>
            )}
          </button>
          <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} />
        </div>

        {user && (
          <div className="flex items-center gap-2 border-l border-border pl-3">
            <span className="hidden text-xs text-muted-foreground sm:inline">{user.email}</span>
            <button
              type="button"
              onClick={() => logout()}
              className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:border-accent hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </div>
        )}
      </header>
      <CommandBar open={open} onOpenChange={setOpen} />
    </>
  );
}
