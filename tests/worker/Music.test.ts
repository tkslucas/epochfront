import { music, partOf } from "src/worker/Music";
import { describe, expect, it } from "vitest";

const BYTES = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);

const assets = (type: string, body: BodyInit = BYTES) => ({
  fetch: async () => new Response(body, { headers: { "content-type": type } }),
});

const ask = (range?: string) =>
  music(
    new Request("https://game.test/assets/a-1.m4a", {
      headers: range === undefined ? {} : { range },
    }),
    assets("audio/mp4"),
  );

describe("music", () => {
  it("serves a piece whole, to keep", async () => {
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(BYTES);
  });

  it.each([
    ["bytes=0-1", 0, 1],
    ["bytes=990-", 990, 999],
    ["bytes=-5", 995, 999],
    ["bytes=0-", 0, 999],
  ])("serves the part %s", async (range, from, to) => {
    const res = await ask(range);
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe(`bytes ${from}-${to}/1000`);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(
      BYTES.slice(from, to + 1),
    );
  });

  it("refuses what lies beyond the end and ignores what makes no sense", async () => {
    expect((await ask("bytes=1000-")).status).toBe(416);
    expect(partOf("bytes=9-3", 1000)).toBeNull();
    expect(partOf("bytes=0-1,5-6", 1000)).toBeNull();
  });

  it("doesn't pass the page off as a missing piece", async () => {
    const res = await music(
      new Request("https://game.test/assets/gone-1.m4a"),
      assets("text/html; charset=utf-8", "<p>"),
    );
    expect(res.status).toBe(404);
  });
});
