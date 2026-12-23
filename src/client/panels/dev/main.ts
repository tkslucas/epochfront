import "../../ui/theme.css";
import type { WonderId } from "@openfront/engine-api/epoch/Wonders";
import { EventBus } from "@openfront/shared/EventBus";
import { CloseViewEvent, TogglePanelEvent } from "../../InputHandler";
import type { GameContext } from "../../Session";
import { GoToPlayerEvent, GoToPositionEvent } from "../../TransformHandler";
import {
  AdoptDoctrineEvent,
  CallEdictEvent,
  ResearchEvent,
} from "../../Transport";
import { UserSettings } from "../../UserSettings";
import { mountPanels } from "../index";
import { FakeWorld } from "./FakeWorld";

/** /?at=early|mid|late&open=research */
const query = new URLSearchParams(location.search);
const at = query.get("at") ?? "early";
const bus = new EventBus();
const world = new FakeWorld();

const context = {
  game: world,
  bus,
  stage: { transform: {}, view: {} },
  uiState: { attackRatio: 0.25, ghostStructure: null, ghostWonder: null },
  settings: new UserSettings(),
  input: {
    setGhostStructure: (s: unknown) => (context.uiState.ghostStructure = s),
  },
  transport: { isLocal: true },
  exit: () => console.log("exit"),
} as any;

bus.on(ResearchEvent, (e) => world.research(e.tech, e.place));
bus.on(AdoptDoctrineEvent, (e) => world.adopt(e.doctrine));
bus.on(CallEdictEvent, (e) => world.callEdict(e.edict as "conquest"));
bus.on(GoToPositionEvent, (e) => console.log("look", e.x, e.y));
bus.on(GoToPlayerEvent, (e) => console.log("look at", e.player.displayName()));
addEventListener("keydown", (e) => {
  const panel = { t: "research", g: "doctrines", v: "wonders" }[e.key];
  if (panel !== undefined) bus.emit(new TogglePanelEvent(panel as "research"));
  if (e.key === "Escape") bus.emit(new CloseViewEvent());
});

// A stand-in for the map and the hud around the panels.
const map = document.createElement("canvas");
map.width = world.width();
map.height = world.height();
map.style.cssText =
  "position:fixed;inset:0;width:100%;height:100%;object-fit:cover;filter:saturate(.9)";
document.body.append(map);
function paint(): void {
  const c = map.getContext("2d")!;
  const img = c.createImageData(map.width, map.height);
  const colors = world.list.map((p) => p.territoryColor().toRgb());
  for (let t = 0; t < world.owners.length; t++) {
    const o = world.owners[t];
    const base =
      world.land[t] === 0
        ? [72, 158, 164]
        : world.land[t] > 2
          ? [150, 142, 128]
          : [146, 178, 102];
    const k = o === 0 ? 0 : 0.5;
    const f = o === 0 ? { r: 0, g: 0, b: 0 } : colors[o - 1];
    img.data[t * 4] = base[0] * (1 - k) + f.r * k;
    img.data[t * 4 + 1] = base[1] * (1 - k) + f.g * k;
    img.data[t * 4 + 2] = base[2] * (1 - k) + f.b * k;
    img.data[t * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
}
const hud = document.createElement("div");
hud.innerHTML = `<div class="panel fixed inset-x-0 top-0 z-20 h-13 rounded-none"></div>
<div class="panel fixed inset-x-0 bottom-0 mx-auto z-20 h-24" style="max-width:760px"></div>
<div id="left" class="fixed left-3 z-20 flex w-70 flex-col gap-2 max-sm:right-3 max-sm:w-auto" style="top:66px"></div>`;
document.body.append(hud);

const mounted = mountPanels(context as GameContext);
for (const c of mounted.controllers) c.init?.();
const tick = () => {
  for (const c of mounted.controllers) c.tick?.();
};
const left = document.querySelector("#left")!;
for (const tag of ["ef-research-card", "ef-doctrine-card"]) {
  const el = document.createElement(tag) as any;
  el.context = context;
  el.compact = innerWidth < 640;
  left.append(el);
}

const ages = { start: -1, early: 0, mid: 3, late: 6 }[at] ?? 0;
if (ages >= 0) world.live(ages, tick);
if (at !== "start") {
  world.points = 3;
  for (const d of ["scribes", "curiosity", "pioneers"].slice(0, ages)) {
    world.adopt(d as "scribes");
  }
  world.points = Number(query.get("points") ?? 0);
}
if (at !== "start" && at !== "early") {
  world.research("mass_production", "first");
  world.begin(world.list[1], "eiffel_tower" as WonderId, 200);
}
Object.assign(window, { world, bus, context, mounted, tick });

let paused = query.has("still");
Object.assign(window, { pause: (on: boolean) => (paused = on) });
setInterval(() => {
  if (paused) return tick();
  world.now += 1;
  if (world.now % 10 === 0) world.second();
  if (world.now % 5 === 0) {
    world.expand(1500);
    world.flush();
  }
  if (world.now % 10 === 0) paint();
  tick();
}, 100);
paint();
const open = query.get("open");
if (open !== null) bus.emit(new TogglePanelEvent(open as "research"));

/** Ends the game now: finish("heritage"), or finish("voyage", 2) for a rival. */
Object.assign(window, {
  finish: (how: "conquest", player = 1) => {
    world.over = true;
    world.epoch.victory = { player, how };
  },
});
