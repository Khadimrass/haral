import type { EventItem, TrackPoint } from "../lib/api";
import { pick } from "./Featured";

const track: TrackPoint[] = [[1, 41, 28, 900], [31, 41.1, 28, 800]];
const ev = (id: number, kind: EventItem["kind"], o: Partial<EventItem> = {}) => ({ id, kind, loops: 1, minutes: 5, start: "2026-12-27T12:00:00Z", track, ...o }) as EventItem;

it("met en avant l'attente avec le plus de boucles", () => {
  expect(pick([ev(1, "tour"), ev(2, "attente", { loops: 2 }), ev(3, "attente", { loops: 3 }), ev(4, "remise_des_gaz")])?.id).toBe(3);
});

it("sans attente, prend le tour le plus long, puis la dernière remise des gaz", () => {
  expect(pick([ev(1, "tour", { minutes: 4 }), ev(2, "tour", { minutes: 12 }), ev(3, "remise_des_gaz")])?.id).toBe(2);
  expect(pick([ev(1, "remise_des_gaz"), ev(2, "remise_des_gaz", { start: "2026-12-28T01:00:00Z" })])?.id).toBe(2);
});

it("ignore les vols sans trace ou sans altitudes", () => {
  expect(pick([ev(1, "attente", { track: null }), ev(2, "attente", { track: [[1, 41, 28, null], [31, 41, 28, null]] })])).toBeUndefined();
});
