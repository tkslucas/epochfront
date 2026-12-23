import { AGES } from "@openfront/engine-api/epoch/Ages";
import type { CivDef } from "@openfront/engine-api/epoch/Civs";
import { inkOn, pens } from "../color";
import { ICONS } from "../icons.gen";
import { PLANE, SAIL, SETTLEMENTS, STEAMER } from "./glyphs";
import { type Placement, place, within } from "./Ink";
import { type Point, ROUTES } from "./places";

interface Shape {
  body: Path2D;
  roof: Path2D;
  line: Path2D | null;
}
const shapes: Shape[] = SETTLEMENTS.map((g) => ({
  body: new Path2D(g.body),
  roof: new Path2D(g.roof),
  line: g.line === undefined ? null : new Path2D(g.line),
}));
const boats = [SAIL, STEAMER].map((b) => ({
  hull: new Path2D(b.hull),
  sail: new Path2D(b.sail),
}));
const plane = new Path2D(PLANE);

export interface Scene {
  civ: CivDef;
  home: Point;
  /** Town, and the time its people arrive. */
  towns: readonly { at: Point; since: number }[];
  /** Ages passed, as a fraction: 2.5 is halfway through the third. */
  age: number;
  /** Seconds since the scene began. */
  time: number;
  /** 0 to 1 as the scene leaves the page. */
  fade: number;
}

const ease = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
};

/** Everything small that moves: towns, ships, planes and the last rocket. */
export function drawLife(
  ctx: CanvasRenderingContext2D,
  p: Placement,
  scene: Scene,
  quiet: readonly DOMRect[],
): void {
  ctx.clearRect(0, 0, p.width, p.height);
  ctx.globalAlpha = 1 - scene.fade;
  ships(ctx, p, scene);
  const size = Math.max(17, Math.min(27, p.scale * 11.5));
  for (const { at, since } of scene.towns) {
    const old = scene.time - since;
    if (old < 0) continue;
    const era = Math.min(
      SETTLEMENTS.length - 1,
      Math.floor(scene.age - 0.25 - (at[0] % 7) * 0.05),
    );
    if (era < 0) continue;
    // A town is rebuilt with a small hop.
    const turned = (scene.age - 0.25 - (at[0] % 7) * 0.05 - era) * 11;
    const grow = Math.min(ease(old * 2.2), 0.72 + 0.28 * ease(turned * 2.5));
    const [x, y] = place(p, at);
    // Never over the title.
    if (quiet.some((q) => within(q, x, y - size / 2, size * 0.7))) continue;
    settlement(ctx, shapes[era], x, y, size * grow, scene.civ.color);
  }
  if (scene.age > 5) planes(ctx, p, scene);
  if (scene.age > AGES.length - 0.55) rocket(ctx, p, scene);
  seal(ctx, p, scene, quiet);
  ctx.globalAlpha = 1;
}

function settlement(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x - size / 2, y - size * 0.92);
  ctx.scale(size / 24, size / 24);
  ctx.lineJoin = "round";
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = pens().halo;
  ctx.stroke(shape.body);
  ctx.stroke(shape.roof);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = pens().ink;
  ctx.fillStyle = pens().sheet;
  ctx.fill(shape.body);
  ctx.stroke(shape.body);
  ctx.fillStyle = color;
  ctx.fill(shape.roof);
  ctx.stroke(shape.roof);
  if (shape.line !== null) ctx.stroke(shape.line);
  ctx.restore();
}

function along(
  route: readonly Point[],
  t: number,
): { at: Point; angle: number } {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    total += Math.hypot(
      route[i][0] - route[i - 1][0],
      route[i][1] - route[i - 1][1],
    );
    lengths.push(total);
  }
  const want = t * total;
  const i = Math.max(
    0,
    lengths.findIndex((l) => l >= want),
  );
  const from = i === 0 ? 0 : lengths[i - 1];
  const k = (want - from) / (lengths[i] - from);
  const [a, b] = [route[i], route[i + 1]];
  return {
    at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k],
    angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
  };
}

function ships(ctx: CanvasRenderingContext2D, p: Placement, s: Scene): void {
  if (s.age < 1) return;
  const boat = boats[s.age >= 4.2 ? 1 : 0];
  for (const [i, route] of ROUTES.entries()) {
    const lap = 46 + i * 9;
    const t = ((s.time + i * 17) / lap) % 1;
    const { at, angle } = along(route, t);
    const [x, y] = place(p, at);
    const shown = Math.min(1, s.age - 1, t * 12, (1 - t) * 12);
    ctx.save();
    ctx.globalAlpha *= Math.max(0, shown) * 0.9;
    // A dotted wake, as routes were drawn.
    ctx.fillStyle = pens().ink;
    for (let k = 1; k < 9; k++) {
      const back = t - k * 0.013;
      if (back <= 0) break;
      const [wx, wy] = place(p, along(route, back).at);
      ctx.globalAlpha *= 0.9;
      ctx.fillRect(wx - 0.8, wy + 2, 1.6, 1.6);
    }
    ctx.globalAlpha = Math.max(0, shown) * (1 - s.fade);
    ctx.translate(x, y + Math.sin(s.time * 2 + i) * 0.8);
    ctx.rotate(Math.sin(s.time * 1.3 + i) * 0.05);
    const size = 17;
    ctx.scale(((Math.cos(angle) < 0 ? -1 : 1) * size) / 24, size / 24);
    ctx.translate(-12, -14);
    ctx.lineWidth = 1.4;
    ctx.lineJoin = "round";
    ctx.strokeStyle = pens().ink;
    ctx.fillStyle = pens().sheet;
    ctx.fill(boat.sail);
    ctx.stroke(boat.sail);
    ctx.fillStyle = pens().ink;
    ctx.fill(boat.hull);
    ctx.restore();
  }
}

function planes(ctx: CanvasRenderingContext2D, p: Placement, s: Scene): void {
  for (let i = 0; i < 2; i++) {
    const t = ((s.time + i * 9) / 21) % 1;
    const x = (i === 0 ? t : 1 - t) * (p.width + 160) - 80;
    const y = p.height * (0.3 + i * 0.34) - Math.sin(t * Math.PI) * 90;
    const angle =
      Math.atan2(
        -Math.cos(t * Math.PI) * Math.PI * 90,
        (i === 0 ? 1 : -1) * (p.width + 160),
      ) +
      Math.PI / 2;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, s.age - 5) * 0.85;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = pens().ink;
    ctx.globalAlpha *= 0.35;
    for (let k = 0; k < 12; k++) ctx.fillRect(-0.6, 14 + k * 7, 1.2, 3.5);
    ctx.globalAlpha /= 0.35;
    ctx.scale(0.72, 0.72);
    ctx.translate(-12, -12);
    ctx.fill(plane);
    ctx.restore();
  }
}

function rocket(ctx: CanvasRenderingContext2D, p: Placement, s: Scene): void {
  const t = (s.age - (AGES.length - 0.55)) / 0.9;
  const [x0, y0] = place(p, s.home);
  const at = (k: number): Point => [
    x0 + 26 + k * k * 170,
    y0 - 6 - k ** 1.7 * (y0 + 120),
  ];
  const [x, y] = at(Math.min(1.05, t));
  ctx.save();
  ctx.strokeStyle = "#fbf4e2";
  ctx.lineCap = "round";
  for (let k = 0; k < 40; k++) {
    const u = t - k * 0.012;
    if (u <= 0) break;
    const [ax, ay] = at(u);
    const [bx, by] = at(Math.max(0, u - 0.013));
    ctx.globalAlpha = (1 - k / 40) * 0.9 * (1 - s.fade);
    ctx.lineWidth = 2 + k * 0.14;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  const [nx, ny] = at(t + 0.01);
  ctx.globalAlpha = 1;
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(ny - y, nx - x) + Math.PI / 2);
  ctx.translate(-13, -22);
  settlement(ctx, shapes[7], 13, 22, 26, s.civ.color);
  ctx.restore();
}

const emblems = new Map<string, Path2D>();
function emblem(name: string): Path2D {
  let path = emblems.get(name);
  if (path === undefined) {
    path = new Path2D();
    for (const [, d] of (ICONS[name] ?? "").matchAll(/ d="([^"]+)"/g)) {
      path.addPath(new Path2D(d));
    }
    emblems.set(name, path);
  }
  return path;
}

/** The capital: their emblem, in wax. */
function seal(
  ctx: CanvasRenderingContext2D,
  p: Placement,
  s: Scene,
  quiet: readonly DOMRect[],
): void {
  const [x, y] = place(p, s.home);
  if (quiet.some((q) => within(q, x, y, 8))) return;
  const r = 19 * ease(s.time * 1.6);
  if (r <= 0) return;
  ctx.save();
  ctx.translate(x, y - 6);
  ctx.shadowColor = "rgb(50 30 10 / 0.55)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = s.civ.color;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#f6ebcd";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r - 2.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.scale((r * 1.2) / 512, (r * 1.2) / 512);
  ctx.translate(-256, -256);
  ctx.fillStyle = inkOn(s.civ.color);
  ctx.fill(emblem(s.civ.icon), "evenodd");
  ctx.restore();
}
