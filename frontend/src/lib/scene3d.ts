import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  Curve,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  type IUniform,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineSegments,
  type Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { type Hour, PALETTES, type Palette, cel, dice, hourOf, inkLine } from "./anime";
import type { TrackPoint } from "./api";
import { clip, fillAltitudes, modelOf } from "./flight3d";
import { num } from "./format";
import { AIRPORTS, type Bounds, polygons } from "./map";
import { Sky } from "./sky";

const STEPS = 8; // points de la courbe entre deux positions reçues
const FOV = 30;
const WAKE = 14; // morceaux de chaque filet d'aile
const UP = new Vector3(0, 1, 0);
const rad = (d: number) => (d * Math.PI) / 180;

export type Label = { key: string; text: string; kind: "airport" | "altitude" };
export type Moment = { t: number; alt: number; progress: number; playing: boolean; following: boolean };
type Options = {
  box: HTMLElement;
  track: TrackPoint[];
  bounds: Bounds;
  start: number;
  end: number;
  color: string;
  still: boolean;
  onMoment: (m: Moment) => void;
  onLabels: (at: Map<string, [number, number] | null>) => void;
};

/** La courbe passe par chaque position reçue, à son heure : l'avion garde ses vraies vitesses. */
class Path extends Curve<Vector3> {
  private curve: CatmullRomCurve3;
  constructor(points: Vector3[]) {
    super();
    this.curve = new CatmullRomCurve3(points, false, "centripetal");
  }
  getPoint(u: number, target = new Vector3()) {
    return this.curve.getPoint(u, target);
  }
  getPointAt(u: number, target = new Vector3()) {
    return this.curve.getPoint(u, target);
  }
  getTangentAt(u: number, target = new Vector3()) {
    return this.curve.getTangent(u, target);
  }
}

/** Silhouette de l'avion vu de dessus, nez vers le haut, envergure 1. */
function wing(half: [number, number][]): Shape {
  const s = new Shape();
  half.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  half
    .slice()
    .reverse()
    .forEach(([x, y]) => s.lineTo(-x, y));
  s.closePath();
  return s;
}
const WINGS: [number, number][] = [[0, 0.17], [0.05, 0.13], [0.5, -0.15], [0.5, -0.2], [0.05, -0.07], [0, -0.07]];
const TAIL: [number, number][] = [[0, -0.36], [0.03, -0.38], [0.18, -0.48], [0.18, -0.52], [0.02, -0.48], [0, -0.48]];
const OUTLINE: [number, number][] = [
  [0, 0.5], [0.035, 0.44], [0.05, 0.36], [0.05, 0.13], [0.5, -0.15], [0.5, -0.2], [0.05, -0.07],
  [0.04, -0.38], [0.18, -0.48], [0.18, -0.52], [0.02, -0.5], [0, -0.52],
];

/** Avion de dessin animé, un peu rond, nez vers +z, envergure 1. */
function aircraft(accent: string, p: Palette, ink: Material): Group {
  const g = new Group();
  const white = cel("#FFFFFF", p.shade);
  const mark = cel(accent, p.shade);
  const dark = new MeshBasicMaterial({ color: p.ink });
  const add = (geo: BufferGeometry, mat: Material, line = true) => {
    g.add(new Mesh(geo, mat));
    if (line) g.add(new Mesh(smooth(geo), ink));
  };
  const flat = (half: [number, number][], thick: number, y: number) =>
    new ExtrudeGeometry(wing(half), { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y, 0);
  add(new CapsuleGeometry(0.068, 0.8, 8, 18).rotateX(Math.PI / 2), white);
  // Verrière : un bandeau d'encre sur le dessus du nez
  add(new SphereGeometry(0.0705, 18, 6, Math.PI * 1.1, Math.PI * 0.8, Math.PI * 0.2, Math.PI * 0.17).rotateX(Math.PI / 2).translate(0, 0, 0.4), dark, false);
  add(flat(WINGS, 0.026, -0.012), white);
  add(flat(TAIL, 0.02, 0.035), mark);
  const fin = new Shape();
  fin.moveTo(-0.26, 0.04);
  fin.lineTo(-0.44, 0.25);
  fin.lineTo(-0.53, 0.25);
  fin.lineTo(-0.48, 0.04);
  add(new ExtrudeGeometry(fin, { depth: 0.022, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.011, 0, 0), mark);
  for (const side of [-1, 1]) add(new CylinderGeometry(0.036, 0.028, 0.14, 14).rotateX(Math.PI / 2).translate(side * 0.18, -0.055, 0.08), mark);
  return g;
}

/** Même forme sans arêtes cassées : le contour à l'encre reste continu dans les angles. */
function smooth(geo: BufferGeometry): BufferGeometry {
  const g = geo.clone();
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
}

function inside([x, y]: number[], ring: number[][]): boolean {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
}

/** Bande plate le long de plusieurs traits : écume, eau claire et bord des terres. */
function band(lines: [number, number][][], width: number, y: number): BufferGeometry {
  const xyz: number[] = [];
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const [[x1, z1], [x2, z2]] = [line[i - 1], line[i]];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (!len) continue;
      const [dx, dz] = [((x2 - x1) / len) * width * 0.5, ((z2 - z1) / len) * width * 0.5];
      // Un disque arrondit chaque angle
      for (let k = 0; k < 8; k++) {
        const [t, n] = [(k / 8) * Math.PI * 2, ((k + 1) / 8) * Math.PI * 2];
        xyz.push(x2, y, z2, x2 + Math.cos(n) * width * 0.5, y, z2 + Math.sin(n) * width * 0.5, x2 + Math.cos(t) * width * 0.5, y, z2 + Math.sin(t) * width * 0.5);
      }
      xyz.push(x1 - dz, y, z1 + dx, x2 - dz, y, z2 + dx, x1 + dz, y, z1 - dx, x1 + dz, y, z1 - dx, x2 - dz, y, z2 + dx, x2 + dz, y, z2 - dx);
    }
  return points(xyz);
}

export class FlightScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 1, 2000);
  private plane: Group;
  private hour: Hour;
  private look: Palette;
  private sky: Sky;
  private clouds = new Group();
  private screen: IUniform<Vector2> = { value: new Vector2(1, 1) };
  private wakes: Mesh[] = [];
  private wind = 0;
  private shadow: Mesh;
  private points: Vector3[] = [];
  private times: number[] = [];
  private alts: number[] = [];
  private banks: number[] = [];
  private growing: { geo: BufferGeometry; count: (i: number) => number }[] = [];
  private corners: Vector3[] = [];
  private anchors = new Map<string, Vector3>();
  labels: Label[] = [];
  lift: number;

  private seconds: number;
  private progress: number;
  private playing = false;
  private following = false;
  private directed: boolean; // la caméra s'approche toute seule pendant l'événement, tant qu'on n'y touche pas
  private azimuth = 0;
  private elevation = rad(30);
  private drift = 0;
  private held = false;
  private mix = 0; // 0 : vue d'ensemble, 1 : caméra près de l'avion
  private frame = 0;
  private last = 0;
  private visible = true;
  private o: Options;

  constructor(o: Options) {
    this.o = o;
    const alts = fillAltitudes(o.track);
    if (!alts) throw new Error("Altitudes indisponibles");
    const top = Math.max(...alts);
    const m = modelOf(o.bounds, top);
    this.lift = m.lift;
    const y = (a: number) => (a / 1000) * m.lift;
    const span = Math.hypot(m.width, m.depth);

    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.hour = hourOf(o.start);
    this.look = PALETTES[this.hour];
    this.sky = new Sky(this.look, this.hour);
    this.renderer.domElement.className = "absolute inset-0 size-full";
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    o.box.prepend(this.sky.el, this.renderer.domElement);

    this.ground(o.bounds, m.place, m.width, m.depth, span);

    // La trace : un tube, un voile jusqu'au sol, et un montant à chaque position reçue
    const given = o.track.map((q, i) => {
      const [x, z] = m.place(q[1], q[2]);
      return new Vector3(x, y(alts[i]), z);
    });
    const path = new Path(given);
    const n = (given.length - 1) * STEPS;
    for (let i = 0; i <= n; i++) {
      const k = Math.min(Math.floor(i / STEPS), given.length - 2);
      const u = i / STEPS - k;
      this.points.push(path.getPoint(i / n));
      this.times.push(o.track[k][0] + u * (o.track[k + 1][0] - o.track[k][0]));
      this.alts.push(alts[k] + u * (alts[k + 1] - alts[k]));
    }
    this.banks = this.bankAngles();
    this.trace(path, n, span, given.length);

    this.plane = aircraft(o.color, this.look, inkLine(this.look.ink, 1.6, this.screen));
    this.scene.add(this.plane);
    this.shadow = new Mesh(new ShapeGeometry(wing(OUTLINE)).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: this.look.ink, transparent: true, opacity: 0.38, side: DoubleSide, depthWrite: false }));
    this.scene.add(this.shadow);
    // Deux filets blancs au bout des ailes, redessinés à chaque image
    for (let k = 0; k < 2; k++) {
      const geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(new Float32Array(WAKE * 6 * 3), 3).setUsage(DynamicDrawUsage));
      const wake = new Mesh(geo, new MeshBasicMaterial({ color: "#FFFFFF", side: DoubleSide }));
      wake.frustumCulled = false;
      this.wakes.push(wake);
      this.scene.add(wake);
    }

    // Repères : aéroports et échelle d'altitude dans un angle du plateau
    for (const [code, a] of Object.entries(AIRPORTS)) {
      const [x, z] = m.place(a.lat, a.lon);
      if (Math.abs(x) > m.width / 2 || Math.abs(z) > m.depth / 2) continue;
      this.labels.push({ key: code, text: code, kind: "airport" });
      this.anchors.set(code, new Vector3(x, 0, z));
    }
    const step = top > 4500 ? 2000 : top > 1800 ? 1000 : 500;
    const height = y(top);
    // L'échelle se place dans l'angle le plus loin de la trace, pour ne pas s'y superposer
    const [cx, cz] = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
      .map(([sx, sz]) => [(sx * m.width) / 2, (sz * m.depth) / 2])
      .map((c) => ({ c, room: Math.min(...given.map((p) => Math.hypot(p.x - c[0], p.z - c[1]))) }))
      .reduce((a, b) => (b.room > a.room * 1.15 ? b : a)).c;
    const ruler: number[] = [cx, 0, cz, cx, height, cz];
    for (let a = step; y(a) <= height + 0.01; a += step) {
      ruler.push(cx - span * 0.008, y(a), cz, cx + span * 0.008, y(a), cz);
      const key = `alt${a}`;
      this.labels.push({ key, text: `${num(a)} m`, kind: "altitude" });
      this.anchors.set(key, new Vector3(cx, y(a), cz));
    }
    this.scene.add(new LineSegments(points(ruler), new LineBasicMaterial({ color: this.look.ink })));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.corners.push(new Vector3((sx * m.width) / 2, -span * 0.05, (sz * m.depth) / 2));
    this.corners.push(new Vector3(cx, height, cz), ...given);

    this.seconds = Math.min(24, Math.max(12, (this.times[n] - this.times[0]) / 130));
    this.progress = o.still ? 1 : 0;
    // Un événement qui passe en moins de trois secondes ne vaut pas un aller-retour de caméra
    this.directed = !o.still && ((o.end - o.start) / (this.times[n] - this.times[0])) * this.seconds >= 3;
    this.resize();
    this.azimuth = this.bestAngle();
    this.apply();
  }

  /** Une île dans le ciel : la carte sur le dessus, la roche dessous, les nuages autour. */
  private ground(b: Bounds, place: (lat: number, lon: number) => [number, number], width: number, depth: number, span: number) {
    const look = this.look;
    const thick = span * 0.007;
    const base = span * 0.012;
    const basic = (color: string) => new MeshBasicMaterial({ color });
    const ink = inkLine(look.ink, 1.6, this.screen);
    const box = new BoxGeometry(width, base, depth).translate(0, -thick - base / 2, 0);
    const rim = basic(look.shallow);
    this.scene.add(new Mesh(box, [rim, rim, basic(look.sea), rim, rim, rim]), new Mesh(smooth(box), ink));
    const rock = this.rock(width, depth, span, -thick - base);
    this.scene.add(new Mesh(rock, cel(look.rock, look.shade)), new Mesh(smooth(rock), ink));

    const top = basic(look.land);
    const cliff = basic(new Color(look.land).multiply(new Color(look.shade)).getStyle());
    const coast: [number, number][][] = [];
    const rings: number[][][] = [];
    const edge = ([lon, lat]: number[]) => [b.lon0, b.lon1].some((v) => Math.abs(lon - v) < 1e-9) || [b.lat0, b.lat1].some((v) => Math.abs(lat - v) < 1e-9);
    for (const ring of polygons.flat()) {
      const cut = clip(ring, b);
      if (cut.length < 3) continue;
      rings.push(cut);
      const shape = new Shape();
      const flat = cut.map(([lon, lat]) => place(lat, lon));
      flat.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
      const geo = new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -thick, 0);
      this.scene.add(new Mesh(geo, [top, cliff]));
      cut.forEach((q, i) => {
        const j = (i + 1) % cut.length;
        if (!(edge(q) && edge(cut[j]))) coast.push([flat[i], flat[j]]);
      });
    }
    // Le bord des terres au trait, puis l'écume et l'eau claire au pied des côtes, coupées au bord de l'île
    const strip = (w: number, y: number, color: string) => {
      const geo = band(coast, w, y);
      const xyz = geo.getAttribute("position");
      for (let i = 0; i < xyz.count; i++) xyz.setXYZ(i, clamp(xyz.getX(i), width / 2), y, clamp(xyz.getZ(i), depth / 2));
      this.scene.add(new Mesh(geo, new MeshBasicMaterial({ color, side: DoubleSide })));
    };
    strip(span * 0.034, -thick + span * 0.0006, look.shallow);
    strip(span * 0.015, -thick + span * 0.0012, look.foam);
    strip(span * 0.0022, span * 0.0004, look.ink);

    const tar = basic(look.runway);
    const airports: [number, number][] = [];
    for (const a of Object.values(AIRPORTS)) {
      airports.push(place(a.lat, a.lon));
      for (const [la1, lo1, la2, lo2] of a.runways) {
        const [x1, z1] = place(la1, lo1);
        const [x2, z2] = place(la2, lo2);
        if (Math.max(Math.abs(x1), Math.abs(x2)) > width / 2 || Math.max(Math.abs(z1), Math.abs(z2)) > depth / 2) continue;
        const run = new Mesh(new BoxGeometry(span * 0.0028, 0.02, Math.hypot(x2 - x1, z2 - z1)), tar);
        run.position.set((x1 + x2) / 2, span * 0.0006, (z1 + z2) / 2);
        run.rotation.y = Math.atan2(x2 - x1, z2 - z1);
        this.scene.add(run);
      }
    }
    this.scenery(b, place, rings, airports, span, ink);
    this.cumulus(width, depth, span);
  }

  /** Le dessous de l'île : des étages de roche qui se resserrent, à facettes. */
  private rock(width: number, depth: number, span: number, y: number): BufferGeometry {
    const rnd = dice(9);
    const per = 40;
    const outline = Array.from({ length: per }, (_, i) => {
      const u = (i / per) * 4;
      const [k, v] = [Math.floor(u), (u % 1) * 2 - 1];
      return [[v, -1], [1, v], [-v, 1], [-1, -v]][k];
    });
    const levels = [[1, 0], [0.9, 0.022], [0.72, 0.05], [0.42, 0.075], [0.1, 0.1]].map(([scale, down], l) =>
      outline.map(([x, z]) => {
        const s = l ? scale * (0.93 + rnd() * 0.14) : 1;
        return [(x * width * s) / 2, y - span * down * (l ? 0.75 + rnd() * 0.5 : 1), (z * depth * s) / 2];
      }),
    );
    const xyz: number[] = [];
    for (let l = 1; l < levels.length; l++)
      for (let i = 0; i < per; i++) {
        const j = (i + 1) % per;
        const [a, b, c, d] = [levels[l - 1][i], levels[l - 1][j], levels[l][i], levels[l][j]];
        xyz.push(...a, ...b, ...c, ...b, ...d, ...c);
      }
    const geo = points(xyz);
    geo.computeVertexNormals();
    return geo;
  }

  /** Arbres posés sur les terres, lumières de la ville la nuit, et la mosquée au cœur d'Istanbul. */
  private scenery(b: Bounds, place: (lat: number, lon: number) => [number, number], rings: number[][][], airports: [number, number][], span: number, ink: Material) {
    const rnd = dice(23);
    const free = (x: number, z: number, room: number) => airports.every(([ax, az]) => Math.hypot(x - ax, z - az) > room);
    const spots = (count: number, pick: () => [number, number], room: number) => {
      const found: [number, number][] = [];
      for (let i = 0; i < count * 12 && found.length < count; i++) {
        const [lat, lon] = pick();
        const [x, z] = place(lat, lon);
        if (lat > b.lat0 && lat < b.lat1 && lon > b.lon0 && lon < b.lon1 && free(x, z, room) && rings.some((r) => inside([lon, lat], r))) found.push([x, z]);
      }
      return found;
    };
    const put = (at: [number, number][], geo: BufferGeometry, size: number, mats: Material[]) => {
      if (!at.length) return;
      const o = new Object3D();
      const scales = at.map(() => size * (0.7 + rnd() * 0.7));
      for (const mat of mats) {
        const m = new InstancedMesh(geo, mat, at.length);
        at.forEach(([x, z], i) => {
          o.position.set(x, 0, z);
          o.scale.setScalar(scales[i]);
          o.updateMatrix();
          m.setMatrixAt(i, o.matrix);
        });
        m.frustumCulled = false;
        this.scene.add(m);
      }
    };
    // Les arbres poussent par bosquets
    const groves = Array.from({ length: 26 }, () => [b.lat0 + rnd() * (b.lat1 - b.lat0), b.lon0 + rnd() * (b.lon1 - b.lon0)]);
    const trees = spots(110, () => {
      const [la, lo] = groves[Math.floor(rnd() * groves.length)];
      return [la + (rnd() - 0.5) * (b.lat1 - b.lat0) * 0.07, lo + (rnd() - 0.5) * (b.lon1 - b.lon0) * 0.07];
    }, span * 0.05);
    put(trees, new SphereGeometry(1, 10, 7).scale(1, 0.95, 1).translate(0, 0.6, 0), span * 0.0052, [cel(this.look.tree, this.look.shade), ink]);
    if (this.hour === "nuit") {
      const lights = spots(150, () => [41.03 + (rnd() + rnd() - 1) * 0.16, 28.95 + (rnd() + rnd() - 1) * 0.42], span * 0.02);
      put(lights, new SphereGeometry(1, 6, 4), span * 0.0017, [new MeshBasicMaterial({ color: "#FFE48F" })]);
    }
    const [x, z] = place(41.012, 28.965);
    if (41.012 > b.lat0 && 41.012 < b.lat1 && 28.965 > b.lon0 && 28.965 < b.lon1) {
      const stone = [
        new BoxGeometry(1.5, 0.5, 1.5).translate(0, 0.25, 0),
        ...[-1, 1].flatMap((i) => [-1, 1].map((j) => new CylinderGeometry(0.09, 0.11, 1.9, 8).translate(i * 0.95, 0.95, j * 0.95))),
      ];
      const roof = [
        new SphereGeometry(0.62, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.5, 0),
        ...[-1, 1].flatMap((i) => [-1, 1].map((j) => new ConeGeometry(0.13, 0.5, 8).translate(i * 0.95, 2.15, j * 0.95))),
      ];
      for (const [parts, color] of [[stone, "#FFF3DC"], [roof, "#5E8FA8"]] as const) {
        const geo = mergeGeometries(parts);
        for (const m of [new Mesh(geo, cel(color, this.look.shade)), new Mesh(smooth(geo), ink)]) {
          m.position.set(x, 0, z);
          m.scale.setScalar(span * 0.0095);
          this.scene.add(m);
        }
      }
    }
  }

  /** Nuages en volume autour de l'île, plus bas que la carte pour ne jamais cacher le vol. */
  private cumulus(width: number, depth: number, span: number) {
    const rnd = dice(5);
    const heaps = 11;
    const each = 9;
    const mesh = new InstancedMesh(new IcosahedronGeometry(1, 3), cel("#FFFFFF", this.look.shade, { tones: this.look.cloud }), heaps * each);
    const o = new Object3D();
    for (let i = 0; i < heaps; i++) {
      const a = ((i + rnd() * 0.6) / heaps) * Math.PI * 2;
      const [cx, cz] = [Math.cos(a) * (width / 2 + span * 0.05), Math.sin(a) * (depth / 2 + span * 0.05)];
      const size = span * (0.022 + rnd() * 0.016);
      for (let k = 0; k < each; k++) {
        const u = k / (each - 1) - 0.5;
        const r = size * (1 - Math.abs(u) * 1.1) * (0.75 + rnd() * 0.4);
        o.position.set(cx - Math.sin(a) * u * size * 5, -span * 0.085 + r * 0.45, cz + Math.cos(a) * u * size * 5 + (rnd() - 0.5) * size);
        o.scale.set(r, r * 0.82, r);
        o.updateMatrix();
        mesh.setMatrixAt(i * each + k, o.matrix);
      }
    }
    mesh.frustumCulled = false;
    this.clouds.add(mesh);
    this.scene.add(this.clouds);
  }

  private trace(path: Path, n: number, span: number, given: number) {
    const { start, end, color } = this.o;
    const plain = new Color(this.look.route);
    // La nuit, les couleurs des événements s'éclaircissent pour rester lisibles
    const strong = this.hour === "nuit" ? new Color(color).offsetHSL(0, 0.15, 0.14) : new Color(color);
    const pale = strong.clone().lerp(new Color("#FFFFFF"), 0.45);
    const tint = (i: number) => (this.times[i] >= start && this.times[i] <= end ? strong : plain);
    const sides = 8;
    const tube = new TubeGeometry(path, n, span * 0.0029, sides, false);
    const colors = new Float32Array((n + 1) * (sides + 1) * 3);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= sides; j++) tint(i).toArray(colors, (i * (sides + 1) + j) * 3);
    tube.setAttribute("color", new BufferAttribute(colors, 3));
    this.scene.add(new Mesh(tube, cel("#FFFFFF", this.look.shade, { vertexColors: true })), new Mesh(tube, inkLine(this.look.ink, 1.8, this.screen)));
    this.growing.push({ geo: tube, count: (i) => i * sides * 6 });

    const wall: number[] = [];
    const wallColors: number[] = [];
    const wallIndex: number[] = [];
    const foot: number[] = [];
    this.points.forEach((p, i) => {
      wall.push(p.x, p.y, p.z, p.x, 0.02, p.z);
      foot.push(p.x, 0.05, p.z);
      const c = (tint(i) === strong ? pale : plain).toArray();
      wallColors.push(...c, ...c);
      if (i < n) wallIndex.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    });
    const veil = points(wall, wallColors);
    veil.setIndex(wallIndex);
    this.scene.add(new Mesh(veil, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.24, side: DoubleSide, depthWrite: false })));
    this.growing.push({ geo: veil, count: (i) => i * 6 });

    const posts: number[] = [];
    const postColors: number[] = [];
    for (let k = 0; k < given; k++) {
      const p = this.points[k * STEPS];
      posts.push(p.x, p.y, p.z, p.x, 0.02, p.z);
      postColors.push(...tint(k * STEPS).toArray(), ...tint(k * STEPS).toArray());
    }
    const postGeo = points(posts, postColors);
    this.scene.add(new LineSegments(postGeo, new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false })));
    this.growing.push({ geo: postGeo, count: (i) => (Math.floor(i / STEPS) + 1) * 2 });

    const footGeo = points(foot);
    this.scene.add(new Line(footGeo, new LineBasicMaterial({ color: this.look.ink, transparent: true, opacity: 0.5 })));
    this.growing.push({ geo: footGeo, count: (i) => i + 1 });
  }

  /** Inclinaison dans les virages, tirée de la vitesse de rotation du cap. */
  private bankAngles(): number[] {
    const last = this.points.length - 1;
    const heading = (i: number) => {
      const a = this.points[Math.max(0, i - 1)];
      const b = this.points[Math.min(last, i + 1)];
      return Math.atan2(b.x - a.x, b.z - a.z);
    };
    const raw = this.points.map((_, i) => {
      const a = Math.max(0, i - STEPS / 2);
      const b = Math.min(last, i + STEPS / 2);
      const turn = Math.atan2(Math.sin(heading(b) - heading(a)), Math.cos(heading(b) - heading(a)));
      return Math.max(-0.6, Math.min(0.6, (turn / (this.times[b] - this.times[a] || 1)) * 16));
    });
    return raw.map((_, i) => {
      const part = raw.slice(Math.max(0, i - STEPS), i + STEPS + 1);
      return part.reduce((s, v) => s + v, 0) / part.length;
    });
  }

  /** Le cadrage le plus serré qui garde tout le vol à l'écran, pour un angle donné. */
  private fit(azimuth: number, elevation: number): { distance: number; target: Vector3 } {
    const back = direction(azimuth, elevation);
    const right = new Vector3().crossVectors(UP, back).normalize();
    const up = new Vector3().crossVectors(back, right);
    const v = Math.tan(rad(FOV / 2)) * 0.88;
    const h = v * this.camera.aspect;
    const seen = this.corners.map((p) => [p.dot(right), p.dot(up), p.dot(back)]);
    let [x, y, distance] = [0, 0, 0];
    // La perspective grossit ce qui est devant : on recentre l'image, puis on resserre, plusieurs fois
    for (let k = 0; k < 8; k++) {
      distance = Math.max(...seen.map(([a, b, c]) => c + Math.max(Math.abs(a - x) / h, Math.abs(b - y) / v)));
      const xs = seen.map(([a, , c]) => (a - x) / (distance - c));
      const ys = seen.map(([, b, c]) => (b - y) / (distance - c));
      x += ((Math.min(...xs) + Math.max(...xs)) / 2) * distance * 0.8;
      y += ((Math.min(...ys) + Math.max(...ys)) / 2) * distance * 0.8;
    }
    distance = Math.max(...seen.map(([a, b, c]) => c + Math.max(Math.abs(a - x) / h, Math.abs(b - y) / v)));
    return { distance, target: right.multiplyScalar(x).addScaledVector(up, y) };
  }

  /** L'angle qui montre le vol en grand et l'événement de près, en gardant le nord vers le haut quand c'est équivalent. */
  private bestAngle(): number {
    const during = this.points.filter((_, i) => this.times[i] >= this.o.start && this.times[i] <= this.o.end);
    const event = during.reduce((s, p) => s.add(p), new Vector3()).divideScalar(during.length || 1);
    let best = 0;
    let score = Infinity;
    for (let d = -175; d <= 180; d += 5) {
      const { distance } = this.fit(rad(d), this.elevation);
      const near = distance - event.dot(direction(rad(d), this.elevation));
      const s = (distance + near) * (1 + Math.abs(d) / 900);
      if (s < score) [best, score] = [d, s];
    }
    return rad(best + (best > 0 ? -12 : 12));
  }

  private apply() {
    const at = this.progress * (this.times[this.times.length - 1] - this.times[0]) + this.times[0];
    let i = this.times.findIndex((t) => t > at) - 1;
    if (i < 0) i = this.times.length - 2;
    const u = Math.min(1, (at - this.times[i]) / (this.times[i + 1] - this.times[i] || 1));
    const pos = this.points[i].clone().lerp(this.points[i + 1], u);
    const step = this.progress >= 1 ? this.points.length - 1 : i;
    for (const g of this.growing) g.geo.setDrawRange(0, g.count(step));

    const azimuth = this.azimuth + this.drift;
    const back = direction(azimuth, this.elevation);
    const wide = this.fit(azimuth, this.elevation);
    const ease = this.mix * this.mix * (3 - 2 * this.mix);
    const distance = wide.distance * (1 - ease * 0.6);
    const target = wide.target.lerp(pos, ease);
    this.camera.position.copy(target).addScaledVector(back, distance);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();

    const from = this.points[Math.max(0, i - 2)];
    const to = this.points[Math.min(this.points.length - 1, i + 3)];
    const yaw = Math.atan2(to.x - from.x, to.z - from.z);
    const climb = Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z) || 1);
    const size = distance * 0.1 * (1 + ease * 0.6);
    this.plane.position.copy(pos);
    this.plane.rotation.set(-climb * 0.6, yaw, -(this.banks[i] + u * (this.banks[i + 1] - this.banks[i])), "YXZ");
    this.plane.scale.setScalar(size);
    this.shadow.position.set(pos.x, 0.08, pos.z);
    this.shadow.rotation.y = yaw;
    this.shadow.scale.setScalar(size * 0.9);

    this.plane.updateMatrixWorld();
    this.drawWakes(i + u, size);
    this.clouds.rotation.y = this.wind * 0.004;
    this.sky.turn(azimuth, this.wind, this.o.box.clientHeight);
    this.renderer.render(this.scene, this.camera);
    const places = new Map<string, [number, number] | null>();
    for (const [key, p] of this.anchors) {
      const q = p.clone().project(this.camera);
      places.set(key, Math.abs(q.x) > 0.97 || Math.abs(q.y) > 0.97 || q.z > 1 ? null : [(q.x + 1) / 2, (1 - q.y) / 2]);
    }
    this.o.onLabels(places);
    this.o.onMoment({ t: at, alt: this.alts[i] + u * (this.alts[i + 1] - this.alts[i]), progress: this.progress, playing: this.playing, following: this.following });
  }

  /** Filets d'air derrière chaque bout d'aile, qui s'affinent jusqu'à disparaître. */
  private drawWakes(at: number, size: number) {
    const last = this.points.length - 1;
    const spot = (v: number) => {
      const i = Math.min(last - 1, Math.max(0, Math.floor(v)));
      return this.points[i].clone().lerp(this.points[i + 1], Math.min(1, Math.max(0, v - i)));
    };
    // Longueur : un peu plus d'une envergure, comptées le long de la route
    const trail: Vector3[] = [spot(at)];
    let v = at;
    while (trail.length <= WAKE && v > 0) {
      const from = trail[trail.length - 1];
      let next = from;
      while (v > 0 && next.distanceTo(from) < (size * 1.3) / WAKE) {
        v -= 0.25;
        next = spot(v);
      }
      trail.push(next);
    }
    this.wakes.forEach((wake, w) => {
      const xyz = wake.geometry.getAttribute("position") as BufferAttribute;
      const side = w ? 1 : -1;
      // Le filet part du bout de l'aile, même inclinée, puis rejoint la route
      const tip = this.plane.localToWorld(new Vector3(side * 0.485, -0.02, -0.17));
      const gap = new Vector3();
      const rows = trail.map((p, k) => {
        const [a, b] = [trail[Math.max(0, k - 1)], trail[Math.min(trail.length - 1, k + 1)]];
        const flat = new Vector3(a.z - b.z, 0, b.x - a.x).normalize();
        const thin = (1 - k / Math.max(1, trail.length - 1)) * size * 0.02;
        const c = p.clone().addScaledVector(flat, side * size * 0.48);
        if (!k) gap.copy(tip).sub(c);
        c.addScaledVector(gap, (1 - k / Math.max(1, trail.length - 1)) ** 2);
        return [c.clone().addScaledVector(flat, thin), c.addScaledVector(flat, -thin)];
      });
      let n = 0;
      for (let k = 1; k < rows.length; k++) for (const q of [rows[k - 1][0], rows[k - 1][1], rows[k][0], rows[k][0], rows[k - 1][1], rows[k][1]]) xyz.setXYZ(n++, q.x, q.y, q.z);
      xyz.needsUpdate = true;
      wake.geometry.setDrawRange(0, n);
      wake.visible = this.progress > 0 && this.progress < 1;
    });
  }

  private tick = (now: number) => {
    this.frame = 0;
    const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0);
    this.last = now;
    if (this.playing) {
      this.progress = Math.min(1, this.progress + dt / this.seconds);
      this.wind += dt;
      if (!this.held) this.drift = rad(-16) * (1 - this.progress) + rad(10) * this.progress;
      if (this.directed) {
        const at = this.times[0] + this.progress * (this.times[this.times.length - 1] - this.times[0]);
        this.following = this.progress < 1 && at >= this.o.start && at <= this.o.end;
      }
      if (this.progress >= 1) this.playing = false;
    }
    const goal = this.following ? 1 : 0;
    this.mix = this.o.still ? goal : goal > this.mix ? Math.min(goal, this.mix + dt / 0.7) : Math.max(goal, this.mix - dt / 0.7);
    this.apply();
    if (this.playing || this.mix !== goal) this.wake();
    else this.last = 0;
  };

  private wake() {
    if (!this.frame && this.visible) this.frame = requestAnimationFrame(this.tick);
  }

  play() {
    if (this.progress >= 1) this.progress = 0;
    this.playing = true;
    this.wake();
  }
  pause() {
    this.playing = false;
    this.wake();
  }
  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }
  seek(progress: number) {
    this.directed = false;
    this.playing = false;
    this.progress = progress;
    this.wake();
  }
  follow(on: boolean) {
    this.directed = false;
    this.following = on;
    this.wake();
  }
  turn(dx: number, dy: number) {
    if (!this.held) {
      this.azimuth += this.drift;
      this.drift = 0;
      this.held = true;
    }
    this.azimuth -= dx;
    this.elevation = Math.min(rad(80), Math.max(rad(8), this.elevation + dy));
    this.wake();
  }
  /** Hors de l'écran, plus rien n'est dessiné. */
  show(on: boolean) {
    this.visible = on;
    this.last = 0;
    if (on) this.wake();
    else {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.o.box;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.screen.value.set(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.wake();
  }
  dispose() {
    cancelAnimationFrame(this.frame);
    this.scene.traverse((x) => {
      if (x instanceof Mesh || x instanceof Line) {
        x.geometry.dispose();
        for (const mat of [x.material].flat()) mat.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.sky.el.remove();
  }
}

const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));

function direction(azimuth: number, elevation: number): Vector3 {
  return new Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
}

function points(xyz: number[], colors?: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(xyz), 3));
  if (colors) g.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
  return g;
}
