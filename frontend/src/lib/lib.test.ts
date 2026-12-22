import { minutes, summary, time } from "./format";
import { boundsOf, km, projector } from "./map";

describe("format", () => {
  it("écrit l'heure de Turquie", () => {
    expect(time("2026-12-11T20:33:02Z")).toBe("23:33");
  });
  it("résume une attente et une remise des gaz", () => {
    const plain = (t: string) => t.replace(/\s/g, " ");
    expect(plain(summary({ kind: "attente", loops: 2, direction: "gauche", alt_min: 1140, alt_max: 1550 }))).toBe("2 tours complets vers la gauche, entre 1 140 et 1 550 m.");
    expect(plain(summary({ kind: "tour", loops: 1, direction: null, alt_min: 1250, alt_max: 1260 }))).toBe("Un tour complet, à 1 250 m.");
    expect(summary({ kind: "remise_des_gaz", loops: 0, direction: null, alt_min: 880, alt_max: null })).toContain("880 m");
  });
  it("arrondit les minutes", () => {
    expect(minutes(0.4)).toBe("moins d'une minute");
    expect(minutes(16.7)).toBe("17 min");
  });
});

describe("carte", () => {
  it("met le nord en haut et l'est à droite", () => {
    const { p, width } = projector({ lat0: 41, lat1: 42, lon0: 28, lon1: 29 }, 500);
    expect(p(42, 28)).toEqual([0, 0]);
    expect(p(41, 29)[1]).toBe(500);
    expect(Math.abs(p(41, 29)[0] - width)).toBeLessThan(1);
  });
  it("entoure une trace avec une marge", () => {
    const b = boundsOf([
      { lat: 41.3, lon: 28.7 },
      { lat: 41.6, lon: 28.9 },
    ]);
    expect(b.lat0).toBeLessThan(41.3);
    expect(b.lat1).toBeGreaterThan(41.6);
    expect(b.lon1 - b.lon0).toBeGreaterThan(0.2);
  });
  it("mesure les distances", () => {
    expect(Math.round(km(41.274874, 28.732136, 40.898602, 29.3092))).toBe(64);
  });
});
