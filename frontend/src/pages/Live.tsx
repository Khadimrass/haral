import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Featured } from "../components/Featured";
import { BoneCard, H2, Loading, Problem } from "../components/Layout";
import { Legend, MapView } from "../components/Map";
import { MorphLink } from "../components/MorphLink";
import { api, type EventItem } from "../lib/api";
import { KIND, minutes, summary, time } from "../lib/format";
import { t } from "../lib/langue";

const AREA = { lat0: 40.72, lat1: 41.95, lon0: 28.2, lon1: 29.9 };

export function Live() {
  const live = useQuery({ queryKey: ["live"], queryFn: api.live, refetchInterval: 60_000 });
  const events = useQuery({ queryKey: ["events", 24], queryFn: () => api.events(24), refetchInterval: 5 * 60_000 });
  const health = useQuery({ queryKey: ["health"], queryFn: api.health, staleTime: 5 * 60_000 });
  const [pointed, setPointed] = useState<number>();
  const list = events.data ?? [];

  return (
    <main id="contenu" className="mx-auto flex w-full max-w-[1344px] flex-col gap-8.5 px-5.25 pt-8.5 pb-13.75 lg:px-13.75 md:pt-8.5">
      <div className="flex flex-wrap items-end gap-x-8.5 gap-y-3.25">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-2">
          <p className="m-0 font-mono text-[13px] text-slate">
            {live.data ? t(`Avions en vol à ${time(live.data.time)}, événements des dernières 24 heures`, `Aircraft in the air at ${time(live.data.time)}, events of the last 24 hours`) : t("Avions en vol, événements des dernières 24 heures", "Aircraft in the air, events of the last 24 hours")}
          </p>
          <h1 className="masked m-0 font-display text-[32px] leading-[1.1] font-semibold tracking-[-0.02em] md:text-[44px]">{t("Qui tourne en rond au‑dessus d'Istanbul", "Who is circling over Istanbul")}</h1>
          <p className="m-0 max-w-[720px] text-[17px] leading-relaxed">
            {t("Avant d'atterrir, un avion peut devoir attendre son tour en décrivant des boucles, l'hippodrome. Haral repère ces attentes à partir des positions réelles des avions.", "Before landing, an aircraft may have to wait its turn by flying loops, known as a holding pattern. Haral spots these holds from real aircraft positions.")}
          </p>
        </div>
      </div>

      <Featured events={list} pending={events.isPending} />

      <Figures events={events.data} error={events.isError} />

      <div className="flex flex-wrap items-center justify-between gap-x-8.5 gap-y-2">
        <H2>{t("Le ciel d'Istanbul en ce moment", "The sky over Istanbul right now")}</H2>
        <Legend />
      </div>
      <div className="grid items-start gap-8.5 lg:grid-cols-[minmax(0,21fr)_minmax(0,13fr)] lg:gap-5.25">
        <section aria-label={t("Carte", "Map")} className="overflow-hidden rounded-2xl border border-line lg:sticky lg:top-3.25">
          <MapView
            bounds={AREA}
            height={760}
            events={list}
            aircraft={live.data?.aircraft}
            highlight={pointed}
            label={t(`Carte d'Istanbul : ${live.data?.aircraft.length ?? 0} avions en vol et ${list.length} événements en 24 heures`, `Map of Istanbul: ${live.data?.aircraft.length ?? 0} aircraft in the air and ${list.length} events in 24 hours`)}
          />
          {live.isError && <p className="m-0 bg-white px-5.25 py-2 text-[14px] text-slate">{t("Positions en direct indisponibles :", "Live positions unavailable:")} {(live.error as Error).message}</p>}
        </section>
        <section aria-labelledby="ev" className="flex flex-col gap-3.25">
          <h3 id="ev" className="sr-only">{t("Événements des dernières 24 heures", "Events of the last 24 hours")}</h3>
          {events.isPending && (
            <Loading text={t("Chargement des événements…", "Loading events…")}>
              {[0, 1, 2, 3].map((i) => (
                <BoneCard key={i} />
              ))}
            </Loading>
          )}
          {events.isError && <Problem error={events.error} onRetry={() => events.refetch()} />}
          {events.data && list.length === 0 && (
            <p className="m-0 rounded-xl border border-rule bg-white p-5.25 text-[15px] leading-relaxed">
              {t("Aucune attente, aucun tour supplémentaire, aucune remise des gaz détectés ces dernières 24 heures.", "No hold, extra orbit or go-around detected in the last 24 hours.")}
              {health.data?.collector ? t(` Dernières données enregistrées à ${time(health.data.collector.saved_at)}.`, ` Latest data saved at ${time(health.data.collector.saved_at)}.`) : ""}
            </p>
          )}
          {list.slice(0, 8).map((e) => (
            <EventCard key={e.id} e={e} onPoint={setPointed} />
          ))}
          {list.length > 8 && <p className="m-0 text-[14px] text-slate">{t(`Et ${list.length - 8} autres, sur la carte.`, `And ${list.length - 8} more, on the map.`)}</p>}
        </section>
      </div>
    </main>
  );
}

/** Le bilan des 24 dernières heures, tiré de la même liste que la carte : jamais vide à minuit. */
function Figures({ events, error }: { events?: EventItem[]; error: boolean }) {
  if (error) return null;
  const around = events?.filter((e) => e.kind === "remise_des_gaz") ?? [];
  const held = (events?.length ?? 0) - around.length;
  const at = (ap: string) => around.filter((e) => e.airport === ap).length;
  const longest = events?.length ? events.reduce((a, b) => (b.minutes > a.minutes ? b : a)) : undefined;
  const ready = events !== undefined;
  const where = around.length ? t(`, ${at("IST")} à IST et ${at("SAW")} à SAW`, `, ${at("IST")} at IST and ${at("SAW")} at SAW`) : "";
  return (
    <section aria-labelledby="chiffres" className="flex flex-col gap-3.25">
      <H2 id="chiffres">{t("Dernières 24 heures en chiffres", "The last 24 hours in figures")}</H2>
      <div className="grid grid-cols-2 gap-3.25 lg:grid-cols-4">
        <Stat big={ready ? String(around.length) : undefined} small={(around.length === 1 ? t("remise des gaz", "go-around") : t("remises des gaz", "go-arounds")) + where} />
        <Stat big={ready ? String(held) : undefined} small={held > 1 ? t("attentes ou tours supplémentaires", "holds or extra orbits") : t("attente ou tour supplémentaire", held === 1 ? "hold or extra orbit" : "holds or extra orbits")} />
        <Stat big={ready ? `${Math.round((events ?? []).reduce((n, e) => n + e.minutes, 0))} min` : undefined} small={t("passées en boucle ou en remise des gaz", "spent in loops or go-arounds")} />
        <Stat big={ready ? (longest ? minutes(longest.minutes) : t("aucune", "none")) : undefined} small={longest ? t(`la plus longue, ${longest.callsign || "vol sans indicatif"} vers ${longest.airport}`, `the longest, ${longest.callsign || "flight with no callsign"} to ${longest.airport}`) : t("attente, tour ou remise des gaz", "hold, orbit or go-around")} />
      </div>
    </section>
  );
}

function Stat({ big, small }: { big?: string; small: string }) {
  return (
    <div className="flex flex-col gap-1.25 rounded-2xl border border-rule bg-white px-5.25 py-3.25">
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
        {e.callsign || t("Vol sans indicatif", "Flight with no callsign")} <span className="font-medium text-slate">{t("vers", "to")} {e.airport}</span>
      </span>
      <span className="text-[15px] leading-snug">{summary(e)}</span>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3.25 gap-y-1.25 text-[14px] text-slate">
        <span>
          {e.kind === "remise_des_gaz" ? t(`Atterrissage ${minutes(e.minutes)} plus tard`, `Landed ${minutes(e.minutes)} later`) : t(`${minutes(e.minutes)} en boucle`, `${minutes(e.minutes)} in loops`)}
          {e.runway ? t(`, piste ${e.runway}`, `, runway ${e.runway}`) : ""}.
        </span>
        <span className="font-semibold text-ink underline underline-offset-3">{t("Voir le vol en 3D", "See the flight in 3D")}</span>
      </span>
    </MorphLink>
  );
}
