import type { GameView } from "../../view";
import { Exploration } from "./Exploration";

const W = 400;
const H = 100;

/** A strip of land: us, then others side by side, each touching the next. */
function strip(
  lands: Record<number, [from: number, to: number]>,
  isLand: (x: number) => boolean = () => true,
) {
  const state = new Uint16Array(W * H);
  let changed: number[] = [];
  const own = (id: number, from: number, to: number) => {
    for (let y = 40; y < 60; y++)
      for (let x = from; x < to; x++) {
        state[y * W + x] = id;
        changed.push(y * W + x);
      }
  };
  for (const id in lands) own(Number(id), ...lands[id]);
  const me = {
    smallID: () => 1,
    isAlive: () => true,
    hasSpawned: () => true,
    mod: () => 0,
    allies: () => [],
  };
  const game = {
    inSpawnPhase: () => false,
    myPlayer: () => me,
    epoch: { victory: null, scouts: new Map(), moments: [] },
    recentlyUpdatedTiles: () => changed,
    tileState: (t: number) => state[t],
    tileStateBuffer: () => state,
    isValidCoord: (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H,
    ref: (x: number, y: number) => y * W + x,
    isLand: (t: number) => isLand(t % W),
    x: (t: number) => t % W,
    y: (t: number) => Math.floor(t / W),
    unitsOwnedBy: () => [],
    ticks: () => 0,
  } as unknown as GameView;
  const fog = new Exploration(W, H, true);
  const pass = () => {
    for (let i = 0; i < 40; i++) {
      fog.update(game);
      changed = [];
      fog.frame(0.1);
    }
  };
  return { fog, own, pass };
}

describe("exploration", () => {
  it("shows all the land of someone we see, but not of whom they border", () => {
    const { fog, pass } = strip({ 1: [0, 40], 2: [60, 200], 3: [200, 380] });
    pass();
    expect(fog.at(150, 50)).toBe(1);
    expect(fog.at(190, 50)).toBeGreaterThan(0.9);
    expect(fog.at(300, 50)).toBe(0);
  });

  it("leaves those out of sight unseen until they come near", () => {
    const { fog, own, pass } = strip({ 1: [0, 40], 2: [120, 200] });
    pass();
    expect(fog.at(150, 50)).toBe(0);
    own(2, 60, 120);
    pass();
    expect(fog.at(150, 50)).toBe(1);
    // And what they take later.
    own(2, 200, 300);
    pass();
    expect(fog.at(290, 50)).toBe(1);
  });

  it("sees farther over water, up to other shores but not inland", () => {
    // A strait from 40 to 90, with land on both sides.
    const { fog, pass } = strip({ 1: [0, 40] }, (x) => x < 40 || x >= 90);
    pass();
    expect(fog.at(80, 50)).toBe(1);
    expect(fog.at(94, 50)).toBeGreaterThan(0.5);
    expect(fog.at(120, 50)).toBe(0);
    const inland = strip({ 1: [0, 40] });
    inland.pass();
    expect(inland.fog.at(80, 50)).toBeLessThan(0.5);
  });

  it("sees as far from all along the edge of a land, and all within it", () => {
    const { fog, pass } = strip({ 1: [100, 300] });
    pass();
    for (let x = 102; x < 300; x += 4) {
      expect(fog.at(x, 50)).toBe(1);
      // 30 tiles past the land, up to where the unseen begins.
      expect(fog.at(x, 60 + 18)).toBe(1);
      expect(fog.at(x, 60 + 38)).toBeLessThan(0.2);
    }
    expect(fog.at(300 + 18, 50)).toBe(1);
    expect(fog.at(300 + 46, 50)).toBe(0);
  });
});
