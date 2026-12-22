import { useQuery } from "@tanstack/react-query";
import { Card, H2 } from "../components/Layout";
import { api } from "../lib/api";
import { date, num, time } from "../lib/format";

export default function Method() {
  const h = useQuery({ queryKey: ["health"], queryFn: api.health });
  const c = h.data?.collector;
  return (
    <main id="contenu" className="mx-auto flex w-full max-w-[900px] flex-col gap-6 px-4 pt-7 pb-12 md:px-12 md:pt-9">
      <h1 className="m-0 font-display text-[30px] font-bold tracking-[-0.02em] md:text-[40px]">Méthode et sources</h1>
      <Card>
        <H2>La collecte</H2>
        <p className="m-0 text-[16px] leading-relaxed">
          Toutes les 30 secondes, Haral demande à OpenSky Network la position de tous les avions dans un cadre de 2,2° sur 3° autour d'Istanbul. Ces positions viennent
          des transpondeurs ADS-B des avions, captés par des récepteurs bénévoles. Un vol est analysé quand il s'est posé, ou quand il n'a plus été vu depuis 5 minutes. Seuls
          les vols qui se posent à l'aéroport d'Istanbul (IST) ou à Sabiha Gökçen (SAW) sont gardés.
        </p>
        {c && (
          <p className="m-0 text-[14px] text-slate">
            Dernières données enregistrées le {date(c.saved_at)} à {time(c.saved_at)} : {num(c.polls)} relevés dans ce passage, {num(c.flights)} arrivées enregistrées.
          </p>
        )}
      </Card>
      <Card>
        <H2>Les règles de détection</H2>
        <ul className="m-0 flex flex-col gap-2 pl-5 text-[16px] leading-relaxed">
          <li>
            <strong>Boucle</strong> : le cap de l'avion, calculé à partir de ses positions, tourne de 330° ou plus dans le même sens en 15 minutes au plus, sous 7 000 m et à
            moins de 120 km de l'aéroport d'arrivée.
          </li>
          <li>
            <strong>Attente</strong> : deux boucles ou plus. <strong>Tour supplémentaire</strong> : une seule boucle.
          </li>
          <li>
            <strong>Remise des gaz</strong> : à moins de 20 km de l'aéroport, l'avion descend sous 800 m au-dessus de la piste, puis remonte d'au moins 400 m avant de se poser.
            Le circuit qui suit ne compte pas comme une boucle.
          </li>
          <li>Les altitudes passent par un filtre médian sur trois points : OpenSky renvoie parfois une altitude isolée aberrante.</li>
          <li>La piste d'atterrissage est déduite de la dernière position et du cap.</li>
        </ul>
      </Card>
      <Card>
        <H2>Les limites</H2>
        <p className="m-0 text-[16px] leading-relaxed">
          La couverture dépend des récepteurs OpenSky : un avion peut disparaître quelques minutes. Les heures sont celles des positions reçues, pas celles du contrôle
          aérien. Une trajectoire en boucle peut aussi venir d'un guidage radar ou d'un vol d'entraînement. Haral observe ; ce n'est pas une source opérationnelle.
        </p>
      </Card>
      <Card>
        <H2>Sources</H2>
        <ul className="m-0 flex flex-col gap-1.5 pl-5 text-[16px]">
          <li>
            Positions :{" "}
            <a href="https://opensky-network.org" target="_blank" rel="noreferrer">
              The OpenSky Network
            </a>
            , API REST, états ADS-B.
          </li>
          <li>
            Météo :{" "}
            <a href="https://aviationweather.gov/data/api/" target="_blank" rel="noreferrer">
              aviationweather.gov
            </a>{" "}
            (NOAA), METAR de LTFM et LTFJ.
          </li>
          <li>
            Aéroports et pistes :{" "}
            <a href="https://ourairports.com/data/" target="_blank" rel="noreferrer">
              OurAirports
            </a>{" "}
            (domaine public).
          </li>
          <li>
            Côtes :{" "}
            <a href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer">
              Natural Earth
            </a>{" "}
            (domaine public).
          </li>
          <li>Logo : [ATTRIBUTION FLATICON].</li>
        </ul>
      </Card>
    </main>
  );
}
