import {
  type BuildingDef,
  BUILDINGS,
} from "@openfront/engine-api/epoch/Structures";
import { techFor } from "@openfront/engine-api/epoch/Techs";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { PlayerType, UnitType } from "@openfront/engine-api/game/GameTypes";
import { SPY_AGE } from "@openfront/engine-lib/epoch/Spies";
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

const DISTRICTS: readonly UnitType[] = [UnitType.Factory];
const BUILD_ACTIONS: Partial<Record<UnitType, string>> = {
  [UnitType.City]: "buildCity",
  [UnitType.Factory]: "buildFactory",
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
      return {
        text: `You can build ${me.building(open.type).name.toLowerCase()}${key(hub, BUILD_ACTIONS[open.type])}: ${open.does.toLowerCase()}. It does best near luxuries, cities and the coast.`,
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
            text: `Your army is nearly full and has almost stopped growing. Spend some, or raise a town or city${key(hub, "buildCity")} to make room.`,
          }
        : null;
    },
  },
  {
    id: "boats",
    when: (hub) =>
      hub.context.game.epoch.knows("boats") && onCoast(hub)
        ? {
            text: `Your people can sail. ${sendTo("a shore across the water")} to land troops there.`,
          }
        : null,
  },
  {
    id: "scout",
    when: (hub) =>
      hub.age === 0 &&
      hub.context.game.epoch.scouts.size === 0 &&
      Number(hub.me?.gold() ?? 0) > (hub.own?.scoutPrice ?? Infinity) * 2
        ? {
            text: `Send a scout into the unknown${key(hub, "sendScout")}. It explores for two minutes, and you learn from every country it meets.`,
          }
        : null,
  },
  {
    id: "visits",
    when: (hub) => {
      const { game } = hub.context;
      const met = (hub.own?.visits.countries ?? [])
        .map((id) => hub.player(id))
        .find((p) => {
          const at = p?.nameLocation();
          return at !== undefined && hub.context.stage.seen(at.x, at.y) >= 0.5;
        });
      if (met === undefined || met === null || hub.age >= SPY_AGE) return null;
      return Number(hub.me?.gold() ?? 0) < (hub.own?.scoutPrice ?? 0) * 2 ||
        game.inSpawnPhase()
        ? null
        : {
            text: `The spyglass over ${landOf(met)} means they have something to teach you. Send a scout there${key(hub, "sendScout")}: once in every age, a visit to each country brings science.`,
            look: { player: met.smallID() },
          };
    },
  },
  {
    id: "launcher",
    when: (hub) =>
      hub.context.game.epoch.knows("catapult") &&
      hub.me?.totalUnitLevels(UnitType.MissileSilo) === 0 &&
      Number(hub.me.gold()) > 250_000
        ? {
            text: `Build a catapult${key(hub, "buildMissileSilo")} close to a rival, then choose what it hits${key(hub, "buildAtomBomb")}. It breaks forts, and the troops around them.`,
          }
        : null,
  },
  {
    id: "spies",
    when: (hub) => {
      const price = hub.own?.scoutPrice ?? 0;
      return hub.age < SPY_AGE || Number(hub.me?.gold() ?? 0) < price * 2
        ? null
        : {
            text: `Your scouts can steal now${key(hub, "sendScout")}: gold from commerce and harbors, science from cities. They can switch forts and launchers off too. Rivals can do the same to you, unless a scout of yours stands guard.`,
          };
    },
  },
  {
    id: "teachers",
    when: (hub, recorder) => {
      const { me, context } = hub;
      if (me === null || !context.game.epoch.knows("printing_press"))
        return null;
      if (me.allies().length > 0) return null;
      const them = neighbor(hub, recorder, () => true);
      return them === null
        ? null
        : {
            text: `Allies teach you science, and you teach them. Offer ${landOf(them)} an alliance${key(hub, "requestAlliance")}: the more cities a friend has, the more you learn.`,
            look: { player: them.smallID() },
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
