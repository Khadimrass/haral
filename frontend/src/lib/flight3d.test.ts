import type { TrackPoint } from "./api";
import { clip, covered, fillAltitudes, modelOf, widen } from "./flight3d";

const BOX = { lat0: 41, lat1: 42, lon0: 28, lon1: 29 };

it("interpole les altitudes manquantes dans le temps", () => {
  const track: TrackPoint[] = [[0, 41, 28, null], [10, 41, 28, 1000], [20, 41, 28, null], [50, 41, 28, 2000], [60, 41, 28, null]];
  expect(fillAltitudes(track)).toEqual([1000, 1000, 1250, 2000, 2000]);
});

it("renonce à la 3D sans altitudes", () => {
  expect(fillAltitudes([[0, 41, 28, null], [10, 41, 28, 900]])).toBeNull();
});

it("place le nord en haut, l'est à droite, et le centre à l'origine", () => {
  const m = modelOf(BOX, 3000);
  expect(m.place(41.5, 28.5)).toEqual([0, 0]);
  const [x, z] = m.place(41.6, 28.6);
  expect(x).toBeCloseTo(8.34, 1);
  expect(z).toBeCloseTo(-11.13, 1);
});

it("borne l'exagération des altitudes", () => {
  expect(modelOf(BOX, 100).lift).toBeLessThanOrEqual(12);
  expect(modelOf(BOX, 60000).lift).toBe(3);
});

it("découpe un contour au bord du plateau", () => {
  const cut = clip([[28.5, 41.5], [30, 41.5], [30, 41.8], [28.5, 41.8]], BOX);
  expect(Math.max(...cut.map((p) => p[0]))).toBe(29);
  expect(cut).toHaveLength(4);
  expect(clip([[30, 43], [31, 43], [31, 44]], BOX)).toEqual([]);
});

it("élargit la carte aux proportions du cadre sans rien couper", () => {
  const b = widen(BOX, 2);
  const cos = Math.cos((41.5 * Math.PI) / 180);
  expect(((b.lon1 - b.lon0) * cos) / (b.lat1 - b.lat0)).toBeCloseTo(2);
  expect(b.lon0).toBeLessThan(28);
  expect(widen(BOX, 0.5).lat1).toBeGreaterThan(42);
});

it("ne montre jamais une zone dont on ne connaît pas les côtes", () => {
  const west = { lat0: 40.7, lat1: 41.3, lon0: 27.45, lon1: 28.8 };
  expect(covered(west).lon0).toBe(27.5);
  const b = widen(west, 2.2);
  expect(b.lon0).toBeCloseTo(27.5);
  expect(b.lon1).toBeLessThanOrEqual(30.5);
  expect(((b.lon1 - b.lon0) * Math.cos((41 * Math.PI) / 180)) / 0.6).toBeCloseTo(2.2);
});
