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
    <main id="contenu" className="mx-auto w-full max-w-[1344px] px-4 py-16 md:px-12">
      <h1 className="m-0 font-display text-[36px] font-bold">Cette page n'existe pas</h1>
    </main>
  );
}

export default function App() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">
        Aller au contenu
      </a>
      <ScrollToTop />
      <Header />
      <Suspense
        fallback={
          <div className="p-12">
            <Loading text="Chargement…" />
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
