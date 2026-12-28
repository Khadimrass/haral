import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Featured } from "../components/Featured";
import { BoneCard, H2, Loading, Problem } from "../components/Layout";
import { Legend, MapView } from "../components/Map";
import { MorphLink } from "../components/MorphLink";
import { api, type EventItem } from "../lib/api";
import { KIND, date, minutes, num1, summary, time } from "../lib/format";

const AREA = { lat0: 40.72, lat1: 41.95, lon0: 28.2, lon1: 29.9 };

export function Live() {
  const live = useQuery({ queryKey: ["live"], queryFn: api.live, refetchInterval: 60_000 });
  const events = useQuery({ queryKey: ["events", 24], queryFn: () => api.events(24), refetchInterval: 5 * 60_000 });
  const stats = useQuery({ queryKey: ["stats", 1], queryFn: () => api.stats(1), refetchInterval: 5 * 60_000 });
  const health = useQuery({ queryKey: ["health"], queryFn: api.health, staleTime: 5 * 60_000 });
  const [pointed, setPointed] = useState<number>();
  const list = events.data ?? [];
  const today = stats.data?.today;

  return (
    <main id="contenu" className="mx-auto flex w-full max-w-[1344px] flex-col gap-8.5 px-5.25 pt-8.5 pb-13.75 md:px-13.75 md:pt-8.5">
      <div className="flex flex-wrap items-end gap-x-8.5 gap-y-3.25">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-2">
          <p className="m-0 font-mono text-[13px] text-slate">
            {live.data ? `Avions en vol à ${time(live.data.time)}, événements des dernières 24 heures` : "Avions en vol, événements des dernières 24 heures"}
          </p>
          <h1 className="masked m-0 font-display text-[32px] leading-[1.1] font-semibold tracking-[-0.02em] md:text-[44px]">Qui tourne en rond au‑dessus d'Istanbul</h1>
          <p className="m-0 max-w-[720px] text-[17px] leading-relaxed">
            Avant d'atterrir, un avion peut devoir attendre son tour en décrivant des boucles, l'hippodrome. Haral repère ces attentes à partir des positions réelles des avions.
          </p>
        </div>
      </div>

      <Featured events={list} pending={events.isPending} />

      <div className="flex flex-wrap items-center justify-between gap-x-8.5 gap-y-2">
        <H2>Le ciel d'Istanbul en ce moment</H2>
        <Legend />
      </div>
      <div className="grid items-start gap-8.5 lg:grid-cols-[minmax(0,21fr)_minmax(0,13fr)] lg:gap-5.25">
        <section aria-label="Carte" className="overflow-hidden rounded-2xl border border-line lg:sticky lg:top-3.25">
          <MapView
            bounds={AREA}
            height={760}
            events={list}
            aircraft={live.data?.aircraft}
            highlight={pointed}
            label={`Carte d'Istanbul : ${live.data?.aircraft.length ?? 0} avions en vol et ${list.length} événements en 24 heures`}
          />
          {live.isError && <p className="m-0 bg-white px-5.25 py-2 text-[14px] text-slate">Positions en direct indisponibles : {(live.error as Error).message}</p>}
        </section>
        <section aria-labelledby="ev" className="flex flex-col gap-3.25">
          <H2 id="ev">Dernières 24 heures</H2>
          {events.isPending && (
            <Loading text="Chargement des événements…">
              {[0, 1, 2, 3].map((i) => (
                <BoneCard key={i} />
              ))}
            </Loading>
          )}
          {events.isError && <Problem error={events.error} onRetry={() => events.refetch()} />}
          {events.data && list.length === 0 && (
            <p className="m-0 rounded-xl border border-rule bg-white p-5.25 text-[15px] leading-relaxed">
              Aucune attente, aucun tour supplémentaire, aucune remise des gaz détectés ces dernières 24 heures.
              {health.data?.collector ? ` Dernières données enregistrées à ${time(health.data.collector.saved_at)}.` : ""}
            </p>
          )}
          {list.slice(0, 8).map((e) => (
            <EventCard key={e.id} e={e} onPoint={setPointed} />
          ))}
          {list.length > 8 && <p className="m-0 text-[14px] text-slate">Et {list.length - 8} autres, sur la carte.</p>}
        </section>
      </div>

      <section aria-label="Aujourd'hui" className="grid grid-cols-2 gap-3.25 md:grid-cols-4 md:gap-3.25">
        <Stat big={today ? String(today.events.IST) : undefined} small="attentes et tours aujourd'hui à IST" />
        <Stat big={today ? String(today.events.SAW) : undefined} small="attentes et tours aujourd'hui à SAW" />
        <Stat big={today ? `${num1(today.lost_minutes)} min` : undefined} small="passées en boucle ou en remise des gaz" />
        <Stat big={today ? (today.busiest_hour != null ? `${today.busiest_hour} h` : "aucune") : undefined} small="heure avec le plus d'attentes" />
      </section>
      {stats.data && <p className="m-0 -mt-3.25 text-[13px] text-slate">Journée du {date(stats.data.today.date + "T12:00:00Z")}, heure de Turquie.</p>}
    </main>
  );
}

function Stat({ big, small }: { big?: string; small: string }) {
  return (
    <div className="flex flex-col gap-1.25 rounded-2xl border border-rule bg-white px-5.25 py-3.25 md:px-5.25">
      {big === undefined ? <span className="bone" style={{ width: 55, height: 34 }} /> : <span className="font-display text-[26px] leading-[34px] font-semibold md:text-[32px]">{big}</span>}
      <span className="text-[14px] text-slate md:text-[15px]">{small}</span>
    </div>
  );
}

export function EventCard({ e, onPoint }: { e: EventItem; onPoint?: (id: number | undefined) => void }) {
  const k = KIND[e.kind];
  return (
    <MorphLink to={`/evenement/${e.id}`} grow="a" into=".evenement" onMouseEnter={() => onPoint?.(e.id)} onMouseLeave={() => onPoint?.(undefined)} onFocus={() => onPoint?.(e.id)} onBlur={() => onPoint?.(undefined)} className="act flex flex-col gap-2 rounded-xl border border-rule bg-white px-5.25 py-3.25 no-underline hover:border-ink">
      <span className="flex items-center gap-2">
        <span className="size-3 flex-none rounded-full" style={{ background: k.color }} />
        <span className="font-display text-[16px] font-semibold">{k.label}</span>
        <span className="ml-auto font-mono text-[13px] whitespace-nowrap text-slate">
          {time(e.start)}
          {e.kind !== "remise_des_gaz" ? ` → ${time(e.end)}` : ""}
        </span>
      </span>
      <span className="font-mono text-[16px] font-semibold">
        {e.callsign || "Vol sans indicatif"} <span className="font-medium text-slate">vers {e.airport}</span>
      </span>
      <span className="text-[15px] leading-snug">{summary(e)}</span>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3.25 gap-y-1.25 text-[14px] text-slate">
        <span>
          {e.kind === "remise_des_gaz" ? `Atterrissage ${minutes(e.minutes)} plus tard` : `${minutes(e.minutes)} en boucle`}
          {e.runway ? `, piste ${e.runway}` : ""}.
        </span>
        <span className="font-semibold text-ink underline underline-offset-3">Voir le vol en 3D</span>
      </span>
    </MorphLink>
  );
}
