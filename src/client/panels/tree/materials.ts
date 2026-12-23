import { ICONS } from "../../ui/icons.gen";
import {
  NOISE_SIZE,
  noisePixels,
  tileHash,
} from "../../world/terrain/NoisePixels";
import { edgeOf, pathOf, REACH } from "./shapes";

type Ctx = CanvasRenderingContext2D;
/** The part of the sheet a material covers, in CSS pixels. */
interface Slab {
  x: number;
  w: number;
  h: number;
}
interface Motif {
  icon: string;
  /** Its middle and size, as shares of the slab. */
  at: readonly [number, number, number];
  turn?: number;
}
interface Material {
  paint: (c: Ctx, slab: Slab) => void;
  motifs: readonly Motif[];
  /** What the large drawings are in. */
  mark: string;
}

const rand = (i: number, seed: number) => tileHash(i, seed, 21);

function wash(c: Ctx, { x, w, h }: Slab, stops: readonly string[]): void {
  const g = c.createLinearGradient(x, 0, x + w * 0.35, h);
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
  c.fillStyle = g;
  c.fillRect(x - REACH, 0, w + REACH * 2, h);
}

let grains: HTMLCanvasElement[] | null = null;
/** Dark and light specks from the noise the ground uses: broad, then fine. */
function grain(c: Ctx, { x, w, h }: Slab, kind: 0 | 1, alpha: number): void {
  grains ??= [0, 3].map((channel) => {
    const noise = noisePixels();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = NOISE_SIZE;
    const g = canvas.getContext("2d")!;
    const image = g.createImageData(NOISE_SIZE, NOISE_SIZE);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = noise[i + channel] - 128;
      image.data.fill(v > 0 ? 255 : 0, i, i + 3);
      image.data[i + 3] = Math.min(255, Math.abs(v) * 2);
    }
    g.putImageData(image, 0, 0);
    return canvas;
  });
  c.save();
  c.globalAlpha = alpha;
  c.fillStyle = c.createPattern(grains[kind], "repeat")!;
  c.fillRect(x - REACH, 0, w + REACH * 2, h);
  c.restore();
}

function stone(c: Ctx, slab: Slab): void {
  const { x, w, h } = slab;
  wash(c, slab, ["#c79f6b", "#b18552", "#98693c"]);
  grain(c, slab, 0, 0.32);
  grain(c, slab, 1, 0.3);
  // Courses of blocks, each joint a shadow with light under it.
  const tall = h / 5;
  const joint = (draw: () => void) => {
    for (const [off, color] of [
      [1.5, "rgb(255 232 188 / 0.3)"],
      [0, "rgb(62 34 12 / 0.42)"],
    ] as const) {
      c.save();
      c.translate(off, off);
      c.strokeStyle = color;
      c.lineWidth = 1.6;
      c.beginPath();
      draw();
      c.stroke();
      c.restore();
    }
  };
  for (let row = 0; row < 5; row++) {
    const y = row * tall;
    joint(() => {
      c.moveTo(x - REACH, y);
      for (let k = 1; k <= 8; k++) {
        c.lineTo(x + (k / 8) * (w + REACH), y + (rand(k, row) - 0.5) * 3);
      }
      for (let k = 0; k < 2; k++) {
        const at = x + ((k + 0.25 + (row % 2) * 0.5) / 2) * w;
        c.moveTo(at, y);
        c.lineTo(at + (rand(k, row + 9) - 0.5) * 4, y + tall);
      }
    });
  }
}

function oak(c: Ctx, slab: Slab): void {
  const { x, w, h } = slab;
  wash(c, slab, ["#4d2c18", "#3d2110", "#2f180b"]);
  const plank = h / 6;
  for (let row = 0; row < 6; row++) {
    const top = row * plank;
    c.fillStyle = `rgb(${rand(row, 1) > 0.5 ? "255 190 120" : "0 0 0"} / ${0.03 + 0.06 * rand(row, 2)})`;
    c.fillRect(x - REACH, top, w + REACH * 2, plank);
    for (let i = 0; i < 26; i++) {
      const y = top + rand(i, row + 3) * plank;
      const lean = (rand(i, row + 30) - 0.5) * 9;
      c.strokeStyle =
        rand(i, row + 60) > 0.45
          ? `rgb(18 8 2 / ${0.12 + 0.3 * rand(i, row + 90)})`
          : "rgb(226 160 98 / 0.09)";
      c.lineWidth = 0.6 + 1.5 * rand(i, row + 120);
      c.beginPath();
      c.moveTo(x - REACH, y);
      c.bezierCurveTo(
        x + w * 0.3,
        y + lean,
        x + w * 0.65,
        y - lean,
        x + w + REACH,
        y + lean * 0.4,
      );
      c.stroke();
    }
    c.fillStyle = "rgb(8 3 0 / 0.75)";
    c.fillRect(x - REACH, top - 1, w + REACH * 2, 2);
    c.fillStyle = "rgb(255 200 140 / 0.12)";
    c.fillRect(x - REACH, top + 1, w + REACH * 2, 1);
  }
  grain(c, slab, 1, 0.12);
}

function paper(c: Ctx, slab: Slab): void {
  const { x, w, h } = slab;
  wash(c, slab, ["#ece0c0", "#e2d3ac", "#d6c394"]);
  grain(c, slab, 0, 0.16);
  grain(c, slab, 1, 0.16);
  // Working lines of whoever drew on it.
  c.strokeStyle = "rgb(120 74 44 / 0.2)";
  c.lineWidth = 0.9;
  c.beginPath();
  for (let k = 1; k <= 3; k++) {
    c.moveTo(x + w * 0.62 + k * 38, h * 0.62);
    c.arc(x + w * 0.62, h * 0.62, k * 38, 0, Math.PI * 2);
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    c.moveTo(x + w * 0.62, h * 0.62);
    c.lineTo(x + w * 0.62 + Math.cos(a) * w, h * 0.62 + Math.sin(a) * w);
  }
  c.stroke();
}

function steel(c: Ctx, slab: Slab): void {
  const { x, w, h } = slab;
  wash(c, slab, ["#232c38", "#1b222d", "#141a23"]);
  // A poster's sunrise.
  const [sx, sy] = [x + w * 0.5, h * 1.02];
  c.fillStyle = "rgb(214 168 88 / 0.085)";
  for (let k = 0; k < 13; k++) {
    const a = Math.PI + ((k + 0.25) / 13) * Math.PI;
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(sx + Math.cos(a) * h * 2, sy + Math.sin(a) * h * 2);
    c.lineTo(
      sx + Math.cos(a + 0.115) * h * 2,
      sy + Math.sin(a + 0.115) * h * 2,
    );
    c.fill();
  }
  // Towers in front of it.
  for (let k = 0; k < 9; k++) {
    const wide = w / 9;
    const tall = h * (0.1 + 0.26 * rand(k, 5));
    const left = x + k * wide;
    c.fillStyle = k % 2 === 0 ? "rgb(9 12 17 / 0.5)" : "rgb(9 12 17 / 0.34)";
    c.fillRect(left, h - tall, wide, tall);
    c.fillRect(left + wide * 0.22, h - tall - 14, wide * 0.56, 14);
    c.fillRect(left + wide * 0.42, h - tall - 34, wide * 0.16, 20);
  }
  grain(c, slab, 1, 0.07);
}

function sky(c: Ctx, slab: Slab): void {
  const { x, w, h } = slab;
  wash(c, slab, ["#1a1440", "#100d2c", "#070716"]);
  for (const [cx, cy, r, color] of [
    [0.75, 0.25, 0.75, "146 84 214"],
    [0.2, 0.72, 0.7, "46 118 204"],
  ] as const) {
    const at = [x + w * cx, h * cy] as const;
    const g = c.createRadialGradient(...at, 0, ...at, w * r);
    g.addColorStop(0, `rgb(${color} / 0.3)`);
    g.addColorStop(1, `rgb(${color} / 0)`);
    c.fillStyle = g;
    c.fillRect(x - REACH, 0, w + REACH * 2, h);
  }
  for (let i = 0; i < 170; i++) {
    const bright = rand(i, 3) ** 3;
    c.fillStyle = `rgb(${rand(i, 4) > 0.8 ? "255 220 180" : "220 232 255"} / ${0.25 + 0.75 * bright})`;
    c.beginPath();
    c.arc(
      x + rand(i, 1) * w,
      rand(i, 2) * h,
      0.45 + 1.2 * bright,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
}

const MATERIALS: readonly Material[] = [
  {
    paint: stone,
    mark: "rgb(66 36 12 / 0.17)",
    motifs: [
      { icon: "great-pyramid", at: [0.42, 0.78, 0.92] },
      { icon: "eye-of-horus", at: [0.78, 0.36, 0.4] },
    ],
  },
  {
    paint: oak,
    mark: "rgb(214 150 84 / 0.12)",
    motifs: [
      { icon: "castle", at: [0.6, 0.72, 0.95] },
      { icon: "fleur-de-lys", at: [0.2, 0.3, 0.5] },
    ],
  },
  {
    paint: paper,
    mark: "rgb(44 48 78 / 0.13)",
    motifs: [
      { icon: "astrolabe", at: [0.62, 0.62, 0.86] },
      { icon: "caravel", at: [0.2, 0.32, 0.46], turn: -0.06 },
    ],
  },
  {
    paint: steel,
    mark: "rgb(214 168 88 / 0.12)",
    motifs: [
      { icon: "biplane", at: [0.32, 0.36, 0.6], turn: -0.12 },
      { icon: "cog", at: [0.84, 0.7, 0.55] },
    ],
  },
  {
    paint: sky,
    mark: "rgb(150 180 255 / 0.13)",
    motifs: [
      { icon: "ringed-planet", at: [0.66, 0.7, 0.85] },
      { icon: "orbital", at: [0.24, 0.3, 0.45] },
    ],
  },
];

function motif(c: Ctx, { x, w, h }: Slab, m: Motif): void {
  const size = m.at[2] * w;
  c.save();
  c.translate(x + m.at[0] * w, m.at[1] * h);
  c.rotate(m.turn ?? 0);
  c.scale(size / 512, size / 512);
  c.translate(-256, -256);
  for (const [, d] of (ICONS[m.icon] ?? "").matchAll(/ d="([^"]+)"/g)) {
    c.fill(new Path2D(d));
  }
  c.restore();
}

/** Every age in its own material, each lying over the next. */
export function paintAges(
  canvas: HTMLCanvasElement,
  { left, width, height }: { left: number; width: number; height: number },
  dpr: number,
): void {
  const count = MATERIALS.length;
  canvas.width = Math.round((left + width * count) * dpr);
  canvas.height = Math.round(height * dpr);
  const c = canvas.getContext("2d")!;
  c.scale(dpr, dpr);
  for (let age = count - 1; age >= 0; age--) {
    const { paint, motifs, mark } = MATERIALS[age];
    const slab: Slab = { x: left + age * width, w: width, h: height };
    const edge = pathOf(edgeOf(age, slab.x + width, height));
    const shape = new Path2D(`${edge}H${slab.x - REACH}V0Z`);
    c.save();
    c.shadowColor = "rgb(0 0 0 / 0.6)";
    c.shadowBlur = 16 * dpr;
    c.shadowOffsetX = 5 * dpr;
    c.fill(shape);
    c.restore();
    c.save();
    c.clip(shape);
    paint(c, slab);
    c.fillStyle = mark;
    for (const m of motifs) motif(c, slab, m);
    c.restore();
    if (age === count - 1) continue;
    const rim = new Path2D(edge);
    c.lineJoin = "round";
    c.strokeStyle = "rgb(20 10 2 / 0.7)";
    c.lineWidth = 4.5;
    c.stroke(rim);
    c.strokeStyle = "#d9b06a";
    c.lineWidth = 2.2;
    c.stroke(rim);
  }
}
