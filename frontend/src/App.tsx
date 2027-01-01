import { lazy, Suspense, useEffect } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { Footer, Header, Loading } from "./components/Layout";
import { ScrollToTop } from "./components/ScrollToTop";
import { t, titrer, useLangue } from "./lib/langue";
import { Live } from "./pages/Live";

const EventPage = lazy(() => import("./pages/EventPage"));
const Stats = lazy(() => import("./pages/Stats"));
const Method = lazy(() => import("./pages/Method"));

function NotFound() {
  return (
    <main id="contenu" className="mx-auto flex w-full max-w-[1344px] flex-col items-start gap-5.25 px-5.25 py-13.75 lg:px-13.75">
      <h1 className="m-0 font-display text-[36px] font-semibold">{t("Cette page n'existe pas", "This page does not exist")}</h1>
      <Link to="/" className="act inline-flex min-h-12 items-center rounded-xl bg-night px-5.25 font-semibold text-white no-underline hover:text-white">
        {t("Voir la carte en direct", "See the live map")}
      </Link>
    </main>
  );
}

export default function App() {
  useLangue();
  useEffect(() =>
    titrer(
      t("Haral : qui tourne en rond au-dessus d'Istanbul", "Haral: who is circling over Istanbul"),
      t("Haral repère les avions qui tournent en attente au-dessus d'Istanbul, à partir de leurs positions ADS-B réelles.", "Haral spots the aircraft holding over Istanbul, from their real ADS-B positions."),
    ),
  );
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3.25 focus:py-2">
        {t("Aller au contenu", "Skip to content")}
      </a>
      <ScrollToTop />
      <Header />
      <Suspense
        fallback={
          <div className="p-13.75">
            <Loading text={t("Chargement…", "Loading…")}>
              <span className="bone" style={{ width: "62%", height: 34 }} />
            </Loading>
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<Live />} />
          <Route path="/evenement/:id" element={<EventPage />} />
          <Route path="/statistiques" element={<Stats />} />
          <Route path="/methode" element={<Method />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Footer />
    </div>
  );
}
