import type { TrackPoint } from "./api";
import { type Bounds, COVERED } from "./map";

const KM_PER_DEG = 111.32;

export type Model = {
  /** Repère en kilomètres : x vers l'est, z vers le sud, origine au centre du plateau */
  place: (lat: number, lon: number) => [number, number];
  width: number;
  depth: number;
  /** Altitude en kilomètres multipliée par ce facteur, pour que le relief se voie */
  lift: number;
};

export function modelOf(b: Bounds, topMeters: number): Model {
  const cos = Math.cos((((b.lat0 + b.lat1) / 2) * Math.PI) / 180);
  const lat = (b.lat0 + b.lat1) / 2;
  const lon = (b.lon0 + b.lon1) / 2;
  const width = (b.lon1 - b.lon0) * KM_PER_DEG * cos;
  const depth = (b.lat1 - b.lat0) * KM_PER_DEG;
  const lift = Math.round((0.24 * Math.hypot(width, depth)) / Math.max(topMeters / 1000, 0.5));
  return {
    place: (la, lo) => [(lo - lon) * KM_PER_DEG * cos, (lat - la) * KM_PER_DEG],
    width,
    depth,
    lift: Math.min(12, Math.max(3, lift)),
  };
}

/** Altitudes manquantes : interpolées dans le temps entre les deux points connus les plus proches. */
export function fillAltitudes(track: TrackPoint[]): number[] | null {
  const known = track.flatMap((q, i) => (q[3] == null ? [] : [i]));
  if (known.length < 2) return null;
  return track.map((q, i) => {
    if (q[3] != null) return q[3];
    const after = known.find((k) => k > i);
    const before = known.findLast((k) => k < i);
    if (before === undefined) return track[after!][3]!;
    if (after === undefined) return track[before][3]!;
    const u = (q[0] - track[before][0]) / (track[after][0] - track[before][0] || 1);
    return track[before][3]! + u * (track[after][3]! - track[before][3]!);
  });
}

/** Découpe un contour [lon, lat] au cadre du plateau (Sutherland-Hodgman). */
export function clip(ring: number[][], b: Bounds): number[][] {
  const sides: [(p: number[]) => boolean, (p: number[], q: number[]) => number[]][] = [
    [(p) => p[0] >= b.lon0, (p, q) => at(p, q, 0, b.lon0)],
    [(p) => p[0] <= b.lon1, (p, q) => at(p, q, 0, b.lon1)],
    [(p) => p[1] >= b.lat0, (p, q) => at(p, q, 1, b.lat0)],
    [(p) => p[1] <= b.lat1, (p, q) => at(p, q, 1, b.lat1)],
  ];
  let out = ring;
  for (const [inside, cross] of sides) {
    const input = out;
    out = [];
    input.forEach((q, i) => {
      const p = input[(i + input.length - 1) % input.length];
      if (inside(p) !== inside(q)) out.push(cross(p, q));
      if (inside(q)) out.push(q);
    });
  }
  return out;
}

function at(p: number[], q: number[], axis: 0 | 1, value: number): number[] {
  const u = (value - p[axis]) / (q[axis] - p[axis]);
  const other = p[1 - axis] + u * (q[1 - axis] - p[1 - axis]);
  return axis === 0 ? [value, other] : [other, value];
}

/** Coupe un cadre à la zone dont on connaît les côtes. */
export function covered(b: Bounds): Bounds {
  return {
    lat0: Math.max(b.lat0, COVERED.lat0),
    lat1: Math.min(b.lat1, COVERED.lat1),
    lon0: Math.max(b.lon0, COVERED.lon0),
    lon1: Math.min(b.lon1, COVERED.lon1),
  };
}

/** Déplace un intervalle pour qu'il reste dans ses limites, s'il y tient. */
function slide(a: number, b: number, min: number, max: number): [number, number] {
  if (b - a >= max - min) return [a, b];
  const by = Math.max(min - a, 0) + Math.min(max - b, 0);
  return [a + by, b + by];
}

/** Élargit un cadre aux proportions de l'écran (largeur / hauteur), en restant dans la zone connue. */
export function widen(b: Bounds, ratio: number): Bounds {
  const cos = Math.cos((((b.lat0 + b.lat1) / 2) * Math.PI) / 180);
  const w = (b.lon1 - b.lon0) * cos;
  const h = b.lat1 - b.lat0;
  if (w / h < ratio) {
    const add = (h * ratio - w) / cos / 2;
    const [lon0, lon1] = slide(b.lon0 - add, b.lon1 + add, COVERED.lon0, COVERED.lon1);
    return { ...b, lon0, lon1 };
  }
  const add = (w / ratio - h) / 2;
  const [lat0, lat1] = slide(b.lat0 - add, b.lat1 + add, COVERED.lat0, COVERED.lat1);
  return { ...b, lat0, lat1 };
}
