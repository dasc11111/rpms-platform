"use client";

import * as React from "react";
import type { Serie } from "@/lib/decaimiento-db";

export const API = "/api/nuclear-medicine/decaimiento";

export function useSeries() {
  const [series, setSeries] = React.useState<Serie[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const cargar = React.useCallback(async () => {
    try {
      const r = await fetch(API, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Error al leer las curvas.");
      setSeries(j.series as Serie[]);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setSeries((s) => s ?? []);
    }
  }, []);
  React.useEffect(() => { void cargar(); }, [cargar]);
  return { series, error, cargar };
}

export async function enviar(metodo: "POST" | "DELETE", body?: unknown, query?: string): Promise<{ ok: true; id?: number } | { ok: false; error: string }> {
  try {
    const r = await fetch(API + (query ? `?${query}` : ""), {
      method: metodo,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, error: j.error ?? `Error ${r.status}` };
    return { ok: true, id: j.id };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
