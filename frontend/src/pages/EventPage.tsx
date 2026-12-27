import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { AltitudeChart } from "../components/AltitudeChart";
import { BoneCard, Card, H2, Loading, Problem } from "../components/Layout";
import { MapView } from "../components/Map";
import { api, type EventItem, type EventPage as Ev } from "../lib/api";
import { KIND, date, minutes, num, summary, time } from "../lib/format";
import { boundsOf } from "../lib/map";

function title(e: Ev): string {
  const who = e.callsign || "Un vol";
  if (e.kind === "remise_des_gaz") return `${who} a remis les gaz avant de se poser à ${e.airport}`;
  if (e.kind === "tour") return `${who} a fait un tour de plus avant de se poser`;
  return `${who} a tourné ${minutes(e.minutes)} avant de se poser`;
}

function why(e: Ev): string {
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
    <main id="contenu" className="mx-auto flex w-full max-w-[1344px] flex-col gap-5.25 px-5.25 pt-8.5 pb-13.75 md:px-13.75 md:pt-8.5">
      <Link to="/" className="act inline-flex min-h-12 items-center gap-2 self-start rounded-xl border-[1.5px] border-line bg-white px-5.25 font-semibold no-underline hover:border-ink hover:text-ink">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
        Retour à la carte
      </Link>
      {q.isPending && (
        <Loading text="Chargement de l'événement…">
          <span className="bone" style={{ width: "62%", height: 34 }} />
          <div className="grid gap-5.25 md:grid-cols-[minmax(0,13fr)_minmax(0,21fr)]">
            <span className="bone" style={{ minHeight: 377 }} />
            <BoneCard lines={4} tall={144} />
          </div>
        </Loading>
      )}
      {q.isError && <Problem error={q.error} onRetry={() => q.refetch()} />}
      {e && <Detail e={e} />}
    </main>
  );
}

function Detail({ e }: { e: Ev }) {
  const k = KIND[e.kind];
  const track = e.track ?? [];
  const start = Date.parse(e.start) / 1000;
  const end = Date.parse(e.end) / 1000;
  const bounds = boundsOf(track.map((q) => ({ lat: q[1], lon: q[2] })));
  const first = track[0];
  const last = track[track.length - 1];
  const facts: [string, string][] = [
    ["Vol", e.callsign || e.icao24],
    ["Événement", k.label],
    [e.kind === "remise_des_gaz" ? "Remise des gaz" : "En boucle", e.kind === "remise_des_gaz" ? time(e.start) : `${time(e.start)} → ${time(e.end)}`],
    [e.kind === "remise_des_gaz" ? "Altitude la plus basse" : "Boucles", e.kind === "remise_des_gaz" ? (e.alt_min != null ? `${num(e.alt_min)} m` : "?") : `${e.loops}${e.direction ? `, vers la ${e.direction}` : ""}`],
    ["Altitude", e.alt_min != null && e.alt_max != null ? `${num(e.alt_min)} à ${num(e.alt_max)} m` : e.alt_min != null ? `${num(e.alt_min)} m` : "?"],
    ["Atterrissage", `${e.landed_at ? time(e.landed_at) : "?"}${e.runway ? `, piste ${e.runway}` : ""}`],
  ];
  return (
    <>
      <div className="evenement flex flex-col gap-2">
        <p className="m-0 font-mono text-[13px] text-slate">
          {date(e.start)}, aéroport {e.airport === "IST" ? "d'Istanbul (IST)" : "Sabiha Gökçen (SAW)"}
        </p>
        <h1 className="m-0 font-display text-[28px] leading-[1.12] font-semibold tracking-[-0.02em] md:text-[40px]">{title(e)}</h1>
        <p className="m-0 text-[17px]">{summary(e)}</p>
      </div>
      <div className="grid items-start gap-5.25 md:grid-cols-[minmax(0,13fr)_minmax(0,21fr)]">
        <section aria-label="Trajectoire" className="overflow-hidden rounded-2xl border border-line md:sticky md:top-3.25">
          {track.length > 1 ? (
            <MapView
              bounds={bounds}
              draw
              height={560}
              events={[{ ...e, track }]}
              label={`Trajectoire de ${e.callsign || "l'avion"}`}
              markers={[
                { lat: first[1], lon: first[2], text: time(first[0]) },
                { lat: last[1], lon: last[2], text: time(last[0]) },
              ]}
            />
          ) : (
            <p className="m-0 bg-white p-5.25">Trace indisponible.</p>
          )}
        </section>
        <div className="flex min-w-0 flex-col gap-3.25">
          <dl className="m-0 grid grid-cols-2 gap-x-5.25 gap-y-3.25 rounded-2xl border border-rule bg-white p-5.25 lg:grid-cols-3">
            {facts.map(([a, b]) => (
              <div key={a} className="flex flex-col gap-0.75">
                <dt className="text-[14px] text-slate">{a}</dt>
                <dd className="m-0 font-mono text-[16px] font-semibold md:text-[18px]">{b}</dd>
              </div>
            ))}
          </dl>
          {track.length > 1 && (
            <Card>
              <H2>Altitude selon la distance parcourue</H2>
              <AltitudeChart track={track} start={start} end={end} color={k.color} />
              <p className="m-0 text-[14px] text-slate">Altitude barométrique en mètres. En couleur : la partie de l'événement.</p>
            </Card>
          )}
          <Card>
            <H2>Pourquoi c'est {e.kind === "attente" ? "une attente" : e.kind === "tour" ? "un tour supplémentaire" : "une remise des gaz"}</H2>
            <p className="m-0 text-[16px] leading-relaxed">{why(e)}</p>
          </Card>
          {e.metar && (
            <Card>
              <H2>Météo à {e.airport} à {time(e.metar.obs_time)}</H2>
              <p className="m-0 text-[16px] leading-relaxed">
                {e.metar.wind_kt != null ? `Vent ${e.metar.wind_dir != null ? `du ${e.metar.wind_dir}°` : "variable"} à ${e.metar.wind_kt} kt` : "Vent inconnu"}
                {e.metar.gust_kt ? `, rafales à ${e.metar.gust_kt} kt` : ""}
                {e.metar.crosswind_kt != null ? ` (${e.metar.crosswind_kt} kt de travers sur la piste la mieux orientée)` : ""}.
                {e.metar.visibility_m != null ? ` Visibilité ${e.metar.visibility_m >= 10000 ? "de 10 km ou plus" : `de ${num(e.metar.visibility_m)} m`}.` : ""}
                {e.metar.thunder ? " Orage signalé." : ""}
              </p>
              <p className="m-0 font-mono text-[13px] break-words text-slate">{e.metar.raw}</p>
            </Card>
          )}
          {e.other_events.length > 0 && (
            <p className="m-0 text-[15px]">
              Même vol :{" "}
              {e.other_events.map((o) => (
                <Link key={o.id} to={`/evenement/${o.id}`} className="mr-3.25">
                  {KIND[o.kind].label.toLowerCase()} à {time(o.start)}
                </Link>
              ))}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
