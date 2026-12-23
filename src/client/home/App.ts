import type { CivId } from "@openfront/engine-api/epoch/Civs";
import type { RoomInfo, RoomSettings } from "@openfront/shared/Protocol";
import { RoomClose } from "@openfront/shared/RoomDefaults";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { all, on, whileConnected } from "../Lifecycle";
import { UserSettings } from "../UserSettings";
import { civPicker } from "./CivPicker";
import { civById } from "./civs";
import { credits } from "./Credits";
import "./HomePage";
import { howTo } from "./HowTo";
import { loading } from "./Loading";
import { lobby } from "./Lobby";
import "./MapLayer";
import { sheet } from "./modal";
import { cleanName, isName, suggestName } from "./names";
import { NO_ROOM, type Notice, noticeOf, type Way } from "./notices";
import { loadGame, Play } from "./Play";
import { createRoom, findRoom, nextRoom, openRooms, readCode } from "./rooms";
import { newSeed, savedSolo, saveSolo } from "./worlds";
import "./WorldForm";

export type Sheet =
  | "civ"
  | "solo"
  | "world"
  | "join"
  | "how"
  | "settings"
  | "credits";
type Place = { at: "home" } | { at: "room"; id: string };

/** What a history entry remembers besides its address. */
interface Entry {
  sheet?: Sheet;
  /** A solo game was played here. */
  solo?: boolean;
  /** Came from the home page, so leaving goes back to it. */
  inside?: boolean;
}

/** From the end screen, which goes home when nobody answers. */
const PLAY_AGAIN = "epochfront:play-again";
const RELOADED = "epochfront.reloaded";
const SEATED = "epochfront.seated";

/** The page around the game: home, lobby, loading and what went wrong. */
@customElement("ef-app")
export class App extends LitElement {
  private readonly settings = new UserSettings();
  @state() private place: Place = { at: "home" };
  @state() private sheet: Sheet | null = null;
  @state() private name = "";
  @state() private civ: CivId | null = null;
  @state() private solo: RoomSettings = savedSolo();
  @state() private play: Play | null = null;
  @state() private notice: Notice | null = null;
  /** The room as found before joining it. */
  @state() private found: RoomInfo | null = null;
  @state() private asking: "name" | "late" | "leave" | null = null;
  @state() private busy: "play" | "private" | null = null;
  @state() private hint = "";
  /** A host's changes on their way to the room. */
  private draft: RoomSettings | null = null;
  private sending = 0;
  private revealing = 0;
  /** Already sent on from a full room once, so it can't go on forever. */
  private moved = false;

  constructor() {
    super();
    const known = this.settings.username();
    this.name = known === "" ? suggestName() : known;
    this.civ = (civById(this.settings.civ())?.id as CivId | undefined) ?? null;
    whileConnected(this, () =>
      all(
        on(window, "popstate", () => this.arrive()),
        on(window, PLAY_AGAIN, (e: Event) => this.playAgain(e)),
      ),
    );
  }

  protected createRenderRoot() {
    return this;
  }

  firstUpdated(): void {
    this.arrive();
    const early = () => void loadGame().catch(() => {});
    // Safari has no requestIdleCallback.
    setTimeout(
      () => (globalThis.requestIdleCallback ?? setTimeout)(early),
      1800,
    );
  }

  // ---- Where we are ----

  private get entry(): Entry {
    return (history.state as Entry | null) ?? {};
  }

  private arrive(): void {
    const { play } = this;
    if (play !== null && (play.playing || play.step !== null)) {
      // Back, in the middle of a game: ask before throwing it away.
      const here = location.pathname;
      const mine = play.request.kind === "room" ? `/r/${play.request.id}` : "/";
      const entry: Entry = { solo: play.request.kind === "solo", inside: true };
      if (here !== mine || (this.entry.solo ?? false) !== entry.solo) {
        history.pushState(entry, "", mine);
        this.asking = "leave";
      }
      return;
    }
    this.sheet = this.entry.sheet ?? null;
    const [, id] = /^\/r\/([A-Za-z0-9]+)\/?$/.exec(location.pathname) ?? [];
    if (id === undefined) {
      this.drop();
      this.place = { at: "home" };
      if (location.pathname !== "/") history.replaceState({}, "", "/");
      document.title = "Epochfront";
      return;
    }
    if (this.place.at === "room" && this.place.id === id) return;
    this.drop();
    this.place = { at: "room", id };
    void this.enterRoom(id);
  }

  private go(path: string, entry: Entry = {}): void {
    history.pushState({ inside: true, ...entry }, "", path);
    this.arrive();
  }

  private goHome(): void {
    this.drop();
    sessionStorage.removeItem(SEATED);
    this.place = { at: "home" };
    if (this.entry.inside === true) history.back();
    else {
      history.replaceState({}, "", "/");
      this.arrive();
    }
  }

  private openSheet(name: Sheet): void {
    history.pushState({ ...this.entry, sheet: name }, "");
    this.sheet = name;
    this.draft = null;
  }

  private readonly closeSheet = (): void => {
    this.sheet = null;
    this.hint = "";
    if (this.entry.sheet !== undefined) history.back();
  };

  /** Forgets the game or room we were in. */
  private drop(): void {
    clearTimeout(this.revealing);
    this.revealing = 0;
    this.play?.leave();
    this.play = null;
    this.notice = null;
    this.found = null;
    this.asking = null;
    this.busy = null;
  }

  // ---- Who we are ----

  private setName(raw: string): void {
    this.name = cleanName(raw);
    if (isName(this.name)) this.settings.setUsername(this.name.trim());
  }

  private settleName(): string {
    if (!isName(this.name)) this.name = suggestName();
    this.name = this.name.trim();
    this.settings.setUsername(this.name);
    return this.name;
  }

  private setCiv(civ: CivId | null): void {
    this.civ = civ;
    this.settings.setCiv(civ);
    this.play?.setCiv(civ);
  }

  // ---- Ways in ----

  private startSolo(): void {
    const name = this.settleName();
    saveSolo(this.solo);
    const entry: Entry = { solo: true, inside: true };
    if (this.entry.sheet === undefined) history.pushState(entry, "", "/");
    else history.replaceState(entry, "", "/");
    this.sheet = null;
    const { civ, solo: settings } = this;
    this.drop();
    this.launch({ kind: "solo", settings, name, civ });
    // Next time, somewhere new.
    this.solo = { ...settings, world: { ...settings.world, seed: newSeed() } };
  }

  /** The same game in a new world, and with the same people. */
  private playAgain(e: Event): void {
    const request = this.play?.request;
    if (request === undefined) return;
    e.preventDefault();
    if (request.kind === "room") return void this.goOn(request.id);
    const { settings } = request;
    const world = { ...settings.world, seed: newSeed() };
    this.drop();
    this.launch({ ...request, settings: { ...settings, world } });
  }

  private async goOn(id: string): Promise<void> {
    const { play } = this;
    const open = this.found?.open === true;
    const next = open ? null : await nextRoom(id);
    if (this.play !== play) return;
    this.drop();
    this.place = { at: "home" };
    history.replaceState(this.entry, "", next === null ? "/" : `/r/${next}`);
    this.arrive();
    if (open) return void this.playOpen();
    if (next === null) this.hint = "The next room couldn't be made. Try again.";
  }

  private async playOpen(): Promise<void> {
    if (this.busy !== null) return;
    this.busy = "play";
    this.settleName();
    const rooms = await openRooms(AbortSignal.timeout(8000));
    if (this.busy !== "play") return;
    this.busy = null;
    const lobby = rooms?.find((r) => r.phase === "lobby");
    if (lobby === undefined) {
      this.hint =
        "The rooms can't be reached right now. Solo works without them.";
      return;
    }
    this.go(`/r/${lobby.id}`);
  }

  private async openPrivate(): Promise<void> {
    if (this.busy !== null) return;
    this.busy = "private";
    const name = this.settleName();
    const { solo } = this;
    const made = await createRoom(
      { ...solo, world: { ...solo.world, seed: newSeed() } },
      `${name}'s world`,
    );
    if (this.busy !== "private") return;
    this.busy = null;
    if (made === null || made === "slow") {
      this.hint =
        made === "slow"
          ? "That's a lot of rooms at once. Wait a minute, then try again."
          : "A room couldn't be made right now. Try again in a moment.";
      return;
    }
    this.go(`/r/${made.id}`);
  }

  private joinCode(text: string): void {
    const id = readCode(text);
    if (id === null) {
      this.hint = "A code has 8 letters and digits. The whole link works too.";
      return;
    }
    this.hint = "";
    this.settleName();
    this.sheet = null;
    history.replaceState({ inside: true }, "", `/r/${id}`);
    this.arrive();
  }

  /** `sure`: they already said they want in. */
  private async enterRoom(
    id: string,
    sure = sessionStorage.getItem(SEATED) === id,
  ): Promise<void> {
    const room = await findRoom(id);
    if (this.place.at !== "room" || this.place.id !== id) return;
    if (room === "missing") {
      this.notice = NO_ROOM;
      return;
    }
    if (room === null) {
      this.notice = noticeOf({ code: 0, message: "" });
      return;
    }
    if (room.phase === "over") {
      this.notice = noticeOf({ code: RoomClose.Over, message: "" });
      return;
    }
    this.found = room;
    document.title = `${room.name} · Epochfront`;
    if (this.settings.username() === "") this.asking = "name";
    else if (room.phase === "playing" && !sure) this.asking = "late";
    else this.join(id, room.phase === "playing");
  }

  private join(id: string, late: boolean): void {
    this.asking = null;
    this.launch({
      kind: "room",
      id,
      token: this.settings.token(),
      name: this.settleName(),
      civ: this.civ,
      late,
    });
  }

  private launch(request: Play["request"]): void {
    const play: Play = new Play(
      request,
      () => {
        if (this.play === play) this.changed(play);
      },
      () => {
        if (this.play !== play) return;
        this.play = null;
        this.goHome();
      },
    );
    this.play = play;
  }

  private changed(play: Play): void {
    const { failure } = play;
    if (failure?.code === RoomClose.Full && this.found?.open && !this.moved) {
      // The open room filled up on our way in; there is always another.
      this.moved = true;
      this.drop();
      this.place = { at: "home" };
      history.replaceState({}, "", "/");
      void this.playOpen();
      return;
    }
    if (play.failure !== null && this.notice === null) {
      if (play.failure.code === RoomClose.Version && this.reloadOnce()) return;
      this.notice = noticeOf(play.failure);
      play.leave();
    }
    if (play.step !== null && this.sheet !== null) this.closeSheet();
    if (play.playing && this.revealing === 0) {
      sessionStorage.removeItem(RELOADED);
      if (play.request.kind === "room") {
        sessionStorage.setItem(SEATED, play.request.id);
      }
      this.revealing = window.setTimeout(() => {
        this.revealing = -1;
        this.requestUpdate();
      }, 1300);
    }
    this.requestUpdate();
  }

  /** One reload fetches the new build; a second would be a loop. */
  private reloadOnce(): boolean {
    if (sessionStorage.getItem(RELOADED) !== null) return false;
    sessionStorage.setItem(RELOADED, "1");
    location.reload();
    return true;
  }

  private take(way: Way): void {
    const { play, place } = this;
    const failure = play?.failure;
    if (way === "slow") this.settings.allowSlowDrawing();
    if (way === "again" || way === "slow") {
      if (failure?.code === RoomClose.Version) return location.reload();
      this.drop();
      if (play?.request.kind === "solo") this.launch(play.request);
      else if (place.at === "room") void this.enterRoom(place.id, true);
      return;
    }
    this.drop();
    history.replaceState({}, "", "/");
    this.arrive();
    if (way === "solo") this.startSolo();
    if (way === "open") void this.playOpen();
  }

  // ---- What is shown ----

  render() {
    const { play } = this;
    const inGame =
      play !== null &&
      play.failure === null &&
      (play.step !== null || play.playing);
    return html`${inGame ? nothing : this.page()}
    ${
      inGame && this.revealing !== -1
        ? loading({
            civ: civById(play.civ),
            step: play.step ?? "code",
            caughtUp: play.caughtUp,
            late:
              play.request.kind === "room" && play.request.late
                ? (this.found?.name ?? "This world")
                : null,
            leaving: play.playing,
            onLeave: () => this.goHome(),
          })
        : nothing
    }
    ${this.sheets()} ${this.questions()}`;
  }

  private page() {
    const { place } = this;
    return html`<div class="hm-page">
      <ef-map .civ=${this.play?.civ ?? this.civ}></ef-map>
      ${
        place.at === "home"
          ? html`<hm-home
              .name=${this.name}
              .civ=${this.civ}
              .solo=${this.solo}
              .busy=${this.busy}
              .hint=${this.sheet === null ? this.hint : ""}
              .covered=${this.sheet !== null}
              @hm-name=${(e: CustomEvent<string>) => this.setName(e.detail)}
              @hm-play=${() => {
                this.moved = false;
                void this.playOpen();
              }}
              @hm-solo=${() => this.startSolo()}
              @hm-private=${() => this.openPrivate()}
              @hm-room=${(e: CustomEvent<string>) => this.go(`/r/${e.detail}`)}
              @hm-sheet=${(e: CustomEvent<Sheet>) => this.openSheet(e.detail)}
            ></hm-home>`
          : lobby({
              play: this.play,
              found: this.found,
              sheet: (name) => this.openSheet(name),
              leave: () => this.goHome(),
            })
      }
    </div>`;
  }

  private sheets() {
    const close = this.closeSheet;
    switch (this.sheet) {
      case "civ": {
        const taken = new Map(
          this.play?.room?.members
            .filter((m) => m.civ !== null && m.clientID !== this.play?.you)
            .map((m) => [m.civ!, m.username]),
        );
        return civPicker({
          chosen: this.play?.civ ?? (this.play?.room ? null : this.civ),
          taken,
          pick: (civ) => this.setCiv(civ),
          close,
        });
      }
      case "solo": {
        const start = () => this.startSolo();
        return sheet({
          title: "Solo world",
          width: "max-w-2xl",
          onClose: close,
          body: html`<hm-world-form
            .value=${this.solo}
            @change=${(e: CustomEvent<RoomSettings>) => {
              if (typeof e.detail !== "object") return;
              this.solo = e.detail;
              saveSolo(this.solo);
            }}
          ></hm-world-form>`,
          foot: html`<button class="btn btn-quiet" @click=${close}>Done</button>
            <button class="btn btn-main min-w-28" @click=${start}>
              Start
            </button>`,
        });
      }
      case "world": {
        const room = this.play?.room;
        if (room === undefined || room === null) return nothing;
        this.draft ??= room.settings;
        return sheet({
          title: "Change the world",
          width: "max-w-2xl",
          onClose: close,
          body: html`<hm-world-form
            .value=${this.draft}
            @change=${(e: CustomEvent<RoomSettings>) => {
              if (typeof e.detail !== "object") return;
              this.draft = e.detail;
              // A slider would otherwise send every step it passes.
              clearTimeout(this.sending);
              this.sending = window.setTimeout(
                () => this.play?.setSettings(e.detail),
                250,
              );
            }}
          ></hm-world-form>`,
          foot: html`<button class="btn btn-main" @click=${close}>
            Done
          </button>`,
        });
      }
      case "join": {
        const submit = (e: SubmitEvent) => {
          e.preventDefault();
          const form = new FormData(e.target as HTMLFormElement);
          this.joinCode(String(form.get("code")));
        };
        return sheet({
          title: "Join with a code",
          width: "max-w-sm",
          onClose: close,
          body: html`<form class="flex gap-2" @submit=${submit}>
              <input
                class="field min-w-0 flex-1 text-lg"
                name="code"
                aria-label="Room code or link"
                placeholder="Code or link"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                autofocus
              />
              <button class="btn btn-main">Join</button>
            </form>
            ${
              this.hint === ""
                ? nothing
                : html`<p class="mt-2.5 text-sm text-warn" role="alert">
                    ${this.hint}
                  </p>`
            }`,
        });
      }
      case "how":
        return howTo(close);
      case "credits":
        return credits(close);
      case "settings":
        void import("../hud/Settings");
        return sheet({
          title: "Settings",
          width: "max-w-2xl",
          onClose: close,
          body: html`<ef-settings></ef-settings>`,
        });
      default:
        return nothing;
    }
  }

  private questions() {
    const { play, notice, place, found } = this;
    if (notice !== null) {
      return sheet({
        title: notice.title,
        width: "max-w-md",
        bare: true,
        onClose: () => this.goHome(),
        body: html`<p class="leading-snug">${notice.text}</p>`,
        foot: html`<button class="btn btn-quiet" @click=${() => this.goHome()}>
            Home
          </button>
          ${[...notice.ways]
            .reverse()
            .map(
              ([way, label], i, all) =>
                html`<button
                  class="btn ${i === all.length - 1 ? "btn-main" : ""}"
                  ?autofocus=${i === all.length - 1}
                  @click=${() => this.take(way)}
                >
                  ${label}
                </button>`,
            )}`,
      });
    }
    const stay = () => (this.asking = null);
    if (this.asking === "leave" && play !== null) {
      return sheet({
        title: "Leave this game?",
        width: "max-w-md",
        bare: true,
        onClose: stay,
        body: html`<p class="leading-snug">
          ${
            play.request.kind === "solo"
              ? "This world exists only on this page, so it ends when you leave."
              : "The AI leads your nation while you're away. The same link brings you back."
          }
        </p>`,
        foot: html`<button class="btn btn-quiet" @click=${() => this.goHome()}>
            Leave
          </button>
          <button class="btn btn-main" autofocus @click=${stay}>
            Keep playing
          </button>`,
      });
    }
    if (place.at !== "room" || found === null) return nothing;
    if (this.asking === "name") {
      return sheet({
        title: found.name,
        width: "max-w-md",
        bare: true,
        onClose: () => this.goHome(),
        body: html`<form
          id="hm-who"
          @submit=${(e: SubmitEvent) => {
            e.preventDefault();
            this.settleName();
            if (found.phase === "playing") this.asking = "late";
            else this.join(place.id, false);
          }}
        >
          <label class="hm-label mb-1.5 block" for="hm-who-name">
            What should the others call you?
          </label>
          <input
            id="hm-who-name"
            class="field w-full text-lg"
            maxlength="20"
            autocomplete="nickname"
            autofocus
            .value=${this.name}
            @focus=${(e: FocusEvent) => (e.target as HTMLInputElement).select()}
            @input=${(e: InputEvent) =>
              this.setName((e.target as HTMLInputElement).value)}
          />
        </form>`,
        foot: html`<button class="btn btn-quiet" @click=${() => this.goHome()}>
            Home
          </button>
          <button class="btn btn-main" form="hm-who">Join the room</button>`,
      });
    }
    if (this.asking === "late") {
      const people = found.members.filter((m) => m.connected).length;
      return sheet({
        title: `${found.name} is already under way`,
        width: "max-w-md",
        bare: true,
        onClose: () => this.goHome(),
        body: html`<p class="leading-snug">
          ${
            people === 0
              ? "Nobody is there right now, so the world is standing still."
              : people === 1
                ? "One player is in it."
                : `${people} players are in it.`
          }
          You take command of a nation the AI has been leading. What you missed,
          ${minutes(found.elapsed)}, plays out first, in moments.
        </p>`,
        foot: html`<button class="btn btn-quiet" @click=${() => this.goHome()}>
            Home
          </button>
          <button
            class="btn btn-main"
            autofocus
            @click=${() => this.join(place.id, true)}
          >
            Take command
          </button>`,
      });
    }
    return nothing;
  }
}

function minutes(seconds: number): string {
  const n = Math.max(1, Math.round(seconds / 60));
  return n === 1 ? "about a minute" : `${n} minutes`;
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-app": App;
  }
}
