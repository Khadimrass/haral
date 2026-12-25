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
        <h1 className="masked m-0 font-display text-[30px] leading-[1.12] font-bold tracking-[-0.02em] md:text-[40px]">Quand et pourquoi les avions attendent</h1>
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
            {[0, 1, 2, 3].map((i) => (
              <BoneCard key={i} lines={2} tall={144} />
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
      <div className="grid grid-cols-1 gap-5.25 lg:grid-cols-2">
        <Card>
          <H2>Attentes et tours par heure de la journée</H2>
          <Hours s={s} />
        </Card>
        <Card>
          <H2>Ce qui va avec les attentes</H2>
          <Correlations s={s} />
        </Card>
        <Card>
          <H2>Minutes passées en boucle ou en remise des gaz, par jour</H2>
          <Days s={s} />
        </Card>
        <Card>
          <H2>Les plus longues</H2>
          <Longest s={s} />
        </Card>
      </div>
    </>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="m-0 rounded-xl border-2 border-dashed border-line p-5.25 text-center text-[15px] text-slate">{children}</p>;
}

function Hours({ s }: { s: S }) {
  const max = Math.max(1, ...s.by_hour.IST, ...s.by_hour.SAW);
  if (max === 1 && ![...s.by_hour.IST, ...s.by_hour.SAW].some(Boolean)) return <Empty>Aucune attente ni aucun tour supplémentaire sur la période.</Empty>;
  const W = 620;
  const H = 220;
  const bw = (W - 40) / 24;
  const y = (v: number) => (v / max) * (H - 50);
  return (
    <>
      <svg role="img" aria-label="Nombre d'attentes et de tours par heure, IST et SAW" viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full">
        {s.by_hour.IST.map((v, h) => (
          <g key={h}>
            <rect x={30 + h * bw} y={H - 28 - y(v)} width={bw / 2 - 1} height={y(v)} fill="#D9622B">
              <title>{`${h} h, IST : ${v}`}</title>
            </rect>
            <rect x={30 + h * bw + bw / 2} y={H - 28 - y(s.by_hour.SAW[h])} width={bw / 2 - 1} height={y(s.by_hour.SAW[h])} fill="#427DE1">
              <title>{`${h} h, SAW : ${s.by_hour.SAW[h]}`}</title>
            </rect>
            {h % 3 === 0 && (
              <text x={30 + h * bw + bw / 2} y={H - 8} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="12" fill="#4B526A">
                {String(h).padStart(2, "0")}
              </text>
            )}
          </g>
        ))}
        <path d={`M30 ${H - 28}H${W - 10}`} stroke="#C7CDDE" />
        <text x="30" y="14" fontFamily="JetBrains Mono, monospace" fontSize="12" fill="#4B526A">
          max {max}
        </text>
      </svg>
      <p className="m-0 flex gap-5.25 text-[14px]">
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-hold" />
          IST
        </span>
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-turn" />
          SAW
        </span>
        <span className="text-slate">Heure de Turquie</span>
      </p>
    </>
  );
}

function Correlations({ s }: { s: S }) {
  if (s.hours_observed < 24) return <Empty>Il faut au moins une journée d'arrivées pour comparer : {s.hours_observed} heures observées pour l'instant.</Empty>;
  const fmt = (v: number | null) => (v == null ? "pas assez d'heures" : num1(v));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[460px] border-collapse text-[15px]">
        <thead>
          <tr className="text-left">
            <th scope="col" className="border-b-2 border-ink px-2 py-2">
              Condition (METAR, trafic)
            </th>
            <th scope="col" className="border-b-2 border-ink px-2 py-2">
              Attentes par heure
            </th>
            <th scope="col" className="border-b-2 border-ink px-2 py-2">
              Les autres heures
            </th>
          </tr>
        </thead>
        <tbody>
          {s.correlations.map((c) => (
            <tr key={c.key}>
              <th scope="row" className="border-b border-rule px-2 py-3.25 text-left font-medium">
                {c.label} <span className="font-normal text-slate">({c.hours_with} h)</span>
              </th>
              <td className="border-b border-rule px-2 py-3.25 font-mono">{fmt(c.rate_with)}</td>
              <td className="border-b border-rule px-2 py-3.25 font-mono">{fmt(c.rate_without)}</td>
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
      <table className="w-full min-w-[480px] border-collapse text-[15px]">
        <thead>
          <tr className="text-left">
            {["Vol", "Aéroport", "Jour", "Durée", "Boucles"].map((h) => (
              <th key={h} scope="col" className="border-b-2 border-ink px-2 py-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono">
          {s.longest.map((e) => (
            <tr key={e.id}>
              <td className="border-b border-rule px-2 py-3.25">
                <Link to={`/evenement/${e.id}`}>{e.callsign || "?"}</Link>
              </td>
              <td className="border-b border-rule px-2 py-3.25">{e.airport}</td>
              <td className="border-b border-rule px-2 py-3.25">
                {shortDate(e.start)}, {time(e.start)}
              </td>
              <td className="border-b border-rule px-2 py-3.25">{minutes(e.minutes)}</td>
              <td className="border-b border-rule px-2 py-3.25">{e.loops}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
