import { Link, NavLink } from "react-router-dom";
import { usePhase } from "../lib/usePhase";
import { ActionButton } from "./ActionButton";
import { Langues } from "./Langues";
import { t } from "../lib/langue";

export function Header() {
  const link = ({ isActive }: { isActive: boolean }) =>
    `act inline-flex min-h-12 items-center rounded-lg px-3.25 font-semibold lg:px-5.25 no-underline ${isActive ? "bg-gold text-ink hover:text-ink" : "text-white hover:bg-white/10 hover:text-white"}`;
  return (
    <header className="bg-night">
      <div className="mx-auto flex max-w-[1344px] flex-wrap items-center gap-x-3.25 gap-y-3.25 px-5.25 py-3.25 lg:gap-x-8.5 lg:px-13.75 md:py-3.25">
        <Link to="/" className="flex items-center gap-3.25 no-underline" aria-label={t("Haral, accueil", "Haral, home")}>
          <img src="/haral.png" alt="" width={46} height={46} className="size-10 md:size-[46px]" />
          <span className="font-display text-[22px] font-bold tracking-[0.06em] text-white md:text-[26px]">HARAL</span>
        </Link>
        <nav aria-label="Navigation" className="order-last flex w-full gap-1.25 text-[15px] sm:order-none sm:w-auto md:text-base">
          <NavLink to="/" end className={link}>
            {t("En direct", "Live")}
          </NavLink>
          <NavLink to="/statistiques" className={link}>
            {t("Statistiques", "Statistics")}
          </NavLink>
          <NavLink to="/methode" className={link}>
            {t("Méthode", "Method")}
          </NavLink>
        </nav>
        <p className="m-0 ml-auto hidden text-[15px] text-rule lg:block">{t("Istanbul (IST, SAW), positions ADS-B toutes les 30 s", "Istanbul (IST, SAW), ADS-B positions every 30 s")}</p>
        <Langues />
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex max-w-[1344px] flex-wrap gap-x-5.25 gap-y-2 px-5.25 py-5.25 text-[14px] text-slate lg:px-13.75">
        <p className="m-0">
          {t("Positions :", "Positions:")}{" "}
          <a href="https://opensky-network.org" target="_blank" rel="noreferrer">
            The OpenSky Network
          </a>
          . {t("Météo : aviationweather.gov (NOAA). Pistes : OurAirports. Côtes : Natural Earth.", "Weather: aviationweather.gov (NOAA). Runways: OurAirports. Coastlines: Natural Earth.")}
        </p>
        <p className="m-0 md:ml-auto">{t("Outil d'observation, pas une source opérationnelle.", "An observation tool, not an operational source.")}</p>
      </div>
    </footer>
  );
}

/** La forme du contenu à venir, le temps que le serveur réponde. `text` est lu par les lecteurs d'écran. */
export function Loading({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <>
      <p role="status" className="sr-only">
        {text}
      </p>
      <div aria-hidden="true" className="contents">
        {children}
      </div>
    </>
  );
}

/** Une silhouette de carte : quelques lignes grises. */
export function BoneCard({ lines = 3, tall }: { lines?: number; tall?: number }) {
  return (
    <div className="flex flex-col gap-3.25 rounded-2xl border border-rule bg-white p-5.25">
      <span className="bone" style={{ width: "42%", height: 21 }} />
      {tall && <span className="bone" style={{ height: tall }} />}
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="bone" style={{ width: `${89 - i * 13}%`, height: 13 }} />
      ))}
    </div>
  );
}

/** Une erreur, et un bouton qui dit s'il a réussi. */
export function Problem({ error, onRetry }: { error: unknown; onRetry?: () => Promise<{ isError: boolean }> }) {
  const [phase, run] = usePhase();
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-3.25 gap-y-2 rounded-xl border border-line bg-white p-5.25 text-[15px]">
      <p className="m-0 min-w-0 flex-1">{error instanceof Error ? error.message : t("Erreur inconnue", "Unknown error")}</p>
      {onRetry && (
        <ActionButton
          type="button"
          phase={phase}
          busy={t("Nouvel essai…", "Trying again…")}
          done={t("C'est bon", "Done")}
          onClick={() => void run(async () => !(await onRetry()).isError)}
          className="min-h-12 cursor-pointer rounded-xl border-0 bg-night px-5.25 font-semibold text-white"
        >
          {t("Réessayer", "Try again")}
        </ActionButton>
      )}
    </div>
  );
}

export const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <section className={`flex min-w-0 flex-col gap-3.25 rounded-2xl border border-rule bg-white p-5.25 ${className}`}>{children}</section>
);

export const H2 = ({ children, id }: { children: React.ReactNode; id?: string }) => (
  <h2 id={id} className="m-0 font-display text-[20px] font-semibold">
    {children}
  </h2>
);
