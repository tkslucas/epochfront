// @vitest-environment jsdom
import { Cell } from "@openfront/engine-api/game/GameTypes";
import { EventBus } from "@openfront/shared/EventBus";
import { DragEvent, ZoomEvent } from "../InputHandler";
import { UserSettings } from "../UserSettings";
import type { GameView } from "../view";
import { valueNoise } from "./terrain/Noise";
import { WorldTransform } from "./WorldTransform";

const WIDTH = 1200;
const HEIGHT = 800;

function setup() {
  const bus = new EventBus();
  const surface = document.createElement("div");
  surface.getBoundingClientRect = () => new DOMRect(0, 0, 1440, 900);
  const game = { width: () => WIDTH, height: () => HEIGHT, myPlayer: () => null };
  const transform = new WorldTransform(game as unknown as GameView, bus, surface, new UserSettings());
  // Rolling hills up to 6 tiles high, gentle enough to hide nothing.
  transform.heightAt = (x, z) =>
    x < 0 || z < 0 || x > WIDTH || z > HEIGHT ? 0 : 3 + 3 * valueNoise(x / 60, z / 60, 4);
  return { bus, transform };
}

const ZOOMS = [0.7, 1.2, 2, 3.5, 6, 10, 18, 34];

test("every tile on screen is the one under its pixel", () => {
  const { transform: t } = setup();
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const zoom of ZOOMS) {
    let hits = 0;
    for (let i = 0; i < 400; i++) {
      if (i % 20 === 0) t.lookAt(random() * WIDTH, random() * HEIGHT, zoom);
      const [a, b] = t.screenBoundingRect();
      const x = Math.floor(a.x + random() * (b.x - a.x));
      const y = Math.floor(a.y + random() * (b.y - a.y));
      if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) continue;
      const cell = new Cell(x + 0.5, y + 0.5);
      if (!t.isOnScreen(cell)) continue;
      const at = t.worldToScreenCoordinates(cell);
      const back = t.screenToWorldCoordinates(at.x, at.y);
      expect([back.x, back.y]).toEqual([x, y]);
      hits++;
    }
    expect(hits).toBeGreaterThan(50);
  }
});

test("zooming keeps the ground under the cursor", () => {
  const { bus, transform: t } = setup();
  for (const zoom of ZOOMS) {
    t.lookAt(600, 400, zoom);
    const held = t.pick(500, 300);
    bus.emit(new ZoomEvent(500, 300, -90));
    for (let i = 0; i < 12; i++) {
      t.update(1 / 60);
      const now = t.project(held.x, held.y, held.z);
      expect(Math.hypot(now.x - 500, now.y - 300)).toBeLessThan(0.01);
    }
  }
});

test("panning moves the view by what was dragged", () => {
  const { bus, transform: t } = setup();
  t.lookAt(600, 400, 8);
  const held = t.pick(720 - 40, 450 - 25);
  bus.emit(new DragEvent(40, 25));
  const now = t.project(held.x, held.y, held.z);
  expect(Math.hypot(now.x - 720, now.y - 450)).toBeLessThan(0.01);
});

test("flat on its back it is the strategic view's camera", () => {
  const { transform: t } = setup();
  t.heightAt = () => 0;
  t.canTilt = false;
  t.lookAt(500, 300, 5);
  t.update(0);
  const p = t.worldToScreenCoordinates(new Cell(510, 290));
  expect(p.x).toBeCloseTo(720 + 50, 6);
  expect(p.y).toBeCloseTo(450 - 50, 6);
});

test("above the horizon there is no ground", () => {
  const { transform: t } = setup();
  t.lookAt(600, 400, 20);
  const near = t.screenToWorldCoordinatesFloat(720, 900);
  expect(Number.isFinite(near.x) && Number.isFinite(near.y)).toBe(true);
  expect(t.screenToWorldCoordinatesFloat(720, -5000)).toEqual({ x: NaN, y: NaN });
});
