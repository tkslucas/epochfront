import { AGES } from "@openfront/engine-api/epoch/Ages";
import { edictDef } from "@openfront/engine-api/epoch/GoldenAges";
import { landmarkDef } from "@openfront/engine-api/epoch/Landmarks";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import type { Moment, VillageReward } from "@openfront/engine-api/epoch/State";
import {
  HERITAGE_WONDERS,
  VOYAGE,
} from "@openfront/engine-api/epoch/Structures";
import { techDef } from "@openfront/engine-api/epoch/Techs";
import { wonderDef } from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { FORT_DOWN } from "@openfront/engine-lib/epoch/Spies";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";
import type { PlayerView } from "../view";
import { colorOf, landOf } from "./bits";
import { bonusesOf, unlocksOf } from "./research";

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
  /** What the title lists, when several become one. */
  names?: string[];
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
  look: { tile?: TileRef; player?: number };
}

export type Story = Banner | Toast | Ceremony | Aside;

const SCIENCE = "var(--color-science)";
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

/** How a moment is told to the local player; null when it isn't. */
export function tell(m: Moment, t: Teller): Story | null {
  const mine = m.player === t.me;
  const who = t.player(m.player);
  const land = who === null ? "A distant people" : landOf(who);
  const color = who === null ? undefined : colorOf(who);
  const world = (
    icon: string,
    title: string,
    line: string,
    look?: Banner["look"],
  ): Banner => ({
    kind: "banner",
    tone: "world",
    icon,
    title,
    line,
    color,
    look,
  });

  const nameOf = (id: number): string => {
    const them = t.player(id);
    return them === null ? "a distant people" : landOf(them);
  };
  const aside = (icon: string, title: string, look: Aside["look"]): Aside => ({
    kind: "aside",
    icon,
    title,
    look,
  });

  switch (m.kind) {
    case "age":
      if (mine) return { kind: "ceremony", age: m.age, first: m.first };
      if (m.first) {
        return world(
          AGES[m.age].icon,
          `${land} enters the ${AGES[m.age].name}`,
          "First in the world",
          { player: m.player },
        );
      }
      if (m.age <= t.myAge) return null;
      return {
        kind: "toast",
        key: `age${m.age}`,
        icon: AGES[m.age].icon,
        color: AGES[m.age].accent,
        title: `${land} enters the ${AGES[m.age].name}`,
        line: "",
      };
    case "tech": {
      if (!mine) return null;
      const def = techDef(m.tech);
      const gives = unlocksOf(def, t.myAge)
        .filter((u) => u.kind !== "effect")
        .map((u) => (u.kind === "wonder" ? `${u.name} (wonder)` : u.name));
      return {
        kind: "toast",
        key: "tech",
        icon: def.icon,
        color: SCIENCE,
        title: def.name,
        names: [def.name],
        line:
          gives.length > 0
            ? `Unlocks ${gives.join(", ")}`
            : (def.effect ?? bonusesOf(def)[0] ?? ""),
      };
    }
    case "eureka": {
      if (!mine) return null;
      const def = techDef(m.tech);
      return {
        kind: "toast",
        key: "eureka",
        icon: "light-bulb",
        color: GOLD,
        title: `Eureka: ${def.name}`,
        names: [def.name],
        line: def.eureka.text,
      };
    }
    case "edict": {
      const def = edictDef(m.edict);
      if (!mine && (m.edict !== "conquest" || !t.atWar(m.player))) return null;
      return {
        kind: "toast",
        key: mine ? "edict" : `edict${m.player}`,
        icon: def.icon,
        color: mine ? GOLD : def.color,
        title: mine
          ? `A golden age of ${def.name.toLowerCase()}`
          : `${land} calls a golden age of ${def.name.toLowerCase()}`,
        line: mine ? describeMods(def.mods).join(", ") : "",
      };
    }
    case "village":
      if (!mine) return null;
      return {
        kind: "toast",
        key: `village${m.tile}`,
        icon: "village",
        color: GOLD,
        title: reward(m.reward, m.amount),
        line:
          m.tech === undefined
            ? "Gift of a village"
            : `A village explains ${techDef(m.tech).name}`,
        look: { tile: m.tile },
      };
    case "landmark": {
      if (!mine) return null;
      const def = landmarkDef(m.landmark);
      return {
        kind: "banner",
        tone: "mine",
        icon: def.icon,
        title: m.name,
        line: `A natural wonder. Hold it for ${describeMods(def.mods).join(", ")}`,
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
      if (!mine)
        return aside(def.icon, `${land} completes ${def.name}`, {
          tile: m.tile,
        });
      return {
        kind: "banner",
        tone: "mine",
        icon: def.icon,
        title: `${def.name} stands`,
        line: [def.effect, ...describeMods(def.mods)]
          .filter(Boolean)
          .join(", "),
        look,
      };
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
        return {
          kind: "banner",
          tone: "mine",
          icon: def.icon,
          title: `${def.name} is yours`,
          line: from === null ? "" : `Taken from ${landOf(from)}`,
          look,
        };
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
        return aside("spy", `A spy from ${land} ${verb} ${took}`, look);
      if (!mine) return null;
      const from = nameOf(m.victim);
      return aside("spy", `Your spy ${verb} ${took} from ${from}`, look);
    }
    case "spy_fort": {
      const look = { tile: m.tile };
      const time = `${FORT_DOWN / 10} s`;
      if (m.victim === t.me)
        return aside(
          "spy",
          `A spy from ${land} stopped a fort for ${time}`,
          look,
        );
      if (!mine) return null;
      const from = nameOf(m.victim);
      return aside(
        "spy",
        `Your spy stopped a fort of ${from} for ${time}`,
        look,
      );
    }
    case "spy_caught": {
      const look = { tile: m.tile };
      if (m.by === t.me)
        return aside("spy", `Your fort caught a spy from ${land}`, look);
      if (!mine) return null;
      return aside("spy", `A fort of ${nameOf(m.by)} caught your spy`, look);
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
        : world(
            "rocket-flight",
            `${land}: ${stage.name.toLowerCase()}`,
            line,
            look,
          );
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
          ? `You hold ${HERITAGE_WONDERS} wonders`
          : `${land} holds ${HERITAGE_WONDERS} wonders`,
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
        : {
            kind: "toast",
            key: `lead${m.player}`,
            icon: "person",
            color: color ?? GOLD,
            title: `${m.name} now leads ${land}`,
            line: "",
          };
    case "abandoned":
      return mine
        ? null
        : {
            kind: "toast",
            key: `lead${m.player}`,
            icon: "person",
            color: color ?? GOLD,
            title: `${m.name} left ${land}`,
            line: "The AI carries on",
          };
  }
}

/** Two toasts about the same kind of thing, told as one. */
export function merge(a: Toast, b: Toast): Toast {
  if (a.names === undefined || b.names === undefined) return b;
  const names = [...new Set([...a.names, ...b.names])];
  if (names.length === 1) return b;
  const shown =
    names.length > 3
      ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`
      : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return b.key === "eureka"
    ? { ...b, names, title: `Eurekas: ${shown}`, line: "" }
    : { ...b, names, title: shown, line: "learned" };
}
