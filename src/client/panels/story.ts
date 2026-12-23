import { AGES } from "@openfront/engine-api/epoch/Ages";
import { edictDef } from "@openfront/engine-api/epoch/GoldenAges";
import {
  landmarkDef,
  type LandmarkId,
} from "@openfront/engine-api/epoch/Landmarks";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import type { Moment, VillageReward } from "@openfront/engine-api/epoch/State";
import {
  HERITAGE_WONDERS,
  VOYAGE,
} from "@openfront/engine-api/epoch/Structures";
import { techDef } from "@openfront/engine-api/epoch/Techs";
import { wonderDef, type WonderId } from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import type { UnitType } from "@openfront/engine-api/game/GameTypes";
import { LOAN_TICKS, SWITCHED_OFF } from "@openfront/engine-lib/epoch/Spies";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";
import type { PlayerView } from "../view";
import { colorOf, landOf } from "./bits";
import { unlocksOf } from "./research";

/** mine: ours and good. bad: against us. world: someone else's news. */
export type Tone = "mine" | "bad" | "world";

export interface Banner {
  kind: "banner";
  tone: Tone;
  icon: string;
  title: string;
  line: string;
  /** Its civilization's, or the default for the tone. */
  color?: string;
  look?: { tile?: TileRef; player?: number };
}

export interface Toast {
  kind: "toast";
  /** Toasts with the same key become one while it shows. */
  key: string;
  icon: string;
  color: string;
  title: string;
  line: string;
  look?: { tile?: TileRef };
}

export interface Ceremony {
  kind: "ceremony";
  age: number;
  first: boolean;
}

/** Someone else's business: a line among the small news, lower right. */
export interface Aside {
  kind: "aside";
  icon: string;
  title: string;
  look?: { tile?: TileRef; player?: number };
}

/** A wonder now ours, or a natural one found: a card, lower left. */
export interface Card {
  kind: "card";
  id: WonderId | LandmarkId;
  /** Whose style it wears. */
  age: number;
  icon: string;
  title: string;
  note: string;
  line: string;
  look: { tile: TileRef };
}

export type Story = Banner | Toast | Ceremony | Aside | Card;

const GOLD = "var(--color-gold)";

function reward(kind: VillageReward, amount: number): string {
  switch (kind) {
    case "gold":
      return `${renderNumber(amount)} gold`;
    case "troops":
      return `${renderTroops(amount)} troops`;
    case "science":
      return `${renderNumber(amount)} science`;
    case "eureka":
      return "A eureka";
    case "map":
      return "A map of the lands around";
  }
}

export interface Teller {
  me: number;
  myAge: number;
  player(smallID: number): PlayerView | null;
  /** The local player has a site for this wonder. */
  racing(wonder: string): boolean;
  /** Troops of theirs and the local player's are fighting. */
  atWar(smallID: number): boolean;
}

const GUARD_IT = "Send a scout there to guard it";
/** By weapon. */
const HITS = [
  { by: "A stone", icon: "stone-pile" },
  { by: "A cannonball", icon: "cannon-shot" },
  { by: "Firebombs", icon: "fire-bomb" },
];

/** How a moment is told to the local player; null when it isn't. */
export function tell(m: Moment, t: Teller): Story | null {
  const mine = m.player === t.me;
  const who = t.player(m.player);
  const land = who === null ? "A distant people" : landOf(who);
  const color = who === null ? undefined : colorOf(who);
  const nameOf = (id: number): string => {
    const them = t.player(id);
    return them === null ? "a distant people" : landOf(them);
  };
  const aside = (icon: string, title: string, look?: Aside["look"]): Aside => ({
    kind: "aside",
    icon,
    title,
    look,
  });

  const wonderCard = (
    id: WonderId,
    note: string,
    look: { tile: TileRef },
  ): Card => {
    const def = wonderDef(id);
    const gives = [def.effect, ...describeMods(def.mods)].filter(Boolean);
    return {
      kind: "card",
      id,
      age: def.age,
      icon: def.icon,
      title: def.name,
      note,
      line: gives.join(", "),
      look,
    };
  };

  switch (m.kind) {
    case "age":
      if (mine) return { kind: "ceremony", age: m.age, first: m.first };
      if (m.first) {
        const text = `${land} enters the ${AGES[m.age].name}, first in the world`;
        return aside(AGES[m.age].icon, text, { player: m.player });
      }
      if (m.age <= t.myAge) return null;
      return aside(AGES[m.age].icon, `${land} enters the ${AGES[m.age].name}`, {
        player: m.player,
      });
    case "tech": {
      if (!mine) return null;
      const def = techDef(m.tech);
      const gives = unlocksOf(def, t.myAge)
        .filter(
          (u) =>
            u.kind !== "effect" &&
            !u.better &&
            // The thing it is named after goes without saying.
            u.icon !== def.icon,
        )
        .map((u) => (u.kind === "wonder" ? `${u.name} (wonder)` : u.name));
      const news = gives.length > 0 ? `, unlocks ${gives.join(", ")}` : "";
      return aside(def.icon, `${def.name} learned${news}`);
    }
    case "eureka": {
      if (!mine) return null;
      const def = techDef(m.tech);
      return aside("light-bulb", `Eureka: ${def.name}`);
    }
    case "edict": {
      const def = edictDef(m.edict);
      if (!mine && (m.edict !== "conquest" || !t.atWar(m.player))) return null;
      const name = def.name.toLowerCase();
      if (!mine) {
        const text = `${land} calls a golden age of ${name}`;
        return aside(def.icon, text, { player: m.player });
      }
      return {
        kind: "toast",
        key: "edict",
        icon: def.icon,
        color: GOLD,
        title: `A golden age of ${name}`,
        line: describeMods(def.mods).join(", "),
      };
    }
    case "village":
      if (!mine) return null;
      return aside(
        "three-huts",
        m.tech === undefined
          ? `Gift of a village: ${reward(m.reward, m.amount)}`
          : `A village explains ${techDef(m.tech).name}`,
        { tile: m.tile },
      );
    case "landmark": {
      if (!mine) return null;
      const def = landmarkDef(m.landmark);
      return {
        kind: "card",
        id: m.landmark,
        age: t.myAge,
        icon: def.icon,
        title: m.name,
        note: "Natural wonder found",
        line: `Hold it for ${describeMods(def.mods).join(", ")}`,
        look: { tile: m.tile },
      };
    }
    case "wonder_started": {
      if (mine || !t.racing(m.wonder)) return null;
      const def = wonderDef(m.wonder);
      return {
        kind: "toast",
        key: `race${m.wonder}`,
        icon: def.icon,
        color: "var(--color-warn)",
        title: `${land} also builds ${def.name}`,
        line: "The first to finish keeps it",
        look: { tile: m.tile },
      };
    }
    case "wonder_built": {
      const def = wonderDef(m.wonder);
      const look = { tile: m.tile };
      if (!mine) return aside(def.icon, `${land} completes ${def.name}`, look);
      return wonderCard(m.wonder, "You built it", look);
    }
    case "wonder_lost": {
      if (!mine) return null;
      const def = wonderDef(m.wonder);
      return {
        kind: "banner",
        tone: "bad",
        icon: def.icon,
        title: `${def.name} was finished elsewhere`,
        line: `${renderNumber(m.refund)} gold came back`,
      };
    }
    case "wonder_taken": {
      const def = wonderDef(m.wonder);
      const look = { tile: m.tile };
      const from = t.player(m.from);
      if (mine) {
        const note = from === null ? "Now yours" : `Taken from ${landOf(from)}`;
        return wonderCard(m.wonder, note, look);
      }
      if (m.from === t.me) {
        return {
          kind: "banner",
          tone: "bad",
          icon: def.icon,
          title: `${land} took ${def.name}`,
          line: "Take the ground back and it returns to you",
          look,
        };
      }
      return aside(def.icon, `${land} takes ${def.name}`, { tile: m.tile });
    }
    case "wonder_fallen": {
      const def = wonderDef(m.wonder);
      const title = `${def.name} has fallen`;
      if (!mine) return aside(def.icon, title, { tile: m.tile });
      return {
        kind: "banner",
        tone: "bad",
        icon: def.icon,
        title,
        line: "It can be built again",
        look: { tile: m.tile },
      };
    }
    case "conquest": {
      const loser = t.player(m.loser);
      if (m.loser === t.me) return null; // The chronicle tells it.
      const name = loser === null ? "A civilization" : landOf(loser);
      if (mine) {
        return {
          kind: "banner",
          tone: "mine",
          icon: "crossed-swords",
          title: `${name} has fallen`,
          line: "Its land and its people are yours",
        };
      }
      return aside("crossed-swords", `${land} conquers ${name}`, {
        player: m.player,
      });
    }
    case "spy_stole": {
      const took = `${renderNumber(m.amount)} ${m.what}`;
      const look = { tile: m.tile };
      const verb = m.what === "gold" ? "stole" : "copied";
      if (m.victim === t.me)
        return aside("spy", `${land} ${verb} ${took}. ${GUARD_IT}`, look);
      if (!mine) return null;
      const from = nameOf(m.victim);
      return aside("spy", `Your scout ${verb} ${took} from ${from}`, look);
    }
    case "spy_off": {
      const look = { tile: m.tile };
      const victim = t.player(m.victim);
      const what =
        victim?.building(m.unit as UnitType).name.toLowerCase() ?? "building";
      const time = `${SWITCHED_OFF / 10} s`;
      if (m.victim === t.me)
        return aside(
          "spy",
          `${land} switched off your ${what} for ${time}`,
          look,
        );
      if (!mine) return null;
      const text = `Your scout switched off a ${what} of ${nameOf(m.victim)} for ${time}`;
      return aside("spy", text, look);
    }
    case "spy_caught": {
      const look = { tile: m.tile };
      if (m.by === t.me)
        return aside("shield", `Your guard caught a thief from ${land}`, look);
      if (!mine) return null;
      return aside("spy", `A guard of ${nameOf(m.by)} caught your scout`, look);
    }
    case "visit": {
      if (!mine) return null;
      const text = `Your scout learned ${renderNumber(m.science)} science in ${nameOf(m.host)}`;
      return aside("spyglass", text, { tile: m.tile });
    }
    case "loan": {
      const { name, icon: sign } = wonderDef(m.wonder);
      const look = { tile: m.tile };
      const time = `${LOAN_TICKS / 600} minutes`;
      if (mine)
        return aside(sign, `What ${name} does is yours for ${time}`, look);
      if (!m.taken || m.owner !== t.me) return null;
      return aside(
        "spy",
        `${land} took what ${name} does for ${time}. ${GUARD_IT}`,
        look,
      );
    }
    case "hit": {
      const look = { tile: m.tile };
      const { by, icon: sign } = HITS[m.weapon];
      const lost = `${m.buildings} ${m.buildings === 1 ? "building" : "buildings"}`;
      if (m.victim === t.me)
        return aside(
          sign,
          m.buildings === 0
            ? `${by} from ${land} hit your troops`
            : `${by} from ${land} hit ${lost} of yours`,
          look,
        );
      if (!mine || m.buildings === 0) return null;
      return aside(sign, `You hit ${lost} of ${nameOf(m.victim)}`, look);
    }
    case "voyage": {
      if (m.stage >= VOYAGE.length) return null; // The countdown says it.
      const stage = VOYAGE[m.stage - 1];
      if (stage === undefined) return null;
      const line = `Star voyage, stage ${m.stage} of ${VOYAGE.length}`;
      const look = { tile: m.tile };
      return mine
        ? {
            kind: "banner",
            tone: "mine",
            icon: "rocket-flight",
            title: stage.name,
            line,
            look,
          }
        : aside("rocket-flight", `${land}: ${line.toLowerCase()}`, look);
    }
    case "voyage_countdown":
      return {
        kind: "banner",
        tone: mine ? "mine" : "bad",
        icon: "spaceship",
        title: mine ? "Your ship is on its way" : `${land}'s ship has left`,
        line: mine
          ? "Keep the spaceport until it arrives and you win"
          : "Take or destroy the spaceport before it arrives, or they win",
        look: { tile: m.tile },
      };
    case "heritage_countdown":
      return {
        kind: "banner",
        tone: mine ? "mine" : "bad",
        icon: "laurels-trophy",
        title: mine
          ? `You built ${HERITAGE_WONDERS} wonders`
          : `${land} built ${HERITAGE_WONDERS} wonders`,
        line: mine
          ? "Keep them until the count ends and you win"
          : "Take one before the count ends, or they win",
        look: { player: m.player },
      };
    case "voyage_failed":
    case "heritage_failed": {
      const what = m.kind === "voyage_failed" ? "star voyage" : "heritage";
      return {
        kind: "banner",
        tone: mine ? "bad" : "world",
        icon: "falling-star",
        color: mine ? undefined : color,
        title: mine
          ? `Your ${what} is broken off`
          : `${land}'s ${what} is broken off`,
        line: "",
      };
    }
    case "takeover":
      return mine
        ? null
        : aside("person", `${m.name} now leads ${land}`, { player: m.player });
    case "abandoned":
      return mine
        ? null
        : aside("person", `${m.name} left ${land}, the AI carries on`, {
            player: m.player,
          });
  }
}
