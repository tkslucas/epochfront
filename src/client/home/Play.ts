import type { CivId } from "@openfront/engine-api/epoch/Civs";
import {
  RoomClose,
  type RoomInfo,
  type RoomSettings,
} from "@openfront/shared/Protocol";
import type { Session } from "./game";

export type Game = typeof import("./game");

let loading: Promise<Game> | null = null;
/** Fetches the game's code; call early, it's only fetched once. */
export function loadGame(): Promise<Game> {
  loading ??= import("./game").then(
    (game) => {
      void game.fetchAhead();
      return game;
    },
    (e: unknown) => {
      loading = null;
      throw e;
    },
  );
  return loading;
}

export type Step = "code" | "map" | "world" | "catchup";

export interface Failure {
  /** A RoomClose code, 0 for no connection, or null for anything else. */
  code: number | null;
  message: string;
  detail?: string;
  /** What the browser lacks to draw the map. */
  graphics?: string;
}

export type Request =
  | { kind: "solo"; settings: RoomSettings; name: string; civ: CivId | null }
  | {
      kind: "room";
      id: string;
      token: string;
      name: string;
      civ: CivId | null;
      /** The game is already running. */
      late: boolean;
    };

/** A page left open while the game was updated asks for files that are gone. */
async function outdated(): Promise<boolean> {
  const main = document.querySelector<HTMLScriptElement>(
    "script[type=module][src]",
  );
  if (main === null) return false;
  try {
    const page = await fetch("/", { cache: "no-store" });
    return page.ok && !(await page.text()).includes(main.getAttribute("src")!);
  } catch {
    return false;
  }
}

/** Turns behind at which a game counts as caught up. */
const CAUGHT_UP = 15;
const LEAST_MS = 700;

/** One visit to a game, as the page around it sees it. */
export class Play {
  /** Set from the start for solo games, and once a room's game begins. */
  step: Step | null;
  /** 0 to 1 while catching up. */
  caughtUp = 0;
  room: RoomInfo | null = null;
  you: string | null = null;
  /** When the countdown runs out, on this page's clock. */
  startsAt: number | null = null;
  up = true;
  /** The map is on screen. */
  playing = false;
  failure: Failure | null = null;

  private session: Session | null = null;
  private gone = false;
  private beganAt = 0;

  constructor(
    readonly request: Request,
    private readonly changed: () => void,
    private readonly exited: () => void,
  ) {
    this.step = request.kind === "solo" || request.late ? "code" : null;
    this.beganAt = performance.now();
    void this.open();
  }

  /** The people led: from the lobby once there is one. */
  get civ(): CivId | null {
    const mine = this.room?.members.find((m) => m.clientID === this.you);
    // The room may have refused the one asked for: someone else leads it.
    return mine === undefined ? this.request.civ : mine.civ;
  }

  get isHost(): boolean {
    return this.room !== null && this.room.host === this.you;
  }

  setCiv(civ: CivId | null): void {
    this.request.civ = civ;
    this.session?.transport.setCiv(civ);
  }
  setSettings(settings: RoomSettings): void {
    this.session?.transport.setSettings(settings);
  }
  begin(): void {
    this.session?.transport.begin();
  }

  leave(): void {
    if (this.gone) return;
    this.gone = true;
    this.session?.leave();
    this.session = null;
  }

  private async open(): Promise<void> {
    let game: Game;
    try {
      game = await loadGame();
    } catch {
      return this.failOrReload({
        code: null,
        message: "The game didn't finish downloading",
        detail: "Check your connection and try again.",
      });
    }
    if (this.gone) return;
    const r = this.request;
    const seat =
      r.kind === "solo"
        ? game.soloSeat(r.settings, r.name, r.civ)
        : {
            kind: "room" as const,
            id: r.id,
            token: r.token,
            username: r.name,
            civ: r.civ,
          };
    this.session = game.openSession(seat, {
      onLobby: (room, you) => {
        this.room = room;
        this.you = you;
        this.startsAt =
          room.startsIn === null ? null : performance.now() + room.startsIn;
        this.changed();
      },
      onLoading: (step) => {
        if (step === "ready") void this.handOver();
        else this.enter(step);
      },
      onLink: (up) => {
        if (this.up === up) return;
        this.up = up;
        this.changed();
      },
      onClosed: (code) => this.fail({ code, message: "" }),
      onError: (message, detail, graphics) =>
        void this.failOrReload({ code: null, message, detail, graphics }),
      onExit: () => {
        this.gone = true;
        this.session = null;
        this.exited();
      },
    });
    Object.assign(window, { session: this.session });
    this.session.join();
  }

  private enter(step: Step): void {
    if (this.step === null) this.beganAt = performance.now();
    const r = this.request;
    // No lobby before the start: the game began on our way in.
    if (r.kind === "room" && this.room === null) r.late = true;
    this.step = step;
    this.changed();
  }

  /** Keeps the loading screen until there is something to see, and it is now. */
  private async handOver(): Promise<void> {
    let from: number | null = null;
    while (!this.gone && this.failure === null) {
      const { done, held } = this.session!.progress();
      from ??= done;
      const behind = held - done;
      if (done > 0 && behind <= CAUGHT_UP) break;
      if (behind > CAUGHT_UP * 4 && this.step !== "catchup")
        this.step = "catchup";
      this.caughtUp = held > from ? (done - from) / (held - from) : 0;
      this.changed();
      await new Promise((done_) => setTimeout(done_, 80));
    }
    const wait = LEAST_MS - (performance.now() - this.beganAt);
    if (wait > 0) await new Promise((done) => setTimeout(done, wait));
    if (this.gone || this.failure !== null) return;
    this.playing = true;
    this.changed();
  }

  private async failOrReload(failure: Failure): Promise<void> {
    const old = failure.graphics === undefined && (await outdated());
    this.fail(old ? { code: RoomClose.Version, message: "" } : failure);
  }

  private fail(failure: Failure): void {
    if (this.gone || this.failure !== null) return;
    this.failure = failure;
    this.changed();
  }
}
