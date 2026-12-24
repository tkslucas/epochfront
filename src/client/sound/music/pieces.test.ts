import { AGES } from "@openfront/engine-api/epoch/Ages";
import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CUE_NAMES } from "../Cues";
import { PIECES, playlistFor } from "./pieces";

const ages = AGES.map((_, age) => age);

describe("pieces", () => {
  it("has a file for each piece and a piece for each file", () => {
    const files = readdirSync("resources/music").map((f) => `/${f}`);
    expect(PIECES).toHaveLength(files.length);
    for (const file of files) {
      expect(PIECES.filter((p) => p.url.endsWith(file))).toHaveLength(1);
    }
  });

  it("gives every age its own music", () => {
    const lists = ages.map((age) => playlistFor(age, false));
    expect(new Set(lists.flat()).size).toBe(lists.flat().length);
    for (const list of lists) expect(list.length).toBeGreaterThan(1);
  });

  it("plays other music in war, bolder still once there are guns", () => {
    for (const age of ages) {
      expect(playlistFor(age, true)).not.toBe(playlistFor(age, false));
    }
    expect(playlistFor(0, true)).toBe(playlistFor(2, true));
    expect(playlistFor(2, true)).not.toBe(playlistFor(3, true));
  });
});

describe("cues", () => {
  it("has a file for each cue", () => {
    for (const name of CUE_NAMES) {
      expect(existsSync(`resources/sounds/cues/${name}.mp3`), name).toBe(true);
    }
  });
});
