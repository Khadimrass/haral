import { useQuery } from "@tanstack/react-query";
import { Card, H2 } from "../components/Layout";
import { api } from "../lib/api";
import { date, num, time } from "../lib/format";
import { t } from "../lib/langue";

export default function Method() {
  const h = useQuery({ queryKey: ["health"], queryFn: api.health });
  const c = h.data?.collector;
  return (
    <main id="contenu" className="mx-auto flex w-full max-w-[900px] flex-col gap-5.25 px-5.25 pt-8.5 pb-13.75 lg:px-13.75 md:pt-8.5">
      <h1 className="m-0 font-display text-[30px] font-semibold tracking-[-0.02em] md:text-[40px]">{t("Méthode et sources", "Method and sources")}</h1>
      <Card>
        <H2>{t("La collecte", "Data collection")}</H2>
        <p className="m-0 text-[16px] leading-relaxed">
          {t("Toutes les 30 secondes, Haral demande à OpenSky Network la position de tous les avions dans un cadre de 2,2° sur 3° autour d'Istanbul. Ces positions viennent des transpondeurs ADS-B des avions, captés par des récepteurs bénévoles. Un vol est analysé quand il s'est posé, ou quand il n'a plus été vu depuis 5 minutes. Seuls les vols qui se posent à l'aéroport d'Istanbul (IST) ou à Sabiha Gökçen (SAW) sont gardés.", "Every 30 seconds, Haral asks OpenSky Network for the position of every aircraft in a 2.2° by 3° box around Istanbul. These positions come from the ADS-B transponders of the aircraft, picked up by volunteer receivers. A flight is analysed once it has landed, or once it has not been seen for 5 minutes. Only flights landing at Istanbul Airport (IST) or Sabiha Gökçen (SAW) are kept.")}
        </p>
        {c && (
          <p className="m-0 text-[14px] text-slate">
            {t(`Dernières données enregistrées le ${date(c.saved_at)} à ${time(c.saved_at)} : ${num(c.polls)} relevés dans ce passage, ${num(c.flights)} arrivées enregistrées.`, `Latest data saved on ${date(c.saved_at)} at ${time(c.saved_at)}: ${num(c.polls)} readings in this run, ${num(c.flights)} arrivals recorded.`)}
          </p>
        )}
      </Card>
      <Card>
        <H2>{t("Les règles de détection", "Detection rules")}</H2>
        <ul className="m-0 flex flex-col gap-2 pl-5.25 text-[16px] leading-relaxed">
          <li>
            <strong>{t("Boucle :", "Loop:")}</strong> {t("le cap de l'avion, calculé à partir de ses positions, tourne de 330° ou plus dans le même sens en 15 minutes au plus, sous 7 000 m et à moins de 120 km de l'aéroport d'arrivée.", "the aircraft's heading, computed from its positions, turns by 330° or more in the same direction within 15 minutes, below 7,000 m and within 120 km of the arrival airport.")}
          </li>
          <li>
            <strong>{t("Attente :", "Hold:")}</strong> {t("deux boucles ou plus.", "two loops or more.")} <strong>{t("Tour supplémentaire :", "Extra orbit:")}</strong> {t("une seule boucle.", "a single loop.")}
          </li>
          <li>
            <strong>{t("Remise des gaz :", "Go-around:")}</strong> {t("à moins de 20 km de l'aéroport, l'avion descend sous 800 m au-dessus de la piste, puis remonte d'au moins 400 m avant de se poser. Le circuit qui suit ne compte pas comme une boucle.", "within 20 km of the airport, the aircraft goes below 800 m above the runway, then climbs by at least 400 m before landing. The circuit that follows does not count as a loop.")}
          </li>
          <li>{t("OpenSky renvoie parfois des altitudes fausses. Celles qu'un avion ne peut pas atteindre (plus de 30 m/s en montée ou en descente) sont écartées, puis un filtre médian sur trois points lisse le reste. Une remise des gaz doit être confirmée par deux positions hautes, prises en vol.", "OpenSky sometimes returns wrong altitudes. Those an aircraft cannot reach (more than 30 m/s up or down) are dropped, then a three-point median filter smooths the rest. A go-around must be confirmed by two high positions, taken in flight.")}</li>
          <li>{t("La piste d'atterrissage est déduite de la dernière position et du cap.", "The landing runway is inferred from the last position and heading.")}</li>
        </ul>
      </Card>
      <Card>
        <H2>{t("Les limites", "Limits")}</H2>
        <p className="m-0 text-[16px] leading-relaxed">
          {t("La couverture dépend des récepteurs OpenSky : un avion peut disparaître quelques minutes. Les heures sont celles des positions reçues, pas celles du contrôle aérien. Une trajectoire en boucle peut aussi venir d'un guidage radar ou d'un vol d'entraînement. Haral observe ; ce n'est pas une source opérationnelle.", "Coverage depends on OpenSky receivers: an aircraft can disappear for a few minutes. Times are those of the positions received, not those of air traffic control. A looping path can also come from radar vectoring or a training flight. Haral observes; it is not an operational source.")}
        </p>
      </Card>
      <Card>
        <H2>Sources</H2>
        <ul className="m-0 flex flex-col gap-2 pl-5.25 text-[16px]">
          <li>
            {t("Positions :", "Positions:")}{" "}
            <a href="https://opensky-network.org" target="_blank" rel="noreferrer">
              The OpenSky Network
            </a>
            , {t("API REST, états ADS-B.", "REST API, ADS-B states.")}
          </li>
          <li>
            {t("Météo :", "Weather:")}{" "}
            <a href="https://aviationweather.gov/data/api/" target="_blank" rel="noreferrer">
              aviationweather.gov
            </a>{" "}
            (NOAA), {t("METAR de LTFM et LTFJ.", "METARs for LTFM and LTFJ.")}
          </li>
          <li>
            {t("Aéroports et pistes :", "Airports and runways:")}{" "}
            <a href="https://ourairports.com/data/" target="_blank" rel="noreferrer">
              OurAirports
            </a>{" "}
            ({t("domaine public", "public domain")}).
          </li>
          <li>
            {t("Côtes :", "Coastlines:")}{" "}
            <a href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer">
              Natural Earth
            </a>{" "}
            ({t("domaine public", "public domain")}).
          </li>
        </ul>
      </Card>
    </main>
  );
}
