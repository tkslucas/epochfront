import {
  type EdictId,
  EDICT_IDS,
} from "@openfront/engine-api/epoch/GoldenAges";
import { VOYAGE } from "@openfront/engine-api/epoch/Structures";
import {
  QUEUE_PLACES,
  type QueuePlace,
  TECH_IDS,
  type TechId,
} from "@openfront/engine-api/epoch/Techs";
import {
  WONDER_IDS,
  wonderDef,
  type WonderId,
} from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { PlayerType, UnitType } from "@openfront/engine-api/game/GameTypes";
import type { ClientID, GameID } from "@openfront/engine-api/Schemas";
import {
  discounted,
  wonderGround,
  wonderTicks,
} from "@openfront/engine-lib/epoch/Rules";
import {
  zInt,
  zNum,
  zPlayerRef,
  zRef,
} from "@openfront/engine-lib/snapshot/SnapshotType";
import { z } from "zod";
import type { Execution, Game, Player, Unit } from "../game/Game";
import { execSnapshotType } from "../snapshot/ExecutionSnapshot";
import type {
  ExecRecord,
  SnapshotReader,
  SnapshotWriter,
} from "../snapshot/SnapshotContext";
import { EpochStateSchema } from "./EpochState";
import { EpochSystem } from "./EpochSystem";

/** Drives the epoch system: one per game, for its whole length. */
export class EpochExecution implements Execution {
  constructor(private system: EpochSystem) {}
  init(): void {
    // Civilizations go out with the first players, who wear their colors.
    this.system.tick();
  }
  tick(): void {
    this.system.tick();
  }
  isActive(): boolean {
    return true;
  }
  activeDuringSpawnPhase(): boolean {
    return true;
  }
  snapshot(w: SnapshotWriter): ExecRecord {
    return EpochExecutionSnapshot.write(this.system.save(w));
  }
  restoreSnapshot(
    s: z.infer<typeof EpochStateSchema>,
    r: SnapshotReader,
  ): void {
    this.system = EpochSystem.load(s, r);
    r.game.setEpoch(this.system);
  }
}
export const EpochExecutionSnapshot = execSnapshotType({
  name: "Epoch",
  version: 1,
  schema: EpochStateSchema,
  cls: () => EpochExecution,
});

type Order =
  | { do: "research"; tech: TechId; place: QueuePlace }
  | { do: "edict"; edict: EdictId }
  | { do: "scout"; tile: TileRef; scout?: number };

/** A player's order to their own civilization. Carried out at once. */
export class EpochOrderExecution implements Execution {
  constructor(
    private player: Player,
    private order: Order,
  ) {}
  init(mg: Game): void {
    const epoch = mg.epoch();
    if (epoch === null || !this.player.isAlive()) return;
    switch (this.order.do) {
      case "research":
        return epoch.research(this.player, this.order.tech, this.order.place);
      case "edict":
        return epoch.callEdict(this.player, this.order.edict);
      case "scout":
        return epoch.sendScout(this.player, this.order.tile, this.order.scout);
    }
  }
  tick(): void {}
  isActive(): boolean {
    return false;
  }
  activeDuringSpawnPhase(): boolean {
    return false;
  }
  snapshot(w: SnapshotWriter): ExecRecord {
    return EpochOrderExecutionSnapshot.write({
      player: w.player(this.player),
      order: this.order,
    });
  }
  restoreSnapshot(s: z.infer<typeof OrderSchema>, r: SnapshotReader): void {
    this.player = r.player(s.player);
    this.order = s.order;
  }
}
const OrderSchema = z.object({
  player: zPlayerRef(),
  order: z.discriminatedUnion("do", [
    z.object({
      do: z.literal("research"),
      tech: z.enum(TECH_IDS),
      place: z.enum(QUEUE_PLACES),
    }),
    z.object({ do: z.literal("edict"), edict: z.enum(EDICT_IDS) }),
    // Straight from a client, so any number.
    z.object({
      do: z.literal("scout"),
      tile: zNum(),
      scout: zNum().optional(),
    }),
  ]),
});
export const EpochOrderExecutionSnapshot = execSnapshotType({
  name: "EpochOrder",
  version: 1,
  schema: OrderSchema,
  cls: () => EpochOrderExecution,
});

/** Builds a wonder, or loses the race for it. */
export class WonderExecution implements Execution {
  private mg: Game;
  private active = true;
  private site: Unit | null = null;
  private left = 0;
  private paid = 0;

  constructor(
    private player: Player,
    private wonder: WonderId,
    private tile: TileRef,
  ) {}

  init(mg: Game): void {
    this.mg = mg;
    if (!mg.isValidRef(this.tile)) this.active = false;
  }

  tick(): void {
    const epoch = this.mg.epoch();
    if (epoch === null) {
      this.active = false;
      return;
    }
    if (this.site === null) {
      this.active = this.begin(epoch);
      return;
    }
    if (!this.site.isActive()) {
      this.active = false;
      return;
    }
    // Whoever holds the ground carries on with it.
    this.player = this.site.owner();
    if (epoch.wonderOwner(this.wonder) !== null) {
      this.site.delete(false);
      epoch.wonderLost(this.player, this.wonder, this.paid);
      this.active = false;
      return;
    }
    if (--this.left > 0) return;
    this.site.setUnderConstruction(false);
    epoch.wonderBuilt(this.site, this.wonder);
    this.active = false;
  }

  private begin(epoch: EpochSystem): boolean {
    if (!epoch.openWonders(this.player).includes(this.wonder)) return false;
    const price = epoch.wonderCost(this.player, this.wonder);
    if (this.player.gold() < BigInt(price)) return false;
    const spot = this.player.canBuild(UnitType.Wonder, this.tile, null, true);
    if (spot === false) return false;
    if (!wonderGround(this.mg, wonderDef(this.wonder), spot)) return false;
    this.player.removeGold(BigInt(price));
    this.paid = price;
    this.left = this.mg.config().instantBuild()
      ? 1
      : wonderTicks(this.player, this.wonder);
    this.site = this.player.buildUnit(
      UnitType.Wonder,
      spot,
      { wonder: this.wonder, buildTicks: this.left },
      true,
    );
    this.site.setUnderConstruction(true);
    epoch.wonderStarted(this.player, this.wonder, spot);
    return true;
  }

  isActive(): boolean {
    return this.active;
  }
  activeDuringSpawnPhase(): boolean {
    return false;
  }
  snapshot(w: SnapshotWriter): ExecRecord {
    return WonderExecutionSnapshot.write({
      initialized: this.mg !== undefined,
      active: this.active,
      player: w.player(this.player),
      wonder: this.wonder,
      tile: this.tile,
      site: w.unitOrNull(this.site),
      left: this.left,
      paid: this.paid,
    });
  }
  restoreSnapshot(s: z.infer<typeof WonderSchema>, r: SnapshotReader): void {
    if (s.initialized) this.mg = r.game;
    this.active = s.active;
    this.player = r.player(s.player);
    this.wonder = s.wonder;
    this.tile = s.tile;
    this.site = r.unitOrNull(s.site);
    this.left = s.left;
    this.paid = s.paid;
  }
}
const WonderSchema = z.object({
  initialized: z.boolean(),
  active: z.boolean(),
  player: zPlayerRef(),
  wonder: z.enum(WONDER_IDS),
  tile: zInt(),
  site: zRef().nullable(),
  left: zInt(),
  paid: zInt(),
});
export const WonderExecutionSnapshot = execSnapshotType({
  name: "Wonder",
  version: 1,
  schema: WonderSchema,
  cls: () => WonderExecution,
});

/** The next stage of the star voyage, paid for and built at the spaceport. */
export class VoyageExecution implements Execution {
  private mg: Game;
  private active = true;
  private left = 0;

  constructor(
    private player: Player,
    private port: Unit,
  ) {}

  init(mg: Game): void {
    this.mg = mg;
    if (!this.port.isActive() || !this.player.canUpgradeUnit(this.port)) {
      this.active = false;
      return;
    }
    const stage = VOYAGE[this.port.level()];
    const apollo = mg.epoch()?.of(this.player)?.wonders;
    const price = discounted(
      stage.cost,
      apollo?.includes("apollo_program") ? 0.25 : 0,
    );
    this.player.removeGold(BigInt(price));
    this.left = mg.config().instantBuild() ? 1 : stage.seconds * 10;
    this.port.setBuildTicks(this.left);
    this.port.setUnderConstruction(true);
  }

  tick(): void {
    if (!this.port.isActive()) {
      this.active = false;
      return;
    }
    if (--this.left > 0) return;
    this.port.increaseLevel();
    this.port.setUnderConstruction(false);
    this.mg.epoch()?.voyageStage(this.port);
    this.active = false;
  }

  isActive(): boolean {
    return this.active;
  }
  activeDuringSpawnPhase(): boolean {
    return false;
  }
  snapshot(w: SnapshotWriter): ExecRecord {
    return VoyageExecutionSnapshot.write({
      initialized: this.mg !== undefined,
      active: this.active,
      player: w.player(this.player),
      port: w.unit(this.port),
      left: this.left,
    });
  }
  restoreSnapshot(s: z.infer<typeof VoyageSchema>, r: SnapshotReader): void {
    if (s.initialized) this.mg = r.game;
    this.active = s.active;
    this.player = r.player(s.player);
    this.port = r.unit(s.port);
    this.left = s.left;
  }
}
const VoyageSchema = z.object({
  initialized: z.boolean(),
  active: z.boolean(),
  player: zPlayerRef(),
  port: zRef(),
  left: zInt(),
});
export const VoyageExecutionSnapshot = execSnapshotType({
  name: "Voyage",
  version: 1,
  schema: VoyageSchema,
  cls: () => VoyageExecution,
});

/** A late joiner takes command of an AI nation, or of the one they left. */
export class TakeoverExecution implements Execution {
  constructor(
    private clientID: ClientID,
    private username: string,
  ) {}

  init(mg: Game): void {
    const seated = mg.playerByClientID(this.clientID);
    if (seated !== null && seated.isAlive()) return;
    const player = this.pick(mg);
    if (player === null) return;
    mg.takeoverPlayer(player, this.clientID, {
      name: this.username,
      clanTag: null,
      isLobbyCreator: false,
      friends: [],
    });
    mg.epoch()?.tookOver(player, this.clientID, this.username);
  }

  private pick(mg: Game): Player | null {
    const nations = mg
      .allPlayers()
      .filter(
        (p) =>
          p.type() === PlayerType.Nation && (mg.inSpawnPhase() || p.isAlive()),
      );
    const left = mg.epoch()?.leftBy(this.clientID);
    const theirs = nations.find((p) => p.smallID() === left);
    if (theirs !== undefined) return theirs;
    // The strongest after the leader: a fair fight worth joining.
    nations.sort(
      (a, b) =>
        b.numTilesOwned() - a.numTilesOwned() || a.smallID() - b.smallID(),
    );
    return nations[1] ?? nations[0] ?? null;
  }

  tick(): void {}
  isActive(): boolean {
    return false;
  }
  activeDuringSpawnPhase(): boolean {
    return true;
  }
  snapshot(): ExecRecord {
    return TakeoverExecutionSnapshot.write({
      clientID: this.clientID,
      username: this.username,
    });
  }
  restoreSnapshot(s: z.infer<typeof TakeoverSchema>): void {
    this.clientID = s.clientID;
    this.username = s.username;
  }
}
const TakeoverSchema = z.object({ clientID: z.string(), username: z.string() });
export const TakeoverExecutionSnapshot = execSnapshotType({
  name: "Takeover",
  version: 1,
  schema: TakeoverSchema,
  cls: () => TakeoverExecution,
});

/** A player who left hands their nation to the AI. */
export class AbandonExecution implements Execution {
  constructor(
    private player: Player,
    private gameID: GameID,
  ) {}

  init(mg: Game): void {
    if (this.player.type() !== PlayerType.Human) return;
    const clientID = this.player.clientID();
    const name = this.player.name();
    mg.convertHumanToNation(this.player, this.gameID);
    mg.epoch()?.abandoned(this.player, clientID, name);
  }

  tick(): void {}
  isActive(): boolean {
    return false;
  }
  activeDuringSpawnPhase(): boolean {
    return true;
  }
  snapshot(w: SnapshotWriter): ExecRecord {
    return AbandonExecutionSnapshot.write({
      player: w.player(this.player),
      gameID: this.gameID,
    });
  }
  restoreSnapshot(s: z.infer<typeof AbandonSchema>, r: SnapshotReader): void {
    this.player = r.player(s.player);
    this.gameID = s.gameID;
  }
}
const AbandonSchema = z.object({ player: zPlayerRef(), gameID: z.string() });
export const AbandonExecutionSnapshot = execSnapshotType({
  name: "Abandon",
  version: 1,
  schema: AbandonSchema,
  cls: () => AbandonExecution,
});
