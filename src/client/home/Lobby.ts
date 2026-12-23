import { pathDef } from "@openfront/engine-api/epoch/Paths";
import type {
  Member,
  RoomInfo,
  RoomSettings,
} from "@openfront/shared/Protocol";
import { MAX_HUMANS } from "@openfront/shared/RoomDefaults";
import { html, nothing, type TemplateResult } from "lit";
import type { Sheet } from "./App";
import { civById, civEffects, civSeal } from "./civs";
import "./CopyLink";
import "./Countdown";
import { icon } from "./icon";
import type { Play } from "./Play";
import {
  DIFFICULTY_NAMES,
  KIND_NAMES,
  mapName,
  mapThumbnail,
  SIZE_NAMES,
  SPEED_NAMES,
} from "./worlds";

export interface LobbyOptions {
  play: Play | null;
  /** The room as it was before joining. */
  found: RoomInfo | null;
  sheet(name: Sheet): void;
  leave(): void;
}

/** A room before its game begins. */
export function lobby(o: LobbyOptions): TemplateResult {
  const { play } = o;
  const room = play?.room ?? o.found;
  return html`<main class="hm-front hm-front-lobby">
    <header class="hm-wordmark" data-quiet>
      <button class="hm-ink-link" @click=${o.leave}>Epochfront</button>
    </header>
    <div class="panel hm-card hm-card-lobby">
      ${
        room === null
          ? html`<p class="py-10 text-center text-paper-dim">
              Finding the room
            </p>`
          : inside(o, room)
      }
    </div>
  </main>`;
}

function inside(o: LobbyOptions, room: RoomInfo): TemplateResult {
  const { play } = o;
  const joined = (play?.room ?? null) !== null;
  const host = room.members.find((m) => m.clientID === room.host);
  const isHost = play?.isHost === true;
  return html`<div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <h1 class="font-title text-3xl leading-tight">${room.name}</h1>
        <p class="text-paper-dim">
          ${
            room.open
              ? "Open to everyone"
              : html`Private, code
                  <span class="font-bold tracking-wider text-paper select-text"
                    >${room.id}</span
                  >`
          }
        </p>
      </div>
      <hm-copy-link .code=${room.id}></hm-copy-link>
    </div>

    ${
      play !== null && !play.up
        ? html`<p class="hm-banner" role="status">
            Connection lost. Trying to get back in.
          </p>`
        : nothing
    }

    <ul class="hm-members scroll-thin">
      ${room.members.map((m) => memberRow(m, room, play?.you ?? null, o))}
    </ul>
    <p class="mt-2 text-sm text-paper-dim">
      ${room.members.length} of ${MAX_HUMANS} seats taken.
      ${
        room.settings.nations === 0
          ? "No AI nations in this world."
          : `The AI leads ${room.settings.nations} more ${room.settings.nations === 1 ? "nation" : "nations"}.`
      }
    </p>

    <div class="hairline my-4"></div>
    ${world(room.settings, isHost ? () => o.sheet("world") : null)}
    <div class="hairline my-4"></div>

    <div class="flex items-center gap-3">
      <div class="min-w-0 flex-1" role="status">
        ${
          play !== null && play.startsAt !== null
            ? html`<p class="text-paper-dim">Starts in</p>
                <p class="font-title text-3xl leading-none">
                  <hm-countdown .until=${play.startsAt}></hm-countdown>
                  <span class="text-xl">seconds</span>
                </p>`
            : html`<p class="leading-snug text-paper-dim">
                ${
                  !joined
                    ? "Taking a seat"
                    : isHost
                      ? "Start when everyone is here."
                      : `${host?.username ?? "The host"} starts the game.`
                }
              </p>`
        }
      </div>
      <button class="btn btn-quiet" @click=${o.leave}>Leave</button>
      ${
        isHost
          ? html`<button
              class="btn btn-main min-h-11 px-5 text-lg"
              @click=${() => play!.begin()}
            >
              Start now
            </button>`
          : nothing
      }
    </div>`;
}

function memberRow(
  m: Member,
  room: RoomInfo,
  you: string | null,
  o: LobbyOptions,
): TemplateResult {
  const civ = civById(m.civ);
  const mine = m.clientID === you;
  const content = html`${civSeal(civ, "size-10")}
    <span class="min-w-0 flex-1 text-left">
      <span class="flex items-center gap-1.5 leading-tight">
        <span class="truncate font-bold">${m.username}</span>
        ${mine ? html`<span class="text-sm text-paper-dim">you</span>` : nothing}
        ${
          m.clientID === room.host
            ? html`<span class="text-gold" title="Host"
                >${icon("crown", "size-4")}</span
              >`
            : nothing
        }
      </span>
      <span class="block truncate text-sm text-paper-dim">
        ${
          !m.connected
            ? "Reconnecting"
            : civ === null
              ? "Choosing a country"
              : mine
                ? `${civ.name}: ${civEffects(civ).join(", ")}`
                : `${civ.name}, ${pathDef(civ.path).name.toLowerCase()}`
        }
      </span>
    </span>`;
  return mine
    ? html`<li>
        <button class="hm-member hm-member-me" @click=${() => o.sheet("civ")}>
          ${content}<span class="hm-change">Change</span>
        </button>
      </li>`
    : html`<li class="hm-member ${m.connected ? "" : "opacity-55"}">
        ${content}
      </li>`;
}

function world(s: RoomSettings, change: (() => void) | null): TemplateResult {
  const made = s.map === "generated";
  const facts = [
    ...(made ? [SIZE_NAMES[s.world.size]] : []),
    DIFFICULTY_NAMES[s.difficulty],
    `${SPEED_NAMES[s.speed]} speed`,
    s.fog ? "Unexplored" : "Revealed",
  ];
  return html`<div class="flex items-center gap-3">
    ${
      made
        ? html`<span class="hm-world-mark">${icon("world", "size-6")}</span>`
        : html`<img
            class="hm-world-mark"
            src=${mapThumbnail(s.map as never)}
            alt=""
          />`
    }
    <div class="min-w-0 flex-1">
      <p class="font-bold leading-tight">
        ${made ? KIND_NAMES[s.world.kind] : mapName(s.map as never)}
      </p>
      <p class="text-sm text-paper-dim">${facts.join(" · ")}</p>
    </div>
    ${
      change === null
        ? nothing
        : html`<button class="btn" @click=${change}>Change</button>`
    }
  </div>`;
}
