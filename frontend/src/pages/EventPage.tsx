import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AltitudeChart } from "../components/AltitudeChart";
import { BoneCard, Card, H2, Loading, Problem } from "../components/Layout";
import { Trajectory } from "../components/Trajectory";
import { api, type EventItem, type EventPage as Ev } from "../lib/api";
import { KIND, date, headline, minutes, num, side, summary, time } from "../lib/format";
import { t } from "../lib/langue";

function why(e: Ev): string {
  if (t(false, true)) {
    if (e.kind === "remise_des_gaz")
      return `Less than 20 km from the airport, the aircraft went down to ${e.alt_min != null ? `${num(e.alt_min)} m` : "low altitude"}, then climbed by more than 400 m instead of landing. The circuit that follows, to line up again, does not count as a loop.`;
    return `The aircraft's heading, computed from its positions, turned by more than 330° in under 15 minutes, ${e.loops === 1 ? "once" : `${e.loops} times in a row`}, in flight, below 7,000 m and within 120 km of the airport. ${e.loops >= 2 ? "Two loops or more: it is a hold." : "A single loop: it is an extra orbit."}`;
  }
  if (e.kind === "remise_des_gaz")
    return `À moins de 20 km de l'aéroport, l'avion est descendu à ${e.alt_min != null ? `${num(e.alt_min)} m` : "basse altitude"}, puis il est remonté de plus de 400 m au lieu de se poser. Le circuit qui suit, pour revenir dans l'axe, ne compte pas comme une boucle.`;
  const n = e.loops === 1 ? "une fois" : `${e.loops} fois de suite`;
  return `Le cap de l'avion, calculé à partir de ses positions, a tourné de plus de 330° en moins de 15 minutes, ${n}, en vol, sous 7 000 m et à moins de 120 km de l'aéroport. ${e.loops >= 2 ? "Deux boucles ou plus : c'est une attente." : "Une seule boucle : c'est un tour supplémentaire."}`;
}

export default function EventPage() {
  const { id = "" } = useParams();
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ["event", id],
    queryFn: () => api.event(id),
    // La carte a déjà l'essentiel de l'événement : la page s'ouvre tout de suite, la météo arrive ensuite.
    placeholderData: () => {
      const known = client.getQueryData<EventItem[]>(["events", 24])?.find((e) => String(e.id) === id);
      return known && { ...known, icao24: "", other_events: [], metar: null };
    },
  });
  const e = q.data;
  return (
    <main id="contenu" className="mx-auto flex w-full max-w-[1344px] flex-col gap-5.25 px-5.25 pt-8.5 pb-13.75 lg:px-13.75 md:pt-8.5">
      <Link to="/" className="act inline-flex min-h-12 items-center gap-2 self-start rounded-xl border-[1.5px] border-line bg-white px-5.25 font-semibold no-underline hover:border-ink hover:text-ink">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
        {t("Retour à la carte", "Back to the map")}
      </Link>
      {q.isPending && (
        <Loading text={t("Chargement de l'événement…", "Loading the event…")}>
          <span className="bone" style={{ width: "62%", height: 34 }} />
          <span className="bone h-[377px] md:h-[clamp(377px,62vh,610px)]" />
          <BoneCard lines={4} tall={144} />
        </Loading>
      )}
      {q.isError && <Problem error={q.error} onRetry={() => q.refetch()} />}
      {e && <Detail e={e} />}
    </main>
  );
}

function Detail({ e }: { e: Ev }) {
  const k = KIND[e.kind];
  // La trace arrive deux fois (liste, puis page) : tant qu'elle est identique, la scène 3D n'est pas refaite
  const [track, setTrack] = useState(e.track ?? []);
  if (e.track && e.track !== track && String(e.track) !== String(track)) setTrack(e.track);
  const start = Date.parse(e.start) / 1000;
  const end = Date.parse(e.end) / 1000;
  const facts: [string, string][] = [
    [t("Vol", "Flight"), e.callsign || e.icao24],
    [t("Événement", "Event"), k.label],
    [e.kind === "remise_des_gaz" ? KIND.remise_des_gaz.label : t("En boucle", "In loops"), e.kind === "remise_des_gaz" ? time(e.start) : `${time(e.start)} → ${time(e.end)}`],
    [e.kind === "remise_des_gaz" ? t("Altitude la plus basse", "Lowest altitude") : t("Boucles", "Loops"), e.kind === "remise_des_gaz" ? (e.alt_min != null ? `${num(e.alt_min)} m` : "?") : `${e.loops}${e.direction ? t(`, vers la ${e.direction}`, `, to the ${side(e.direction)}`) : ""}`],
    // Une remise des gaz n'a qu'une altitude, déjà donnée au-dessus : on dit plutôt combien de temps elle a coûté
    e.kind === "remise_des_gaz" ? [t("Temps perdu", "Time lost"), minutes(e.minutes)] : ["Altitude", e.alt_min != null && e.alt_max != null ? `${num(e.alt_min)} ${t("à", "to")} ${num(e.alt_max)} m` : e.alt_min != null ? `${num(e.alt_min)} m` : "?"],
    [t("Atterrissage", "Landing"), `${e.landed_at ? time(e.landed_at) : "?"}${e.runway ? t(`, piste ${e.runway}`, `, runway ${e.runway}`) : ""}`],
  ];
  return (
    <>
      <div className="evenement flex flex-col gap-2">
        <p className="m-0 font-mono text-[13px] text-slate">
          {date(e.start)}, {e.airport === "IST" ? t("aéroport d'Istanbul (IST)", "Istanbul Airport (IST)") : t("aéroport Sabiha Gökçen (SAW)", "Sabiha Gökçen Airport (SAW)")}
        </p>
        <h1 className="m-0 font-display text-[28px] leading-[1.12] font-semibold tracking-[-0.02em] md:text-[40px]">{headline(e)}</h1>
        <p className="m-0 text-[17px]">{summary(e)}</p>
      </div>
      {track.length > 1 ? <Trajectory e={e} track={track} /> : <p className="m-0 rounded-2xl border border-line bg-white p-5.25">{t("Trace indisponible.", "Track unavailable.")}</p>}
      <div className="grid items-start gap-5.25 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3.25">
          <dl className="m-0 grid grid-cols-2 gap-x-5.25 gap-y-3.25 rounded-2xl border border-rule bg-white p-5.25 lg:grid-cols-3">
            {facts.map(([a, b]) => (
              <div key={a} className="flex flex-col gap-0.75">
                <dt className="text-[14px] text-slate">{a}</dt>
                <dd className="m-0 font-mono text-[16px] font-semibold md:text-[18px]">{b}</dd>
              </div>
            ))}
          </dl>
          <Card>
            <H2>{e.kind === "attente" ? t("Pourquoi c'est une attente", "Why this is a hold") : e.kind === "tour" ? t("Pourquoi c'est un tour supplémentaire", "Why this is an extra orbit") : t("Pourquoi c'est une remise des gaz", "Why this is a go-around")}</H2>
            <p className="m-0 text-[16px] leading-relaxed">{why(e)}</p>
          </Card>
        </div>
        <div className="flex min-w-0 flex-col gap-3.25">
          {track.length > 1 && (
            <Card>
              <H2>{t("Altitude selon la distance parcourue", "Altitude against distance flown")}</H2>
              <AltitudeChart track={track} start={start} end={end} color={k.color} />
              <p className="m-0 text-[14px] text-slate">{t("Altitude barométrique en mètres. En couleur : la partie de l'événement.", "Barometric altitude in metres. In colour: the part of the event.")}</p>
            </Card>
          )}
          {e.metar && (
            <Card>
              <H2>{t(`Météo à ${e.airport} à ${time(e.metar.obs_time)}`, `Weather at ${e.airport} at ${time(e.metar.obs_time)}`)}</H2>
              <p className="m-0 text-[16px] leading-relaxed">
                {e.metar.wind_kt != null ? t(`Vent ${e.metar.wind_dir != null ? `du ${e.metar.wind_dir}°` : "variable"} à ${e.metar.wind_kt} kt`, `Wind ${e.metar.wind_dir != null ? `from ${e.metar.wind_dir}°` : "variable"} at ${e.metar.wind_kt} kt`) : t("Vent inconnu", "Wind unknown")}
                {e.metar.gust_kt ? t(`, rafales à ${e.metar.gust_kt} kt`, `, gusting to ${e.metar.gust_kt} kt`) : ""}
                {e.metar.crosswind_kt != null ? t(` (${e.metar.crosswind_kt} kt de travers sur la piste la mieux orientée)`, ` (${e.metar.crosswind_kt} kt crosswind on the best aligned runway)`) : ""}.
                {e.metar.visibility_m != null ? t(` Visibilité ${e.metar.visibility_m >= 10000 ? "de 10 km ou plus" : `de ${num(e.metar.visibility_m)} m`}.`, ` Visibility ${e.metar.visibility_m >= 10000 ? "10 km or more" : `${num(e.metar.visibility_m)} m`}.`) : ""}
                {e.metar.thunder ? t(" Orage signalé.", " Thunderstorm reported.") : ""}
              </p>
              <p className="m-0 font-mono text-[13px] break-words text-slate">{e.metar.raw}</p>
            </Card>
          )}
          {e.other_events.length > 0 && (
            <p className="m-0 text-[15px]">
              {t("Même vol :", "Same flight:")}{" "}
              {e.other_events.map((o) => (
                <Link key={o.id} to={`/evenement/${o.id}`} className="mr-3.25">
                  {KIND[o.kind].label.toLowerCase()} {t("à", "at")} {time(o.start)}
                </Link>
              ))}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
