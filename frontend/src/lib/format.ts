import { t } from "./langue";
import type { Kind } from "./api";

const TZ = "Europe/Istanbul";

/** Les formats changent avec la langue : on en garde un jeu pour chacune. */
const formats = (l: string) => ({
  hm: new Intl.DateTimeFormat(l, { timeZone: TZ, hour: "2-digit", minute: "2-digit" }),
  dayLong: new Intl.DateTimeFormat(l, { timeZone: TZ, day: "numeric", month: "long", year: "numeric" }),
  dayMonth: new Intl.DateTimeFormat(l, { timeZone: TZ, day: "numeric", month: "long" }),
  dayAbbr: new Intl.DateTimeFormat(l, { timeZone: TZ, day: "numeric", month: "short" }),
  dayShort: new Intl.DateTimeFormat(l, { timeZone: TZ, day: "2-digit", month: "2-digit" }),
  nf: new Intl.NumberFormat(l, { maximumFractionDigits: 0 }),
  nf1: new Intl.NumberFormat(l, { maximumFractionDigits: 1 }),
});
const [FR, EN] = [formats("fr-FR"), formats("en-GB")];

/** Heure de Turquie, « 23:33 ». */
export const time = (iso: string | number) => t(FR, EN).hm.format(typeof iso === "number" ? new Date(iso * 1000) : new Date(iso));
export const date = (iso: string) => t(FR, EN).dayLong.format(new Date(iso));
/** Un jour de la base (« 2026-12-28 ») : « 28 décembre », ou « 28 déc. ». */
export const dayMonth = (day: string) => t(FR, EN).dayMonth.format(new Date(`${day}T12:00:00Z`));
export const dayAbbr = (day: string) => t(FR, EN).dayAbbr.format(new Date(`${day}T12:00:00Z`));
export const shortDate = (iso: string) => t(FR, EN).dayShort.format(new Date(iso));
export const num = (n: number) => t(FR, EN).nf.format(n);
export const num1 = (n: number) => t(FR, EN).nf1.format(n);

type Look = { readonly label: string; readonly plural: string; color: string; dark: string };
const look = (label: [string, string], plural: [string, string], color: string, dark: string): Look => ({
  get label() {
    return t(...label);
  },
  get plural() {
    return t(...plural);
  },
  color,
  dark,
});
export const KIND: Record<Kind, Look> = {
  attente: look(["Attente", "Hold"], ["attentes", "holds"], "#D9622B", "#B8481A"),
  tour: look(["Tour supplémentaire", "Extra orbit"], ["tours supplémentaires", "extra orbits"], "#427DE1", "#2F66C4"),
  remise_des_gaz: look(["Remise des gaz", "Go-around"], ["remises des gaz", "go-arounds"], "#6B4FA8", "#6B4FA8"),
};
export const side = (d: "gauche" | "droite" | string) => t(d, d === "gauche" ? "left" : "right");

export function count(n: number, kind: Kind): string {
  return `${n} ${n === 1 ? KIND[kind].label.toLowerCase() : KIND[kind].plural}`;
}

export function minutes(m: number): string {
  if (m < 1) return t("moins d'une minute", "under a minute");
  const r = Math.round(m);
  return r === 1 ? "1 min" : `${r} min`;
}

type Facts = { kind: Kind; loops: number; direction: string | null; alt_min: number | null; alt_max: number | null };
function summaryEn(e: Facts): string {
  if (e.kind === "remise_des_gaz") return `Climbs back from ${e.alt_min != null ? `${num(e.alt_min)} m` : "the approach"} and sets up for another approach.`;
  const loops = e.loops === 1 ? "One full loop" : `${e.loops} full loops`;
  const alt = e.alt_min != null && e.alt_max != null ? (Math.abs(e.alt_max - e.alt_min) < 150 ? `, at ${num(e.alt_min)} m` : `, between ${num(e.alt_min)} and ${num(e.alt_max)} m`) : "";
  return `${loops}${e.direction ? ` to the ${side(e.direction)}` : ""}${alt}.`;
}
export function summary(e: Facts): string {
  if (t(false, true)) return summaryEn(e);
  if (e.kind === "remise_des_gaz") return `Remonte depuis ${e.alt_min != null ? `${num(e.alt_min)} m` : "l'approche"} et repart pour une nouvelle approche.`;
  const loops = e.loops === 1 ? "Un tour complet" : `${e.loops} tours complets`;
  const dir = e.direction ? ` vers la ${e.direction}` : "";
  const alt = e.alt_min != null && e.alt_max != null ? (Math.abs(e.alt_max - e.alt_min) < 150 ? `, à ${num(e.alt_min)} m` : `, entre ${num(e.alt_min)} et ${num(e.alt_max)} m`) : "";
  return `${loops}${dir}${alt}.`;
}

/** L'événement en une phrase. */
export function headline(e: { kind: Kind; callsign: string | null; airport: string; minutes: number }): string {
  const who = e.callsign || t("Un vol", "A flight");
  if (t(false, true)) {
    if (e.kind === "remise_des_gaz") return `${who} went around before landing at ${e.airport}`;
    return e.kind === "tour" ? `${who} flew one extra orbit before landing` : `${who} circled for ${minutes(e.minutes)} before landing`;
  }
  if (e.kind === "remise_des_gaz") return `${who} a remis les gaz avant de se poser à ${e.airport}`;
  if (e.kind === "tour") return `${who} a fait un tour de plus avant de se poser`;
  return `${who} a tourné ${minutes(e.minutes)} avant de se poser`;
}
