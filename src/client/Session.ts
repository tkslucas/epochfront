import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  CustomGameMap,
  PlayerType,
  Structures,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import {
  type ErrorUpdate,
  GameUpdateType,
  type GameUpdateViewData,
} from "@openfront/engine-api/game/GameUpdates";
import type { GameStartInfo, Turn } from "@openfront/engine-api/Schemas";
import { Config } from "@openfront/engine-lib/configuration/Config";
import { EventBus } from "@openfront/shared/EventBus";
import type { RoomInfo } from "@openfront/shared/Protocol";
import type { Controller } from "./Controller";
import { AmbienceController } from "./controllers/AmbienceController";
import { AttackingTroopsController } from "./controllers/AttackingTroopsController";
import { BuildPreviewController } from "./controllers/BuildPreviewController";
import { HoverHighlightController } from "./controllers/HoverHighlightController";
import { ScoreController } from "./controllers/ScoreController";
import { SoundEffectController } from "./controllers/SoundEffectController";
import { StructureHighlightController } from "./controllers/StructureHighlightController";
import { ViewModeController } from "./controllers/ViewModeController";
import { WarshipSelectionController } from "./controllers/WarshipSelectionController";
import {
  AutoUpgradeEvent,
  DoBoatAttackEvent,
  DoBreakAllianceEvent,
  DoGroundAttackEvent,
  DoRequestAllianceEvent,
  DoRetaliateAttackEvent,
  DoTargetPlayerEvent,
  InputHandler,
  MouseMoveEvent,
  MouseUpEvent,
} from "./InputHandler";
import type { Cleanup } from "./Lifecycle";
import { Painter } from "./Painter";
import { wayTo } from "./reach";
import { drawsInSoftware, GLUnavailableError } from "./render/gl";
import { audioMixer, initAudioMixer } from "./sound/AudioMixer";
import { SoundManager } from "./sound/SoundManager";
import { createStage, type Stage } from "./Stage";
import { loadCachedTerrainMap, prepareWorld } from "./TerrainMapFileLoader";
import { themeProvider } from "./theme/ThemeProvider";
import { GoToPlayerEvent } from "./TransformHandler";
import {
  counterAttackTroops,
  type Seat,
  SendAllianceExtensionIntentEvent,
  SendAllianceRequestIntentEvent,
  SendAttackIntentEvent,
  SendBoatAttackIntentEvent,
  SendBreakAllianceIntentEvent,
  SendHashEvent,
  SendSpawnIntentEvent,
  SendTargetPlayerIntentEvent,
  SendUpgradeStructureIntentEvent,
  SendWinnerEvent,
  Transport,
} from "./Transport";
import type { UIState } from "./UIState";
import { UserSettings } from "./UserSettings";
import { GameView, PlayerView } from "./view";
import { WorkerClient } from "./WorkerClient";
import { warmNoise } from "./world/terrain/Noise";

/** The share of the army every game starts out sending. */
const START_RATIO = 0.2;

/** What the interface needs from a running game. */
export interface GameContext {
  game: GameView;
  bus: EventBus;
  stage: Stage;
  uiState: UIState;
  settings: UserSettings;
  input: InputHandler;
  transport: Transport;
  /** Leaves the game and goes back to the home page. */
  exit(): void;
}

export interface SessionHandlers {
  onLobby?(room: RoomInfo, you: string): void;
  /** Loading steps, from the start message to the first frame. */
  onLoading?(step: "map" | "world" | "ready"): void;
  /** Mounts the interface; its controllers tick with the game. */
  mountHud(context: GameContext): {
    controllers: Controller[];
    unmount: Cleanup;
  };
  onLink?(up: boolean): void;
  onClosed?(code: number): void;
  /** `graphics`: what the browser lacks to draw the map. */
  onError(message: string, detail?: string, graphics?: string): void;
  onExit(): void;
}

/** One game, from joining it to leaving it. */
export class Session {
  private readonly bus = new EventBus();
  private readonly settings = new UserSettings();
  readonly transport: Transport;
  private readonly cleanups: Cleanup[] = [];
  private worker: WorkerClient | null = null;
  private game: GameView | null = null;
  private stage: Stage | null = null;
  private controllers: Controller[] = [];
  private uiState: UIState | null = null;
  /** Turns that arrive while the map is still loading. */
  private waiting: Turn[] | null = [];
  private held = 0;
  private done = 0;
  private mouse: { x: number; y: number } | null = null;
  private wentHome = false;
  private left = false;
  private readonly lastTick = new Map<Controller, number>();

  constructor(
    seat: Seat,
    private readonly handlers: SessionHandlers,
  ) {
    this.transport = new Transport(seat, this.bus);
  }

  join(): void {
    this.transport.connect({
      onLobby: (room, you) => this.handlers.onLobby?.(room, you),
      onStart: (info, you, turns) => this.onStart(info, you, turns),
      onTurn: (turn) => this.onTurn(turn),
      onLink: (up) => this.handlers.onLink?.(up),
      onClosed: (code) => this.handlers.onClosed?.(code),
      onDesync: (turn) =>
        this.handlers.onError(
          "This game went out of step with the others",
          `Turn ${turn}. Rejoin to catch up.`,
        ),
    });
  }

  /** Turns simulated and turns received, to show a late joiner catching up. */
  progress(): { done: number; held: number } {
    return { done: this.done, held: this.held };
  }

  leave(): void {
    if (this.left) return;
    this.left = true;
    this.transport.leave();
    for (const c of this.controllers) c.dispose?.();
    for (const off of this.cleanups.reverse()) {
      try {
        off();
      } catch (e) {
        console.error(e);
      }
    }
    this.worker?.cleanup();
  }

  private onTurn(turn: Turn): void {
    this.held++;
    if (this.waiting !== null) this.waiting.push(turn);
    else this.worker?.sendTurn(turn);
  }

  private onStart(info: GameStartInfo, you: string, turns: Turn[]): void {
    if (this.game !== null || this.worker !== null) {
      // A reconnect: only the turns missed.
      for (const turn of turns) this.onTurn(turn);
      return;
    }
    for (const turn of turns) this.onTurn(turn);
    this.load(info, you).catch((e: unknown) => {
      if (this.left) return;
      console.error(e);
      this.handlers.onError(
        "The game couldn't start",
        e instanceof Error ? e.message : String(e),
        e instanceof GLUnavailableError ? e.glStatus : undefined,
      );
    });
  }

  private async load(info: GameStartInfo, you: string): Promise<void> {
    themeProvider.reset();
    this.handlers.onLoading?.("map");
    const { gameMap, gameMapSize, world, nations } = info.config;
    const made =
      gameMap === CustomGameMap && world !== undefined
        ? prepareWorld(
            world,
            (typeof nations === "number" ? nations : 0) +
              info.players.length +
              3,
          )
        : Promise.resolve();
    const loaded = made.then(() => loadCachedTerrainMap(gameMap, gameMapSize));
    // Failures surface where it's awaited.
    loaded.catch(() => {});
    // The page would only wait for the map: what takes it long goes here.
    const mixer = audioMixer() ?? initAudioMixer(this.settings);
    warmNoise();
    const terrain = await loaded;
    if (this.left) return;
    this.handlers.onLoading?.("world");
    const worker = new WorkerClient(info, you);
    this.worker = worker;
    const started = worker.initialize();
    started.catch(() => {});
    // Without a graphics card the processor draws too: one thing at a time.
    if (drawsInSoftware()) await started;
    if (this.left) return;

    const config = new Config(info.config, false, false);
    const game = new GameView(worker, config, terrain, you, info.gameID);
    this.game = game;

    const overlay = document.createElement("div");
    overlay.id = "game-input-overlay";
    overlay.style.cssText = "position:fixed;inset:0;touch-action:none";
    document.body.appendChild(overlay);
    this.cleanups.push(() => overlay.remove());

    const stage = await createStage(
      terrain,
      config,
      game,
      this.bus,
      overlay,
      this.settings,
    );
    if (this.left) return stage.dispose();
    this.stage = stage;
    this.cleanups.push(() => stage.dispose());
    await started;
    if (this.left) return;

    const sounds = new SoundManager(this.bus, mixer);
    this.cleanups.push(() => sounds.dispose());

    const uiState: UIState = {
      attackRatio: START_RATIO,
      ghostStructure: null,
      ghostWonder: null,
      rocketDirectionUp: true,
      upgradeMultiplier: 1,
    };
    this.uiState = uiState;
    const input = new InputHandler(game, uiState, overlay, this.bus);
    this.cleanups.push(() => input.destroy());

    const { transform, view } = stage;
    const hud = this.handlers.mountHud({
      game,
      bus: this.bus,
      stage,
      uiState,
      settings: this.settings,
      input,
      transport: this.transport,
      exit: () => {
        this.leave();
        this.handlers.onExit();
      },
    });
    this.cleanups.push(hud.unmount);
    this.controllers = [
      new WarshipSelectionController(game, this.bus, transform, view),
      new BuildPreviewController(
        game,
        this.bus,
        uiState,
        transform,
        view,
        this.settings,
      ),
      new HoverHighlightController(game, this.bus, transform, view),
      new StructureHighlightController(this.bus, view),
      new ViewModeController(this.bus, view),
      new AttackingTroopsController(game, this.bus, view),
      new SoundEffectController(game, this.bus),
      new ScoreController(
        game,
        this.bus,
        mixer,
        () => this.held - this.done < 15,
      ),
      new AmbienceController(game, this.bus, transform),
      ...hud.controllers,
    ];
    for (const c of this.controllers) {
      const off = c.init?.();
      if (typeof off === "function") this.cleanups.push(off);
    }
    this.listen(you);
    input.initialize();
    transform.updateCanvasBoundingRect();
    const observer = transform.observeCanvasSize();
    this.cleanups.push(() => observer.disconnect());
    transform.centerAll(0.9);

    const painter = new Painter(view);
    view.onContextRestored = () => painter.repaint(game);
    worker.start((update) => this.onUpdate(update, painter));
    stage.start();

    const queued = this.waiting ?? [];
    this.waiting = null;
    for (const turn of queued) worker.sendTurn(turn);
    this.handlers.onLoading?.("ready");
  }

  private onUpdate(
    gu: GameUpdateViewData | ErrorUpdate,
    painter: Painter,
  ): void {
    if (this.left || this.game === null) return;
    if ("errMsg" in gu) {
      console.error(gu.stack);
      this.handlers.onError("The simulation stopped", gu.errMsg);
      this.leave();
      return;
    }
    this.done++;
    this.transport.turnComplete();
    for (const h of gu.updates[GameUpdateType.Hash]) {
      this.bus.emit(new SendHashEvent(h.tick, h.hash));
    }
    this.game.update(gu);
    for (const w of gu.updates[GameUpdateType.Win]) {
      if (w.winner !== undefined) {
        this.bus.emit(new SendWinnerEvent(w.winner, w.allPlayersStats));
      }
    }
    painter.update(this.game);
    this.tickControllers();
    this.goHomeOnce();
  }

  private tickControllers(): void {
    const now = performance.now();
    for (const c of this.controllers) {
      if (c.tick === undefined) continue;
      const every = c.getTickIntervalMs?.() ?? 0;
      if (every > 0 && now - (this.lastTick.get(c) ?? -Infinity) < every) {
        continue;
      }
      this.lastTick.set(c, now);
      c.tick();
    }
  }

  /** Once the land rush begins, look at where it begins for us. */
  private goHomeOnce(): void {
    const me = this.game?.myPlayer();
    if (this.wentHome || this.game?.inSpawnPhase() !== false) return;
    if (me === null || me === undefined || me.nameLocation() === undefined) {
      return;
    }
    this.wentHome = true;
    this.bus.emit(new GoToPlayerEvent(me, 7));
  }

  // ---- Clicks and keys that act on the map ----

  private listen(you: string): void {
    const { bus } = this;
    const game = this.game!;
    const act = (
      tile: TileRef | undefined | null,
      then: (me: PlayerView, tile: TileRef) => Promise<void>,
    ): void => {
      const at = tile ?? this.tileUnderMouse();
      const me = game.playerByClientID(you);
      if (at === null || me === null || game.inSpawnPhase()) return;
      then(me, at).catch((e) => console.warn(e));
    };
    const ratio = () => this.uiState!.attackRatio;
    const attack = async (me: PlayerView, tile: TileRef): Promise<void> => {
      const way = await wayTo(game, me, tile);
      const troops = me.troops() * ratio();
      if (way === "land") {
        bus.emit(new SendAttackIntentEvent(game.owner(tile).id(), troops));
      } else if (way === "sea") {
        bus.emit(new SendBoatAttackIntentEvent(tile, troops));
      }
    };

    bus.on(MouseMoveEvent, (e) => (this.mouse = { x: e.x, y: e.y }));
    bus.on(MouseUpEvent, (e) => {
      if (this.uiState!.ghostStructure !== null) return;
      const tile = this.tileAt(e.x, e.y);
      if (tile === null) return;
      if (game.inSpawnPhase()) {
        if (game.isLand(tile) && !game.isImpassable(tile)) {
          bus.emit(new SendSpawnIntentEvent(tile));
        }
        return;
      }
      act(tile, attack);
    });
    bus.on(DoGroundAttackEvent, () => act(null, attack));
    bus.on(DoBoatAttackEvent, (e) =>
      act(e.tile, async (me, at) => {
        const [boat] = await me.buildables(at, [UnitType.TransportShip]);
        if (boat !== undefined && boat.canBuild !== false) {
          bus.emit(new SendBoatAttackIntentEvent(at, me.troops() * ratio()));
        }
      }),
    );
    bus.on(DoRetaliateAttackEvent, () => {
      const me = game.playerByClientID(you);
      const last = me
        ?.incomingAttacks()
        .filter((a) => {
          const p = game.playerBySmallID(a.attackerID);
          return p.isPlayer() && (p as PlayerView).type() !== PlayerType.Bot;
        })
        .at(-1);
      if (me === null || me === undefined || last === undefined) return;
      const foe = game.playerBySmallID(last.attackerID) as PlayerView;
      bus.emit(
        new SendAttackIntentEvent(
          foe.id(),
          counterAttackTroops(last.troops, me.troops() * ratio()),
        ),
      );
    });
    bus.on(DoRequestAllianceEvent, (e) =>
      act(e.tile, async (me, at) => {
        const other = game.owner(at);
        if (!other.isPlayer()) return;
        const { interaction } = await me.actions(at, null);
        if (interaction?.canSendAllianceRequest) {
          bus.emit(new SendAllianceRequestIntentEvent(me, other as PlayerView));
        } else if (interaction?.allianceInfo?.canExtend) {
          bus.emit(new SendAllianceExtensionIntentEvent(other as PlayerView));
        }
      }),
    );
    bus.on(DoBreakAllianceEvent, (e) =>
      act(e.tile, async (me, at) => {
        const other = game.owner(at);
        if (!other.isPlayer()) return;
        const { interaction } = await me.actions(at, null);
        if (interaction?.canBreakAlliance) {
          bus.emit(new SendBreakAllianceIntentEvent(me, other as PlayerView));
        }
      }),
    );
    bus.on(DoTargetPlayerEvent, (e) =>
      act(e.tile, async (me, at) => {
        const other = game.owner(at);
        if (!other.isPlayer()) return;
        const { interaction } = await me.actions(at, null);
        if (interaction?.canTarget) {
          bus.emit(new SendTargetPlayerIntentEvent(other.id()!));
        }
      }),
    );
    bus.on(AutoUpgradeEvent, (e) =>
      act(this.tileAt(e.x, e.y), (me, at) => this.upgradeNearest(me, at)),
    );
  }

  private async upgradeNearest(me: PlayerView, tile: TileRef): Promise<void> {
    const game = this.game!;
    const near = game
      .nearbyUnits(tile, game.config().structureMinDist(), Structures.types)
      .filter(({ unit }) => unit.owner() === me)
      .sort((a, b) => a.distSquared - b.distSquared)[0]?.unit;
    if (near === undefined) return;
    const buildables = await me.buildables(tile, Structures.types);
    if (buildables.some((b) => b.canUpgrade === near.id())) {
      this.bus.emit(
        new SendUpgradeStructureIntentEvent(near.id(), near.type()),
      );
    }
  }

  private tileUnderMouse(): TileRef | null {
    return this.mouse === null ? null : this.tileAt(this.mouse.x, this.mouse.y);
  }

  private tileAt(x: number, y: number): TileRef | null {
    const cell = this.stage!.transform.screenToWorldCoordinates(x, y);
    const game = this.game!;
    return game.isValidCoord(cell.x, cell.y) ? game.ref(cell.x, cell.y) : null;
  }
}
