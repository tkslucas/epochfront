import type { CivId } from "@openfront/engine-api/epoch/Civs";
import type { RoomSettings } from "@openfront/shared/Protocol";
import type { Controller } from "../Controller";
import { mountHud, showLink } from "../hud";
import type { Cleanup } from "../Lifecycle";
import { mountPanels } from "../panels";
import { type GameContext, Session, type SessionHandlers } from "../Session";
import { soloStart } from "../solo";
import type { Seat } from "../Transport";

/* Everything a game needs. Heavy, so the home page only ever import()s it. */

type Mounted = { controllers: Controller[]; unmount: Cleanup };

function mountAll(context: GameContext): Mounted {
  const parts: Mounted[] = [mountHud(context), mountPanels(context)];
  return {
    controllers: parts.flatMap((p) => p.controllers),
    unmount: () => {
      for (const p of parts.reverse()) p.unmount();
    },
  };
}

/** The simulation's code, so that it is here when a game starts. */
export const fetchAhead = (): Promise<unknown> =>
  import("@openfront/engine/worker/Worker.worker?worker&inline").catch(
    () => {},
  );

export function openSession(
  seat: Seat,
  handlers: Omit<SessionHandlers, "mountHud">,
): Session {
  return new Session(seat, {
    ...handlers,
    mountHud: mountAll,
    onLink: (up) => {
      showLink(up);
      handlers.onLink?.(up);
    },
  });
}

export const soloSeat = (
  settings: RoomSettings,
  username: string,
  civ: CivId | null,
): Seat => ({ kind: "solo", start: soloStart(settings, username, civ) });

export type { Seat, Session };
