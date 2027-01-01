import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Live } from "./Live";

const EVENT = {
  id: 7,
  flight_id: 3,
  kind: "attente",
  airport: "IST",
  callsign: "THY321",
  start: "2026-12-11T20:33:02Z",
  end: "2026-12-11T20:52:23Z",
  minutes: 19.4,
  loops: 2,
  direction: "gauche",
  alt_min: 1140,
  alt_max: 1550,
  lat: 41.55,
  lon: 28.85,
  runway: "17L",
  track: [
    [1797021182, 41.641, 28.791, 1250],
    [1797021202, 41.626, 28.771, 1250],
  ],
};

function reply(url: string) {
  if (url.startsWith("/api/live")) return { time: "2026-12-11T22:45:51Z", aircraft: [{ icao24: "abc", callsign: "PGT582", lat: 40.873, lon: 29.237, alt: 785, heading: 245, speed: 80 }] };
  if (url.startsWith("/api/events")) return [EVENT];
  return { ok: true, opensky: "client API", database: true };
}

it("affiche les événements et le bilan des 24 dernières heures", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(reply(url)), { headers: { "Content-Type": "application/json" } })));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Live />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const link = await screen.findByRole("link", { name: /THY321/ });
  expect(link).toHaveAttribute("href", "/evenement/7");
  expect(link).toHaveTextContent("2 tours complets vers la gauche");
  const figures = screen.getByRole("region", { name: "Dernières 24 heures en chiffres" });
  expect(figures).toHaveTextContent("0remises des gaz");
  expect(figures).toHaveTextContent("1attente ou tour supplémentaire");
  expect(figures).toHaveTextContent("19 minla plus longue, THY321 vers IST");
  expect(screen.getByRole("img", { name: /1 avions en vol et 1 événements/ })).toBeInTheDocument();
  vi.unstubAllGlobals();
});
