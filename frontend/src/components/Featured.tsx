import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type EventItem } from "../lib/api";
import { fillAltitudes } from "../lib/flight3d";
import { date, headline, time } from "../lib/format";
import { H2 } from "./Layout";
import { Trajectory } from "./Trajectory";
import { t } from "../lib/langue";

/** Le vol le plus parlant : l'attente aux boucles les plus nombreuses, sinon le tour le plus long, sinon la dernière remise des gaz. */
export function pick(list: EventItem[]): EventItem | undefined {
  const seen = list.filter((e) => e.track && e.track.length > 1 && fillAltitudes(e.track));
  const best = (kind: EventItem["kind"], score: (e: EventItem) => number) =>
    seen.filter((e) => e.kind === kind).reduce<EventItem | undefined>((a, b) => (a && score(a) >= score(b) ? a : b), undefined);
  return best("attente", (e) => e.loops) ?? best("tour", (e) => e.minutes) ?? best("remise_des_gaz", (e) => Date.parse(e.start));
}

/** Un vrai vol récent rejoué en 3D, en haut de l'accueil. */
export function Featured({ events, pending }: { events: EventItem[]; pending: boolean }) {
  const found = pick(events);
  // Journée calme : on remonte à la semaine
  const week = useQuery({ queryKey: ["events", 168], queryFn: () => api.events(168), enabled: !pending && !found, staleTime: Infinity });
  const next = found ?? pick(week.data ?? []);
  // Les données se rafraîchissent toutes les cinq minutes : le vol affiché, lui, ne change pas en cours de route
  const [shown, setShown] = useState<EventItem>();
  if (next && !shown) setShown(next);
  if (!shown) return pending || week.isFetching ? <span aria-hidden="true" className="bone h-[521px] md:h-[clamp(552px,calc(62vh+175px),785px)]" /> : null;
  return (
    <Trajectory
      e={shown}
      track={shown.track!}
      heading={
        <div className="flex min-w-0 flex-col gap-0.75 py-1.25">
          <H2>{headline(shown)}</H2>
          <p className="m-0 text-[14px] text-slate">
            {t(`Le ${date(shown.start)} à ${time(shown.start)}.`, `${date(shown.start)} at ${time(shown.start)}.`)}{" "}
            <Link to={`/evenement/${shown.id}`} className="font-semibold text-ink underline underline-offset-3">
              {t("Voir la fiche du vol", "See the flight details")}
            </Link>
          </p>
        </div>
      }
    />
  );
}
