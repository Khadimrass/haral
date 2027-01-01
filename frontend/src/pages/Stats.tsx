import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { BoneCard, Card, H2, Loading, Problem } from "../components/Layout";
import { api, type Correlation, type Stats } from "../lib/api";
import { KIND, count, date, dayAbbr, dayMonth, minutes, num, num1, shortDate, time } from "../lib/format";
import { t } from "../lib/langue";

const PERIODS = [7, 30] as const;

export default function StatsPage() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(7);
  const q = useQuery({ queryKey: ["stats", days], queryFn: () => api.stats(days), placeholderData: keepPreviousData });
  const s = q.data;
  return (
    <main id="contenu" className="mx-auto flex w-full max-w-[1344px] flex-col gap-5.25 px-5.25 pt-8.5 pb-13.75 lg:px-13.75 md:pt-8.5">
      <div className="flex flex-col gap-2">
        <h1 className="masked m-0 font-display text-[30px] leading-[1.12] font-semibold tracking-[-0.02em] md:text-[40px]">{t("Quand et pourquoi les avions attendent", "When and why aircraft hold")}</h1>
        <p className="m-0 max-w-[760px] text-[17px] leading-relaxed">{t("Les événements détectés, croisés avec la météo de l'aéroport et le nombre d'arrivées.", "The detected events, set against airport weather and the number of arrivals.")}</p>
      </div>
      <div role="group" aria-label={t("Période", "Period")} className="inline-flex self-start rounded-xl border border-line bg-white p-1.25 text-[15px] font-semibold">
        {PERIODS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={days === d}
            onClick={() => setDays(d)}
            className={`act min-h-11 cursor-pointer rounded-lg border-0 px-5.25 ${days === d ? "bg-night text-white" : "bg-transparent text-slate hover:text-ink"}`}
          >
            {t(`${d} derniers jours`, `Last ${d} days`)}
          </button>
        ))}
      </div>
      {q.isPending && (
        <Loading text={t("Calcul des statistiques…", "Computing statistics…")}>
          <div className="grid gap-5.25 lg:grid-cols-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className={i ? "" : "lg:col-span-2"}>
                <BoneCard lines={2} tall={i ? 144 : 288} />
              </div>
            ))}
          </div>
        </Loading>
      )}
      {q.isError && <Problem error={q.error} onRetry={() => q.refetch()} />}
      {s && (
        <div aria-busy={q.isPlaceholderData} className={`flex flex-col gap-5.25 transition-opacity ${q.isPlaceholderData ? "opacity-60" : ""}`}>
          <Body s={s} />
        </div>
      )}
    </main>
  );
}

function Body({ s }: { s: Stats }) {
  const totals = s.events_by_kind;
  return (
    <>
      <p className="m-0 text-[16px]">
        {t(`Depuis le ${date(s.since)} : ${num(s.arrivals)} ${s.arrivals === 1 ? "arrivée suivie" : "arrivées suivies"} à IST et SAW,`, `Since ${date(s.since)}: ${num(s.arrivals)} ${s.arrivals === 1 ? "arrival" : "arrivals"} tracked at IST and SAW,`)} {count(totals.attente, "attente")},{" "}
        {count(totals.tour, "tour")} {t("et", "and")} {count(totals.remise_des_gaz, "remise_des_gaz")}.
      </p>
      <Card className="md:p-8.5">
        <Hours s={s} />
      </Card>
      <div className="grid grid-cols-1 items-start gap-8.5 pt-3.25 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-8.5">
          <section className="flex min-w-0 flex-col gap-3.25">
            <div className="flex flex-wrap items-center justify-between gap-x-5.25 gap-y-2">
              <H2>{t("Minutes en boucle ou en remise des gaz", "Minutes in loops or go-arounds")}</H2>
              <p className="m-0 flex gap-3.25">
                <AirportKey code="IST" />
                <AirportKey code="SAW" />
              </p>
            </div>
            <Days s={s} />
          </section>
          <section className="flex min-w-0 flex-col gap-3.25">
            <H2>{t("Ce qui va avec les attentes", "What goes with holds")}</H2>
            <Correlations s={s} />
          </section>
        </div>
        <section className="flex min-w-0 flex-col gap-3.25">
          <div className="flex flex-wrap items-center justify-between gap-x-5.25 gap-y-2">
            <H2>{t("Les plus longues", "The longest")}</H2>
            <p className="m-0 flex flex-wrap gap-x-3.25 gap-y-1.25 text-[14px]">
              {(["attente", "tour"] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-2">
                  <KindMark kind={k} />
                  {KIND[k].label}
                </span>
              ))}
            </p>
          </div>
          <Longest s={s} />
        </section>
      </div>
    </>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="m-0 rounded-xl border-2 border-dashed border-line p-5.25 text-center text-[15px] text-slate">{children}</p>;
}

/** Repère de couleur d'un aéroport. */
function AirportKey({ code, name }: { code: "IST" | "SAW"; name?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[14px] font-semibold">
      <span aria-hidden="true" className={`size-3 flex-none rounded-[3px] ${code === "IST" ? "bg-ist" : "bg-saw"}`} />
      {name ? `${code}, ${name}` : code}
    </span>
  );
}

const hourLabel = (h: number) => t(`${h} h`, `${h}:00`);

/** Les un ou deux jours qui font à eux seuls les deux tiers du pic ; vide si le pic est réparti. */
export function mainDays(peak: Stats["peak"]): { date: string; count: number }[] {
  if (!peak || peak.total < 5) return [];
  const few = peak.days.slice(0, 2);
  const enough = (d: typeof few) => d.reduce((n, x) => n + x.count, 0) >= (peak.total * 2) / 3;
  if (enough(few.slice(0, 1))) return few.slice(0, 1);
  return enough(few) ? few : [];
}

function peakTitle(peak: NonNullable<Stats["peak"]>, n: number): string {
  const [from, to] = [hourLabel(peak.hour), hourLabel((peak.hour + 1) % 24)];
  if (!n) return t(`Le plus d'attentes entre ${from} et ${to}`, `Most holds between ${from} and ${to}`);
  const evening = peak.hour >= 18;
  const fr = n === 1 ? (evening ? "à une soirée" : "à une journée") : evening ? "à deux soirées" : "à deux journées";
  const en = n === 1 ? (evening ? "one evening" : "one day") : evening ? "two evenings" : "two days";
  return t(`Un pic entre ${from} et ${to}, dû surtout ${fr}`, `A peak between ${from} and ${to}, mostly from ${en}`);
}

/** « les 27 et 28 décembre », « le 28 décembre ». */
function dayList(days: string[]): string {
  const sorted = [...days].sort();
  if (sorted.length === 1) return t(`le ${dayMonth(sorted[0])}`, `on ${dayMonth(sorted[0])}`);
  const same = sorted[0].slice(0, 7) === sorted[1].slice(0, 7);
  const first = same ? String(Number(sorted[0].slice(8))) : dayMonth(sorted[0]);
  return t(`les ${first} et ${dayMonth(sorted[1])}`, `on ${first} and ${dayMonth(sorted[1])}`);
}

const SPAN = 144; // hauteur de la plus grande barre, en pixels

/** Les 24 heures en miroir : IST monte, SAW descend, et le pic dit de quels jours il vient. */
function Hours({ s }: { s: Stats }) {
  const { IST, SAW } = s.by_hour;
  const totals = IST.map((v, h) => v + SAW[h]);
  const top = Math.max(...totals);
  if (!top) return <Empty>{t("Aucune attente ni aucun tour supplémentaire sur la période.", "No hold or extra orbit in this period.")}</Empty>;
  const max = Math.max(...IST, ...SAW);
  const unit = SPAN / max;
  const { peak } = s;
  const main = mainDays(peak);
  const label = `${t("Attentes et tours par heure :", "Holds and orbits by hour:")} ${totals.map((v, h) => (v ? t(`${h} h, ${IST[h]} à IST et ${SAW[h]} à SAW`, `${h}:00, ${IST[h]} at IST and ${SAW[h]} at SAW`) : "")).filter(Boolean).join(t(" ; ", "; "))}.`;
  // La barre du pic est découpée par jour, le plus chargé en haut
  const parts = (v: number, h: number, ap: "IST" | "SAW") => (peak && main.length && peak.hour === h && peak.airport === ap ? peak.days.map((d) => d.count) : [v]);
  const bar = (v: number, h: number, ap: "IST" | "SAW") => (
    <span className={`flex gap-0.5 ${ap === "IST" ? "flex-col justify-end" : "flex-col-reverse justify-end"}`} style={{ height: Math.max(...(ap === "IST" ? IST : SAW)) * unit }}>
      {v > 0 && parts(v, h, ap).map((n, i) => <span key={i} className={`block w-full min-h-0 ${ap === "IST" ? "bg-ist" : "bg-saw"}`} style={{ height: n * unit }} />)}
    </span>
  );
  return (
    <>
      <div className="flex flex-col gap-3.25 lg:flex-row lg:items-start lg:justify-between lg:gap-8.5">
        <div className="flex max-w-[760px] flex-col gap-2">
          <h2 className="m-0 font-display text-[24px] leading-tight font-semibold md:text-[28px]">{peak ? peakTitle(peak, main.length) : t("Attentes et tours par heure", "Holds and orbits by hour")}</h2>
          <p className="m-0 text-[15px] text-slate">
            {peak
              ? t(`${count2(peak.total)} à cette heure-là en ${s.days} jours`, `${count2(peak.total)} in that hour over ${s.days} days`)
              : t(`${count2(top)} au plus par heure en ${s.days} jours`, `${count2(top)} at most in an hour over ${s.days} days`)}
            {peak && main.length > 0 && t(`, dont ${main.reduce((n, d) => n + d.count, 0)} à ${peak.airport} ${dayList(main.map((d) => d.date))}`, `, ${main.reduce((n, d) => n + d.count, 0)} of them at ${peak.airport} ${dayList(main.map((d) => d.date))}`)}
            {t(". Heure de Turquie.", ". Turkish time.")}
          </p>
        </div>
        <p className="m-0 flex flex-wrap gap-x-5.25 gap-y-2 lg:flex-none lg:pt-2">
          <AirportKey code="IST" name="Istanbul" />
          <AirportKey code="SAW" name="Sabiha Gökçen" />
        </p>
      </div>
      <div className="relative mt-2">
        <div role="img" aria-label={label} className="grid grid-cols-24 gap-x-[3px] md:gap-x-2">
          {IST.map((v, h) => (
            <span key={h} className="flex min-w-0 flex-col" title={t(`${h} h : ${v} à IST, ${SAW[h]} à SAW`, `${h}:00: ${v} at IST, ${SAW[h]} at SAW`)}>
              {bar(v, h, "IST")}
              <span className={`flex h-8.5 items-center font-mono text-[12px] font-medium whitespace-nowrap text-slate md:text-[13px] ${h % 6 ? "max-md:invisible" : ""}`}>{h % 3 === 0 ? hourLabel(h) : ""}</span>
              {bar(SAW[h], h, "SAW")}
            </span>
          ))}
        </div>
        {peak && main.length > 0 && <PeakNote s={s} peak={peak} />}
      </div>
    </>
  );
}

const count2 = (n: number) => t(`${num(n)} ${n > 1 ? "attentes ou tours" : "attente ou tour"}`, `${num(n)} ${n > 1 ? "holds or orbits" : "hold or orbit"}`);

/** Le détail du pic, à côté de sa barre, quand les heures voisines laissent la place. */
function PeakNote({ s, peak }: { s: Stats; peak: NonNullable<Stats["peak"]> }) {
  if (peak.airport !== "IST") return null; // les barres de SAW descendent : pas de place à côté, la phrase suffit
  const before = peak.hour >= 12;
  const near = s.by_hour.IST.filter((_, h) => (before ? h < peak.hour && h >= peak.hour - 8 : h > peak.hour && h <= peak.hour + 8));
  if (Math.max(...near) / peak.count > 0.35) return null;
  const shown = peak.days.slice(0, 3);
  const rest = peak.count - shown.reduce((n, d) => n + d.count, 0);
  return (
    <p
      className={`pointer-events-none absolute top-0 m-0 flex flex-col text-[13px] leading-[19px] text-slate md:text-[14px] md:leading-[21px] ${before ? "items-end pr-2" : "items-start pl-2"}`}
      style={before ? { right: `${((24 - peak.hour) / 24) * 100}%` } : { left: `${((peak.hour + 1) / 24) * 100}%` }}
    >
      <span className="font-semibold text-ink">{t(`${peak.count} à ${peak.airport}`, `${peak.count} at ${peak.airport}`)}</span>
      {shown.map((d) => (
        <span key={d.date}>{t(`${dayAbbr(d.date)} : ${d.count}`, `${dayAbbr(d.date)}: ${d.count}`)}</span>
      ))}
      {rest > 0 && <span>{t(`autres jours : ${rest}`, `other days: ${rest}`)}</span>}
    </p>
  );
}

/** Le serveur nomme les conditions en français ; en anglais, on part de leur clé. */
function condition(c: Correlation): string {
  const seuil = c.label.match(/\d+/)?.[0];
  const anglais: Record<string, string> = {
    visibility: "Visibility below 1,500 m",
    crosswind: "Crosswind above 15 kt",
    busy: seuil ? `More than ${seuil} arrivals in the hour` : "Busiest hours",
    thunder: "Thunderstorm reported",
  };
  return t(c.label, anglais[c.key] ?? c.label);
}

function Correlations({ s }: { s: Stats }) {
  if (s.hours_observed < 24) return <Empty>{t(`Il faut au moins une journée d'arrivées pour comparer : ${s.hours_observed} heures observées pour l'instant.`, `At least a day of arrivals is needed to compare: ${s.hours_observed} hours observed so far.`)}</Empty>;
  const fmt = (v: number | null) => (v == null ? t("pas assez d'heures", "not enough hours") : num1(v));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[14px] md:text-[15px]">
        <thead>
          <tr className="text-left">
            <th scope="col" className="border-b-2 border-ink px-1 py-2 md:px-2">
              {t("Condition (METAR, trafic)", "Condition (METAR, traffic)")}
            </th>
            <th scope="col" className="border-b-2 border-ink px-1 py-2 md:px-2">
              {t("Attentes par heure", "Holds per hour")}
            </th>
            <th scope="col" className="border-b-2 border-ink px-1 py-2 md:px-2">
              {t("Les autres heures", "Other hours")}
            </th>
          </tr>
        </thead>
        <tbody>
          {s.correlations.map((c) => (
            <tr key={c.key}>
              <th scope="row" className="border-b border-rule px-1 py-3.25 text-left md:px-2 font-medium">
                {condition(c)} <span className="font-normal whitespace-nowrap text-slate">({c.hours_with} h)</span>
              </th>
              <td className="border-b border-rule px-1 py-3.25 font-mono md:px-2">{fmt(c.rate_with)}</td>
              <td className="border-b border-rule px-1 py-3.25 font-mono md:px-2">{fmt(c.rate_without)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="m-0 mt-2 text-[14px] text-slate">
        {t(`Sur ${s.hours_observed} heures avec au moins une arrivée. METAR d'aviationweather.gov, relevés à LTFM et LTFJ. Une association, pas une preuve de cause.`, `Over ${s.hours_observed} hours with at least one arrival. METARs from aviationweather.gov, for LTFM and LTFJ. An association, not proof of a cause.`)}
      </p>
    </div>
  );
}

function Days({ s }: { s: Stats }) {
  if (!s.days_list.length) return <Empty>{t("Aucune arrivée enregistrée sur la période.", "No arrival recorded in this period.")}</Empty>;
  const max = Math.max(1, ...s.days_list.map((d) => d.lost_minutes.IST + d.lost_minutes.SAW));
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {s.days_list.map((d) => {
        const total = d.lost_minutes.IST + d.lost_minutes.SAW;
        const today = d.date === s.today.date;
        return (
          <li key={d.date} className="grid grid-cols-[48px_minmax(0,1fr)_72px] items-center gap-x-3.25 text-[14px]">
            <span className="font-mono">{shortDate(d.date + "T12:00:00Z")}</span>
            {today && !total ? (
              <span className="text-slate">{t("Journée en cours", "Day in progress")}</span>
            ) : (
              <span className="flex h-4 gap-0.5 overflow-hidden rounded bg-rule" title={t(`IST ${num(d.lost_minutes.IST)} min, SAW ${num(d.lost_minutes.SAW)} min`, `IST ${num(d.lost_minutes.IST)} min, SAW ${num(d.lost_minutes.SAW)} min`)}>
                <span className="bg-ist" style={{ width: `${(d.lost_minutes.IST / max) * 100}%` }} />
                <span className="bg-saw" style={{ width: `${(d.lost_minutes.SAW / max) * 100}%` }} />
              </span>
            )}
            <span className="text-right font-mono">{num(total)} min</span>
            {today && total > 0 && <span className="col-start-2 text-[13px] text-slate">{t("Journée en cours", "Day in progress")}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** Le trait de la carte : plein pour une attente, en tirets pour un tour. */
function KindMark({ kind }: { kind: "attente" | "tour" }) {
  return <span aria-hidden="true" className={`inline-block w-5.25 flex-none ${kind === "attente" ? "h-1 bg-hold" : "border-t-[3px] border-dashed border-turn"}`} />;
}

function Longest({ s }: { s: Stats }) {
  if (!s.longest.length) return <Empty>{t("Aucune attente ni aucun tour supplémentaire sur la période.", "No hold or extra orbit in this period.")}</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px] md:text-[15px]">
        <thead>
          <tr className="text-left">
            {t(["Vol", "Aéroport", "Jour", "Durée", "Boucles"], ["Flight", "Airport", "Day", "Length", "Loops"]).map((h, i) => (
              <th key={h} scope="col" className={`border-b-2 border-ink px-1 py-2 md:px-2 ${i === 4 ? "max-md:hidden" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono">
          {s.longest.map((e) => (
            <tr key={e.id}>
              <td className="border-b border-rule px-1 py-3.25 md:px-2">
                <Link to={`/evenement/${e.id}`} className="inline-flex items-center gap-2 font-semibold whitespace-nowrap no-underline md:gap-3.25">
                  <KindMark kind={e.kind === "attente" ? "attente" : "tour"} />
                  <span className="sr-only">{KIND[e.kind].label} </span>
                  <span className="underline underline-offset-3">{e.callsign || "?"}</span>
                </Link>
              </td>
              <td className="border-b border-rule px-1 py-3.25 md:px-2">{e.airport}</td>
              <td className="border-b border-rule px-1 py-3.25 md:px-2">
                {shortDate(e.start)}, {time(e.start)}
              </td>
              <td className="border-b border-rule px-1 py-3.25 whitespace-nowrap md:px-2">{minutes(e.minutes)}</td>
              <td className="border-b border-rule px-1 py-3.25 max-md:hidden md:px-2">{e.loops}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
