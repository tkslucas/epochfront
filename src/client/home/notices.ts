import { RoomClose } from "@openfront/shared/RoomDefaults";
import type { Failure } from "./Play";

export type Way = "again" | "open" | "solo" | "home" | "slow";

export interface Notice {
  title: string;
  text: string;
  ways: readonly [Way, string][];
}

/** Why a room can't be entered or a game went on without us, and what next. */
export function noticeOf(f: Failure): Notice {
  if (f.graphics !== undefined) return noGraphics(f.graphics);
  switch (f.code) {
    case RoomClose.Full:
      return {
        title: "This room is full",
        text: "Every seat is taken. The open room always has space, or you can start a world of your own.",
        ways: [
          ["open", "Play in the open room"],
          ["again", "Try again"],
        ],
      };
    case RoomClose.Over:
      return {
        title: "This game is over",
        text: "Its history is written. There is always another world.",
        ways: [
          ["open", "Play in the open room"],
          ["solo", "Play solo"],
        ],
      };
    case RoomClose.Replaced:
      return {
        title: "You're playing in another tab",
        text: "A room keeps one seat for each player, and the other tab has yours.",
        ways: [["again", "Play here instead"]],
      };
    case RoomClose.Version:
      return {
        title: "There's a newer version",
        text: "This page and the room come from different versions of the game. Reload the page to get the new one.",
        ways: [["again", "Reload"]],
      };
    case RoomClose.Bad:
      return {
        title: "The room closed the connection",
        text: "Something this page sent didn't make sense to it. Joining again usually settles it.",
        ways: [["again", "Join again"]],
      };
    case 0:
      return {
        title: "The connection is gone",
        text: "The room can't be reached. If your network is back, you can pick up where you left off.",
        ways: [
          ["again", "Try again"],
          ["solo", "Play solo"],
        ],
      };
    default:
      return {
        title: f.message,
        text: f.detail ?? "",
        ways: [["again", "Try again"]],
      };
  }
}

function noGraphics(status: string): Notice {
  switch (status) {
    case "software":
      return {
        title: "Your graphics card is switched off",
        text: "This browser draws without it, which is slow for a moving map. Turn on hardware acceleration in the browser's settings and restart it, or play anyway in the flat view.",
        ways: [
          ["again", "Try again"],
          ["slow", "Play anyway"],
        ],
      };
    case "blocked":
      return {
        title: "The browser has switched off 3D here",
        text: "It does that after trouble with the graphics card. Restart the browser and the map works again.",
        ways: [["again", "Try again"]],
      };
    default:
      return {
        title: "This browser can't draw the map",
        text: "The game needs WebGL 2, which every current browser has. Update this one, or open the game in another.",
        ways: [["again", "Try again"]],
      };
  }
}

export const NO_ROOM: Notice = {
  title: "There's no room here",
  text: "The code may be mistyped, or the room has closed: empty rooms are cleared after half an hour.",
  ways: [
    ["open", "Play in the open room"],
    ["solo", "Play solo"],
  ],
};
