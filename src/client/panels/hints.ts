import { LAST_AGE } from "@openfront/engine-api/epoch/Ages";
import {
  type BuildingDef,
  BUILDINGS,
  buildingName,
} from "@openfront/engine-api/epoch/Structures";
import { techFor } from "@openfront/engine-api/epoch/Techs";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { PlayerType, UnitType } from "@openfront/engine-api/game/GameTypes";
import { SPY_TECH } from "@openfront/engine-lib/epoch/Spies";
import { Platform } from "../Platform";
import { sendTo, spreadTo } from "../ui/gestures";
import { landOf } from "./bits";
import type { Recorder } from "./chronicle/Recorder";
import type { PanelHub, PanelId } from "./PanelHub";
import { wonderStates } from "./wonderStates";

export interface Hint {
  text: string;
  look?: { tile?: TileRef; player?: number };
  open?: PanelId;
}

export interface HintRule {
  id: string;
  /** The hint while its situation lasts, else null. */
  when(hub: PanelHub, recorder: Recorder): Hint | null;
}

const DISTRICTS: readonly UnitType[] = [UnitType.Campus, UnitType.Market];
const BUILD_ACTIONS: Partial<Record<UnitType, string>> = {
  [UnitType.City]: "buildCity",
  [UnitType.Campus]: "buildCampus",
  [UnitType.Market]: "buildMarket",
  [UnitType.DefensePost]: "buildDefensePost",
};

/** " (2)" for an action on Digit2; nothing when it has no key. */
function key(hub: PanelHub, action: string | undefined): string {
  if (action === undefined || Platform.isTouch) return "";
  const code = hub.context.settings.keybinds(false)[action];
  if (code === undefined) return "";
  const name = code.replace(/Digit|Key/, "").replace("Shift+", "Shift ");
  return ` (${name})`;
}

/** The closest village our land nearly touches. */
function villageNear(hub: PanelHub): TileRef | null {
  const { game } = hub.context;
  const me = hub.me?.smallID();
  for (const f of game.epoch.features.values()) {
    if (f.kind !== "village" || f.gone || f.owner !== 0) continue;
    const x = game.x(f.tile);
    const y = game.y(f.tile);
    for (let dy = -18; dy <= 18; dy += 6) {
      for (let dx = -18; dx <= 18; dx += 6) {
        if (!game.isValidCoord(x + dx, y + dy)) continue;
        if (game.ownerID(game.ref(x + dx, y + dy)) === me) return f.tile;
      }
    }
  }
  return null;
}

/** Whether boats can leave from our land. Any stretch of coast has a 7th tile. */
function onCoast({ context: { game }, me }: PanelHub): boolean {
  const mine = me?.smallID();
  const end = game.width() * game.height();
  for (let tile = 0; tile < end; tile += 7) {
    if (game.ownerID(tile) === mine && game.isShore(tile)) return true;
  }
  return false;
}

/** First come, first told. Each is shown once in a player's life. */
export const HINTS: readonly HintRule[] = [
  {
    id: "expand",
    when: ({ me }) =>
      me !== null && me.numTilesOwned() < 400
        ? {
            text: `${spreadTo("the land beside yours")} to send troops into it. Empty land costs little, and land raises your maximum troops.`,
          }
        : null,
  },
  {
    id: "research",
    when: ({ own }) =>
      own !== null && own.queue.length === 0
        ? {
            text: "Choose something to learn, or the marked one starts when its bar is full. Technologies open buildings, and two of an age open the next.",
            open: "research",
          }
        : null,
  },
  {
    id: "village",
    when: (hub) => {
      const tile = villageNear(hub);
      return tile === null
        ? null
        : {
            text: "A village is close. Reach it before anyone else and it gives you gold, troops or knowledge.",
            look: { tile },
          };
    },
  },
  {
    id: "attacked",
    when: (hub) => {
      const attack = hub.me
        ?.incomingAttacks()
        .find((a) => hub.player(a.attackerID)?.type() !== PlayerType.Bot);
      const who = attack === undefined ? null : hub.player(attack.attackerID);
      return who === null
        ? null
        : {
            text: `${landOf(who)} is attacking. Troops you keep at home defend by themselves; an attack back${key(hub, "retaliateAttack")} meets theirs head on.`,
          };
    },
  },
  {
    id: "district",
    when: (hub) => {
      const { me, context } = hub;
      if (me === null) return null;
      const open = BUILDINGS.find((b: BuildingDef) => {
        const tech = techFor(b.type);
        return (
          DISTRICTS.includes(b.type) &&
          tech !== null &&
          context.game.epoch.knows(tech) &&
          me.totalUnitLevels(b.type) === 0
        );
      });
      if (open === undefined || Number(me.gold()) < 80_000) return null;
      const near = open.does.split(". ")[1] ?? "";
      return {
        text: `You can raise your first ${buildingName(open.type, hub.age).toLowerCase()}${key(hub, BUILD_ACTIONS[open.type])}. ${near}.`,
      };
    },
  },
  {
    id: "cap",
    when: (hub) => {
      const { me, context } = hub;
      if (me === null || !me.isAlive()) return null;
      const cap = context.game.config().maxTroops(me);
      return me.troops() > cap * 0.86
        ? {
            text: `Your army is nearly full and has almost stopped growing. Spend some, or raise a city${key(hub, "buildCity")} to make room.`,
          }
        : null;
    },
  },
  {
    id: "boats",
    when: (hub) =>
      hub.context.game.epoch.knows("sailing") && onCoast(hub)
        ? {
            text: `Your people can sail. ${sendTo("a shore across the water")} to land troops there.`,
          }
        : null,
  },
  {
    id: "scout",
    when: (hub) =>
      hub.own?.scoutPrice === 0
        ? {
            text: `Send a scout into the unknown${key(hub, "sendScout")}. They go there, then wander, and villages they find keep them going. The first is free.`,
          }
        : null,
  },
  {
    id: "spies",
    when: (hub) => {
      const { epoch } = hub.context.game;
      const price = hub.own?.scoutPrice ?? 0;
      const me = hub.me?.smallID();
      const out = [...epoch.scouts.values()].some((s) => s.player === me);
      if (!epoch.knows(SPY_TECH) || out) return null;
      return Number(hub.me?.gold() ?? 0) < price * 2
        ? null
        : {
            text: `Your scouts are spies now${key(hub, "sendScout")}. Send one to a rival's market, elders' hall or fort, where no other fort is close. What they take counts once they are home.`,
          };
    },
  },
  {
    id: "strong",
    when: (hub, recorder) => {
      const them = neighbor(hub, recorder, (ratio) => ratio > 1.7);
      return them === null
        ? null
        : {
            text: `${landOf(them)} next door has far more troops than you. Offer an alliance${key(hub, "requestAlliance")} or fortify the border${key(hub, "buildDefensePost")}.`,
            look: { player: them.smallID() },
          };
    },
  },
  {
    id: "weak",
    when: (hub, recorder) => {
      const them = neighbor(hub, recorder, (ratio) => ratio < 0.5);
      return them === null
        ? null
        : {
            text: `${landOf(them)} next door has less than half your troops. This is the moment to attack.`,
            look: { player: them.smallID() },
          };
    },
  },
  {
    id: "reach",
    when: ({ me, age }) => {
      const reach = me?.epoch()?.reach ?? 0;
      return me !== null &&
        reach > 0 &&
        age < LAST_AGE &&
        me.numTilesOwned() > reach * 0.9
        ? {
            text: "Your empire is as large as this age can hold: beyond it, attacks weaken. Advance to hold more.",
            open: "research",
          }
        : null;
    },
  },
  {
    id: "wonder",
    when: (hub) => {
      const gold = Number(hub.me?.gold() ?? 0n);
      const open = wonderStates(hub.context.game).find(
        (s) => s.status === "open" && s.price <= gold,
      );
      return open === undefined
        ? null
        : {
            text: `You can afford ${open.def.name}. There is one of each wonder in the world, and the first to finish keeps it.`,
            open: "wonders",
          };
    },
  },
];

function neighbor(
  hub: PanelHub,
  recorder: Recorder,
  test: (ratio: number) => boolean,
) {
  const { me } = hub;
  if (
    me === null ||
    !me.isAlive() ||
    hub.context.game.ticksSinceStart() < 900
  ) {
    return null;
  }
  for (const id of recorder.neighbors(me.smallID())) {
    const p = hub.player(id);
    if (p === null || !p.isAlive() || p.type() === PlayerType.Bot) continue;
    if (me.isFriendly(p)) continue;
    if (test(p.troops() / Math.max(1, me.troops()))) return p;
  }
  return null;
}
