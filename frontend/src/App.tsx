import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { Footer, Header, Loading } from "./components/Layout";
import { ScrollToTop } from "./components/ScrollToTop";
import { Live } from "./pages/Live";

const EventPage = lazy(() => import("./pages/EventPage"));
const Stats = lazy(() => import("./pages/Stats"));
const Method = lazy(() => import("./pages/Method"));

function NotFound() {
  return (
    <main id="contenu" className="mx-auto w-full max-w-[1344px] px-5.25 py-13.75 md:px-13.75">
      <h1 className="m-0 font-display text-[36px] font-semibold">Cette page n'existe pas</h1>
    </main>
  );
}

export default function App() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3.25 focus:py-2">
        Aller au contenu
      </a>
      <ScrollToTop />
      <Header />
      <Suspense
        fallback={
          <div className="p-13.75">
            <Loading text="Chargement…">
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
