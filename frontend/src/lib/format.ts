import type { Kind } from "./api";

const TZ = "Europe/Istanbul";
const hm = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dayLong = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
const dayShort = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** Heure de Turquie, « 23:33 ». */
export const time = (iso: string | number) => hm.format(typeof iso === "number" ? new Date(iso * 1000) : new Date(iso));
export const date = (iso: string) => dayLong.format(new Date(iso));
export const shortDate = (iso: string) => dayShort.format(new Date(iso));
export const num = (n: number) => nf.format(n);
export const num1 = (n: number) => nf1.format(n);

export const KIND: Record<Kind, { label: string; color: string; dark: string; plural: string }> = {
  attente: { label: "Attente", plural: "attentes", color: "#D9622B", dark: "#B8481A" },
  tour: { label: "Tour supplémentaire", plural: "tours supplémentaires", color: "#427DE1", dark: "#2F66C4" },
  remise_des_gaz: { label: "Remise des gaz", plural: "remises des gaz", color: "#6B4FA8", dark: "#6B4FA8" },
};

export function count(n: number, kind: Kind): string {
  return `${n} ${n === 1 ? KIND[kind].label.toLowerCase() : KIND[kind].plural}`;
}

export function minutes(m: number): string {
  if (m < 1) return "moins d'une minute";
  const r = Math.round(m);
  return r === 1 ? "1 min" : `${r} min`;
}

export function summary(e: { kind: Kind; loops: number; direction: string | null; alt_min: number | null; alt_max: number | null }): string {
  if (e.kind === "remise_des_gaz") return `Remonte depuis ${e.alt_min != null ? `${num(e.alt_min)} m` : "l'approche"} et repart pour une nouvelle approche.`;
  const loops = e.loops === 1 ? "Un tour complet" : `${e.loops} tours complets`;
  const dir = e.direction ? ` vers la ${e.direction}` : "";
  const alt = e.alt_min != null && e.alt_max != null ? (Math.abs(e.alt_max - e.alt_min) < 150 ? `, à ${num(e.alt_min)} m` : `, entre ${num(e.alt_min)} et ${num(e.alt_max)} m`) : "";
  return `${loops}${dir}${alt}.`;
}

/** L'événement en une phrase. */
export function headline(e: { kind: Kind; callsign: string | null; airport: string; minutes: number }): string {
  const who = e.callsign || "Un vol";
  if (e.kind === "remise_des_gaz") return `${who} a remis les gaz avant de se poser à ${e.airport}`;
  if (e.kind === "tour") return `${who} a fait un tour de plus avant de se poser`;
  return `${who} a tourné ${minutes(e.minutes)} avant de se poser`;
}
