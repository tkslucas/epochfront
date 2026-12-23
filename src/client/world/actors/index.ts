import { Group } from "three";
import type { AttackRingInput, BonusEvent, ConquestFx, DeadUnitFx, GhostPreviewData, NukeTelegraphData, NukeTrajectoryData, UnitState } from "../../render/types";
import type { GameView } from "../../view";
import type { EpochView } from "../../view/EpochView";
import type { ActorsView, WorldContext } from "../context";
import { Env, smooth } from "./core/Env";
import { Models } from "./core/Models";
import { Fx } from "./fx/Fx";
import { DUST } from "./fx/Puffs";
import { Shadows } from "./fx/Shadows";
import { Wakes } from "./fx/Wakes";
import { Badges } from "./overlay/Badges";
import { Bars } from "./overlay/Bars";
import { Labels } from "./overlay/Labels";
import { Features } from "./things/Features";
import { Fires } from "./things/Fires";
import { Fronts } from "./things/Fronts";
import type { Kit } from "./things/Kit";
import { Moments } from "./things/Moments";
import { Orders } from "./things/Orders";
import { Rails } from "./things/Rails";
import { Scouts } from "./things/Scouts";
import { Structures } from "./things/Structures";
import { Units } from "./things/Units";

/** Everything that stands, sails, flies, burns or explodes. */
export class Actors implements ActorsView {
  private readonly group = new Group();
  private readonly kit: Kit;
  private readonly structures: Structures;
  private readonly features: Features;
  private readonly units: Units;
  private readonly fronts: Fronts;
  private readonly rails: Rails;
  private readonly orders: Orders;
  private readonly moments: Moments;
  private readonly scouts: Scouts;
  private readonly fires: Fires;

  constructor(private readonly context: WorldContext) {
    const env = new Env(context);
    const { group } = this;
    group.name = "actors";
    group.matrixAutoUpdate = false;
    this.kit = {
      env,
      models: new Models(env, group),
      shadows: new Shadows(env, group),
      wakes: new Wakes(env, group),
      fx: new Fx(env, group),
      badges: new Badges(env, group),
      labels: new Labels(env, group),
      bars: new Bars(env, group),
    };
    this.structures = new Structures(this.kit);
    this.features = new Features(this.kit, this.structures);
    this.units = new Units(this.kit);
    this.fronts = new Fronts(this.kit, group);
    this.rails = new Rails(env, group);
    this.orders = new Orders(this.kit, group, this.structures, this.rails);
    this.moments = new Moments(this.kit, this.structures);
    this.scouts = new Scouts(this.kit, this.orders, this.structures);
    this.fires = new Fires(this.kit);
    context.scene.add(group);
  }

  updateUnits(units: ReadonlyMap<number, UnitState>, gameTick: number): void {
    this.kit.env.onTick(gameTick);
    this.units.update(units, gameTick);
  }

  updateStructures(units: ReadonlyMap<number, UnitState>): void {
    this.structures.update(units);
  }

  updateEpoch(epoch: EpochView, game: GameView): void {
    this.structures.syncAges();
    this.structures.epoch = epoch;
    this.features.update(epoch);
    this.moments.update(epoch);
    this.scouts.update(epoch, game.myPlayer()?.smallID() ?? null);
    this.fires.update(epoch);
  }

  onTiles(changed: readonly number[], tileState: Uint16Array): void {
    this.fronts.tiles(changed, tileState);
  }

  applyDeadUnits(units: DeadUnitFx[]): void {
    this.units.dead(units);
  }

  applyConquestEvents(events: ConquestFx[]): void {
    this.moments.conquest(events);
  }

  applyBonusEvents(events: BonusEvent[]): void {
    this.moments.bonus(events);
  }

  updateAttackRings(rings: AttackRingInput[]): void {
    this.orders.setAttacks(rings);
  }

  updateNukeTelegraphs(data: NukeTelegraphData[]): void {
    this.orders.setTelegraphs(data);
  }

  updateGhostPreview(data: GhostPreviewData | null): void {
    this.orders.setGhost(data);
  }

  updateNukeTrajectory(data: NukeTrajectoryData | null): void {
    this.orders.setTrajectory(data);
  }

  setSelectedUnits(ids: readonly number[]): void {
    this.units.select(ids);
  }

  showMoveIndicator(x: number, y: number, owner: number): void {
    this.orders.move(x, y, owner);
  }

  triggerBlockedFlash(x: number, y: number): void {
    this.orders.blocked(x, y);
  }

  /** Coverage is outlined by relation, which already joins allies. */
  setSAMAllianceClusters(): void {}

  setHighlightStructureTypes(types: string[] | null): void {
    this.structures.setHighlight(types);
  }

  setMouseWorldPos(x: number, y: number): void {
    this.structures.setPointer(x, y);
  }

  uploadRailroadState(data: Uint8Array): void {
    this.rails.set(data);
  }

  applyRailroadDust(tiles: number[]): void {
    const { env, fx } = this.kit;
    const { width } = this.context;
    for (const tile of tiles) {
      const x = (tile % width) + 0.5;
      const z = Math.floor(tile / width) + 0.5;
      if (fx.detail(x, z) > 0) fx.puffs.puff(x, env.heightAt(x, z) + 0.1, z, 0, 0.5, 0, 0.9, 0.1, 0.34, 0, DUST, 1);
    }
  }

  frame(dt: number, _now: number): void {
    const { env, models, shadows, wakes, fx, badges, labels, bars } = this.kit;
    env.frame(Math.min(dt, 0.25));
    if (env.terrainMoved()) {
      this.structures.resettle();
      this.features.resettle();
    }
    models.begin();
    shadows.begin();
    wakes.begin();
    badges.begin();
    labels.begin();
    bars.begin();
    fx.rings.begin();
    this.features.frame();
    this.structures.frame();
    this.structures.ranges();
    this.units.frame();
    this.scouts.frame();
    this.fires.frame();
    this.fronts.frame();
    this.rails.frame();
    this.orders.frame();
    this.moments.frame();
    fx.frame();
    fx.rings.end();
    bars.end();
    labels.end();
    badges.end();
    wakes.end();
    shadows.end();
    models.end();
    env.focus(this.middle);
    models.cast(smooth(3.2, 5, env.pixelsAt(this.middle.x, 0, this.middle.z)));
  }
  private readonly middle = { x: 0, z: 0 };

  /** What is on screen, for tuning. */
  stats(): Record<string, number> {
    const { models, fx } = this.kit;
    return {
      models: models.drawn,
      triangles: models.triangles,
      sites: this.structures.sites.size,
      units: this.units.count,
      figures: this.fronts.count,
      rails: this.rails.tiles,
      puffs: fx.puffs.pool.count,
      sparks: fx.sparks.pool.count,
      streaks: fx.streaks.pool.count,
    };
  }

  dispose(): void {
    const { env, models, shadows, wakes, fx, badges, labels, bars } = this.kit;
    this.context.scene.remove(this.group);
    this.fronts.dispose();
    this.rails.dispose();
    this.orders.dispose();
    for (const part of [models, shadows, wakes, fx, badges, labels, bars, env]) part.dispose();
  }
}
