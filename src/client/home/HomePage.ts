import type { CivId } from "@openfront/engine-api/epoch/Civs";
import type { RoomInfo, RoomSettings } from "@openfront/shared/Protocol";
import {
  MAX_HUMANS,
  OPEN_GAMES,
  openGame,
  openSettings,
} from "@openfront/shared/RoomDefaults";
import {
  html,
  LitElement,
  nothing,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { all, on, whileConnected } from "../Lifecycle";
import { civChoice } from "./CivPicker";
import { civById, civEffects, civSeal } from "./civs";
import "./Countdown";
import { SOURCE } from "./Credits";
import { NAME_MAX } from "./names";
import { loadGame } from "./Play";
import { clock, openRooms } from "./rooms";
import { worldPicture } from "./WorldPicture";
import { describeSettings, newSeed, worldName } from "./worlds";

const LOOK_EVERY_MS = 10_000;

/** The title, who you are, and the ways in. */
@customElement("hm-home")
export class HomePage extends LitElement {
  @property({ attribute: false }) name = "";
  @property({ attribute: false }) civ: CivId | null = null;
  @property({ attribute: false }) solo: RoomSettings;
  @property({ attribute: false }) busy: "play" | "private" | null = null;
  @property({ attribute: false }) hint = "";
  /** A sheet lies over the page. */
  @property({ attribute: false }) covered = false;
  /** Undefined until the first answer, null when there is none. */
  @state() private rooms: RoomInfo[] | null | undefined;
  /** Played alone when the rooms can't be reached. */
  private readonly alone = OPEN_GAMES.map((g) => openSettings(g, newSeed()));
  private seenAt = 0;
  private inView = false;
  private watching = false;
  /** Looks at the rooms now and keeps looking, or stops. */
  private watchRooms: (() => void) | null = null;

  constructor() {
    super();
    whileConnected(this, () => {
      let stop = new AbortController();
      let timer = 0;
      const look = async (signal: AbortSignal) => {
        const rooms = await openRooms(signal);
        if (signal.aborted) return;
        this.seenAt = performance.now();
        this.rooms = rooms;
        // A lobby about to start is gone before the next look: be there for it.
        const startsIn = rooms?.find((r) => r.phase === "lobby")?.startsIn ?? 0;
        const wait = startsIn > 0 ? startsIn + 500 : LOOK_EVERY_MS;
        timer = window.setTimeout(
          () => void look(signal),
          Math.min(wait, LOOK_EVERY_MS),
        );
      };
      const halt = () => {
        this.watching = false;
        stop.abort();
        clearTimeout(timer);
      };
      this.watchRooms = () => {
        const wanted = this.inView && !this.covered && !document.hidden;
        if (wanted === this.watching) return;
        halt();
        if (!wanted) return;
        this.watching = true;
        stop = new AbortController();
        void look(stop.signal);
      };
      const watch = this.watchRooms;
      const view = new IntersectionObserver((entries) => {
        this.inView = entries.at(-1)?.isIntersecting ?? false;
        watch();
      });
      void this.updateComplete.then(() => {
        const list = this.querySelector(".hm-games");
        if (this.isConnected && list !== null) view.observe(list);
      });
      return all(
        halt,
        () => view.disconnect(),
        on(document, "visibilitychange", watch),
      );
    });
  }

  protected createRenderRoot() {
    return this;
  }

  protected updated(changed: PropertyValues<this>): void {
    if (changed.has("covered")) this.watchRooms?.();
  }

  private tell(type: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(`hm-${type}`, { detail }));
  }
  private readonly soon = () => void loadGame().catch(() => {});

  render() {
    return html`<main class="hm-front">
        <header class="hm-title" data-quiet>
          <h1>Epochfront</h1>
        </header>
        ${this.who()} ${this.games()} ${this.others()}
      </main>
      ${this.foot()}`;
  }

  private who() {
    const civ = civById(this.civ);
    return html`<section class="panel hm-who" aria-label="You" data-quiet>
      <input
        class="hm-name"
        aria-label="Your name"
        placeholder="Your name"
        maxlength=${NAME_MAX}
        autocomplete="nickname"
        spellcheck="false"
        .value=${live(this.name)}
        @input=${(e: InputEvent) => {
          const field = e.target as HTMLInputElement;
          this.tell("name", field.value);
        }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
      ${civChoice(this.civ, (id) => this.tell("civ", id))}
      ${
        civ === null
          ? nothing
          : html`<p class="hm-effects">
              <span>${civEffects(civ).slice(0, -1).join(", ")}</span>
              <span>${civEffects(civ).at(-1)}</span>
            </p>`
      }
    </section>`;
  }

  /** A large game and two smaller ones to walk into, each on its map. */
  private games() {
    const { rooms } = this;
    return html`<section class="hm-games" aria-label="Open games">
        ${OPEN_GAMES.map((game) => {
          if (rooms === null) return this.card(this.alone[game], null);
          const room = rooms?.find(
            (r) => r.phase === "lobby" && openGame(r.settings) === game,
          );
          return room === undefined
            ? html`<div class="hm-game" aria-hidden="true"></div>`
            : this.card(room.settings, room);
        })}
      </section>
      ${
        rooms === null
          ? html`<p class="hm-note" role="status">
              Other players can't be reached right now, so these are solo games.
            </p>`
          : nothing
      }`;
  }

  /** Without a room it is played alone. */
  private card(s: RoomSettings, room: RoomInfo | null): TemplateResult {
    const people = room?.members.filter((m) => m.connected) ?? [];
    const startsIn = room?.startsIn ?? null;
    return html`<button
      class="hm-game"
      @pointerenter=${this.soon}
      @focus=${this.soon}
      @click=${() =>
        room === null ? this.tell("solo", s) : this.tell("room", room.id)}
    >
      ${worldPicture(s)}
      ${
        people.length === 0
          ? nothing
          : html`<span class="hm-game-people">
              <span class="flex -space-x-2">
                ${people
                  .slice(0, 4)
                  .map((m) => civSeal(civById(m.civ), "size-6"))}
              </span>
              ${people.length} of ${MAX_HUMANS}
            </span>`
      }
      <span class="hm-game-foot">
        <span class="min-w-0">
          <b>${worldName(s)}</b>
          <small>
            ${
              startsIn === null
                ? `${s.map === "generated" ? "New world, " : ""}${s.nations} rivals`
                : html`Starts in
                    <hm-countdown
                      .until=${this.seenAt + startsIn}
                    ></hm-countdown>
                    s`
            }
          </small>
        </span>
        <span class="hm-game-go">Play</span>
      </span>
    </button>`;
  }

  private others() {
    const running = this.rooms?.filter((r) => r.phase === "playing") ?? [];
    return html`${running.slice(0, 2).map(
        (room) =>
          html`<button
            class="btn hm-running"
            @click=${() => this.tell("room", room.id)}
          >
            <span class="truncate"
              >${room.name}, ${room.members.length} playing for
              ${clock(room.elapsed)}</span
            >
            <span class="hm-change">Take command</span>
          </button>`,
      )}
      ${
        this.hint === ""
          ? nothing
          : html`<p class="hm-note" role="alert">${this.hint}</p>`
      }
      <div class="hm-ways">
        <span class="hm-solo">
          <button
            class="btn"
            @pointerenter=${this.soon}
            @focus=${this.soon}
            @click=${() => this.tell("solo")}
          >
            <b>Solo</b> <small>${describeSettings(this.solo)}</small>
          </button>
          <button
            class="btn"
            aria-label="Change the solo world"
            @click=${() => this.tell("sheet", "solo")}
          >
            Change
          </button>
        </span>
        <button
          class="btn"
          ?disabled=${this.busy === "private"}
          @click=${() => this.tell("private")}
        >
          ${this.busy === "private" ? "Making a room" : "Private room"}
        </button>
        <button class="btn" @click=${() => this.tell("sheet", "join")}>
          Join with a code
        </button>
      </div>`;
  }

  private foot() {
    const open = (name: string, label: string) =>
      html`<button class="hm-ink-link" @click=${() => this.tell("sheet", name)}>
        ${label}
      </button>`;
    return html`<footer class="hm-foot" data-quiet>
      <nav>
        ${open("how", "How to play")} ${open("settings", "Settings")}
        ${open("credits", "Credits")}
      </nav>
      <p>
        © OpenFront and Contributors. Built on OpenFront, AGPL-3.0.
        <a
          class="hm-ink-link whitespace-nowrap"
          href=${SOURCE}
          target="_blank"
          rel="noopener"
          >Source code</a
        >
      </p>
    </footer>`;
  }
}
