import "./panels.css";
import type { Controller } from "../Controller";
import type { Cleanup } from "../Lifecycle";
import type { GameContext } from "../Session";
import "./Advisor";
import "./chronicle/Chronicle";
import { Recorder } from "./chronicle/Recorder";
import "./DoctrineCard";
import "./Doctrines";
import "./Edicts";
import "./Moments";
import type { PanelElement } from "./PanelElement";
import { dropHub, hubOf } from "./PanelHub";
import "./ResearchCard";
import { ageAccent } from "./research";
import "./TechTree";
import "./Wonders";

const LAYERS = [
  "ef-moments",
  "ef-advisor",
  "ef-tech-tree",
  "ef-doctrines",
  "ef-edicts",
  "ef-wonders",
  "ef-chronicle",
] as const;

export { PLAY_AGAIN } from "./chronicle/Chronicle";

/** Puts the panels over the game; they tick with it. */
export function mountPanels(context: GameContext): {
  controllers: Controller[];
  unmount: Cleanup;
} {
  const hub = hubOf(context);
  const root = document.documentElement;
  const frame = document.createElement("div");
  frame.className = "ef-golden-frame";
  const recorder = new Recorder(context.game);
  const layers = LAYERS.map((tag) => {
    const el = document.createElement(tag) as PanelElement;
    if ("recorder" in el) el.recorder = recorder;
    el.context = context;
    return el;
  });
  document.body.append(frame, ...layers);

  // The accent follows the player's age, the gilding their golden age.
  const offBeat = hub.subscribe(() => {
    root.style.setProperty("--age", ageAccent(hub.age));
    root.toggleAttribute("data-golden", (hub.mine?.edict ?? null) !== null);
  });

  return {
    controllers: [
      {
        tick: () => {
          if (!context.game.gameOver()) recorder.tick();
          hub.tick();
        },
      },
    ],
    unmount: () => {
      offBeat();
      for (const el of [frame, ...layers]) el.remove();
      root.removeAttribute("data-golden");
      root.style.removeProperty("--age");
      dropHub(context);
    },
  };
}
