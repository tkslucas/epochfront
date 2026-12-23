// node play.mjs '{"seconds":40,"w":1440,"h":900,"shots":[["name",atSecond,"js"]]}': plays the real game on the shared server.
import { chromium } from "playwright-core";

const o = {
  seconds: 40,
  w: 1440,
  h: 900,
  q: "",
  shots: [],
  speed: "fastest",
  ...JSON.parse(process.argv[2] ?? "{}"),
};
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=metal", "--mute-audio"],
});
const bail = setTimeout(() => browser.close(), (o.seconds + 45) * 1000);
try {
  const page = await browser.newPage({
    viewport: { width: o.w, height: o.h },
    hasTouch: Math.min(o.w, o.h) < 600,
    deviceScaleFactor: Math.min(o.w, o.h) < 600 ? 2 : 1,
  });
  const seen = new Set();
  const say = (t) =>
    !seen.has(t) && seen.add(t) && console.log(t.slice(0, 400));
  page.on("pageerror", (e) =>
    say(`ERROR ${e.message} ${e.stack?.split("\n")[1] ?? ""}`),
  );
  page.on("console", (m) => m.type() === "error" && say(`error ${m.text()}`));
  await page.goto(
    `http://localhost:${process.env.PORT ?? 5173}/?solo&size=small&seed=7&speed=blitz&civ=${o.civ ?? "rome"}&fog=off${o.q}`,
    { timeout: 60000 },
  );
  await page.waitForFunction(() => window.session?.game?.ticks() > 2, null, {
    timeout: 40000,
  });
  await page.evaluate(async (o) => {
    const T = await import("/src/client/Transport.ts");
    const I = await import("/src/client/InputHandler.ts");
    const R = await import("/src/client/utilities/ReplaySpeedMultiplier.ts");
    const { game, bus } = window.session;
    Object.assign(window, { T, I, game, bus });
    bus.emit(new T.SendSpawnIntentEvent(game.epoch.starts[0]));
    bus.emit(new I.ReplaySpeedChangeEvent(R.ReplaySpeedMultiplier[o.speed]));
    const { suggestTechs, techStates } =
      await import("/src/client/panels/research.ts");
    const { UnitType } =
      await import("/packages/engine-api/src/game/GameTypes.ts");
    window.auto = setInterval(async () => {
      const me = game.myPlayer();
      if (!me?.isAlive() || game.inSpawnPhase()) return;
      const cap = game.config().maxTroops(me);
      if (me.troops() > cap * 0.45) {
        const near = game
          .players()
          .filter((p) => p !== me && p.isAlive())
          .sort((a, b) => a.troops() - b.troops());
        bus.emit(new T.SendAttackIntentEvent(null, me.troops() * 0.25));
        for (const p of near.slice(0, 4))
          bus.emit(new T.SendAttackIntentEvent(p.id(), me.troops() * 0.12));
      }
      const own = game.epoch.own;
      if (own && own.queue.length === 0) {
        const [s] = suggestTechs(techStates(own, me.age()), me.age(), 1);
        if (s) bus.emit(new T.ResearchEvent(s.state.def.id));
      }
      const spot = me.units()[0]?.tile() ?? game.epoch.starts[0];
      for (const type of o.thrift ? [] : [UnitType.City, UnitType.Factory]) {
        const t = game.ref(
          game.x(spot) + Math.floor(Math.random() * 60 - 30),
          game.y(spot) + Math.floor(Math.random() * 60 - 30),
        );
        bus.emit(new T.BuildUnitIntentEvent(type, t));
      }
    }, 400);
  }, o);
  const began = Date.now();
  for (const [name, at, js] of o.shots) {
    const left = at * 1000 - (Date.now() - began);
    if (left > 0) await page.waitForTimeout(left);
    if (js?.startsWith("key:")) {
      await page.keyboard.press(js.slice(4));
      await page.waitForTimeout(700);
    } else if (js?.startsWith("click:")) {
      await page
        .click(js.slice(6), { timeout: 4000 })
        .catch((e) => console.log(name, e.message.split("\n")[0]));
      await page.waitForTimeout(700);
    } else if (js) {
      const out = await page.evaluate(js);
      if (out !== undefined)
        console.log(name, JSON.stringify(out).slice(0, 500));
      await page.waitForTimeout(700);
    }
    if (!name.startsWith("_"))
      await page.screenshot({ path: `/tmp/epoch-panels/${name}.png` });
  }
  console.log(
    await page.evaluate(() => {
      const me = game.myPlayer();
      return JSON.stringify({
        ticks: game.ticks(),
        age: me?.age(),
        tiles: me?.numTilesOwned(),
        alive: me?.isAlive(),
        known: game.epoch.own?.known.length,
        moments: game.epoch.chronicle.length,
        victory: game.epoch.victory,
        top: getComputedStyle(document.documentElement).getPropertyValue(
          "--hud-top",
        ),
        bottom: getComputedStyle(document.documentElement).getPropertyValue(
          "--hud-bottom",
        ),
      });
    }),
  );
} catch (e) {
  console.log("FAILED", String(e).slice(0, 600));
} finally {
  clearTimeout(bail);
  // Chrome can take long to say goodbye; leaving takes it along.
  await Promise.race([
    browser.close(),
    new Promise((r) => setTimeout(r, 4000)),
  ]);
  process.exit();
}
