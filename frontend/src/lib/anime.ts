import { BackSide, Color, type IUniform, ShaderMaterial, Vector2, Vector3 } from "three";

/** Hauteur du soleil au-dessus d'Istanbul, en degrés (formule courte de la NOAA, à un degré près). */
export function sunHeight(unix: number, lat = 41.1, lon = 28.9): number {
  const rad = Math.PI / 180;
  const d = unix / 86400 - 10957.5; // jours depuis le 1er janvier 2000 à midi
  const g = (357.529 + 0.98560028 * d) * rad;
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const tilt = 23.44 * rad;
  const rise = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l));
  const decl = Math.asin(Math.sin(tilt) * Math.sin(l));
  const hour = (280.46062 + 360.98564737 * d + lon) * rad - rise;
  return Math.asin(Math.sin(lat * rad) * Math.sin(decl) + Math.cos(lat * rad) * Math.cos(decl) * Math.cos(hour)) / rad;
}

export type Hour = "jour" | "couchant" | "nuit";
export const hourOf = (unix: number): Hour => {
  const h = sunHeight(unix);
  return h > 7 ? "jour" : h > -7 ? "couchant" : "nuit";
};

export type Palette = {
  sky: string[];
  /** Nuages en trois aplats : lumière, demi-teinte, ombre */
  cloud: [string, string, string];
  sea: string;
  shallow: string;
  foam: string;
  land: string;
  tree: string;
  rock: string;
  runway: string;
  route: string;
  /** Teinte des ombres sur les objets */
  shade: string;
  ink: string;
};

export const PALETTES: Record<Hour, Palette> = {
  jour: {
    sky: ["#1F6FD6", "#4B9BEC", "#8CC8F8", "#D3EEFC"],
    cloud: ["#FFFFFF", "#DCEBFB", "#A9C6EC"],
    sea: "#2C8FDB",
    shallow: "#62BDEB",
    foam: "#E9FBFF",
    land: "#9AD777",
    tree: "#56AD5B",
    rock: "#B98F76",
    runway: "#33394F",
    route: "#FFFFFF",
    shade: "#8E9DD6",
    ink: "#1D2440",
  },
  couchant: {
    sky: ["#40479F", "#9A6FC0", "#F08FA0", "#FFD195"],
    cloud: ["#FFE9CF", "#F9AFAE", "#A67BC4"],
    sea: "#4A6FC4",
    shallow: "#8E94DC",
    foam: "#FFE3D0",
    land: "#D6BE74",
    tree: "#9A8F5C",
    rock: "#9C6A7C",
    runway: "#3A2F55",
    route: "#FFF6E6",
    shade: "#9A78C2",
    ink: "#2B1F48",
  },
  nuit: {
    sky: ["#0E1440", "#1F2A6E", "#3B4699", "#7C78C8"],
    cloud: ["#A9B4EC", "#6F7CC9", "#414C9C"],
    sea: "#23408F",
    shallow: "#3A62B8",
    foam: "#9CC6F5",
    land: "#4C8583",
    tree: "#2F6670",
    rock: "#4B4A86",
    runway: "#FFE48F",
    route: "#EEF2FF",
    shade: "#6E72C4",
    ink: "#0B1030",
  },
};

const SUN = new Vector3(-0.55, 0.75, 0.4).normalize();

/** Peinture en aplats : lumière, demi-teinte, ombre, avec des limites nettes comme sur un celluloïd. */
export function cel(color: string, shade: string, o: { tones?: [string, string, string]; vertexColors?: boolean } = {}): ShaderMaterial {
  const base = new Color(color);
  const [light, mid, dark] = o.tones?.map((c) => new Color(c)) ?? [
    base,
    base.clone().lerp(base.clone().multiply(new Color(shade)), 0.5),
    base.clone().multiply(new Color(shade)),
  ];
  return new ShaderMaterial({
    vertexColors: o.vertexColors ?? false,
    uniforms: { light: { value: light }, mid: { value: mid }, dark: { value: dark }, shade: { value: new Color(shade) }, sun: { value: SUN } },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vC;
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        vC = vec3(1.0);
        #ifdef USE_COLOR
          vC = color;
        #endif
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        vN = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 light; uniform vec3 mid; uniform vec3 dark; uniform vec3 shade; uniform vec3 sun;
      varying vec3 vN;
      varying vec3 vC;
      void main() {
        float d = dot(normalize(vN), sun);
        #ifdef USE_COLOR
          vec3 c = d > 0.05 ? vC : vC * shade;
        #else
          vec3 c = d > 0.35 ? light : d > -0.05 ? mid : dark;
        #endif
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Contour à l'encre : la même forme, gonflée de quelques pixels et vue de l'intérieur. */
export function inkLine(color: string, px: number, screen: IUniform<Vector2>): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    uniforms: { ink: { value: new Color(color) }, px: { value: px }, screen },
    vertexShader: `
      uniform float px; uniform vec2 screen;
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
        vec2 dir = (projectionMatrix * modelViewMatrix * vec4(n, 0.0)).xy * screen;
        gl_Position.xy += dir / max(length(dir), 1e-5) * px * 2.0 / screen * gl_Position.w;
      }`,
    fragmentShader: `
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Hasard reproductible : le décor est le même à chaque visite. */
export function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
