import type {
  DoctrineId,
  EdictId,
} from "@openfront/engine-api/epoch/Doctrines";
import type {
  EpochPrivate,
  EpochPublic,
} from "@openfront/engine-api/epoch/State";
import { researchPath, type TechId } from "@openfront/engine-api/epoch/Techs";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { reach } from "@openfront/engine-lib/epoch/Rules";
import { CloseViewEvent, TogglePanelEvent } from "../InputHandler";
import type { Cleanup } from "../Lifecycle";
import type { GameContext } from "../Session";
import { PlayCueEvent } from "../sound/Sounds";
import { GoToPlayerEvent, GoToPositionEvent } from "../TransformHandler";
import {
  AdoptDoctrineEvent,
  CallEdictEvent,
  ResearchEvent,
} from "../Transport";
import type { PlayerView } from "../view";
import type { TimedMoment } from "../view/EpochView";

export type PanelId = "research" | "doctrines" | "wonders" | "edicts";

/** Text on screen changes at most this often. */
export const REFRESH_MS = 200;

/** An order's result, shown until the engine confirms it. */
interface Guess {
  apply(own: EpochPrivate): EpochPrivate;
  confirmed(own: EpochPrivate): boolean;
  until: number;
}
const GUESS_MS = 1500;

/**
 * One per game: which panel is open, and the beat every panel and card
 * redraws to. Cards the hud places find it through their context.
 */
export class PanelHub {
  private readonly listeners = new Set<() => void>();
  private readonly storytellers = new Set<
    (m: readonly TimedMoment[]) => void
  >();
  private readonly cleanups: Cleanup[];
  private told = 0;
  private lastBeat = -Infinity;
  private opened: PanelId | null = null;
  private returnFocus: HTMLElement | null = null;
  private guesses: Guess[] = [];

  constructor(readonly context: GameContext) {
    const { bus } = context;
    this.cleanups = [
      bus.on(TogglePanelEvent, (e) => this.toggle(e.panel)),
      bus.on(CloseViewEvent, () => this.close()),
    ];
  }

  dispose(): void {
    for (const off of this.cleanups) off();
    this.listeners.clear();
    this.storytellers.clear();
  }

  // ---- Panels ----

  get open(): PanelId | null {
    return this.opened;
  }

  toggle(panel: PanelId): void {
    if (this.opened === panel) this.close();
    else this.show(panel);
  }

  show(panel: PanelId): void {
    // Whatever else is open closes first, ours or the hud's.
    this.context.bus.emit(new CloseViewEvent());
    if (this.opened === null) {
      const at = document.activeElement;
      this.returnFocus = at instanceof HTMLElement ? at : null;
    }
    this.opened = panel;
    this.context.bus.emit(new PlayCueEvent("open"));
    this.beat();
  }

  close(): void {
    if (this.opened === null) return;
    this.opened = null;
    this.context.bus.emit(new PlayCueEvent("close"));
    this.beat();
    const back = this.returnFocus;
    this.returnFocus = null;
    if (back?.isConnected) back.focus({ preventScroll: true });
    else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  // ---- Beat ----

  subscribe(listener: () => void): Cleanup {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Every moment is told once, in order, however rarely this ticks. */
  onMoments(listener: (moments: readonly TimedMoment[]) => void): Cleanup {
    this.storytellers.add(listener);
    return () => this.storytellers.delete(listener);
  }

  tick(): void {
    const { chronicle } = this.context.game.epoch;
    if (chronicle.length > this.told) {
      const fresh = chronicle.slice(this.told);
      this.told = chronicle.length;
      for (const tell of this.storytellers) tell(fresh);
    }
    if (performance.now() - this.lastBeat >= REFRESH_MS) this.beat();
  }

  beat(): void {
    this.lastBeat = performance.now();
    for (const listener of this.listeners) listener();
  }

  // ---- The local player ----

  /** Research, culture and stores, with orders just given already in. */
  get own(): EpochPrivate | null {
    let own = this.context.game.epoch.own;
    if (own === null) return null;
    const now = performance.now();
    this.guesses = this.guesses.filter(
      (g) => now < g.until && !g.confirmed(own!),
    );
    for (const g of this.guesses) own = g.apply(own);
    return own;
  }
  get me(): PlayerView | null {
    return this.context.game.myPlayer();
  }
  get mine(): EpochPublic | undefined {
    return this.me?.epoch();
  }
  get age(): number {
    return this.mine?.age ?? 0;
  }

  player(smallID: number): PlayerView | null {
    try {
      const p = this.context.game.playerBySmallID(smallID);
      return p.isPlayer() ? (p as PlayerView) : null;
    } catch {
      return null; // Known to the engine before it reaches the view.
    }
  }

  // ---- Orders ----

  research(goal: TechId, append = false): void {
    if (this.own === null || this.own.known.includes(goal)) return;
    this.context.bus.emit(new ResearchEvent(goal, append));
    this.guess({
      confirmed: (own) => own.queue.includes(goal) || own.known.includes(goal),
      apply: (own) => {
        const path = researchPath(goal, new Set(own.known));
        const rest = own.queue.filter((id) => !path.includes(id));
        return {
          ...own,
          queue: append ? [...rest, ...path] : [...path, ...rest],
        };
      },
    });
  }

  adopt(doctrine: DoctrineId): void {
    this.context.bus.emit(new AdoptDoctrineEvent(doctrine));
    this.guess({
      confirmed: (own) => own.doctrines.includes(doctrine),
      apply: (own) => ({
        ...own,
        doctrines: [...own.doctrines, doctrine],
        doctrinePoints: Math.max(0, own.doctrinePoints - 1),
      }),
    });
  }

  callEdict(edict: EdictId): void {
    const before = this.own?.goldenAges ?? 0;
    this.context.bus.emit(new CallEdictEvent(edict));
    this.guess({
      confirmed: (own) => own.goldenAges < before,
      apply: (own) => ({ ...own, goldenAges: Math.max(0, before - 1) }),
    });
  }

  private guess(guess: Omit<Guess, "until">): void {
    this.guesses.push({ ...guess, until: performance.now() + GUESS_MS });
    this.beat();
  }

  /** Share of the world an age can hold before attacks weaken. */
  reachShare(age: number): number {
    const { game } = this.context;
    const land = Math.max(1, game.numLandTiles());
    return reach(land, game.epoch.players.size, age) / land;
  }

  /** Looks at a tile, or at a player's land when there is none. */
  look(at: { tile?: TileRef; player?: number }): void {
    const { bus, game } = this.context;
    if (at.tile !== undefined) {
      bus.emit(new GoToPositionEvent(game.x(at.tile), game.y(at.tile)));
      return;
    }
    const player = at.player === undefined ? null : this.player(at.player);
    if (player !== null) bus.emit(new GoToPlayerEvent(player));
  }
}

const hubs = new WeakMap<GameContext, PanelHub>();

export function hubOf(context: GameContext): PanelHub {
  let hub = hubs.get(context);
  if (hub === undefined) hubs.set(context, (hub = new PanelHub(context)));
  return hub;
}

export function dropHub(context: GameContext): void {
  hubs.get(context)?.dispose();
  hubs.delete(context);
}
