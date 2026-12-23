import { AGES } from "@openfront/engine-api/epoch/Ages";
import type { CivId } from "@openfront/engine-api/epoch/Civs";
import type { RoomInfo, RoomSettings } from "@openfront/shared/Protocol";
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
import { civById, civEffects, civSeal } from "./civs";
import "./Countdown";
import { SOURCE } from "./Credits";
import { icon } from "./icon";
import type { AgeShown } from "./MapLayer";
import { NAME_MAX } from "./names";
import { loadGame } from "./Play";
import { clock, openRooms } from "./rooms";
import { describeSettings } from "./worlds";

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
  @state() private shown: AgeShown | null = null;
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
        const list = this.querySelector(".hm-present");
        if (this.isConnected && list !== null) view.observe(list);
      });
      return all(
        halt,
        () => view.disconnect(),
        on(document, "visibilitychange", watch),
        on(document, "ef-age", (e: CustomEvent<AgeShown>) => {
          this.shown = e.detail;
        }),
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
          <p>Take one people from the first fire to the stars.</p>
        </header>
        <div class="panel hm-card">
          ${this.who()}
          <div class="hairline my-4"></div>
          ${this.ways()}
        </div>
      </main>
      ${this.ages()} ${this.foot()}`;
  }

  private who() {
    const civ = civById(this.civ);
    return html`<div class="flex items-center gap-3">
        <button
          class="hm-seal-button"
          aria-label=${
            civ === null
              ? "Choose your people"
              : `${civ.name}. Choose another people`
          }
          @click=${() => this.tell("sheet", "civ")}
        >
          ${civSeal(civ, "size-14")}
        </button>
        <div class="min-w-0 flex-1">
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
          <button class="hm-people" @click=${() => this.tell("sheet", "civ")}>
            <span class="truncate"
              >${
                civ === null
                  ? "leads a people drawn by lot"
                  : `leads ${civ.name}`
              }</span
            >
            <span class="hm-change">Change</span>
          </button>
        </div>
      </div>
      ${
        civ === null
          ? nothing
          : html`<p class="hm-effects">
              <i>${civ.trait}</i> ${civEffects(civ).join(", ")}
            </p>`
      }`;
  }

  private ways() {
    const lobby = this.rooms?.find((r) => r.phase === "lobby");
    const running = this.rooms?.filter((r) => r.phase === "playing") ?? [];
    return html`<button
        class="btn btn-main hm-play"
        ?disabled=${this.busy === "play"}
        @pointerenter=${this.soon}
        @focus=${this.soon}
        @click=${() => this.tell("play")}
      >
        <span>${this.busy === "play" ? "Joining" : "Play"}</span>
        ${
          lobby === undefined || lobby.startsIn === null
            ? nothing
            : html`<small
                >starts in
                <hm-countdown
                  .until=${this.seenAt + lobby.startsIn}
                ></hm-countdown>
                s</small
              >`
        }
      </button>
      <div class="hm-present">${this.present(lobby)}</div>
      ${running.slice(0, 2).map(
        (room) =>
          html`<button
            class="hm-running"
            @click=${() => this.tell("room", room.id)}
          >
            <span class="truncate"
              >${room.name}, ${room.members.length} playing for
              ${clock(room.elapsed)}</span
            >
            <span class="hm-change">Take command</span>
          </button>`,
      )}
      <div class="mt-3 flex items-stretch gap-2">
        <button
          class="btn hm-solo"
          @pointerenter=${this.soon}
          @focus=${this.soon}
          @click=${() => this.tell("solo")}
        >
          <span>Solo</span>
          <small>${describeSettings(this.solo)}</small>
        </button>
        <button
          class="btn px-3"
          aria-label="Change the solo world"
          @click=${() => this.tell("sheet", "solo")}
        >
          Change
        </button>
      </div>
      ${
        this.hint === ""
          ? nothing
          : html`<p class="mt-3 text-sm text-warn" role="alert">
              ${this.hint}
            </p>`
      }
      <div class="mt-3 -mb-1 grid grid-cols-2 gap-2">
        <button
          class="btn btn-quiet"
          ?disabled=${this.busy === "private"}
          @click=${() => this.tell("private")}
        >
          ${this.busy === "private" ? "Making a room" : "Private room"}
        </button>
        <button
          class="btn btn-quiet"
          @click=${() => this.tell("sheet", "join")}
        >
          Join with a code
        </button>
      </div>`;
  }

  /** Who is waiting in the open room. */
  private present(lobby: RoomInfo | undefined): TemplateResult | string {
    if (this.rooms === undefined) return "Looking for players";
    if (lobby === undefined) {
      return "The rooms can't be reached right now. Solo works without them.";
    }
    const people = lobby.members.filter((m) => m.connected);
    if (people.length === 0) {
      return "You'd be the first here. The AI leads the other nations.";
    }
    const names = people.slice(0, 2).map((m) => m.username);
    const more = people.length - names.length;
    if (more > 0) names.push(`${more} more`);
    const list = new Intl.ListFormat("en", { type: "conjunction" }).format(
      names,
    );
    return html`<span class="flex shrink-0 -space-x-2">
        ${people.slice(0, 4).map((m) => civSeal(civById(m.civ), "size-6"))}
      </span>
      <span class="truncate"
        >${list} ${people.length === 1 ? "is" : "are"} waiting</span
      >`;
  }

  /** What is passing on the map behind. */
  private ages() {
    const { shown } = this;
    if (shown === null) return nothing;
    const age = AGES[shown.age];
    return html`<aside class="hm-ages" aria-hidden="true" data-quiet>
      <p class="hm-age-name">${age.name}</p>
      <p class="hm-age-line">${age.line}</p>
      <ol>
        ${AGES.map(
          (a, i) =>
            html`<li class=${i <= shown.age ? "on" : ""}>
              ${icon(a.icon, "size-[1.15rem]")}
            </li>`,
        )}
      </ol>
    </aside>`;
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
