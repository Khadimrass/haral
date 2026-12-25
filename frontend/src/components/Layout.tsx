import { Link, NavLink } from "react-router-dom";

export function Header() {
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-4 py-3 font-semibold no-underline ${isActive ? "bg-gold text-ink hover:text-ink" : "text-white hover:bg-white/10 hover:text-white"}`;
  return (
    <header className="bg-night">
      <div className="mx-auto flex max-w-[1344px] flex-wrap items-center gap-x-8 gap-y-3 px-4 py-3 md:px-12 md:py-4">
        <Link to="/" className="flex items-center gap-3 no-underline" aria-label="Haral, accueil">
          <img src="/haral.png" alt="" width={46} height={46} className="size-10 md:size-[46px]" />
          <span className="font-display text-[22px] font-bold tracking-[0.06em] text-white md:text-[26px]">HARAL</span>
        </Link>
        <nav aria-label="Navigation" className="order-last flex w-full gap-1 text-[15px] sm:order-none sm:w-auto md:text-base">
          <NavLink to="/" end className={link}>
            En direct
          </NavLink>
          <NavLink to="/statistiques" className={link}>
            Statistiques
          </NavLink>
          <NavLink to="/methode" className={link}>
            Méthode
          </NavLink>
        </nav>
        <p className="m-0 ml-auto hidden text-[15px] text-rule lg:block">Istanbul (IST, SAW), positions ADS-B toutes les 30 s</p>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex max-w-[1344px] flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-[14px] text-slate md:px-12">
        <p className="m-0">
          Positions :{" "}
          <a href="https://opensky-network.org" target="_blank" rel="noreferrer">
            The OpenSky Network
          </a>
          . Météo : aviationweather.gov (NOAA). Pistes : OurAirports. Côtes : Natural Earth.
        </p>
        <p className="m-0 md:ml-auto">Outil d'observation, pas une source opérationnelle.</p>
      </div>
    </footer>
  );
}

export function Loading({ text }: { text: string }) {
  return (
    <p role="status" className="m-0 flex items-center gap-3 text-slate">
      <span className="inline-block size-4 animate-spin rounded-full border-2 border-ink border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
      {text}
    </p>
  );
}

export function Problem({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-white p-4 text-[15px]">
      <p className="m-0 min-w-0 flex-1">{error instanceof Error ? error.message : "Erreur inconnue"}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="min-h-11 cursor-pointer rounded-lg border-0 bg-night px-4 font-semibold text-white">
          Réessayer
        </button>
      )}
    </div>
  );
}

export const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <section className={`flex min-w-0 flex-col gap-3 rounded-2xl border border-rule bg-white p-6 ${className}`}>{children}</section>
);

export const H2 = ({ children, id }: { children: React.ReactNode; id?: string }) => (
  <h2 id={id} className="m-0 font-display text-[20px] font-bold">
    {children}
  </h2>
);
