import type {
  GameStartInfo,
  Intent,
  StampedIntent,
  Turn,
} from "@openfront/engine-api/Schemas";
import type { EventBus } from "@openfront/shared/EventBus";
import {
  GameSpeedDownIntentEvent,
  GameSpeedUpIntentEvent,
  ReplaySpeedChangeEvent,
} from "./InputHandler";
import { ReplaySpeedMultiplier } from "./utilities/ReplaySpeedMultiplier";

const TURN_MS = 100;
const SPEEDS = [
  ReplaySpeedMultiplier.slow,
  ReplaySpeedMultiplier.normal,
  ReplaySpeedMultiplier.fast,
  ReplaySpeedMultiplier.fastest,
];

export interface LocalHandlers {
  onStart(info: GameStartInfo, you: string, turns: Turn[]): void;
  onTurn(turn: Turn): void;
}

/** A room of one, on this page: it can pause and change speed. */
export class LocalServer {
  private readonly turns: Turn[] = [];
  private intents: StampedIntent[] = [];
  private done = 0;
  private paused = false;
  private speed: ReplaySpeedMultiplier = ReplaySpeedMultiplier.normal;
  private lastTurnAt = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly me: string;
  private readonly unsubscribe: (() => void)[] = [];

  constructor(
    private readonly info: GameStartInfo,
    private readonly eventBus: EventBus,
    private readonly handlers: LocalHandlers,
  ) {
    this.me = info.players[0].clientID;
  }

  start(): void {
    const set = (e: ReplaySpeedChangeEvent) => {
      this.speed = e.replaySpeedMultiplier;
    };
    const up = () => this.shift(1);
    const down = () => this.shift(-1);
    this.eventBus.on(ReplaySpeedChangeEvent, set);
    this.eventBus.on(GameSpeedUpIntentEvent, up);
    this.eventBus.on(GameSpeedDownIntentEvent, down);
    this.unsubscribe.push(
      () => this.eventBus.off(ReplaySpeedChangeEvent, set),
      () => this.eventBus.off(GameSpeedUpIntentEvent, up),
      () => this.eventBus.off(GameSpeedDownIntentEvent, down),
    );
    this.handlers.onStart(this.info, this.me, []);
    this.timer = setInterval(() => {
      // One turn at a time: a slow machine slows the game, never queues it.
      if (this.paused || this.turns.length > this.done) return;
      if (performance.now() < this.lastTurnAt + TURN_MS * this.speed) return;
      this.seal();
    }, 5);
  }

  stop(): void {
    clearInterval(this.timer);
    for (const off of this.unsubscribe) off();
  }

  intent(intent: Intent): void {
    const stamped: StampedIntent = { ...intent, clientID: this.me };
    if (intent.type === "toggle_pause") {
      // The pause itself has to reach the simulation.
      this.paused = false;
      this.intents.push(stamped);
      this.seal();
      this.paused = intent.paused;
      return;
    }
    this.intents.push(stamped);
  }

  turnComplete(): void {
    this.done++;
  }

  private shift(by: number): void {
    const next = SPEEDS[SPEEDS.indexOf(this.speed) + by];
    if (next !== undefined) {
      this.eventBus.emit(new ReplaySpeedChangeEvent(next));
    }
  }

  private seal(): void {
    this.lastTurnAt = performance.now();
    const turn: Turn = {
      turnNumber: this.turns.length,
      intents: this.intents,
    };
    this.intents = [];
    this.turns.push(turn);
    this.handlers.onTurn(turn);
  }
}
