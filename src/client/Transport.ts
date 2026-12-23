import type { CivId } from "@openfront/engine-api/epoch/Civs";
import type { EdictId } from "@openfront/engine-api/epoch/GoldenAges";
import type { QueuePlace, TechId } from "@openfront/engine-api/epoch/Techs";
import type { WonderId } from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  AllPlayers,
  type Gold,
  type PlayerID,
  type Tick,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import type {
  AllPlayersStats,
  GameStartInfo,
  Intent,
  Turn,
  Winner,
} from "@openfront/engine-api/Schemas";
import {
  EventBus,
  type EventConstructor,
  type GameEvent,
} from "@openfront/shared/EventBus";
import {
  type ClientFrame,
  decodeServerFrame,
  encodeClientFrame,
  RoomClose,
  type RoomInfo,
  type RoomSettings,
  type ServerFrame,
  wireContext,
} from "@openfront/shared/Protocol";
import type { ZbContext } from "@openfront/zbin";
import { on as whenever } from "./Lifecycle";
import { LocalServer } from "./LocalServer";
import type { PlayerView } from "./view";

export class PauseGameIntentEvent implements GameEvent {
  constructor(public readonly paused: boolean) {}
}
export class SendAllianceRequestIntentEvent implements GameEvent {
  constructor(
    public readonly requestor: PlayerView,
    public readonly recipient: PlayerView,
  ) {}
}
export class SendBreakAllianceIntentEvent implements GameEvent {
  constructor(
    public readonly requestor: PlayerView,
    public readonly recipient: PlayerView,
  ) {}
}
export class SendUpgradeStructureIntentEvent implements GameEvent {
  constructor(
    public readonly unitId: number,
    public readonly unitType: UnitType,
    public readonly amount: number = 1,
  ) {}
}
export class SendAllianceRejectIntentEvent implements GameEvent {
  constructor(public readonly requestor: PlayerView) {}
}
export class SendAllianceExtensionIntentEvent implements GameEvent {
  constructor(public readonly recipient: PlayerView) {}
}
export class SendSpawnIntentEvent implements GameEvent {
  constructor(public readonly tile: TileRef) {}
}
export class SendAttackIntentEvent implements GameEvent {
  constructor(
    public readonly targetID: PlayerID | null,
    public readonly troops: number,
  ) {}
}

/** The incoming attack's size, capped at what the player would send. */
export function counterAttackTroops(
  incomingTroops: number,
  available: number,
): number {
  if (!Number.isFinite(incomingTroops)) return available;
  return Math.min(incomingTroops, available);
}

export class SendBoatAttackIntentEvent implements GameEvent {
  constructor(
    public readonly dst: TileRef,
    public readonly troops: number,
  ) {}
}
export class BuildUnitIntentEvent implements GameEvent {
  constructor(
    public readonly unit: UnitType,
    public readonly tile: TileRef,
    public readonly rocketDirectionUp?: boolean,
    public readonly amount?: number,
    public readonly allowBetrayal?: boolean,
    public readonly wonder?: WonderId,
  ) {}
}
export class SendTargetPlayerIntentEvent implements GameEvent {
  constructor(public readonly targetID: PlayerID) {}
}
export class SendEmojiIntentEvent implements GameEvent {
  constructor(
    public readonly recipient: PlayerView | typeof AllPlayers,
    public readonly emoji: number,
  ) {}
}
export class SendDonateGoldIntentEvent implements GameEvent {
  constructor(
    public readonly recipient: PlayerView,
    public readonly gold: Gold | null,
  ) {}
}
export class SendDonateTroopsIntentEvent implements GameEvent {
  constructor(
    public readonly recipient: PlayerView,
    public readonly troops: number | null,
  ) {}
}
export class SendEmbargoIntentEvent implements GameEvent {
  constructor(
    public readonly target: PlayerView,
    public readonly action: "start" | "stop",
  ) {}
}
export class SendDeleteUnitIntentEvent implements GameEvent {
  constructor(public readonly unitId: number) {}
}
export class CancelAttackIntentEvent implements GameEvent {
  constructor(public readonly attackID: string) {}
}
export class CancelBoatIntentEvent implements GameEvent {
  constructor(public readonly unitID: number) {}
}
export class MoveWarshipIntentEvent implements GameEvent {
  constructor(
    public readonly unitIds: number[],
    public readonly tile: number,
  ) {}
}
export class SendWinnerEvent implements GameEvent {
  constructor(
    public readonly winner: Winner,
    public readonly allPlayersStats: AllPlayersStats,
  ) {}
}
export class SendHashEvent implements GameEvent {
  constructor(
    public readonly tick: Tick,
    public readonly hash: number,
  ) {}
}
export class ResearchEvent implements GameEvent {
  constructor(
    public readonly tech: TechId,
    public readonly place: QueuePlace = "first",
  ) {}
}
export class CallEdictEvent implements GameEvent {
  constructor(public readonly edict: EdictId) {}
}

export class SendScoutEvent implements GameEvent {
  constructor(
    public readonly tile: TileRef,
    /** One already out, to turn. */
    public readonly scout?: number,
  ) {}
}

/** Where a game comes from: this page, or a room. */
export type Seat =
  | { kind: "solo"; start: GameStartInfo }
  | {
      kind: "room";
      id: string;
      token: string;
      username: string;
      civ: CivId | null;
    };

export interface TransportHandlers {
  onLobby?(room: RoomInfo, you: string): void;
  onStart(info: GameStartInfo, you: string, turns: Turn[]): void;
  onTurn(turn: Turn): void;
  onPong?(roundTripMs: number): void;
  onDesync?(turn: number): void;
  /** The connection dropped and is being retried, or is back. */
  onLink?(up: boolean): void;
  /** Over for good: a RoomClose code, or 0 when it can't be reached. */
  onClosed?(code: number): void;
}

const RETRY_MS = [0, 500, 1000, 2000, 4000, 8000, 8000, 8000, 8000, 8000];
const FINAL_CODES: readonly number[] = Object.values(RoomClose);

/** The player's line to the game: orders out, turns in. */
export class Transport {
  readonly isLocal: boolean;
  private local: LocalServer | null = null;
  private socket: WebSocket | null = null;
  private context: ZbContext | undefined;
  private handlers: TransportHandlers;
  private turnsHeld = 0;
  private retries = 0;
  private closed = false;
  private pinging: ReturnType<typeof setInterval> | undefined;
  private retrying: ReturnType<typeof setTimeout> | undefined;
  private readonly unsubscribe: (() => void)[] = [];

  constructor(
    private readonly seat: Seat,
    private readonly eventBus: EventBus,
  ) {
    this.isLocal = seat.kind === "solo";
    this.listen();
  }

  connect(handlers: TransportHandlers): void {
    this.handlers = handlers;
    if (this.seat.kind === "solo") {
      this.local = new LocalServer(this.seat.start, this.eventBus, {
        onStart: (info, you, turns) => {
          handlers.onStart(info, you, turns);
          handlers.onLink?.(true);
        },
        onTurn: (turn) => handlers.onTurn(turn),
      });
      this.local.start();
    } else {
      this.open();
      // Once the network is back there is nothing left to wait for.
      const again = () => {
        clearTimeout(this.retrying);
        if (this.socket === null) this.open();
      };
      this.unsubscribe.push(whenever(window, "online", again));
    }
  }

  /** The simulation finished a turn; a local game paces itself by this. */
  turnComplete(): void {
    this.local?.turnComplete();
  }

  leave(): void {
    this.closed = true;
    clearInterval(this.pinging);
    clearTimeout(this.retrying);
    this.local?.stop();
    this.socket?.close(1000);
    this.socket = null;
    for (const off of this.unsubscribe) off();
  }

  // ---- Lobby ----

  setCiv(civ: CivId | null): void {
    if (this.seat.kind === "room") this.seat.civ = civ;
    this.send({ type: "civ", civ });
  }
  setSettings(settings: RoomSettings): void {
    this.send({ type: "settings", settings });
  }
  begin(): void {
    this.send({ type: "begin" });
  }

  // ---- Room socket ----

  private open(): void {
    if (this.seat.kind !== "room" || this.closed) return;
    const { id, token, username, civ } = this.seat;
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const socket = new WebSocket(
      `${scheme}://${location.host}/ws/${id}?b=${encodeURIComponent(__BUILD__)}`,
    );
    socket.binaryType = "arraybuffer";
    this.socket = socket;
    socket.onopen = () => {
      this.send({ type: "join", token, username, civ, have: this.turnsHeld });
      clearInterval(this.pinging);
      this.pinging = setInterval(
        () => this.send({ type: "ping", at: Math.floor(performance.now()) }),
        5000,
      );
    };
    socket.onmessage = (e) => {
      if (this.socket !== socket) return;
      this.receive(
        decodeServerFrame(new Uint8Array(e.data as ArrayBuffer), this.context),
      );
    };
    socket.onclose = (e) => {
      if (this.socket !== socket) return;
      clearInterval(this.pinging);
      this.socket = null;
      if (this.closed) return;
      if (FINAL_CODES.includes(e.code)) return this.giveUp(e.code);
      this.handlers.onLink?.(false);
      if (this.retries >= RETRY_MS.length) return this.giveUp(0);
      this.retrying = setTimeout(() => this.open(), RETRY_MS[this.retries++]);
    };
  }

  private giveUp(code: number): void {
    this.closed = true;
    this.handlers.onClosed?.(code);
  }

  private receive(frame: ServerFrame): void {
    this.retries = 0;
    switch (frame.type) {
      case "lobby":
        this.handlers.onLink?.(true);
        this.handlers.onLobby?.(frame.room, frame.you);
        break;
      case "start":
        this.context = wireContext(frame.info.players);
        this.turnsHeld += frame.turns.length;
        this.handlers.onLink?.(true);
        this.handlers.onStart(frame.info, frame.you, frame.turns);
        break;
      case "turn":
        if (frame.turn.turnNumber !== this.turnsHeld) {
          // A gap can't be filled in place: reconnect and ask for the rest.
          this.socket?.close(4000);
          return;
        }
        this.turnsHeld++;
        this.handlers.onTurn(frame.turn);
        break;
      case "pong":
        this.handlers.onPong?.(Math.floor(performance.now()) - frame.at);
        break;
      case "desync":
        this.handlers.onDesync?.(frame.turn);
        break;
    }
  }

  private send(frame: ClientFrame): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(encodeClientFrame(frame, this.context));
  }

  // ---- Orders ----

  private intent(intent: Intent): void {
    if (this.local !== null) this.local.intent(intent);
    else this.send({ type: "intent", intent });
  }

  private on<T extends GameEvent>(
    type: EventConstructor<T>,
    handler: (event: T) => void,
  ): void {
    this.eventBus.on(type, handler);
    this.unsubscribe.push(() => this.eventBus.off(type, handler));
  }

  private listen(): void {
    this.on(SendSpawnIntentEvent, (e) =>
      this.intent({ type: "spawn", tile: e.tile }),
    );
    this.on(SendAttackIntentEvent, (e) => {
      if (!Number.isFinite(e.troops) || e.troops < 0) return;
      this.intent({ type: "attack", targetID: e.targetID, troops: e.troops });
    });
    this.on(SendBoatAttackIntentEvent, (e) => {
      if (!Number.isFinite(e.troops) || e.troops < 0) return;
      this.intent({ type: "boat", troops: e.troops, dst: e.dst });
    });
    this.on(BuildUnitIntentEvent, (e) =>
      this.intent({
        type: "build_unit",
        unit: e.unit,
        tile: e.tile,
        rocketDirectionUp: e.rocketDirectionUp,
        amount: e.amount,
        allowBetrayal: e.allowBetrayal,
        wonder: e.wonder,
      }),
    );
    this.on(SendUpgradeStructureIntentEvent, (e) =>
      this.intent({
        type: "upgrade_structure",
        unit: e.unitType,
        unitId: e.unitId,
        amount: e.amount,
      }),
    );
    this.on(SendDeleteUnitIntentEvent, (e) =>
      this.intent({ type: "delete_unit", unitId: e.unitId }),
    );
    this.on(CancelAttackIntentEvent, (e) =>
      this.intent({ type: "cancel_attack", attackID: e.attackID }),
    );
    this.on(CancelBoatIntentEvent, (e) =>
      this.intent({ type: "cancel_boat", unitID: e.unitID }),
    );
    this.on(MoveWarshipIntentEvent, (e) => {
      const [first, ...rest] = e.unitIds;
      if (first === undefined) return;
      this.intent({
        type: "move_warship",
        unitIds: [first, ...rest],
        tile: e.tile,
      });
    });
    this.on(SendAllianceRequestIntentEvent, (e) =>
      this.intent({ type: "allianceRequest", recipient: e.recipient.id() }),
    );
    this.on(SendAllianceRejectIntentEvent, (e) =>
      this.intent({ type: "allianceReject", requestor: e.requestor.id() }),
    );
    this.on(SendAllianceExtensionIntentEvent, (e) =>
      this.intent({ type: "allianceExtension", recipient: e.recipient.id() }),
    );
    this.on(SendBreakAllianceIntentEvent, (e) =>
      this.intent({ type: "breakAlliance", recipient: e.recipient.id() }),
    );
    this.on(SendTargetPlayerIntentEvent, (e) =>
      this.intent({ type: "targetPlayer", target: e.targetID }),
    );
    this.on(SendEmojiIntentEvent, (e) =>
      this.intent({
        type: "emoji",
        recipient: e.recipient === AllPlayers ? AllPlayers : e.recipient.id(),
        emoji: e.emoji,
      }),
    );
    this.on(SendDonateGoldIntentEvent, (e) =>
      this.intent({
        type: "donate_gold",
        recipient: e.recipient.id(),
        gold: e.gold === null ? null : Number(e.gold),
      }),
    );
    this.on(SendDonateTroopsIntentEvent, (e) =>
      this.intent({
        type: "donate_troops",
        recipient: e.recipient.id(),
        troops: e.troops,
      }),
    );
    this.on(SendEmbargoIntentEvent, (e) =>
      this.intent({
        type: "embargo",
        targetID: e.target.id(),
        action: e.action,
      }),
    );
    this.on(PauseGameIntentEvent, (e) =>
      this.intent({ type: "toggle_pause", paused: e.paused }),
    );
    this.on(ResearchEvent, (e) =>
      this.intent({ type: "research", tech: e.tech, place: e.place }),
    );
    this.on(CallEdictEvent, (e) =>
      this.intent({ type: "call_edict", edict: e.edict }),
    );
    this.on(SendScoutEvent, (e) =>
      this.intent({ type: "scout", tile: e.tile, scout: e.scout }),
    );
    this.on(SendHashEvent, (e) =>
      this.send({ type: "hash", turn: e.tick, hash: e.hash }),
    );
    this.on(SendWinnerEvent, (e) =>
      this.send({
        type: "winner",
        winner: e.winner,
        stats: e.allPlayersStats,
      }),
    );
  }
}
