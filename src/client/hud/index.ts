import type { Controller } from "../Controller";
import { type Cleanup, on } from "../Lifecycle";
import type { GameContext } from "../Session";
import "./AttackRatio";
import "./BuildBar";
import "./Diplomacy";
import "./EmojiPicker";
import { denyClicks } from "./deny";
import type { Feed } from "./Feed";
import "./Feed";
import "./GameMenu";
import "./GhostCard";
import "./HoverCard";
import "./hud.css";
import { COMPACT, type HudElement } from "./HudElement";
import "./Leaderboard";
import "./LinkStatus";
import "./Minimap";
import { OwnerGrid } from "./OwnerGrid";
import "./RadialMenu";
import "./ScoutAim";
import "./SpawnPrompt";
import "./Standing";
import type { Tooltip } from "./Tooltip";
import "./Tooltip";
import "./YieldRow";

export { showLink } from "./LinkStatus";

/** Text faster than this can't be read anyway. */
const REDRAW_MS = 200;

/** Puts the in-game interface on the page; the panels mount beside it. */
export function mountHud(context: GameContext): {
  controllers: Controller[];
  unmount: Cleanup;
} {
  const root = document.createElement("div");
  root.className = "hud";
  root.dataset.phase = "spawn";
  // Menus and dialogs, above the panels' banners and advice.
  const over = document.createElement("div");
  over.className = "hud-over";
  const backdrop = document.createElement("div");
  backdrop.className = "hud-radial-back";
  backdrop.hidden = true;
  root.append(backdrop);

  const pieces: HudElement[] = [];
  const add = <T extends HudElement>(
    parent: Element,
    tag: string,
    props: Partial<T> = {},
  ): T => {
    const el = document.createElement(tag) as T;
    Object.assign(el, props, { context });
    pieces.push(el);
    parent.append(el);
    return el;
  };
  const area = (name: string): HTMLElement => {
    const el = document.createElement("div");
    el.className = `hud-${name}`;
    root.append(el);
    return el;
  };
  const grid = new OwnerGrid(context.game, 224, 150);

  const box = (parent: Element, name: string): HTMLElement => {
    const el = document.createElement("div");
    el.className = `hud-${name}`;
    parent.append(el);
    return el;
  };
  const left = area("left");
  const cards = box(left, "cards");
  const corner = box(left, "corner");
  add(corner, "ef-minimap", { grid } as object);

  const right = area("right");
  const standing = box(right, "game");
  const bar = box(standing, "bar");
  bar.classList.add("panel");
  add(bar, "ef-standing");
  add(bar, "ef-link-status");
  add(bar, "ef-game-controls");
  add(standing, "ef-leaderboard");
  const feed = add<Feed>(right, "ef-feed");

  const dock = area("dock");
  dock.classList.add("panel");
  add(dock, "ef-yields");
  add(dock, "ef-attack-ratio");
  add(dock, "ef-build-bar");

  add(root, "ef-spawn-prompt");
  add(over, "ef-hover-card", { grid } as object);
  add(over, "ef-ghost-card");
  add(over, "ef-scout-aim");
  add(over, "ef-radial-menu", { backdrop } as object);
  for (const tag of ["ef-diplomacy", "ef-emoji-picker", "ef-game-menu"]) {
    add(over, tag);
  }
  const tooltip = document.createElement("ef-tooltip") as unknown as Tooltip;
  document.body.append(root, over, tooltip);

  const compact = matchMedia(COMPACT);
  const panelCards = ["ef-research-card", "ef-golden-age-card"].map((tag) => {
    const el = document.createElement(tag);
    Object.assign(el, { context });
    cards.append(el);
    return el;
  });
  const wonderCard = document.createElement("ef-wonder-card");
  Object.assign(wonderCard, { context });
  corner.prepend(wonderCard);
  const fit = () => {
    for (const el of panelCards) el.toggleAttribute("compact", compact.matches);
  };
  fit();
  const stopFitting = on(compact, "change", fit);

  // Whatever else is over the map keeps clear of the bars.
  const page = document.documentElement.style;
  const measure = new ResizeObserver(() => {
    // Only a phone is so narrow that the middle meets the corner.
    page.setProperty(
      "--hud-top",
      compact.matches ? `${bar.offsetTop + bar.offsetHeight}px` : "0px",
    );
    page.setProperty(
      "--hud-bottom",
      `${dock.offsetHeight === 0 ? 0 : window.innerHeight - dock.offsetTop}px`,
    );
  });
  measure.observe(bar);
  measure.observe(dock);

  // On a phone the tips stand above the dock: the corners make room.
  let hint = 0;
  const makeRoom = () => {
    const box = compact.matches
      ? document.querySelector(".ef-gameplay-tips")
      : null;
    const height = box === null ? 0 : (box as HTMLElement).offsetHeight + 12;
    if (height === hint) return;
    hint = height;
    root.style.setProperty("--hint", `${height}px`);
  };
  const stopDenying = denyClicks(context);

  const { game } = context;
  const hud: Controller = {
    getTickIntervalMs: () => REDRAW_MS,
    tick: () => {
      root.dataset.phase = game.inSpawnPhase()
        ? "spawn"
        : game.isSpectator()
          ? "watch"
          : "play";
      for (const piece of pieces) piece.tick();
      tooltip.tick();
      makeRoom();
    },
  };
  // Messages last one tick, so the feed reads every one of them.
  const listener: Controller = { tick: () => feed.collect() };
  return {
    controllers: [listener, hud],
    unmount: () => {
      stopFitting();
      stopDenying();
      measure.disconnect();
      page.removeProperty("--hud-top");
      page.removeProperty("--hud-bottom");
      for (const el of [root, over, tooltip]) el.remove();
    },
  };
}
