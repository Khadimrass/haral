import land from "./land.json";

export type Bounds = { lat0: number; lat1: number; lon0: number; lon1: number };

export const AIRPORTS = {
  IST: {
    lat: 41.274874,
    lon: 28.732136,
    label: { lat: 41.2538, lon: 28.8 }, // au bout de la piste 09/27
    runways: [
      [41.298828, 28.727039, 41.261921, 28.72776],
      [41.298801, 28.7245, 41.261902, 28.725299],
      [41.298599, 28.7092, 41.2649, 28.7099],
      [41.298599, 28.706751, 41.264839, 28.707411],
      [41.289799, 28.756201, 41.262199, 28.756701],
      [41.253693, 28.766272, 41.254063, 28.800018],
    ],
  },
  SAW: {
    lat: 40.898602,
    lon: 29.3092,
    label: { lat: 40.8987, lon: 29.3404 }, // au bout de la piste 06R/24L
    runways: [
      [40.8927, 29.2934, 40.9044, 29.325001],
      [40.884846, 29.302591, 40.898762, 29.340384],
    ],
  },
} as const;

/** Projection plate locale : les longitudes sont réduites par le cosinus de la latitude moyenne. */
export function projector(b: Bounds, height: number) {
  const k = height / (b.lat1 - b.lat0);
  const kx = k * Math.cos((((b.lat0 + b.lat1) / 2) * Math.PI) / 180);
  const width = (b.lon1 - b.lon0) * kx;
  const p = (lat: number, lon: number): [number, number] => [+((lon - b.lon0) * kx).toFixed(1), +((b.lat1 - lat) * k).toFixed(1)];
  return { p, width: Math.round(width), height, kmPx: (height / (b.lat1 - b.lat0)) / 111.32 };
}

/** Zone couverte par le contour des terres (la même que la zone surveillée) : au-delà, la carte serait fausse. */
export const COVERED: Bounds = { lat0: 40, lat1: 42.2, lon0: 27.5, lon1: 30.5 };

// MultiPolygon : polygones → anneaux → points [lon, lat]
export const polygons = (land as unknown as { coordinates: number[][][][] }).coordinates;

/** Tracé SVG des terres (Natural Earth), déjà découpé autour d'Istanbul. */
export function landPath(p: (lat: number, lon: number) => [number, number]): string {
  return polygons
    .flat()
    .map((ring) => "M" + ring.map(([lon, lat]) => p(lat, lon).join(" ")).join("L") + "Z")
    .join("");
}

export function runwayPath(p: (lat: number, lon: number) => [number, number]): string {
  return Object.values(AIRPORTS)
    .flatMap((a) => a.runways.map(([a1, o1, a2, o2]) => `M${p(a1, o1).join(" ")}L${p(a2, o2).join(" ")}`))
    .join("");
}

/** Cadre qui contient une trace, avec une marge, et au moins `minSpan` degrés de latitude. */
export function boundsOf(points: { lat: number; lon: number }[], margin = 0.04, minSpan = 0.3): Bounds {
  const lats = points.map((q) => q.lat);
  const lons = points.map((q) => q.lon);
  let lat0 = Math.min(...lats) - margin;
  let lat1 = Math.max(...lats) + margin;
  if (lat1 - lat0 < minSpan) {
    const c = (lat0 + lat1) / 2;
    lat0 = c - minSpan / 2;
    lat1 = c + minSpan / 2;
  }
  const cos = Math.cos((((lat0 + lat1) / 2) * Math.PI) / 180);
  let lon0 = Math.min(...lons) - margin / cos;
  let lon1 = Math.max(...lons) + margin / cos;
  const minLon = ((lat1 - lat0) * 0.7) / cos;
  if (lon1 - lon0 < minLon) {
    const c = (lon0 + lon1) / 2;
    lon0 = c - minLon / 2;
    lon1 = c + minLon / 2;
  }
  return { lat0, lat1, lon0, lon1 };
}

export function km(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}
