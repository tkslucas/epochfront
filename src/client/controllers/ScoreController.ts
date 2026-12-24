import type { Moment } from "@openfront/engine-api/epoch/State";
import { PlayerType } from "@openfront/engine-api/game/GameTypes";
import type { EventBus } from "@openfront/shared/EventBus";
import type { Controller } from "../Controller";
import { all, type Cleanup, on } from "../Lifecycle";
import type { AudioMixer } from "../sound/AudioMixer";
import { type CueName, duckFor } from "../sound/Cues";
import type { Turn } from "../sound/music/Jukebox";
import { Music } from "../sound/music/Music";
import { playlistFor } from "../sound/music/pieces";
import { WarWatch } from "../sound/music/WarWatch";
import { PlayCueEvent, type SoundEffect } from "../sound/Sounds";
import type { GameView, PlayerView } from "../view";

/** Loudest news first: one tick plays one cue. */
const NEWS: readonly CueName[] = [
  "victory",
  "defeat",
  "age-space",
  "age-modern",
  "age-renaissance",
  "age-medieval",
  "wonder_built",
  "golden_age",
  "countdown",
  "voyage",
  "wonder_taken",
  "wonder_lost",
  "conquest",
  "alarm",
  "landmark",
  "wonder_started",
  "eureka",
  "tech",
  "village",
  "resource",
];

/** What learning each age sounds like. Nobody learns the first. */
const AGE_CUES: readonly (CueName | null)[] = [
  null,
  "age-medieval",
  "age-renaissance",
  "age-modern",
  "age-space",
];

/** Answers to the player's own hand, which must not wait for a download. */
const PROMPT: readonly SoundEffect[] = [
  "click",
  "open",
  "close",
  "deny",
  "place",
];

/** Leaves room for the age's cue to be heard on its own. */
const NEW_AGE: Turn = { fade: 2.5, pause: 6.5 };
const TO_WAR: Turn = { fade: 3, pause: 1.5 };
const TO_PEACE: Turn = { fade: 6, pause: 10 };

/** Plays the soundtrack to the game: its age, how it is going, its news. */
export class ScoreController implements Controller {
  private readonly music = new Music();
  private readonly watch = new WarWatch();
  private war = false;
  private age = 0;
  /** Whoever is counting down to a victory by star or by wonder. */
  private readonly closing = new Set<number>();
  private over = false;

  constructor(
    private readonly game: GameView,
    private readonly bus: EventBus,
    private readonly mixer: AudioMixer,
    /** False while catching up, when news is old. */
    private readonly live: () => boolean,
  ) {}

  init(): Cleanup {
    const level = () => this.music.setLevel(this.mixer.level("music"));
    const wake = () => {
      this.music.wake();
      this.mixer.prepare(PROMPT);
    };
    level();
    this.music.turnTo(playlistFor(this.age, this.war), NEW_AGE);
    if (navigator.userActivation?.hasBeenActive === true) wake();
    return all(
      () => this.music.dispose(),
      this.mixer.onChange(level),
      this.bus.on(PlayCueEvent, (e) => this.cue(e.cue)),
      on(document, "pointerdown", wake, { capture: true }),
      on(document, "keydown", wake, { capture: true }),
      on(document, "click", (e) => {
        const button = (e.target as Element | null)?.closest?.("button, a");
        if (button) this.mixer.play("click");
      }),
    );
  }

  tick(): void {
    const { epoch } = this.game;
    const me = this.game.myPlayer();
    const id = me?.smallID() ?? -1;
    const news = new Set<CueName>();
    for (const m of epoch.moments) {
      const cue = this.hear(m, id);
      if (cue !== null) news.add(cue);
    }
    for (const f of epoch.changedFeatures) {
      if (f.kind === "resource" && f.owner === id && epoch.shows(f)) {
        news.add("resource");
      }
    }
    const end = this.ending(me);
    if (end !== null) news.add(end);
    const age = me?.age() ?? 0;
    const learned = age > this.age ? AGE_CUES[age] : null;
    if (learned) news.add(learned);
    const cue = NEWS.find((name) => news.has(name));
    if (cue !== undefined && this.live()) this.cue(cue);

    const war = this.watch.watch(this.heat(me), performance.now() / 1000);
    const turn = age !== this.age ? NEW_AGE : war ? TO_WAR : TO_PEACE;
    if (age === this.age && war === this.war) return;
    this.age = age;
    this.war = war;
    this.music.turnTo(playlistFor(age, war), turn);
  }

  private cue(name: CueName): void {
    // Before a gesture nothing sounds, and it would be stale after one.
    if (navigator.userActivation?.hasBeenActive === false) return;
    this.mixer.play(name);
    this.music.duck(duckFor(name));
  }

  private hear(m: Moment, me: number): CueName | null {
    const mine = m.player === me;
    switch (m.kind) {
      case "voyage_countdown":
      case "heritage_countdown":
        this.closing.add(m.player);
        return mine ? "countdown" : "alarm";
      case "voyage_failed":
      case "heritage_failed":
        this.closing.delete(m.player);
        return mine ? "wonder_lost" : null;
      case "wonder_taken":
        return mine ? "wonder_taken" : m.from === me ? "wonder_lost" : null;
    }
    if (!mine) return null;
    switch (m.kind) {
      case "edict":
        return "golden_age";
      case "wonder_fallen":
        return "wonder_lost";
      case "spy_stole":
      case "visit":
      case "loan":
        return "village";
      case "hit":
      case "spy_off":
      case "spy_caught":
      case "takeover":
      case "abandoned":
      case "age": // Heard from the age itself.
        return null;
      default:
        return m.kind;
    }
  }

  private ending(me: PlayerView | null): CueName | null {
    if (this.over || me === null || this.game.inSpawnPhase()) return null;
    const { victory } = this.game.epoch;
    if (victory === null && me.isAlive()) return null;
    this.over = true;
    return victory?.player === me.smallID() ? "victory" : "defeat";
  }

  /** Troops fighting real rivals over our own; a countdown is war as well. */
  private heat(me: PlayerView | null): number {
    if (me === null || !me.isAlive() || this.game.gameOver()) return 0;
    if (this.closing.size > 0) return 1;
    const rival = (smallID: number) => {
      const p = this.game.playerBySmallID(smallID);
      return p.isPlayer() && (p as PlayerView).type() !== PlayerType.Bot;
    };
    let clash = 0;
    for (const a of me.incomingAttacks()) {
      if (rival(a.attackerID)) clash += a.troops * 1.5;
    }
    for (const a of me.outgoingAttacks()) {
      if (rival(a.targetID)) clash += a.troops;
    }
    return clash / Math.max(1, me.troops());
  }
}
