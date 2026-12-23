import { BUILDINGS } from "@openfront/engine-api/epoch/Structures";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  type BuildableUnit,
  type PlayerActions,
  type PlayerBuildableUnitType,
  Structures,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";
import type { GameEvent } from "@openfront/shared/EventBus";
import type { GameContext } from "../Session";
import {
  BuildUnitIntentEvent,
  SendAllianceExtensionIntentEvent,
  SendAllianceRequestIntentEvent,
  SendAttackIntentEvent,
  SendBoatAttackIntentEvent,
  SendBreakAllianceIntentEvent,
  SendDeleteUnitIntentEvent,
  SendEmbargoIntentEvent,
  SendScoutEvent,
  SendTargetPlayerIntentEvent,
  SendUpgradeStructureIntentEvent,
} from "../Transport";
import type { PlayerView, UnitView } from "../view";
import { isOffered } from "./BuildBar";
import { OpenDiplomacyEvent, PickEmojiEvent } from "./events";
import { isTribe, nameOf } from "./format";
import { priceWords, scoutState } from "./ScoutAim";
import { hasSpies, spyWords } from "./spyTarget";
import { tradeGains } from "./trade";
import { buildGains, upgradeGains } from "./upgrades";

export type Tone = "plain" | "good" | "bad" | "gold";
export interface RadialItem {
  id: string;
  label: string;
  icon: string;
  tone?: Tone;
  disabled?: boolean;
  /** Costly by mistake: asks for a second click. */
  confirm?: boolean;
  /** Said in the middle while pointed at. */
  detail?: string;
  run?: GameEvent;
  open?: "build" | "strike";
}

/** The tile the menu is about, and what can be done there now. */
export interface RadialTarget {
  context: GameContext;
  me: PlayerView;
  tile: TileRef;
  owner: PlayerView | null;
  actions: PlayerActions;
}

const DELETE_REACH = 6;

const buildable = (
  t: RadialTarget,
  type: UnitType,
): BuildableUnit | undefined =>
  t.actions.buildableUnits.find((u) => u.type === type);

const sending = (t: RadialTarget): number =>
  Math.floor(t.me.troops() * t.context.uiState.attackRatio);

/** The big button in the middle: the likeliest thing to want here. */
export function centerItem(t: RadialTarget): RadialItem {
  const { me, owner, tile, actions } = t;
  if (owner === me && !nearOwnBuilding(t)) return emojiItem(t);
  if (owner === me) {
    return { id: "build", label: "Build", icon: "hammer-nails", open: "build" };
  }
  if (owner !== null && me.isFriendly(owner)) {
    return {
      id: "give",
      label: "Give",
      icon: "present",
      tone: "good",
      run: new OpenDiplomacyEvent(owner, true),
    };
  }
  const troops = sending(t);
  if (!actions.canAttack && canSail(t)) {
    return {
      id: "boat",
      label: renderTroops(troops),
      icon: "trireme",
      detail: "Send a boat",
      run: new SendBoatAttackIntentEvent(tile, troops),
    };
  }
  if (!actions.canAttack) {
    return {
      id: "attack",
      label: "Too far",
      icon: "flying-flag",
      disabled: true,
    };
  }
  return {
    id: "attack",
    label: renderTroops(troops),
    icon: owner === null ? "flying-flag" : "crossed-swords",
    tone: owner === null ? "plain" : "bad",
    detail: owner === null ? "Expand" : `Attack ${nameOf(owner)}`,
    run: new SendAttackIntentEvent(owner?.id() ?? null, troops),
  };
}

const canSail = (t: RadialTarget): boolean =>
  (buildable(t, UnitType.TransportShip)?.canBuild ?? false) !== false;

export function rootItems(t: RadialTarget): RadialItem[] {
  if (t.owner === t.me) return ownItems(t);
  const items: RadialItem[] = [];
  const { owner, me, tile, actions, context } = t;
  const i = actions.interaction;
  const people = owner !== null && !isTribe(owner);
  if (owner !== null) {
    items.push({
      id: "about",
      label: "Info",
      icon: "info",
      run: new OpenDiplomacyEvent(owner),
    });
  }
  if (people) {
    const allied = me.isAlliedWith(owner);
    if (allied && i?.allianceInfo?.inExtensionWindow) {
      items.push({
        id: "renew",
        label: "Renew",
        icon: "shaking-hands",
        tone: "good",
        disabled: !i.allianceInfo.canExtend,
        run: new SendAllianceExtensionIntentEvent(owner),
      });
    }
    items.push(
      allied
        ? {
            id: "break",
            label: "Break",
            icon: "broken-shield",
            tone: "bad",
            confirm: true,
            disabled: !i?.canBreakAlliance,
            run: new SendBreakAllianceIntentEvent(me, owner),
          }
        : {
            id: "ally",
            label: "Ally",
            icon: "shaking-hands",
            tone: "good",
            disabled: !i?.canSendAllianceRequest,
            run: new SendAllianceRequestIntentEvent(me, owner),
          },
    );
    if (!me.isFriendly(owner)) {
      items.push({
        id: "target",
        label: "Target",
        icon: "bullseye",
        disabled: !i?.canTarget,
        run: new SendTargetPlayerIntentEvent(owner.id()),
      });
    }
    const banned = me.hasEmbargoAgainst(owner);
    items.push({
      id: "embargo",
      label: banned ? "Trade" : "Embargo",
      icon: banned ? "scales" : "padlock",
      disabled: !banned && !i?.canEmbargo,
      run: new SendEmbargoIntentEvent(owner, banned ? "stop" : "start"),
    });
    items.push({
      id: "emoji",
      label: "Emoji",
      icon: "conversation",
      disabled: !i?.canSendEmoji,
      run: new PickEmojiEvent(owner),
    });
  }
  if (context.game.isLand(tile) && (owner === null || !me.isFriendly(owner))) {
    items.push({
      id: "sail",
      label: "Boat",
      icon: "trireme",
      disabled: !canSail(t),
      run: new SendBoatAttackIntentEvent(tile, sending(t)),
    });
  }
  const does = spyWords(context.game, me, tile);
  // Exploring is for land that is nobody's; in a rival's, a spy needs something to do.
  if (owner === null || does !== "") {
    const scout = scoutState(context.game, me);
    const spies = hasSpies(context.game);
    items.push({
      id: "scout",
      label: spies ? "Spy" : "Scout",
      icon: spies ? "spy" : "spyglass",
      detail:
        scout.why === ""
          ? `${does || "Explore here"}: ${priceWords(scout.price)}`
          : scout.why,
      disabled: scout.why !== "",
      run: new SendScoutEvent(tile),
    });
  }
  if (strikeItems(t).length > 0 && (owner === null || !me.isFriendly(owner))) {
    items.push({
      id: "strike",
      label: "Strike",
      icon: "nuclear-bomb",
      tone: "bad",
      open: "strike",
    });
  }
  const ship = buildable(t, UnitType.Warship);
  if (
    ship !== undefined &&
    context.game.isWater(tile) &&
    offers(t, ship.type)
  ) {
    items.push(buildItem(t, ship));
  }
  return items;
}

function ownItems(t: RadialTarget): RadialItem[] {
  const items: RadialItem[] = [];
  const near = ownBuildingNear(t);
  const up = t.actions.buildableUnits.find(
    (u) => near !== null && u.canUpgrade === near.id(),
  );
  if (up !== undefined) {
    items.push({
      id: "upgrade",
      label: "Upgrade",
      icon: "upgrade",
      tone: "gold",
      detail: upgradeText(t, near!.id(), `${renderNumber(up.cost)} gold`),
      run: new SendUpgradeStructureIntentEvent(near!.id(), up.type),
    });
  }
  if (near !== null) {
    items.push({
      id: "delete",
      label: "Remove",
      icon: "trash-can",
      tone: "bad",
      confirm: true,
      detail: t.me.building(near.type()).name,
      disabled: t.me.deleteUnitCooldown() > 0,
      run: new SendDeleteUnitIntentEvent(near.id()),
    });
  }
  if (near === null) return buildItems(t);
  items.push(emojiItem(t));
  return items;
}

const nearOwnBuilding = (t: RadialTarget): boolean =>
  ownBuildingNear(t) !== null;

const emojiItem = (t: RadialTarget): RadialItem => ({
  id: "emoji",
  label: "To all",
  icon: "conversation",
  detail: "Say something to everyone",
  disabled: !t.actions.canSendEmojiAllPlayers,
  run: new PickEmojiEvent(t.me),
});

function ownBuildingNear(t: RadialTarget): UnitView | null {
  const { game } = t.context;
  return (
    game
      .nearbyUnits(t.tile, DELETE_REACH, Structures.types)
      .filter(
        ({ unit }) =>
          unit.owner() === t.me &&
          !unit.isUnderConstruction() &&
          unit.markedForDeletion() === false,
      )
      .sort((a, b) => a.distSquared - b.distSquared)[0]?.unit ?? null
  );
}

function offers(t: RadialTarget, type: UnitType): boolean {
  const def = BUILDINGS.find((b) => b.type === type);
  return def !== undefined && isOffered(t.context.game, t.me, def);
}

function upgradeText(t: RadialTarget, id: number, first: string): string {
  const { game } = t.context;
  const unit = game.unit(id);
  const gains = unit === undefined ? [] : upgradeGains(game, unit);
  return gains.length === 0 ? first : `${first}, ${gains.join(", ")}`;
}

function buildText(t: RadialTarget, type: UnitType): string {
  const { game, stage } = t.context;
  const gains = [
    ...buildGains(game, t.me, type),
    ...tradeGains(game, t.me, type, t.tile, stage.seen).slice(0, 1),
  ].map(({ amount, label }) => `${amount} ${label}`.trim());
  return [t.me.building(type).name, ...gains].join(", ");
}

function buildItem(t: RadialTarget, u: BuildableUnit): RadialItem {
  const { uiState } = t.context;
  const def = BUILDINGS.find((b) => b.type === u.type)!;
  const strike = def.group === "strike";
  const upgrades = u.canUpgrade !== false && !uiState.preventStacking;
  return {
    id: u.type,
    label: renderNumber(u.cost),
    icon: t.me.building(u.type).icon,
    tone: strike ? "bad" : upgrades ? "good" : "plain",
    detail: upgrades
      ? upgradeText(t, u.canUpgrade as number, "Upgrade")
      : buildText(t, u.type),
    disabled: (u.canBuild === false && !upgrades) || t.me.gold() < u.cost,
    run: upgrades
      ? new SendUpgradeStructureIntentEvent(u.canUpgrade as number, u.type)
      : new BuildUnitIntentEvent(
          u.type,
          t.tile,
          strike ? uiState.rocketDirectionUp : undefined,
          undefined,
          strike ? false : undefined,
        ),
  };
}

const inOrder = (
  t: RadialTarget,
  want: (type: PlayerBuildableUnitType) => boolean,
): RadialItem[] =>
  BUILDINGS.flatMap((def) => {
    const u = buildable(t, def.type);
    return u !== undefined && want(u.type) && offers(t, u.type)
      ? [buildItem(t, u)]
      : [];
  });

export const buildItems = (t: RadialTarget): RadialItem[] =>
  inOrder(t, (type) => Structures.has(type) && type !== UnitType.Wonder);

export const strikeItems = (t: RadialTarget): RadialItem[] =>
  inOrder(
    t,
    (type) => BUILDINGS.find((b) => b.type === type)?.group === "strike",
  );
