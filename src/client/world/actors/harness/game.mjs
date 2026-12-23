// node game.mjs [ticks to stop at] [subjects] [seconds at most] [query]  Plays the real game fast and catches what the actors do in it.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const out = "/tmp/epoch-actors";
fs.mkdirSync(out, { recursive: true });
const [stops = "2600,6500", only = "", seconds = "90", query = "solo&size=small&seed=7&speed=blitz&civ=brazil"] = process.argv.slice(2);
// The dev server everyone shares: only one can use the project at a time.
const server = process.env.SERVER ?? "http://localhost:5173/";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--disable-audio-output", "--use-angle=metal", "--enable-gpu"] });
try {
  const page = await browser.newPage({ viewport: { width: Number(process.env.WIDTH ?? 1280), height: Math.round(Number(process.env.WIDTH ?? 1280) * 0.625) } });
  const seen = new Set();
  page.on("pageerror", (e) => console.error("page:", e.message));
  page.on("console", (m) => {
    const text = m.text().slice(0, 700);
    if ((m.type() !== "error" && m.type() !== "warning") || seen.has(text)) return;
    seen.add(text);
    console.error("console:", text);
  });
  await page.goto(`${server}?${query}`, { timeout: 120000 });
  await page.waitForFunction(() => window.session?.stage && window.session.game?.ticks() > 1, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const shot = async (tag) => {
    const file = path.join(out, `game-${tag}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 90 });
    console.log(file, await page.evaluate(() => JSON.stringify(window.session.stage.view.actors.stats?.())));
  };
  const speed = (name) =>
    page.evaluate(async (n) => {
      const { ReplaySpeedChangeEvent } = await import("/src/client/InputHandler.ts");
      const { ReplaySpeedMultiplier } = await import("/src/client/utilities/ReplaySpeedMultiplier.ts");
      window.session.bus.emit(new ReplaySpeedChangeEvent(ReplaySpeedMultiplier[n]));
    }, name);
  /** Looks at the busiest place for units or buildings of a kind. */
  const look = (types, scale, fallback = true) =>
    page.evaluate(
      ([wanted, s, any]) => {
        const { game, stage } = window.session;
        const units = [...game.unitStates().values()].filter((u) => u.isActive && wanted.includes(u.unitType));
        if (units.length === 0 && !any) return null;
        const w = game.width();
        let best = null, most = -1;
        for (const u of units.slice(0, 400)) {
          let n = 0;
          for (const v of units) if (Math.hypot((u.pos % w) - (v.pos % w), Math.floor(u.pos / w) - Math.floor(v.pos / w)) < 60) n++;
          if (n > most) [most, best] = [n, u];
        }
        if (best) stage.transform.lookAt(best.pos % w, Math.floor(best.pos / w), s);
        return best && `${best.unitType} ${best.pos % w},${Math.floor(best.pos / w)} (${most})`;
      },
      [types, scale, fallback],
    );
  /** What a player is about to do, handed straight to the actors on the real ground. */
  const orders = async (stop) => {
    await look(["City", "Campus", "Market"], 9);
    const show = (more, path) =>
      page.evaluate(([m, arc]) => {
        const { game, stage } = window.session, a = stage.view.actors, w = game.width();
        const c = [...game.unitStates().values()].filter((u) => u.isActive && u.unitType === "City").map((u) => [u.pos % w, Math.floor(u.pos / w)])[0];
        a.__ghost ??= a.updateGhostPreview.bind(a);
        a.updateGhostPreview = () => {};
        stage.view.actors.updateNukeTrajectory(arc ? { p0x: c[0] - 60, p0y: c[1] + 30, p1x: c[0] - 40, p1y: c[1] - 30, p2x: c[0] + 10, p2y: c[1] - 50, p3x: c[0] + 32, p3y: c[1], tUntargetableStart: 0.3, tUntargetableEnd: 0.55, tSamIntercept: 0.8 } : null);
        stage.transform.lookAt(c[0] + 10, c[1], arc ? 7 : 13);
        a.__ghost({ ghostType: "City", tileX: c[0] + 32, tileY: c[1], radiusTileX: 0, radiusTileY: 0, canBuild: true, canUpgrade: false, cost: 1250000, showCost: true, canAfford: true, ghostRailPaths: [], overlappingRailroads: [], ownerID: 1, upgradeTargetTile: null, rangeRadius: 0, rangeWarning: "none", ...m });
      }, [more, path]);
    for (const [tag, more, arc] of [["build", {}, false], ["cannot", { ghostType: "Defense Post", canBuild: false, canAfford: false }, false], ["atom", { ghostType: "Atom Bomb", rangeRadius: 30 }, true]]) {
      await show(more, arc);
      await page.waitForTimeout(900);
      await shot(`${stop}-order-${tag}`);
    }
    await page.evaluate(() => {
      const a = window.session.stage.view.actors;
      a.__ghost(null);
      a.updateNukeTrajectory(null);
    });
  };
  const nuke = async (stop) => {
    const at = await look(["City", "Campus", "Market"], 7);
    await page.waitForTimeout(700);
    const [x, y] = at.match(/(\d+),(\d+)/).slice(1).map(Number);
    await page.evaluate(([tx, ty]) => {
      const { game, stage } = window.session;
      stage.view.actors.applyDeadUnits([{ unitType: "Atom Bomb", pos: ty * game.width() + tx, reachedTarget: true, ownerSmallID: 1 }]);
    }, [x + 14, y]);
    for (const [tag, wait] of [["0.4s", 400], ["2s", 1600], ["6s", 4000]]) {
      await page.waitForTimeout(wait);
      await shot(`${stop}-nuke-${tag}`);
    }
  };
  /** Everything loud, set off where the player can't see: only their own order may show. */
  const leak = async (stop) => {
    const fire = (own) =>
      page.evaluate((mine) => {
        const { game, stage } = window.session, a = stage.view.actors, w = game.width();
        const start = game.epoch.starts[0], sx = start % w, sz = Math.floor(start / w);
        const x = sx + (sx > w / 2 ? -170 : 170), z = sz, tile = z * w + x;
        stage.transform.lookAt(x, z, 6);
        for (const k of ["updateNukeTelegraphs", "updateAttackRings", "updateGhostPreview"]) {
          a[`__${k}`] ??= a[k].bind(a);
          a[k] = () => {};
        }
        if (mine) {
          a.__updateNukeTelegraphs([]);
          a.__updateAttackRings([]);
          a.__updateGhostPreview({ ghostType: "Atom Bomb", tileX: x, tileY: z, radiusTileX: 0, radiusTileY: 0, canBuild: true, canUpgrade: false, cost: 750000, showCost: true, canAfford: true, ghostRailPaths: [], overlappingRailroads: [], ownerID: 1, upgradeTargetTile: null, rangeRadius: 30, rangeWarning: "none" });
          return "";
        }
        a.applyDeadUnits([{ unitType: "Atom Bomb", pos: tile, reachedTarget: true, ownerSmallID: 2 }]);
        a.applyConquestEvents([{ x: x + 40, y: z, gold: 5000 }]);
        a.__updateNukeTelegraphs([{ x: x - 50, y: z, innerRadius: 12, outerRadius: 30, relation: 2 }]);
        a.__updateAttackRings([{ x: x + 60, y: z + 20, unitId: 1 }]);
        for (const m of [{ kind: "voyage", stage: 2 }, { kind: "wonder_built" }, { kind: "landmark" }, { kind: "voyage_countdown" }]) a.moments.tell({ ...m, player: 2, tile: tile - 30 * w });
        return `seen ${stage.view.seenAt(x, z)} at ${x},${z}`;
      }, own);
    await page.waitForTimeout(500);
    console.log("leak", await fire(false));
    for (const wait of [500, 1800]) {
      await page.waitForTimeout(wait);
      await shot(`${stop}-leak-${wait}`);
    }
    await page.waitForTimeout(4000);
    await fire(true);
    await page.waitForTimeout(700);
    await shot(`${stop}-leak-own`);
  };
  /** The world as the player has really explored it: nothing may leak out of the paper. */
  const fog = async (stop) => {
    for (const [tag, scale] of [["near", 9], ["far", 3], ["all", 1.2]]) {
      await page.evaluate((s) => {
        const { game, stage } = window.session, w = game.width();
        const at = game.epoch.starts[0] ?? game.ref(500, 400);
        stage.transform.lookAt(at % w, Math.floor(at / w), s);
      }, scale);
      await page.waitForTimeout(1300);
      console.log("fog", await page.evaluate(() => { const { exploration } = window.session.stage.view, { game } = window.session; return JSON.stringify({ complete: exploration.complete, everything: exploration.everything, alive: game.myPlayer()?.isAlive() ?? null }); }));
      await shot(`${stop}-fog-${tag}`);
    }
  };
  /** Milliseconds of GPU and CPU the actors add, shown and hidden frame by frame. */
  const cost = async () => {
    for (const scale of [1.5, 3, 7, 14, 24]) {
      const at = await look(["City", "Campus", "Market"], scale);
      await page.waitForTimeout(1000);
      const line = await page.evaluate(async () => {
        const { view } = window.session.stage, { renderer, actors } = view;
        const gl = renderer.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
        const group = view.scene.children.find((c) => c.name === "actors");
        const got = { on: [], off: [], cast: [], cpu: [] }, open = [];
        let frames = 0;
        const casts = new Map();
        const draw = renderer.render, frame = actors.frame;
        let inside = false, n = 0;
        renderer.render = (scene, camera) => {
          // The ground's own passes into textures are nobody's business here.
          if (!inside && scene !== view.scene) return draw.call(renderer, scene, camera);
          const q = gl.createQuery();
          if (!inside) group.visible = n++ % 2 === 1;
          const label = inside ? `cast${frames}` : group.visible ? "on" : "off";
          gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          draw.call(renderer, scene, camera);
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          open.push([label, q]);
        };
        actors.frame = (dt, now) => {
          const t = performance.now();
          inside = true;
          frames++;
          frame.call(actors, dt, now);
          inside = false;
          got.cpu.push(performance.now() - t);
        };
        await new Promise((done) => setTimeout(done, 5000));
        renderer.render = draw;
        actors.frame = frame;
        group.visible = true;
        await new Promise((done) => setTimeout(done, 300));
        for (const [tag, q] of open) {
          if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) continue;
          const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
          if (tag.startsWith("cast")) casts.set(tag, (casts.get(tag) ?? 0) + ms);
          else got[tag].push(ms);
        }
        got.cast = [...casts.values()];
        const at = (k, p) => { const a = got[k].sort((x, y) => x - y); return a.length ? +a[Math.floor((a.length - 1) * p)].toFixed(2) : 0; };
        return JSON.stringify({ frames, on: got.on.length, off: got.off.length, gpuP20: +(at("on", 0.2) - at("off", 0.2)).toFixed(2), gpuMedian: +(at("on", 0.5) - at("off", 0.5)).toFixed(2), restMedian: at("off", 0.5), castP20: at("cast", 0.2), castMedian: at("cast", 0.5), casts: got.cast.length, cpuP20: at("cpu", 0.2), cpuMedian: at("cpu", 0.5), cpu95: at("cpu", 0.95) });
      });
      console.log("cost", scale, at, line, await page.evaluate(() => JSON.stringify(window.session.stage.view.actors.stats())));
    }
  };
  if (!/fog|leak/.test(only))
    await page.evaluate(() => {
      const e = window.session.stage.view.exploration;
      e.complete = e.everything = true;
    });
  await shot("start");
  await page.evaluate(async () => {
    const { SendSpawnIntentEvent } = await import("/src/client/Transport.ts");
    const { game, bus } = window.session;
    bus.emit(new SendSpawnIntentEvent(game.epoch.starts[0] ?? game.ref(500, 400)));
  });
  await page.waitForTimeout(1500);
  await speed("fastest");
  // Hidden, not removed: the interface keeps running.
  if (!query.includes("hud")) await page.addStyleTag({ content: "body > *:not(canvas) { opacity: 0 !important }" });
  const t0 = Date.now();
  for (const stop of stops.split(",").map(Number)) {
    await speed("fastest");
    while (Date.now() - t0 < Number(seconds) * 1000 && (await page.evaluate(() => window.session.game.ticks())) < stop) await page.waitForTimeout(250);
    await speed("normal");
    await page.waitForTimeout(2500);
    console.log("ticks", await page.evaluate(() => window.session.game.ticks()));
    for (const [tag, types, scale] of [["town", ["City", "Campus", "Monument", "Market"], 20], ["towns", ["City", "Campus", "Monument", "Market"], 7], ["ships", ["Trade Ship", "Warship", "Transport"], 14], ["wonder", ["Wonder"], 14], ["port", ["Port"], 24], ["train", ["Train"], 20], ["wide", ["City"], 2.6]]) {
      if (only && !only.split(",").includes(tag)) continue;
      const at = await look(types, scale, false);
      if (at === null) continue;
      await page.waitForTimeout(1300);
      console.log(tag, at);
      await shot(`${stop}-${tag}`);
    }
    if (only.includes("orders")) await orders(stop);
    if (only.includes("nuke")) await nuke(stop);
    if (only.includes("fog")) await fog(stop);
    if (only.includes("leak")) await leak(stop);
    if (only.includes("cost")) await cost();
  }
} finally {
  await browser.close();
}
