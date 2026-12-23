import type { Moment } from "@openfront/engine-api/epoch/State";
import { PlayerType } from "@openfront/engine-api/game/GameTypes";
import type { EventBus } from "@openfront/shared/EventBus";
import { type CueName, type Mood, Score } from "../audio";
import type { Controller } from "../Controller";
import { all, type Cleanup, on } from "../Lifecycle";
import type { AudioMixer } from "../sound/AudioMixer";
import { PlayCueEvent } from "../sound/Sounds";
import type { GameView, PlayerView } from "../view";

/** Loudest news first: one tick plays one cue. */
const NEWS: readonly CueName[] = [
  "victory",
  "defeat",
  "age",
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

const HEAT: Record<Mood, number> = { calm: 0, golden: 1, tense: 2, war: 3 };
/** Ticks a mood lasts before a quieter one may follow. */
const SETTLE = 150;
/** Fighting real rivals with this share of our troops is a war. */
const WAR = 0.12;

/** Plays the soundtrack to the game: its age, how it is going, its news. */
export class ScoreController implements Controller {
  private readonly score = new Score();
  private mood: Mood = "calm";
  private moodSince = 0;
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
    const levels = () => {
      // The score applies the loudness curve itself.
      this.score.setVolume("music", Math.sqrt(this.mixer.level("music")));
      this.score.setVolume("cues", Math.sqrt(this.mixer.level("effects")));
    };
    levels();
    this.score.start(this.age);
    const wake = () => void this.score.resume().catch(() => {});
    if (navigator.userActivation?.hasBeenActive === true) wake();
    return all(
      () => this.score.dispose(),
      this.mixer.onChange(levels),
      this.bus.on(PlayCueEvent, (e) => this.score.cue(e.cue)),
      on(document, "pointerdown", wake, { capture: true }),
      on(document, "keydown", wake, { capture: true }),
      on(document, "click", (e) => {
        const button = (e.target as Element | null)?.closest?.("button, a");
        if (button) this.score.cue("click");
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
    const cue = NEWS.find((name) => news.has(name));
    if (cue !== undefined && this.live()) this.score.cue(cue);

    const age = me?.age() ?? 0;
    if (age !== this.age) this.score.setAge((this.age = age));
    this.settle(this.feel(me));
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

  private feel(me: PlayerView | null): Mood {
    if (me === null || !me.isAlive() || this.game.gameOver()) return "calm";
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
    if (clash > me.troops() * WAR) return "war";
    if ((me.epoch()?.edict ?? null) !== null) return "golden";
    return clash > 0 || this.closing.size > 0 ? "tense" : "calm";
  }

  private settle(mood: Mood): void {
    const now = this.game.ticks();
    if (mood === this.mood) {
      this.moodSince = now;
      return;
    }
    const quieter = HEAT[mood] < HEAT[this.mood];
    if (quieter && now - this.moodSince < SETTLE) return;
    this.mood = mood;
    this.moodSince = now;
    this.score.setMood(mood);
  }
}
