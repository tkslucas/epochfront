import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { Clock, DAY_TICKS, DUSK, hourAt, MORNING } from "./Clock";
import { Daylight, shine, skyUniforms } from "./Daylight";
import { type Light, lightAt } from "./Palette";
import { alongAt, MOONRISE, pathAt, SUNRISE } from "./Path";

const HOURS = Array.from({ length: 2000 }, (_, i) => i / 2000);
const bright = (hour: number) =>
  lightAt(hour).sun.reduce((sum, c) => sum + c, 0);

describe("the clock", () => {
  it("starts a game in the morning and comes round once a day", () => {
    expect(hourAt(0)).toBe(MORNING);
    expect(hourAt(DAY_TICKS)).toBeCloseTo(MORNING);
    expect(DUSK).toBeGreaterThan(0.5);
  });

  it("runs evenly between ticks, across midnight and sunrise", () => {
    const clock = new Clock();
    let last = clock.frame(1 / 60, hourAt(0));
    for (let i = 1; i < 60 * 320; i++) {
      const hour = clock.frame(1 / 60, hourAt(Math.floor(i / 6)));
      const step = (hour - last + 1) % 1;
      expect(step).toBeLessThan(2 / (DAY_TICKS * 6));
      last = hour;
    }
    expect((hourAt(3199) - last + 1) % 1).toBeLessThan(0.005);
  });

  it("holds while the game is paused", () => {
    const clock = new Clock();
    clock.frame(0.1, 0.3);
    expect(clock.frame(0.1, 0.3)).toBeCloseTo(0.3, 9);
    expect(clock.frame(5, 0.2999)).toBeCloseTo(0.3, 9);
  });

  it("goes straight back to the game's hour when one is let go", () => {
    const day = new Daylight();
    day.held = 0.8;
    day.frame(1 / 60, 0, 0);
    expect(day.uniforms.uNight.value).toBe(1);
    day.held = null;
    day.frame(1 / 60, 0, 0);
    expect(day.uniforms.uArc.value).toBeCloseTo(MORNING / DUSK);
  });

  it("never flickers, however fast the game runs", () => {
    const clock = new Clock();
    let last = clock.frame(1 / 60, 0);
    for (let i = 1; i < 6000; i++) {
      const hour = clock.frame(1 / 60, hourAt(i * 40));
      expect((hour - last + 1) % 1).toBeLessThanOrEqual(1 / 50 / 60 + 1e-9);
      last = hour;
    }
  });
});

describe("the light", () => {
  it("changes without a jump all day long", () => {
    HOURS.forEach((hour, i) => {
      const a = lightAt(hour);
      const b = lightAt(HOURS[(i + 1) % HOURS.length]);
      for (const name of Object.keys(a) as (keyof Light)[]) {
        const x = [a[name]].flat() as number[];
        const y = [b[name]].flat() as number[];
        x.forEach((v, c) => expect(Math.abs(v - y[c])).toBeLessThan(0.03));
      }
    });
  });

  it("is out while sun and moon change places", () => {
    expect(bright(MOONRISE)).toBe(0);
    expect(bright(SUNRISE)).toBe(0);
    const at = new Vector3();
    const next = new Vector3();
    HOURS.forEach((hour, i) => {
      pathAt(alongAt(hour), at);
      pathAt(alongAt(HOURS[(i + 1) % HOURS.length]), next);
      if (at.angleTo(next) > 0.02) expect(bright(hour)).toBeLessThan(0.08);
    });
  });

  it("always comes from above, and from beyond the map", () => {
    const at = new Vector3();
    for (const hour of HOURS) {
      pathAt(alongAt(hour), at);
      expect(at.length()).toBeCloseTo(1);
      expect(at.y).toBeGreaterThan(0.25);
    }
  });

  it("leaves the night light enough to read the whole map by", () => {
    const u = skyUniforms();
    const level = (hour: number) => {
      shine(u, hour, 1);
      const { r, g, b } = u.uSkyColor.value.clone().add(u.uSunColor.value);
      return r + g + b;
    };
    expect(level(0.8)).toBeGreaterThan(level(0.3) * 0.4);
  });
});
