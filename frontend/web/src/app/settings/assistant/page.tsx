"use client";


import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Save } from "lucide-react";

interface AssistantSettingsState {
  provider: string;
  model: string;
  temperature: number;
  maxTokens: number;
  hasApiKey: boolean;
  env?: { gemini: boolean; anthropic: boolean };
}

const PROVIDERS = [
  { id: "auto", label: "Automático (motor experto local + IA si hay clave)" },
  { id: "local", label: "Solo motor experto local (gratis, sin IA externa)" },
  { id: "gemini", label: "Google Gemini (capa gratuita, sin tarjeta)" },
  { id: "anthropic", label: "Anthropic Claude (de pago)" },
];

const MODEL_HINT: Record<string, string> = {
  gemini: "gemini-flash-latest (por defecto)",
  anthropic: "claude-haiku-5-5 (por defecto)",
};

export default function AssistantSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const [provider, setProvider] = useState("auto");
  const [env, setEnv] = useState<{ gemini: boolean; anthropic: boolean }>({ gemini: false, anthropic: false });
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [temperature, setTemperature] = useState(0.3);
  const [maxTokens, setMaxTokens] = useState(800);
  const [hasApiKey, setHasApiKey] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/assistant/settings")
      .then((r) => r.json())
      .then((data: AssistantSettingsState) => {
        if (!active) return;
        setProvider(data.provider || "auto");
        if (data.env) setEnv(data.env);
        setModel(data.model || "");
        setTemperature(typeof data.temperature === "number" ? data.temperature : 0.3);
        setMaxTokens(typeof data.maxTokens === "number" ? data.maxTokens : 800);
        setHasApiKey(Boolean(data.hasApiKey));
      })
      .catch(() => setError("No se pudo cargar la configuración actual."))
      .finally(() => setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      const res = await fetch("/api/assistant/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model,
          apiKey: apiKey.trim() ? apiKey.trim() : undefined,
          temperature,
          maxTokens,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "No se pudo guardar la configuración.");
      setHasApiKey(Boolean(data.hasApiKey));
      setApiKey("");
      setSaved(true);
    } catch (err: any) {
      setError(err?.message || "No se pudo guardar la configuración.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl p-6">
      <Link
        href="/settings"
        className="mb-4 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Volver a Ajustes
      </Link>
      <h1 className="mb-1 text-lg font-semibold">Asistente Inteligente</h1>
      <p className="mb-3 text-xs text-muted-foreground">
        El asistente responde al instante con datos reales del sistema (trabajadores, dosis, dosímetros, equipos,
        vencimientos, normativa e indicadores) usando su motor experto local, que es gratuito y no necesita clave.
        Si además agregas una clave de IA, entiende preguntas abiertas y redacta respuestas más completas usando las
        mismas consultas de solo lectura.
      </p>
      <div className="mb-6 rounded-lg border border-border bg-muted/40 p-3 text-xs leading-relaxed">
        <p className="mb-1 font-medium">Activar Gemini gratis (sin tarjeta de crédito)</p>
        <ol className="list-decimal space-y-0.5 pl-4 text-muted-foreground">
          <li>
            Entra a{" "}
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-accent underline">
              aistudio.google.com/apikey
            </a>{" "}
            con una cuenta de Google y pulsa «Create API key».
          </li>
          <li>Copia la clave (empieza con «AIza…»).</li>
          <li>Aquí elige «Google Gemini», pega la clave y guarda.</li>
        </ol>
        <p className="mt-1.5 text-muted-foreground">
          Estado: {env.gemini ? "clave Gemini configurada en Vercel ✅" : env.anthropic ? "clave Claude configurada en Vercel ✅" : hasApiKey ? "clave guardada en Ajustes ✅" : "sin clave: funciona con el motor local."}
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando configuración...
        </div>
      ) : (
        <div className="space-y-4 rounded-lg border border-border bg-surface p-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Proveedor</label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-accent"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Modelo</label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={MODEL_HINT[provider] ?? "No aplica"}
              className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Clave API {hasApiKey && <span className="text-muted-foreground">(ya configurada)</span>}
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                hasApiKey ? "•••••••••••••• (dejar en blanco para no cambiarla)" : "Ingresa tu clave API"
              }
              className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Temperatura</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={2}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Límite de tokens</label>
              <input
                type="number"
                step="50"
                min={100}
                max={4000}
                value={maxTokens}
                onChange={(e) => setMaxTokens(Number(e.target.value))}
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-accent"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-500">
              {error}
            </div>
          )}
          {saved && !error && (
            <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-500">
              Configuración guardada correctamente.
            </div>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Guardar cambios
          </button>
        </div>
      )}
    </div>
  );
}
