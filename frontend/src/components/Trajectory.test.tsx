import { render, screen } from "@testing-library/react";
import type { EventItem, TrackPoint } from "../lib/api";
import { Trajectory } from "./Trajectory";

const track: TrackPoint[] = [[1798375740, 40.97, 27.52, 4267], [1798375769, 41.01, 27.53, 4200], [1798375801, 41.05, 27.5, 4100]];
const e = { id: 1, kind: "attente", airport: "IST", callsign: "THY5EC", start: "2026-12-27T12:49:00Z", end: "2026-12-27T12:50:00Z", loops: 2 } as EventItem;

it("montre la carte plate quand le navigateur ne fait pas de 3D", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.spyOn(console, "error").mockImplementation(() => {});
  render(<Trajectory e={e} track={track} />);
  expect(await screen.findByText(/ne peut pas afficher la vue 3D/, undefined, { timeout: 5000 })).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Trajectoire de THY5EC" })).toBeInTheDocument();
  vi.unstubAllGlobals();
});

it("montre la carte plate sans rien promettre quand les altitudes manquent", () => {
  render(<Trajectory e={e} track={track.map(([t, a, o]) => [t, a, o, null])} />);
  expect(screen.getByRole("img", { name: "Trajectoire de THY5EC" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "3D" })).toBeNull();
});
