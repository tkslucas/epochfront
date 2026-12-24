import { assetUrl } from "@openfront/shared/AssetUrls";
import { GameEvent } from "@openfront/shared/EventBus";
import { CUE_NAMES, type CueName } from "./Cues";

export type SoundEffect =
  | CueName
  | "ka-ching"
  | "conquered"
  | "catapult-launch"
  | "cannon-launch"
  | "planes-launch"
  | "stone-hit"
  | "cannon-hit"
  | "firebomb-hit"
  | "atom-hit"
  | "atom-launch"
  | "hydrogen-hit"
  | "hydrogen-launch"
  | "mirv-launch"
  | "alliance-suggested"
  | "alliance-broken"
  | "build-port"
  | "build-city"
  | "build-defense-post"
  | "build-warship"
  | "warship-shot"
  | "warship-lost"
  | "sam-built"
  | "silo-built"
  | "message"
  | "click"
  | "click-1"
  | "click-2"
  | "click-3"
  | "slider"
  | "alliance-accepted"
  | "alliance-declined"
  | "build-factory"
  | "build-train-station"
  | "transport-ship"
  | "nuke-warning"
  | "spawn"
  | "game-start";

export const soundEffectUrls: ReadonlyMap<SoundEffect, string> = new Map<
  SoundEffect,
  string
>([
  ["ka-ching", assetUrl("sounds/effects/ka-ching.mp3")],
  ["conquered", assetUrl("sounds/effects/conquered.mp3")],
  ["catapult-launch", assetUrl("sounds/effects/catapult-launch.mp3")],
  ["cannon-launch", assetUrl("sounds/effects/cannon-launch.mp3")],
  ["planes-launch", assetUrl("sounds/effects/planes-launch.mp3")],
  ["stone-hit", assetUrl("sounds/effects/stone-hit.mp3")],
  ["cannon-hit", assetUrl("sounds/effects/cannon-hit.mp3")],
  ["firebomb-hit", assetUrl("sounds/effects/firebomb-hit.mp3")],
  ["atom-hit", assetUrl("sounds/effects/atom-hit.mp3")],
  ["atom-launch", assetUrl("sounds/effects/atom-launch.mp3")],
  ["hydrogen-hit", assetUrl("sounds/effects/hydrogen-hit.mp3")],
  ["hydrogen-launch", assetUrl("sounds/effects/hydrogen-launch.mp3")],
  ["mirv-launch", assetUrl("sounds/effects/mirv-launch.mp3")],
  ["alliance-suggested", assetUrl("sounds/effects/alliance-suggested.mp3")],
  ["alliance-broken", assetUrl("sounds/effects/alliance-broken.mp3")],
  ["build-port", assetUrl("sounds/effects/build-port.mp3")],
  ["build-city", assetUrl("sounds/effects/build-city.mp3")],
  ["build-defense-post", assetUrl("sounds/effects/build-defense-post.mp3")],
  ["build-warship", assetUrl("sounds/effects/build-warship.mp3")],
  ["warship-shot", assetUrl("sounds/effects/warship-shot.mp3")],
  ["warship-lost", assetUrl("sounds/effects/warship-lost.mp3")],
  ["sam-built", assetUrl("sounds/effects/sam-built.mp3")],
  ["silo-built", assetUrl("sounds/effects/silo-built.mp3")],
  // Same morse-code cue as the alliance request, per the designer's notes.
  // One asset, two registry entries, rather than two identical files.
  ["message", assetUrl("sounds/effects/alliance-suggested.mp3")],
  ["click", assetUrl("sounds/effects/click.mp3")],
  ["click-1", assetUrl("sounds/effects/click-1.mp3")],
  ["click-2", assetUrl("sounds/effects/click-2.mp3")],
  ["click-3", assetUrl("sounds/effects/click-3.mp3")],
  ["slider", assetUrl("sounds/effects/slider.mp3")],
  ["alliance-accepted", assetUrl("sounds/effects/alliance-accepted.mp3")],
  ["alliance-declined", assetUrl("sounds/effects/alliance-declined.mp3")],
  ["build-factory", assetUrl("sounds/effects/build-factory.mp3")],
  ["build-train-station", assetUrl("sounds/effects/build-train-station.mp3")],
  ["transport-ship", assetUrl("sounds/effects/transport-ship.mp3")],
  ["nuke-warning", assetUrl("sounds/effects/nuke-warning.mp3")],
  ["spawn", assetUrl("sounds/effects/spawn.mp3")],
  ["game-start", assetUrl("sounds/effects/game-start.mp3")],
  ...CUE_NAMES.map(
    (name) => [name, assetUrl(`sounds/cues/${name}.mp3`)] as const,
  ),
]);

export type AmbienceTrack = "city" | "factory" | "missile-silo" | "sam-silo";

export const ambienceUrls: ReadonlyMap<AmbienceTrack, string> = new Map([
  ["city", assetUrl("sounds/ambience/city.mp3")],
  ["factory", assetUrl("sounds/ambience/factory.mp3")],
  ["missile-silo", assetUrl("sounds/ambience/missile-silo.mp3")],
  ["sam-silo", assetUrl("sounds/ambience/sam-silo.mp3")],
]);

/** Plays one of the soundtrack's own cues, for which the music steps back. */
export class PlayCueEvent implements GameEvent {
  constructor(public readonly cue: CueName) {}
}

export class PlaySoundEffectEvent implements GameEvent {
  constructor(public readonly effect: SoundEffect) {}
}

/** The kinds of sound there are. */
export type PlayableCategory =
  | "music"
  | "effects"
  | "alerts"
  | "moments"
  | "ambience"
  | "interface";
/** Music is streamed by itself, so it is never a cue's channel. */
export type CueCategory = Exclude<PlayableCategory, "music">;

// Exhaustive by type: adding a SoundEffect without a channel fails to compile.
const CUE_CATEGORY: Record<SoundEffect, Exclude<CueCategory, "ambience">> = {
  // Interface — frequent, information-free, first thing people turn off.
  click: "interface",
  "click-1": "interface",
  "click-2": "interface",
  "click-3": "interface",
  slider: "interface",
  open: "interface",
  close: "interface",
  deny: "interface",
  place: "interface",

  // Alerts — things the player needs to know, which is why they stay audible
  // when the window is unfocused unless that is turned off.
  "nuke-warning": "alerts",
  "alliance-suggested": "alerts",
  "alliance-accepted": "alerts",
  "alliance-declined": "alerts",
  "alliance-broken": "alerts",
  message: "alerts",
  alarm: "alerts",
  intruder: "alerts",

  // Moments — the soundtrack's cues, which no burst of effects may cut short.
  "age-medieval": "moments",
  "age-renaissance": "moments",
  "age-modern": "moments",
  "age-space": "moments",
  conquest: "moments",
  countdown: "moments",
  defeat: "moments",
  eureka: "moments",
  golden_age: "moments",
  landmark: "moments",
  resource: "moments",
  tech: "moments",
  victory: "moments",
  village: "moments",
  voyage: "moments",
  wonder_built: "moments",
  wonder_lost: "moments",
  wonder_started: "moments",
  wonder_taken: "moments",

  // Effects — the world and the player's own actions.
  "atom-launch": "effects",
  "catapult-launch": "effects",
  "cannon-launch": "effects",
  "planes-launch": "effects",
  "stone-hit": "effects",
  "cannon-hit": "effects",
  "firebomb-hit": "effects",
  "atom-hit": "effects",
  "hydrogen-launch": "effects",
  "hydrogen-hit": "effects",
  "mirv-launch": "effects",
  "ka-ching": "effects",
  conquered: "effects",
  "build-port": "effects",
  "build-city": "effects",
  "build-defense-post": "effects",
  "build-warship": "effects",
  "warship-shot": "effects",
  "warship-lost": "effects",
  "build-factory": "effects",
  "build-train-station": "effects",
  "sam-built": "effects",
  "silo-built": "effects",
  "transport-ship": "effects",
  spawn: "effects",
  "game-start": "effects",
};

/** Channel of a cue. A pure function of the name — call sites never choose. */
export function categoryOf(name: SoundEffect | AmbienceTrack): CueCategory {
  return ambienceUrls.has(name as AmbienceTrack)
    ? "ambience"
    : CUE_CATEGORY[name as SoundEffect];
}

export class SetAmbienceEvent implements GameEvent {
  /**
   * @param gain 0-1 zoom envelope from AmbienceController, multiplied by the
   *   ambience channel volume. Aiden's spec is -20 dB under the cues at the
   *   deepest zoom, fading to silence as the player pulls back; see
   *   AMBIENCE_PEAK_GAIN for why that lands at 0.3 rather than 0.1.
   */
  constructor(
    public readonly track: AmbienceTrack | null,
    public readonly gain: number = 1,
  ) {}
}
