import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Stats } from "../lib/api";
import StatsPage, { mainDays } from "./Stats";

const at = (values: Record<number, number>) => Array.from({ length: 24 }, (_, h) => values[h] ?? 0);

/** La semaine du 25 décembre 2026 au 1er janvier 2027. */
const WEEK: Stats = {
  days: 7,
  since: "2026-12-25T00:32:24Z",
  arrivals: 7228,
  events_by_kind: { attente: 7, tour: 43, remise_des_gaz: 41 },
  by_hour: { IST: at({ 9: 1, 17: 4, 23: 14 }), SAW: at({ 0: 3, 20: 4, 23: 2 }) },
  peak: { hour: 23, total: 16, airport: "IST", count: 14, days: [{ date: "2026-12-28", count: 8 }, { date: "2026-12-27", count: 5 }, { date: "2026-12-29", count: 1 }] },
  days_list: [
    { date: "2026-12-31", lost_minutes: { IST: 42.8, SAW: 28.1 }, arrivals: { IST: 650, SAW: 370 } },
    { date: "2027-01-01", lost_minutes: { IST: 0, SAW: 0 }, arrivals: { IST: 40, SAW: 15 } },
  ],
  correlations: [],
  hours_observed: 337,
  longest: [],
  today: { date: "2027-01-01", events: { IST: 0, SAW: 0 }, go_arounds: 0, lost_minutes: 0, busiest_hour: null },
};

function show(s: Stats) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(s), { headers: { "Content-Type": "application/json" } })));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <StatsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
afterEach(() => vi.unstubAllGlobals());

it("dit que le pic vient de deux soirées, et lesquelles", async () => {
  show(WEEK);
  expect(await screen.findByRole("heading", { name: "Un pic entre 23 h et 0 h, dû surtout à deux soirées" })).toBeInTheDocument();
  expect(screen.getByText(/16 attentes ou tours à cette heure-là en 7 jours, dont 13 à IST les 27 et 28 décembre/)).toBeInTheDocument();
  expect(screen.getByText("14 à IST")).toBeInTheDocument();
  expect(screen.getByText("Journée en cours")).toBeInTheDocument();
});

it("ne parle pas de soirées quand le pic est réparti sur la semaine", async () => {
  const days = [25, 26, 27, 28, 29, 30, 31].map((d) => ({ date: `2026-12-${d}`, count: 2 }));
  show({ ...WEEK, peak: { ...WEEK.peak!, days } });
  expect(await screen.findByRole("heading", { name: "Le plus d'attentes entre 23 h et 0 h" })).toBeInTheDocument();
});

it("garde un titre neutre quand deux heures sont à égalité", async () => {
  show({ ...WEEK, peak: null });
  expect(await screen.findByRole("heading", { name: "Attentes et tours par heure" })).toBeInTheDocument();
});

it("ne tire rien de trop peu d'événements", () => {
  expect(mainDays({ hour: 9, total: 3, airport: "SAW", count: 3, days: [{ date: "2026-12-28", count: 3 }] })).toEqual([]);
  expect(mainDays(null)).toEqual([]);
});
