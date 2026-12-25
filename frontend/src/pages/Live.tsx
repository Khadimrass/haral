import { useQuery } from "@tanstack/react-query";
import { H2, Loading, Problem } from "../components/Layout";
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
  const list = events.data ?? [];
  const today = stats.data?.today;

  return (
    <main id="contenu" className="mx-auto flex w-full max-w-[1344px] flex-col gap-8 px-4 pt-8 pb-12 md:px-12 md:pt-8">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-2">
          <p className="m-0 font-mono text-[13px] text-slate">
            {live.data ? `Avions en vol à ${time(live.data.time)}, événements des dernières 24 heures` : "Avions en vol, événements des dernières 24 heures"}
          </p>
          <h1 className="masked m-0 font-display text-[32px] leading-[1.1] font-bold tracking-[-0.02em] md:text-[44px]">Qui tourne en rond au‑dessus d'Istanbul</h1>
          <p className="m-0 max-w-[720px] text-[17px] leading-relaxed">
            Avant d'atterrir, un avion peut devoir attendre son tour en décrivant des boucles, l'hippodrome. Haral repère ces attentes à partir des positions réelles des avions.
          </p>
        </div>
        <Legend />
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="Carte" className="min-w-0 flex-[999_1_640px] overflow-hidden rounded-2xl border border-line">
          <MapView
            bounds={AREA}
            height={760}
            events={list}
            aircraft={live.data?.aircraft}
            label={`Carte d'Istanbul : ${live.data?.aircraft.length ?? 0} avions en vol et ${list.length} événements en 24 heures`}
          />
          {live.isError && <p className="m-0 bg-white px-4 py-2 text-[14px] text-slate">Positions en direct indisponibles : {(live.error as Error).message}</p>}
        </section>
        <section aria-labelledby="ev" className="flex flex-[1_1_340px] flex-col gap-3">
          <H2 id="ev">Dernières 24 heures</H2>
          {events.isPending && <Loading text="Chargement des événements…" />}
          {events.isError && <Problem error={events.error} onRetry={() => events.refetch()} />}
          {events.data && list.length === 0 && (
            <p className="m-0 rounded-xl border border-rule bg-white p-4 text-[15px] leading-relaxed">
              Aucune attente, aucun tour supplémentaire, aucune remise des gaz détectés ces dernières 24 heures.
              {health.data?.collector ? ` Dernières données enregistrées à ${time(health.data.collector.saved_at)}.` : ""}
            </p>
          )}
          {list.slice(0, 8).map((e) => (
            <EventCard key={e.id} e={e} />
          ))}
          {list.length > 8 && <p className="m-0 text-[14px] text-slate">Et {list.length - 8} autres, sur la carte.</p>}
        </section>
      </div>

      <section aria-label="Aujourd'hui" className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        <Stat big={today ? String(today.events.IST) : "…"} small="attentes et tours aujourd'hui à IST" />
        <Stat big={today ? String(today.events.SAW) : "…"} small="attentes et tours aujourd'hui à SAW" />
        <Stat big={today ? `${num1(today.lost_minutes)} min` : "…"} small="passées en boucle ou en remise des gaz" />
        <Stat big={today ? (today.busiest_hour != null ? `${today.busiest_hour} h` : "aucune") : "…"} small="heure avec le plus d'attentes" />
      </section>
      {stats.data && <p className="m-0 -mt-3 text-[13px] text-slate">Journée du {date(stats.data.today.date + "T12:00:00Z")}, heure de Turquie.</p>}
    </main>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-rule bg-white px-4 py-4 md:px-6">
      <span className="font-display text-[26px] leading-none font-bold md:text-[32px]">{big}</span>
      <span className="text-[14px] text-slate md:text-[15px]">{small}</span>
    </div>
  );
}

export function EventCard({ e }: { e: EventItem }) {
  const k = KIND[e.kind];
  return (
    <MorphLink to={`/evenement/${e.id}`} grow="a" into=".evenement" className="flex flex-col gap-2 rounded-xl border border-rule bg-white px-4 py-4 no-underline hover:border-line">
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
      <span className="text-[14px] text-slate">
        {e.kind === "remise_des_gaz" ? `Atterrissage ${minutes(e.minutes)} plus tard` : `${minutes(e.minutes)} en boucle`}
        {e.runway ? `, piste ${e.runway}` : ""}.
      </span>
    </MorphLink>
  );
}
