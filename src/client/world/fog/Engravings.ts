/** Ink drawings for the empty parts of the chart, each in a square cell. */
export const CELL = 1024;

type Ctx = CanvasRenderingContext2D;

export const INK = "#4a3423";
const WASH = "rgba(226, 210, 172, .9)";

/** Draws a shape as an engraver would: pale inside, hatched, then outlined. */
export function engrave(c: Ctx, shape: Path2D, width: number, hatch?: { gap: number; angle: number; from?: number; to?: number }): void {
  c.fillStyle = WASH;
  c.fill(shape);
  if (hatch !== undefined) {
    c.save();
    c.clip(shape);
    c.translate(CELL / 2, CELL / 2);
    c.rotate(hatch.angle);
    c.lineWidth = width * 0.42;
    c.beginPath();
    for (let y = hatch.from ?? -CELL; y < (hatch.to ?? CELL); y += hatch.gap) {
      c.moveTo(-CELL, y);
      c.lineTo(CELL, y + 3);
    }
    c.stroke();
    c.restore();
  }
  c.lineWidth = width;
  c.stroke(shape);
}

export function line(c: Ctx, width: number, draw: (p: Path2D) => void): void {
  const p = new Path2D();
  draw(p);
  c.lineWidth = width;
  c.stroke(p);
}

/** Rows of small swells, thinning out toward the ends. */
export function swells(c: Ctx, x0: number, x1: number, y: number, rows: number): void {
  for (let r = 0; r < rows; r++) {
    const inset = r * 46;
    for (let x = x0 + inset + (r % 2) * 38; x < x1 - inset - 40; x += 92) {
      const yy = y + r * 25 + Math.sin(x * 0.05) * 4;
      line(c, 5.5 - r * 0.9, (p) => {
        p.moveTo(x, yy);
        p.quadraticCurveTo(x + 20, yy - 19, x + 42, yy);
        p.quadraticCurveTo(x + 56, yy + 7, x + 72, yy);
      });
    }
  }
}

/** A ring of body rising from the water, with scales along it. */
function coil(c: Ctx, x: number, water: number, radius: number, thick: number, squash = 1): void {
  const body = new Path2D();
  body.ellipse(x, water, radius, radius * squash, 0, Math.PI, 0);
  body.lineTo(x + radius - thick, water);
  body.ellipse(x, water, radius - thick, (radius - thick) * squash, 0, 0, Math.PI, true);
  body.closePath();
  engrave(c, body, 8);
  for (let a = Math.PI * 1.04; a < Math.PI * 1.97; a += 13 / radius) {
    const cos = Math.cos(a);
    const sin = Math.sin(a) * squash;
    // Belly lines, longer on the shaded side.
    const inner = radius - thick;
    const deep = thick * (cos > 0 ? 0.55 : 0.34);
    line(c, 3.4, (p) => {
      p.moveTo(x + cos * inner, water + sin * inner);
      p.lineTo(x + cos * (inner + deep), water + sin * (inner + deep));
    });
  }
  for (let a = Math.PI * 1.1; a < Math.PI * 1.92; a += 30 / radius) {
    const cos = Math.cos(a);
    const sin = Math.sin(a) * squash;
    const fin = new Path2D();
    fin.moveTo(x + Math.cos(a - 11 / radius) * radius, water + Math.sin(a - 11 / radius) * radius * squash);
    fin.lineTo(x + cos * (radius + 21), water + sin * (radius + 21));
    fin.lineTo(x + Math.cos(a + 11 / radius) * radius, water + Math.sin(a + 11 / radius) * radius * squash);
    engrave(c, fin, 5);
  }
}

function serpent(c: Ctx): void {
  const water = 700;
  // Tail, coils, then the neck in front.
  const tail = new Path2D("M905 700 C900 610 930 570 968 520 C930 530 905 520 880 492 C892 540 880 580 862 620 C846 650 842 680 842 700 Z");
  engrave(c, tail, 7, { gap: 13, angle: 0.5 });
  coil(c, 735, water, 88, 46, 1.1);
  coil(c, 520, water, 122, 58, 1.18);
  const neck = new Path2D(
    "M300 700 C318 610 300 560 252 500 C205 438 196 372 240 322 C268 290 306 280 336 292" +
      " C352 262 372 250 398 246 C388 268 388 282 396 298 C432 306 470 330 496 366 C470 372 452 372 436 366 C446 378 452 386 454 398" +
      " C418 398 382 392 350 376 C318 372 304 392 316 424 C334 470 392 520 398 604 C402 640 398 674 392 700 Z",
  );
  engrave(c, neck, 8);
  c.save();
  c.clip(neck);
  for (let i = 0; i < 34; i++) {
    const t = i / 33;
    const y = 385 + t * 330;
    const x = 372 - 72 * Math.sin(t * 3.1) + t * 40;
    line(c, 3.4, (p) => {
      p.moveTo(x + 70, y - 16);
      p.quadraticCurveTo(x + 14, y + 10, x - 8 - 18 * (i % 2), y - 6);
    });
  }
  c.restore();
  c.fillStyle = INK;
  c.beginPath();
  c.ellipse(372, 318, 11, 8, 0.4, 0, 7);
  c.fill();
  line(c, 5, (p) => {
    p.moveTo(350, 303);
    p.quadraticCurveTo(372, 294, 392, 306);
    p.moveTo(436, 366);
    p.quadraticCurveTo(410, 352, 384, 350);
    p.moveTo(470, 341);
    p.lineTo(480, 333);
  });
  // A forked tongue and a mane.
  line(c, 5, (p) => {
    p.moveTo(452, 383);
    p.quadraticCurveTo(496, 392, 520, 376);
    p.moveTo(500, 386);
    p.quadraticCurveTo(516, 394, 530, 396);
  });
  const mane = [[322, 290], [276, 302], [242, 326], [220, 362], [212, 402], [218, 444], [238, 484], [268, 522]];
  mane.forEach(([x, y], i) => {
    const spine = new Path2D();
    spine.moveTo(x + 6, y - 12);
    spine.quadraticCurveTo(x - 24, y - 34 + i * 2, x - 54 + i * 3, y - 26 + i * 5);
    spine.quadraticCurveTo(x - 24, y, x + 6, y + 20);
    engrave(c, spine, 5);
  });
  swells(c, 190, 1000, water + 4, 4);
}

function sail(c: Ctx, x: number, y: number, w: number, h: number, belly: number, cross: boolean): void {
  const s = new Path2D();
  s.moveTo(x - w / 2, y);
  s.quadraticCurveTo(x, y + 12, x + w / 2, y - 6);
  s.quadraticCurveTo(x + w / 2 + belly, y + h * 0.5, x + w / 2 + belly * 0.35, y + h);
  s.quadraticCurveTo(x + belly * 0.3, y + h - 24, x - w / 2 + belly * 0.35, y + h + 6);
  s.quadraticCurveTo(x - w / 2 + belly * 0.9, y + h * 0.5, x - w / 2, y);
  engrave(c, s, 7);
  c.save();
  c.clip(s);
  for (let i = 0; i < 16; i++) {
    const yy = y + (i / 15) * h;
    const reach = w * (0.20 + 0.16 * Math.sin((i / 15) * Math.PI));
    line(c, 3.2, (p) => {
      p.moveTo(x + w / 2 + belly, yy - 4);
      p.quadraticCurveTo(x + w / 2 - reach * 0.3 + belly * 0.6, yy + 5, x + w / 2 - reach + belly * 0.5, yy + 2);
    });
  }
  if (cross) {
    const cx = x + belly * 0.34 - w * 0.05;
    const cy = y + h * 0.48;
    c.fillStyle = INK;
    const k = Math.min(w, h) * 0.24;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + dx * k - dy * k * 0.34, cy + dy * k - dx * k * 0.34);
      c.lineTo(cx + dx * k + dy * k * 0.34, cy + dy * k + dx * k * 0.34);
      c.fill();
    }
  }
  c.restore();
  line(c, 9, (p) => {
    p.moveTo(x - w / 2 - 14, y + 1);
    p.quadraticCurveTo(x, y + 10, x + w / 2 + 14, y - 8);
  });
}

function ship(c: Ctx): void {
  const mast = (x: number, top: number, bottom: number, flag: number) => {
    line(c, 13, (p) => {
      p.moveTo(x, bottom);
      p.lineTo(x + 5, top);
    });
    const f = new Path2D();
    f.moveTo(x + 5, top);
    f.bezierCurveTo(x + 5 + flag * 0.35, top - 26, x + 5 + flag * 0.6, top + 16, x + 5 + flag, top - 8);
    f.bezierCurveTo(x + 5 + flag * 0.65, top + 30, x + 5 + flag * 0.4, top + 6, x + 5, top + 28);
    f.closePath();
    engrave(c, f, 5, { gap: 9, angle: 0 });
  };
  mast(322, 300, 640, 92);
  mast(505, 150, 640, 128);
  mast(680, 262, 640, 92);
  line(c, 9, (p) => {
    p.moveTo(790, 590);
    p.lineTo(930, 480);
  });
  // Rigging.
  line(c, 2.6, (p) => {
    for (const [x, top] of [[322, 316], [505, 170], [680, 280]]) {
      for (const d of [-78, -52, 56, 84]) {
        p.moveTo(x + 4, top + 26);
        p.lineTo(x + d, 640);
      }
    }
    p.moveTo(685, 285);
    p.lineTo(928, 482);
    p.moveTo(510, 176);
    p.lineTo(684, 290);
    p.moveTo(326, 320);
    p.lineTo(508, 176);
  });
  sail(c, 322, 372, 126, 150, 44, false);
  sail(c, 505, 226, 118, 104, 38, false);
  sail(c, 505, 352, 186, 186, 62, true);
  sail(c, 680, 338, 126, 168, 48, false);
  const hull = new Path2D(
    "M168 540 L252 548 L262 612 C420 640 560 640 706 604 L716 566 L806 562 C800 640 768 706 716 752 L276 752 C226 706 186 630 168 540 Z",
  );
  engrave(c, hull, 9, { gap: 15, angle: 0.02, from: 118, to: 260 });
  line(c, 5, (p) => {
    p.moveTo(180, 580);
    p.quadraticCurveTo(440, 690, 796, 600);
    p.moveTo(196, 616);
    p.quadraticCurveTo(450, 716, 784, 640);
  });
  c.fillStyle = INK;
  for (let i = 0; i < 6; i++) {
    c.fillRect(322 + i * 62, 655 + 5 * Math.sin(i * 0.9), 20, 16);
  }
  c.fillRect(196, 556, 13, 17);
  c.fillRect(224, 558, 13, 17);
  swells(c, 90, 960, 756, 4);
}

function whale(c: Ctx): void {
  const water = 690;
  const flukes = new Path2D(
    "M838 690 C846 610 850 560 836 500 C790 500 752 474 734 430 C786 440 826 440 852 462 C872 430 912 410 968 408 C958 458 926 494 880 502 C900 570 908 630 900 690 Z",
  );
  engrave(c, flukes, 8, { gap: 12, angle: 0.2 });
  const body = new Path2D(
    "M118 690 C110 566 196 470 330 456 C470 442 604 512 700 690 Z",
  );
  engrave(c, body, 9);
  c.save();
  c.clip(body);
  for (let i = 0; i < 26; i++) {
    const x = 250 + i * 19;
    line(c, 3.6, (p) => {
      p.moveTo(x + 60, 460 + i * 6);
      p.quadraticCurveTo(x + 14, 560 + i * 4, x + 34 - i, 700);
    });
  }
  c.restore();
  // Teeth, eye, brow, and the spout.
  const jaw = new Path2D("M122 640 C176 612 236 604 300 622 C264 640 250 664 244 690 L118 690 Z");
  engrave(c, jaw, 6);
  for (let i = 0; i < 6; i++) {
    const x = 142 + i * 24;
    const y = 632 - 10 * Math.sin((i / 5) * Math.PI);
    const tooth = new Path2D(`M${x} ${y} l9 26 l10 -27 Z`);
    engrave(c, tooth, 4);
  }
  c.fillStyle = INK;
  c.beginPath();
  c.ellipse(292, 566, 15, 11, 0.2, 0, 7);
  c.fill();
  line(c, 6, (p) => {
    p.moveTo(262, 546);
    p.quadraticCurveTo(296, 526, 328, 550);
  });
  for (const [dx, h, bend] of [[-26, 190, -110], [-8, 236, -52], [10, 236, 52], [28, 190, 110]]) {
    line(c, 6, (p) => {
      p.moveTo(330 + dx * 0.4, 452);
      p.bezierCurveTo(330 + dx, 452 - h * 0.7, 330 + bend * 0.6, 452 - h, 330 + bend, 452 - h * 0.62);
      p.quadraticCurveTo(330 + bend * 1.1, 452 - h * 0.45, 330 + bend * 1.06, 452 - h * 0.34);
    });
  }
  swells(c, 60, 980, water + 4, 4);
}

/** Half black, half white points, as on every chart since the portolans. */
function compass(c: Ctx, font: string): void {
  const o = CELL / 2;
  const r = CELL * 0.36;
  c.save();
  c.translate(o, o);
  c.fillStyle = WASH;
  c.beginPath();
  c.arc(0, 0, r * 0.84, 0, 7);
  c.fill();
  const ring = (radius: number, width: number) => {
    c.lineWidth = width;
    c.beginPath();
    c.arc(0, 0, radius, 0, 7);
    c.stroke();
  };
  ring(r * 0.84, 7);
  ring(r * 0.79, 3);
  ring(r * 0.62, 3);
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    if (i % 2 === 0) {
      c.fillStyle = INK;
      c.beginPath();
      c.arc(0, 0, r * 0.84, a, a + Math.PI / 32);
      c.arc(0, 0, r * 0.79, a + Math.PI / 32, a, true);
      c.fill();
    }
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
    c.lineTo(Math.cos(a) * r * (i % 4 === 0 ? 0.71 : 0.66), Math.sin(a) * r * (i % 4 === 0 ? 0.71 : 0.66));
    c.stroke();
  }
  const point = (a: number, length: number, waist: number) => {
    c.save();
    c.rotate(a);
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(side * waist, -waist);
      c.lineTo(0, -length);
      c.closePath();
      c.fillStyle = side < 0 ? "#e9dab4" : INK;
      c.fill();
      c.lineWidth = 4.5;
      c.stroke();
    }
    c.restore();
  };
  for (let i = 0; i < 8; i++) point(((i + 0.5) * Math.PI) / 4, r * 0.60, r * 0.055);
  for (let i = 0; i < 4; i++) point(((i + 0.5) * Math.PI) / 2, r * 0.76, r * 0.095);
  for (let i = 0; i < 4; i++) point((i * Math.PI) / 2, r * 1.02, r * 0.13);
  ring(r * 0.085, 6);
  c.fillStyle = "#e9dab4";
  c.beginPath();
  c.arc(0, 0, r * 0.075, 0, 7);
  c.fill();
  // The lily over north.
  c.fillStyle = INK;
  const lily = new Path2D("M0 -58 C22 -30 18 -8 8 8 L30 8 C22 2 22 -14 40 -16 C58 -16 58 10 36 18 L10 18 L14 34 L-14 34 L-10 18 L-36 18 C-58 10 -58 -16 -40 -16 C-22 -14 -22 2 -30 8 L-8 8 C-18 -8 -22 -30 0 -58 Z");
  c.save();
  c.translate(0, -r * 1.14);
  c.fill(lily);
  c.restore();
  c.font = `${r * 0.23}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("E", r * 1.16, 6);
  c.fillText("W", -r * 1.18, 6);
  c.fillText("S", 0, r * 1.18);
  c.restore();
}

/** What can be drawn on open sea. */
export const ENGRAVINGS = [compass, serpent, ship, whale] as const;

/** One of them, in a cell from the canvas's corner. */
export function engraving(c: Ctx, kind: number, font: string): void {
  c.strokeStyle = INK;
  c.lineCap = c.lineJoin = "round";
  ENGRAVINGS[kind](c, font);
}

/** All of them, two by two. */
export function engravings(font: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = CELL * 2;
  const c = canvas.getContext("2d")!;
  ENGRAVINGS.forEach((_, i) => {
    c.save();
    c.translate((i % 2) * CELL, Math.floor(i / 2) * CELL);
    engraving(c, i, font);
    c.restore();
  });
  return canvas;
}
