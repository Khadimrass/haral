import { hourOf, sunHeight } from "./anime";

const at = (iso: string) => Date.parse(iso) / 1000;

it("suit le soleil d'Istanbul", () => {
  // Midi solaire du solstice d'hiver : 90 - 41,1 - 23,4 = 25,5 degrés
  expect(sunHeight(at("2026-12-21T10:02:00Z"))).toBeCloseTo(25.5, 0);
  // Coucher du soleil du 27 décembre : vers 17 h 41, heure de Turquie
  expect(Math.abs(sunHeight(at("2026-12-27T14:41:00Z")))).toBeLessThan(1.5);
});

it("choisit le ciel selon l'heure du vol", () => {
  expect(hourOf(at("2026-12-27T12:53:00Z"))).toBe("jour");
  expect(hourOf(at("2026-12-27T14:50:00Z"))).toBe("couchant");
  expect(hourOf(at("2026-12-27T20:00:00Z"))).toBe("nuit");
});
