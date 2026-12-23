import {
  type WeaponDef,
  weaponOf,
  WEAPONS,
} from "@openfront/engine-api/epoch/Structures";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  MessageType,
  Structures,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import {
  FRIENDLY_FIRE,
  inStrip,
  type Strip,
  stripOf,
  strippedTiles,
} from "@openfront/engine-lib/epoch/Shots";
import {
  zInt,
  zPlayerRef,
  zRef,
  zTile,
} from "@openfront/engine-lib/snapshot/SnapshotType";
import { z } from "zod";
import type { Execution, Game, Player, Unit } from "../game/Game";
import { execSnapshotType } from "../snapshot/ExecutionSnapshot";
import type {
  ExecRecord,
  SnapshotReader,
  SnapshotWriter,
} from "../snapshot/SnapshotContext";

/** One stone, ball or flight of planes: it hurts what stands there and leaves the land. */
export class ShotExecution implements Execution {
  private active = true;
  private mg: Game;
  private shot: Unit | null = null;
  private weapon = 0;
  /** When it leaves, behind earlier shots from the same place. */
  private leaves = 0;

  constructor(
    private player: Player,
    private dst: TileRef,
    private allowBetrayal = true,
  ) {}

  init(mg: Game): void {
    this.mg = mg;
  }

  tick(ticks: number): void {
    if (this.shot === null) return this.launch(ticks);
    if (!this.shot.isActive()) {
      this.active = false;
      return;
    }
    if (ticks <= this.leaves) return;
    const path = this.shot.trajectory();
    const at = Math.min(path.length - 1, this.shot.trajectoryIndex() + 1);
    this.shot.setTrajectoryIndex(at);
    this.shot.move(path[at]);
    if (at === path.length - 1) this.land(this.shot, ticks);
  }

  private launch(ticks: number): void {
    const { mg, player, dst } = this;
    const e = mg.epoch()?.of(player);
    const src = player.canBuild(UnitType.AtomBomb, dst);
    if (e === undefined || src === false) {
      this.active = false;
      return;
    }
    const def = weaponOf(e.knows);
    this.weapon = WEAPONS.indexOf(def);
    const strip = stripOf(mg.map(), def, src, dst);
    const friends = this.friendsIn(strip);
    if (!this.allowBetrayal && friends.some((p) => !p.isTraitor())) {
      mg.addUpdate({
        type: GameUpdateType.NukeLaunchBlocked,
        playerID: player.smallID(),
        tile: dst,
      });
      this.active = false;
      return;
    }
    const from = player
      .units(UnitType.MissileSilo)
      .find((u) => u.tile() === src);
    this.leaves = Math.max(ticks, from?.lastDeparture() ?? 0);
    const trajectory = this.path(src, def);
    this.shot = player.buildUnit(UnitType.AtomBomb, src, {
      targetTile: dst,
      trajectory,
      shot: this.weapon,
    });
    this.shot.updateNukeState({ waitTicks: this.leaves - ticks });
    mg.recordMotionPlan({
      kind: "grid",
      unitId: this.shot.id(),
      planId: 1,
      startTick: this.leaves + 1,
      ticksPerStep: 1,
      path: trajectory,
    });
    for (const friend of friends) this.betray(friend);
    const target = mg.owner(dst);
    if (target.isPlayer() && target !== player && def.burns > 0) {
      mg.displayIncomingUnit(
        this.shot.id(),
        "events_display.firebombs_inbound",
        MessageType.NUKE_INBOUND,
        target.id(),
      );
    }
    mg.stats().bombLaunch(player, target, UnitType.AtomBomb);
    from?.launch();
  }

  private path(src: TileRef, def: WeaponDef): TileRef[] {
    const { mg, dst } = this;
    const dx = mg.x(dst) - mg.x(src);
    const dy = mg.y(dst) - mg.y(src);
    const steps = Math.ceil(Math.sqrt(dx * dx + dy * dy) / def.speed);
    const path = [src];
    for (let i = 1; i <= steps; i++) {
      path.push(
        mg.ref(
          Math.round(mg.x(src) + (dx * i) / steps),
          Math.round(mg.y(src) + (dy * i) / steps),
        ),
      );
    }
    if (path.length === 1) path.push(dst);
    return path;
  }

  private friendsIn(strip: Strip): Player[] {
    const friends: Player[] = [];
    for (const [id, tiles] of strippedTiles(this.mg.map(), strip)) {
      const owner = this.mg.playerBySmallID(id);
      if (tiles < FRIENDLY_FIRE || !owner.isPlayer()) continue;
      if (this.player.isAlliedWith(owner)) friends.push(owner);
    }
    return friends;
  }

  private betray(friend: Player): void {
    const alliance = this.player.allianceWith(friend);
    if (alliance !== null) this.player.breakAlliance(alliance);
    friend.updateRelation(this.player, -100);
  }

  private land(shot: Unit, now: number): void {
    const { mg, player } = this;
    const map = mg.map();
    const def = WEAPONS[this.weapon];
    const strip = stripOf(map, def, shot.trajectory()[0], this.dst);
    const lost = new Map<Player, number>();
    for (const [id, tiles] of strippedTiles(map, strip)) {
      const owner = mg.playerBySmallID(id);
      if (!owner.isPlayer()) continue;
      const share = Math.min(
        def.most,
        (def.kills * tiles) / Math.max(1, owner.numTilesOwned()),
      );
      owner.removeTroops(owner.troops() * share);
      for (const a of owner.outgoingAttacks()) {
        a.setTroops(a.troops() * (1 - share));
      }
      lost.set(owner, 0);
      mg.epoch()?.bombed(owner);
    }
    const reach = def.line + def.radius;
    for (const { unit } of mg.nearbyUnits(this.dst, reach, Structures.types)) {
      if (!inStrip(map, strip, unit.tile())) continue;
      const fort = unit.type() === UnitType.DefensePost;
      // Only a hydrogen bomb brings a wonder down.
      if (unit.type() === UnitType.Wonder || (!fort && !def.wrecks)) continue;
      const owner = unit.owner();
      const by = player.isFriendly(owner, true) ? undefined : player;
      if (fort) unit.delete(true, by);
      else unit.decreaseLevel(by);
      lost.set(owner, (lost.get(owner) ?? 0) + 1);
    }
    if (def.burns > 0) mg.epoch()?.burn({ ...strip, until: now + def.burns });
    mg.epoch()?.hit(player, this.weapon, this.dst, lost);
    mg.stats().bombLand(player, mg.owner(this.dst), UnitType.AtomBomb);
    this.active = false;
    shot.setReachedTarget();
    shot.delete(false);
  }

  isActive(): boolean {
    return this.active;
  }

  activeDuringSpawnPhase(): boolean {
    return false;
  }

  snapshot(w: SnapshotWriter): ExecRecord {
    return ShotExecutionSnapshot.write({
      active: this.active,
      initialized: this.mg !== undefined,
      player: w.player(this.player),
      dst: this.dst,
      shot: w.unitOrNull(this.shot),
      weapon: this.weapon,
      leaves: this.leaves,
      allowBetrayal: this.allowBetrayal,
    });
  }

  restoreSnapshot(s: ShotState, r: SnapshotReader): void {
    this.active = s.active;
    if (s.initialized) this.mg = r.game;
    this.player = r.player(s.player);
    this.dst = s.dst;
    this.shot = r.unitOrNull(s.shot);
    this.weapon = s.weapon;
    this.leaves = s.leaves;
    this.allowBetrayal = s.allowBetrayal;
  }
}

const ShotStateSchema = z.object({
  active: z.boolean(),
  initialized: z.boolean(),
  player: zPlayerRef(),
  dst: zTile(),
  shot: zRef().nullable(),
  weapon: zInt()
    .min(0)
    .max(WEAPONS.length - 1),
  leaves: zInt(),
  allowBetrayal: z.boolean(),
});
type ShotState = z.infer<typeof ShotStateSchema>;

export const ShotExecutionSnapshot = execSnapshotType({
  name: "Shot",
  version: 1,
  schema: ShotStateSchema,
  cls: () => ShotExecution,
});
