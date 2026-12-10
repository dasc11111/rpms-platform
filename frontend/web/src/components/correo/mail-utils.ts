export interface Address { name: string; email: string }

export const MAILBOX = "proteccionradiologica.hhha@gmail.com";
export const MAIL_ROLES = ["super_admin", "admin"];

export function displayName(a?: Address | null) {
  if (!a) return "Desconocido";
  return a.name || a.email.split("@")[0] || a.email;
}

export function initials(a?: Address | null) {
  const n = displayName(a).replace(/[^\p{L}\s]/gu, " ").trim();
  const parts = n.split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return (first + last).toUpperCase() || "?";
}

// Tonos fríos y legibles sobre blanco, coherentes con la paleta "Clínico intenso".
const AVATAR_TONES = [
  "bg-[#d6eef0] text-[#005b65]",
  "bg-[#dbe6f7] text-[#1d4ea8]",
  "bg-[#e7e1f5] text-[#5b3fa0]",
  "bg-[#f6e3d6] text-[#94420f]",
  "bg-[#dcefe3] text-[#1d6b41]",
  "bg-[#f4dde3] text-[#a1213f]",
  "bg-[#e3e8ec] text-[#34505d]",
];

export function avatarTone(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length] ?? AVATAR_TONES[0];
}

const TZ = "America/Santiago";

/** Hora si es de hoy, "ayer", día de la semana en los últimos 6 días, si no fecha corta. */
export function shortDate(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const day = (x: Date) => x.toLocaleDateString("es-CL", { timeZone: TZ });
  if (day(d) === day(now)) return d.toLocaleTimeString("es-CL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  const y = new Date(now.getTime() - 86_400_000);
  if (day(d) === day(y)) return "ayer";
  const diff = (now.getTime() - d.getTime()) / 86_400_000;
  if (diff < 6) return d.toLocaleDateString("es-CL", { timeZone: TZ, weekday: "short" });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString("es-CL", { timeZone: TZ, day: "numeric", month: "short" });
  return d.toLocaleDateString("es-CL", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
}

export function longDate(iso: string) {
  return new Date(iso).toLocaleString("es-CL", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function relativeTime(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "recién";
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return shortDate(iso);
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function addressLine(list: Address[]) {
  return list.map((a) => (a.name ? `${a.name} <${a.email}>` : a.email)).join(", ");
}
