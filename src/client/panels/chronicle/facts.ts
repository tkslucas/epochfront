import { AGES } from "@openfront/engine-api/epoch/Ages";
import type { VictoryKind } from "@openfront/engine-api/epoch/State";
import {
  HERITAGE_WONDERS,
  VOYAGE,
} from "@openfront/engine-api/epoch/Structures";
import { wonderDef } from "@openfront/engine-api/epoch/Wonders";
import { PlayerType, type Tick } from "@openfront/engine-api/game/GameTypes";
import type { PlayerView } from "../../view";
import type { TimedMoment } from "../../view/EpochView";
import { landOf } from "../bits";
import type { PanelHub } from "../PanelHub";
import { ageName, clock } from "../research";

/** A turning point, for the timeline and the captions. */
export interface Mark {
  tick: Tick;
  icon: string;
  text: string;
  color: string;
  player: number;
  weight: number;
}

/** The moments worth a mark, oldest first. */
export function marksOf(hub: PanelHub): Mark[] {
  const me = hub.me?.smallID();
  const out: Mark[] = [];
  for (const m of hub.context.game.epoch.chronicle) {
    const mark = markOf(hub, m, me);
    if (mark !== null) out.push(mark);
  }
  return out;
}

function markOf(
  hub: PanelHub,
  m: TimedMoment,
  me: number | undefined,
): Mark | null {
  const who = hub.player(m.player);
  if (who === null) return null;
  const land = landOf(who);
  const mine = m.player === me;
  const mark = (
    icon: string,
    text: string,
    weight: number,
    color = "#dcc08a",
  ): Mark => ({ tick: m.tick, icon, text, color, player: m.player, weight });
  switch (m.kind) {
    case "age":
      if (!mine && !m.first) return null;
      return mark(
        AGES[m.age].icon,
        `${land} enters the ${AGES[m.age].name}${m.first ? ", first in the world" : ""}`,
        mine ? 10 : 4,
        AGES[m.age].accent,
      );
    case "wonder_built":
      return mark(
        wonderDef(m.wonder).icon,
        `${land} completes ${wonderDef(m.wonder).name}`,
        mine ? 8 : 5,
        "#e8c25c",
      );
    case "wonder_taken":
      return mark(
        wonderDef(m.wonder).icon,
        `${land} takes ${wonderDef(m.wonder).name}`,
        mine ? 7 : 3,
        "#e8c25c",
      );
    case "conquest": {
      const loser = hub.player(m.loser);
      if (loser === null) return null;
      return mark(
        "crossed-swords",
        `${land} conquers ${landOf(loser)}`,
        mine || m.loser === me ? 9 : 6,
        "#e2705a",
      );
    }
    case "voyage":
      return mark(
        "rocket-flight",
        `${land}: ${VOYAGE[m.stage - 1]?.name.toLowerCase() ?? "star voyage"}`,
        7,
        "#a68cf0",
      );
    case "heritage_countdown":
      return mark(
        "laurels-trophy",
        `${land} holds ${HERITAGE_WONDERS} wonders`,
        7,
        "#bd93e4",
      );
    case "landmark":
      return mine ? mark("mountains", `${land} finds ${m.name}`, 2) : null;
    default:
      return null;
  }
}

export interface Ending {
  /** Null when we fell but the game goes on. */
  winner: PlayerView | null;
  how: VictoryKind | null;
  won: boolean;
  title: string;
  line: string;
}

/** `at` is the tick it was over, `began` the tick the land rush started. */
export function endingOf(hub: PanelHub, at: Tick, began: Tick): Ending {
  const { victory, chronicle } = hub.context.game.epoch;
  const { me } = hub;
  if (victory === null) {
    const fall = chronicle.find(
      (m) => m.kind === "conquest" && m.loser === me?.smallID(),
    );
    const by = fall === undefined ? null : hub.player(fall.player);
    const when = clock(((fall?.tick ?? at) - began) / 10);
    const age = ageName(hub.age);
    return {
      winner: null,
      how: null,
      won: false,
      title: `${me === null ? "Your people" : landOf(me)} has fallen`,
      line: `${by === null ? "Lost" : `Conquered by ${landOf(by)}`} in the ${age}, after ${when}`,
    };
  }
  const when = clock((at - began) / 10);
  const winner = hub.player(victory.player);
  const won = winner !== null && winner.smallID() === me?.smallID();
  const land = winner === null ? "A rival" : landOf(winner);
  const title = {
    conquest: `${land} rules the world`,
    voyage: `${land} has reached the stars`,
    heritage: `${land} will be remembered forever`,
    score: `${land} stands above all`,
  }[victory.how];
  const kind = {
    conquest: "conquest",
    voyage: "star voyage",
    heritage: "heritage",
    score: "score",
  }[victory.how];
  return {
    winner,
    how: victory.how,
    won,
    title,
    line: `${won ? "Victory" : "Defeat"} by ${kind} in the ${ageName(winner?.age() ?? hub.age)}, after ${when}`,
  };
}

export interface Standing {
  player: PlayerView;
  share: number;
  age: number;
  wonders: number;
  fell: Tick | null;
}

/** Civilizations by how they stand: the living first, then who lasted longest. */
export function standings(hub: PanelHub): Standing[] {
  const { game } = hub.context;
  const land = Math.max(1, game.numLandTiles());
  const fell = new Map<number, Tick>();
  for (const m of game.epoch.chronicle) {
    if (m.kind === "conquest") fell.set(m.loser, m.tick);
  }
  const winner = game.epoch.victory?.player;
  return game
    .players()
    .filter((p) => p.type() !== PlayerType.Bot && p.epoch() !== undefined)
    .map((player) => ({
      player,
      share: player.numTilesOwned() / land,
      age: player.age(),
      wonders: player.epoch()!.wonders.length,
      fell: player.isAlive() ? null : (fell.get(player.smallID()) ?? 0),
    }))
    .sort((a, b) => {
      const first = (x: typeof a) => (x.player.smallID() === winner ? 0 : 1);
      if (first(a) !== first(b)) return first(a) - first(b);
      if ((a.fell === null) !== (b.fell === null))
        return a.fell === null ? -1 : 1;
      if (a.fell !== null) return b.fell! - a.fell;
      return b.share - a.share;
    });
}
