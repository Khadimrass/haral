import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { BoneCard, Card, H2, Loading, Problem } from "../components/Layout";
import { api, type Stats as S } from "../lib/api";
import { count, date, minutes, num, num1, shortDate, time } from "../lib/format";

const PERIODS = [7, 30] as const;

export default function Stats() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(7);
  const q = useQuery({ queryKey: ["stats", days], queryFn: () => api.stats(days), placeholderData: keepPreviousData });
  const s = q.data;
  return (
    <main id="contenu" className="mx-auto flex w-full max-w-[1344px] flex-col gap-5.25 px-5.25 pt-8.5 pb-13.75 md:px-13.75 md:pt-8.5">
      <div className="flex flex-col gap-2">
        <h1 className="masked m-0 font-display text-[30px] leading-[1.12] font-semibold tracking-[-0.02em] md:text-[40px]">Quand et pourquoi les avions attendent</h1>
        <p className="m-0 max-w-[760px] text-[17px] leading-relaxed">Les événements détectés, croisés avec la météo de l'aéroport et le nombre d'arrivées.</p>
      </div>
      <div role="group" aria-label="Période" className="inline-flex self-start rounded-xl border border-line bg-white p-1.25 text-[15px] font-semibold">
        {PERIODS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={days === d}
            onClick={() => setDays(d)}
            className={`act min-h-11 cursor-pointer rounded-lg border-0 px-5.25 ${days === d ? "bg-night text-white" : "bg-transparent text-slate hover:text-ink"}`}
          >
            {d} derniers jours
          </button>
        ))}
      </div>
      {q.isPending && (
        <Loading text="Calcul des statistiques…">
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

function Body({ s }: { s: S }) {
  const totals = s.events_by_kind;
  return (
    <>
      <p className="m-0 text-[16px]">
        Depuis le {date(s.since)} : {num(s.arrivals)} {s.arrivals === 1 ? "arrivée suivie" : "arrivées suivies"} à IST et SAW, {count(totals.attente, "attente")},{" "}
        {count(totals.tour, "tour")} et {count(totals.remise_des_gaz, "remise_des_gaz")}.
      </p>
      <Card className="md:p-8.5">
        <Hours s={s} />
      </Card>
      <div className="grid grid-cols-1 gap-8.5 pt-3.25 lg:grid-cols-[minmax(0,13fr)_minmax(0,21fr)]">
        <section className="flex min-w-0 flex-col gap-3.25">
          <H2>Minutes en boucle ou en remise des gaz</H2>
          <Days s={s} />
        </section>
        <div className="flex min-w-0 flex-col gap-8.5">
          <section className="flex min-w-0 flex-col gap-3.25">
            <H2>Les plus longues</H2>
            <Longest s={s} />
          </section>
          <section className="flex min-w-0 flex-col gap-3.25">
            <H2>Ce qui va avec les attentes</H2>
            <Correlations s={s} />
          </section>
        </div>
      </div>
    </>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="m-0 rounded-xl border-2 border-dashed border-line p-5.25 text-center text-[15px] text-slate">{children}</p>;
}

/** Les 24 heures en miroir : IST monte, SAW descend, l'heure du pic est en toutes lettres. */
function Hours({ s }: { s: S }) {
  const { IST, SAW } = s.by_hour;
  const totals = IST.map((v, h) => v + SAW[h]);
  const top = Math.max(...totals);
  if (!top) return <Empty>Aucune attente ni aucun tour supplémentaire sur la période.</Empty>;
  const max = Math.max(...IST, ...SAW);
  const peaks = totals.flatMap((v, h) => (v === top ? [h] : [])); // plusieurs heures peuvent être à égalité
  const peak = peaks[0];
  const label = `Attentes et tours par heure : ${totals.map((v, h) => (v ? `${h} h, ${IST[h]} à IST et ${SAW[h]} à SAW` : "")).filter(Boolean).join(" ; ")}.`;
  const bar = (v: number, h: number, up: boolean) => (
    <span className={`flex h-[110px] md:h-[144px] ${up ? "items-end" : "items-start"}`}>
      <span
        className={`block w-full ${up ? "rounded-t-[5px] bg-hold" : "rounded-b-[5px] bg-turn"} ${peaks.includes(h) ? "" : "opacity-55"}`}
        style={{ height: v ? `max(3px, ${(v / max) * 100}%)` : 0 }}
      />
    </span>
  );
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-8.5 gap-y-2">
        <h2 className="m-0 font-display text-[24px] leading-tight font-semibold md:text-[28px]">
          {peaks.length === 1 ? `Le plus d'attentes entre ${peak} h et ${(peak + 1) % 24} h` : "Attentes et tours par heure"}
        </h2>
        <p className="m-0 text-[15px] text-slate">
          {num(top)} {top > 1 ? "attentes ou tours" : "attente ou tour"} {peaks.length === 1 ? "à cette heure-là" : "au plus par heure"} en {s.days} jours, heure de Turquie
        </p>
      </div>
      <div className="mt-2 grid grid-cols-[34px_minmax(0,1fr)] items-center gap-x-2 text-[14px] font-semibold">
        <span className="self-end pb-2 text-[#b04a1c]">IST</span>
        <div role="img" aria-label={label} className="row-span-2 grid grid-cols-24 gap-x-[3px] md:gap-x-2">
          {IST.map((v, h) => (
            <span key={h} className="flex min-w-0 flex-col" title={`${h} h : ${v} à IST, ${SAW[h]} à SAW`}>
              {bar(v, h, true)}
              <span className={`flex h-8.5 items-center justify-center font-mono text-[12px] whitespace-nowrap ${peaks.length === 1 && h === peak ? "font-semibold text-ink" : "font-medium text-slate"}`}>
                {peaks.length === 1 && h === peak ? true : h % 3 === 0 && (peaks.length > 1 || Math.abs(h - peak) > 1) ? String(h).padStart(2, "0") : ""}
              </span>
              {bar(SAW[h], h, false)}
            </span>
          ))}
        </div>
        <span className="self-start pt-2 text-[#2f66c4]">SAW</span>
      </div>
    </>
  );
}

function Correlations({ s }: { s: S }) {
  if (s.hours_observed < 24) return <Empty>Il faut au moins une journée d'arrivées pour comparer : {s.hours_observed} heures observées pour l'instant.</Empty>;
  const fmt = (v: number | null) => (v == null ? "pas assez d'heures" : num1(v));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[14px] md:text-[15px]">
        <thead>
          <tr className="text-left">
            <th scope="col" className="border-b-2 border-ink px-1 py-2 md:px-2">
              Condition (METAR, trafic)
            </th>
            <th scope="col" className="border-b-2 border-ink px-1 py-2 md:px-2">
              Attentes par heure
            </th>
            <th scope="col" className="border-b-2 border-ink px-1 py-2 md:px-2">
              Les autres heures
            </th>
          </tr>
        </thead>
        <tbody>
          {s.correlations.map((c) => (
            <tr key={c.key}>
              <th scope="row" className="border-b border-rule px-1 py-3.25 text-left md:px-2 font-medium">
                {c.label} <span className="font-normal text-slate">({c.hours_with} h)</span>
              </th>
              <td className="border-b border-rule px-1 py-3.25 font-mono md:px-2">{fmt(c.rate_with)}</td>
              <td className="border-b border-rule px-1 py-3.25 font-mono md:px-2">{fmt(c.rate_without)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="m-0 mt-2 text-[14px] text-slate">
        Sur {s.hours_observed} heures avec au moins une arrivée. METAR d'aviationweather.gov, relevés à LTFM et LTFJ. Une association, pas une preuve de cause.
      </p>
    </div>
  );
}

function Days({ s }: { s: S }) {
  if (!s.days_list.length) return <Empty>Aucune arrivée enregistrée sur la période.</Empty>;
  const max = Math.max(1, ...s.days_list.map((d) => d.lost_minutes.IST + d.lost_minutes.SAW));
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {s.days_list.map((d) => {
        const total = d.lost_minutes.IST + d.lost_minutes.SAW;
        return (
          <li key={d.date} className="grid grid-cols-[56px_minmax(0,1fr)_72px] items-center gap-3.25 text-[14px]">
            <span className="font-mono">{shortDate(d.date + "T12:00:00Z")}</span>
            <span className="flex h-4 overflow-hidden rounded bg-rule" aria-hidden="true">
              <span className="bg-hold" style={{ width: `${(d.lost_minutes.IST / max) * 100}%` }} />
              <span className="bg-turn" style={{ width: `${(d.lost_minutes.SAW / max) * 100}%` }} />
            </span>
            <span className="text-right font-mono">{num(total)} min</span>
          </li>
        );
      })}
    </ul>
  );
}

function Longest({ s }: { s: S }) {
  if (!s.longest.length) return <Empty>Aucune attente ni aucun tour supplémentaire sur la période.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px] md:text-[15px]">
        <thead>
          <tr className="text-left">
            {["Vol", "Aéroport", "Jour", "Durée", "Boucles"].map((h) => (
              <th key={h} scope="col" className="border-b-2 border-ink px-1 py-2 md:px-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono">
          {s.longest.map((e) => (
            <tr key={e.id}>
              <td className="border-b border-rule px-1 py-3.25 md:px-2">
                <Link to={`/evenement/${e.id}`}>{e.callsign || "?"}</Link>
              </td>
              <td className="border-b border-rule px-1 py-3.25 md:px-2">{e.airport}</td>
              <td className="border-b border-rule px-1 py-3.25 md:px-2">
                {shortDate(e.start)}, {time(e.start)}
              </td>
              <td className="border-b border-rule px-1 py-3.25 md:px-2">{minutes(e.minutes)}</td>
              <td className="border-b border-rule px-1 py-3.25 md:px-2">{e.loops}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
