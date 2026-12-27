import { type Hour, type Palette, dice } from "./anime";

/** Un cumulus peint en trois aplats : les mêmes boules, redessinées plus claires et décalées vers le soleil. */
function cumulus(c: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, p: Palette, rnd: () => number) {
  const puffs: [number, number, number][] = [];
  const n = Math.round(7 + w / 60);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const dome = Math.sin(Math.PI * u) ** 0.75;
    const r = (0.17 + 0.13 * dome) * h * (0.75 + rnd() * 0.5) + w * 0.018;
    const rows = Math.round(1 + dome * 2.4);
    for (let k = 0; k <= rows; k++) puffs.push([x + (u - 0.5) * w * 0.88 + (rnd() - 0.5) * r * 1.2, base - (dome * (h - r) * k) / rows, r * (1 - (0.28 * k) / rows)]);
  }
  // Du fond vers l'avant : chaque boule garde son ombre visible derrière la suivante
  puffs.sort((p1, p2) => p1[1] - p2[1]);
  const ball = (px: number, py: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.fill();
  };
  c.save();
  c.beginPath();
  c.rect(x - w, base - h * 2, w * 2, h * 2);
  c.clip();
  for (const [px, py, r] of puffs) {
    ball(px, py, r, p.cloud[2]);
    ball(px - r * 0.07, py - r * 0.09, r * 0.92, p.cloud[1]);
    ball(px - r * 0.15, py - r * 0.18, r * 0.8, p.cloud[0]);
  }
  // Le bas du nuage passe à l'ombre
  c.globalCompositeOperation = "source-atop";
  c.globalAlpha = 0.5;
  for (const [px, , r] of puffs) ball(px, base + r * 0.35, r * 0.9, p.cloud[2]);
  c.globalAlpha = 1;
  c.restore();
}

function layer(paint: (c: CanvasRenderingContext2D, w: number, h: number) => void): string {
  const canvas = document.createElement("canvas");
  canvas.width = 2400;
  canvas.height = 800;
  const c = canvas.getContext("2d");
  if (c) paint(c, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

/** Le ciel : un dégradé, puis deux plans de nuages qui glissent à des vitesses différentes. */
export class Sky {
  readonly el = document.createElement("div");
  private far = document.createElement("div");
  private near = document.createElement("div");

  constructor(p: Palette, hour: Hour) {
    this.el.className = "sky";
    this.el.style.background = `linear-gradient(${p.sky.map((s, i) => `${s} ${[0, 34, 68, 100][i]}%`).join(", ")})`;
    const rnd = dice(hour === "nuit" ? 77 : 41);
    // Un nuage qui dépasse à droite est repeint à gauche : l'image se répète sans couture
    const loop = (c: CanvasRenderingContext2D, W: number, x: number, y: number, w: number, h: number) => {
      const seed = Math.ceil(rnd() * 1e6);
      for (const dx of [-W, 0, W]) cumulus(c, x + dx, y, w, h, p, dice(seed));
    };
    const far = layer((c, W, H) => {
      if (hour === "nuit") {
        c.fillStyle = "#FFFFFF";
        for (let i = 0; i < 260; i++) {
          const [x, y, r] = [rnd() * W, rnd() * H * 0.8, 0.8 + rnd() ** 4 * 3];
          c.globalAlpha = 0.45 + rnd() * 0.55;
          c.beginPath();
          // Étoile à quatre branches pour les plus grosses
          if (r > 2.4) {
            const s = r * 3.4;
            c.moveTo(x, y - s);
            for (const [a, b] of [[s, 0], [0, s], [-s, 0], [0, -s]]) c.quadraticCurveTo(x, y, x + a, y + b);
          } else c.arc(x, y, r, 0, 7);
          c.fill();
        }
        c.globalAlpha = 1;
      }
      if (hour !== "jour") {
        const [x, y, r] = hour === "nuit" ? [W * 0.17, H * 0.2, 46] : [W * 0.17, H * 0.5, 92];
        c.fillStyle = hour === "nuit" ? "#FFF6D6" : "#FFF0C2";
        c.globalAlpha = 0.16;
        for (const k of [2.1, 1.5]) {
          c.beginPath();
          c.arc(x, y, r * k, 0, 7);
          c.fill();
        }
        c.globalAlpha = 1;
        c.beginPath();
        c.arc(x, y, r, 0, 7);
        c.fill();
      }
      for (const [u, y, w, h] of [[0.05, 0.62, 300, 90], [0.3, 0.42, 380, 110], [0.52, 0.66, 260, 80], [0.72, 0.38, 330, 100], [0.9, 0.6, 360, 120]]) loop(c, W, u * W, y * H, w, h);
    });
    const near = layer((c, W, H) => {
      for (const [u, y, w, h] of [[0.02, 1.02, 760, 380], [0.27, 1.05, 560, 240], [0.48, 1.02, 820, 430], [0.76, 1.05, 620, 270], [0.9, 1.02, 520, 330]]) loop(c, W, u * W, y * H, w, h);
    });
    this.far.style.backgroundImage = `url(${far})`;
    this.near.style.backgroundImage = `url(${near})`;
    this.el.append(this.far, this.near);
  }

  /** Tourner la vue fait défiler le ciel ; le temps qui passe pousse les nuages. */
  turn(azimuth: number, wind: number, height: number) {
    const w = height * 3;
    this.far.style.backgroundPositionX = `${((azimuth / (2 * Math.PI)) * w - wind * 2).toFixed(1)}px`;
    this.near.style.backgroundPositionX = `${((azimuth / (2 * Math.PI)) * w * 2 - wind * 7).toFixed(1)}px`;
  }
}
