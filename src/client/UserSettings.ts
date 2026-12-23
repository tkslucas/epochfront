import { type Emoji, flattenedEmojiTable } from "@openfront/engine-api/Emoji";
import type { GraphicsOverrides } from "./render/gl/GraphicsOverrides";

export const USER_SETTINGS_CHANGED_EVENT = "event:user-settings-changed";
export const KEYBINDS_KEY = "keybinds";

export type AudioCategory =
  | "master"
  | "music"
  | "effects"
  | "alerts"
  | "ambience"
  | "interface";

const AUDIO_DEFAULTS: Record<AudioCategory, number> = {
  master: 0.8,
  music: 0.5,
  effects: 0.6,
  alerts: 0.7,
  ambience: 0.35,
  interface: 0.4,
};

export type ViewMode = "world" | "strategic";
export type Quality = "auto" | "low" | "high";

/** Every on/off setting and what it starts as. */
export const TOGGLES = {
  emojis: true,
  leftClickOpensMenu: false,
  attackingTroopsOverlay: true,
  cursorCostLabel: true,
  snapBuildPreview: false,
  buildMultiplierCycle: true,
  goToPlayer: true,
  muteOnBlur: true,
  alertsWhenUnfocused: false,
  advisor: true,
  tilt: true,
} as const;
export type Toggle = keyof typeof TOGGLES;

export function getDefaultKeybinds(isMac: boolean): Record<string, string> {
  return {
    toggleView: "Space",
    preventStacking: "KeyH",
    coordinateGrid: "KeyM",
    performanceOverlay: "Shift+KeyD",
    buildCity: "Digit1",
    buildCampus: "Digit2",
    buildMonument: "Digit3",
    buildMarket: "Digit4",
    buildPort: "Digit5",
    buildDefensePost: "Digit6",
    buildSiegeWorkshop: "Digit7",
    buildFactory: "Digit8",
    buildWarship: "Digit9",
    buildAirfield: "Digit0",
    buildSamLauncher: "Shift+Digit1",
    buildMissileSilo: "Shift+Digit2",
    buildSpaceport: "Shift+Digit3",
    buildBomber: "Shift+Digit7",
    buildAtomBomb: "Shift+Digit8",
    buildHydrogenBomb: "Shift+Digit9",
    buildMIRV: "Shift+Digit0",
    openResearch: "KeyT",
    openDoctrines: "KeyG",
    openWonders: "KeyV",
    attackRatioDown: "KeyZ",
    attackRatioUp: "KeyX",
    boatAttack: "KeyB",
    groundAttack: "Null",
    retaliateAttack: "Shift+KeyR",
    requestAlliance: "KeyK",
    breakAlliance: "KeyL",
    targetPlayer: "KeyN",
    donateTroops: "KeyJ",
    donateGold: "KeyO",
    emojiMenu: "KeyF",
    quickChat: "Null",
    playerPanel: "KeyI",
    swapDirection: "KeyU",
    zoomOut: "KeyQ",
    zoomIn: "KeyE",
    zoomOutMinus: "Minus",
    zoomOutNumpad: "NumpadSubtract",
    zoomInEqual: "Equal",
    zoomInNumpad: "NumpadAdd",
    centerCamera: "KeyC",
    moveUp: "KeyW",
    moveLeft: "KeyA",
    moveDown: "KeyS",
    moveRight: "KeyD",
    moveUpArrow: "ArrowUp",
    moveLeftArrow: "ArrowLeft",
    moveDownArrow: "ArrowDown",
    moveRightArrow: "ArrowRight",
    buildMenuModifier: isMac ? "MetaLeft" : "ControlLeft",
    buildScrollModifier: "AltLeft",
    emojiMenuModifier: "AltLeft",
    boxSelectWarships: "ShiftLeft",
    shiftKey: "ShiftLeft",
    resetGfx: "Null",
    selectAllWarships: "Shift+KeyX",
    pauseGame: "KeyP",
    gameSpeedUp: "Period",
    gameSpeedDown: "Comma",
    altKey: "AltLeft",
  };
}

const PREFIX = "epochfront.";
// Storage can be blocked (private windows); the session then keeps its own.
const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string): void {
  memory.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // Kept in memory above.
  }
  globalThis.dispatchEvent?.(
    new CustomEvent(`${USER_SETTINGS_CHANGED_EVENT}:${key}`, {
      detail: value,
    }),
  );
}

function readJson<T>(key: string, fallback: T): T {
  const raw = read(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class UserSettings {
  toggle(name: Toggle): boolean {
    const raw = read(name);
    return raw === null ? TOGGLES[name] : raw === "true";
  }
  setToggle(name: Toggle, on: boolean): void {
    write(name, String(on));
  }

  emojis = () => this.toggle("emojis");
  leftClickOpensMenu = () => this.toggle("leftClickOpensMenu");
  attackingTroopsOverlay = () => this.toggle("attackingTroopsOverlay");
  cursorCostLabel = () => this.toggle("cursorCostLabel");
  snapBuildPreview = () => this.toggle("snapBuildPreview");
  buildMultiplierCycle = () => this.toggle("buildMultiplierCycle");
  goToPlayer = () => this.toggle("goToPlayer");
  muteOnBlur = () => this.toggle("muteOnBlur");
  alertsWhenUnfocused = () => this.toggle("alertsWhenUnfocused");

  attackRatio(): number {
    const v = Number(read("attackRatio") ?? 0.25);
    return Number.isFinite(v) ? Math.max(0.01, Math.min(1, v)) : 0.25;
  }
  setAttackRatio(ratio: number): void {
    write("attackRatio", String(ratio));
  }
  attackRatioIncrement(): number {
    return 10;
  }
  nukeAllianceSafetyDuration(): number {
    return 5;
  }

  view(): ViewMode {
    return read("view") === "strategic" ? "strategic" : "world";
  }
  setView(view: ViewMode): void {
    write("view", view);
  }
  quality(): Quality {
    const q = read("quality");
    return q === "low" || q === "high" ? q : "auto";
  }
  setQuality(quality: Quality): void {
    write("quality", quality);
  }

  /** They chose to play without a graphics card, however slow. */
  slowDrawing(): boolean {
    return read("slowDrawing") === "true";
  }
  allowSlowDrawing(): void {
    write("slowDrawing", "true");
  }

  graphicsOverrides(): GraphicsOverrides {
    return {};
  }

  reduceMotion(): boolean | null {
    const raw = read("reduceMotion");
    return raw === null ? null : raw === "true";
  }
  setReduceMotion(on: boolean): void {
    write("reduceMotion", String(on));
  }

  audioVolume(category: AudioCategory): number {
    const v = Number(read(`audio.${category}`) ?? AUDIO_DEFAULTS[category]);
    return Number.isFinite(v)
      ? Math.max(0, Math.min(1, v))
      : AUDIO_DEFAULTS[category];
  }
  setAudioVolume(category: AudioCategory, volume: number): void {
    write(`audio.${category}`, String(volume));
  }

  favoriteEmojis(): (Emoji | null)[] {
    const stored = readJson<unknown>("favoriteEmojis", []);
    if (!Array.isArray(stored)) return [];
    return stored.map((e) =>
      flattenedEmojiTable.includes(e) ? (e as Emoji) : null,
    );
  }
  setFavoriteEmojis(slots: readonly (Emoji | null)[]): void {
    write("favoriteEmojis", JSON.stringify(slots));
  }

  keybinds(isMac: boolean): Record<string, string> {
    const merged = {
      ...getDefaultKeybinds(isMac),
      ...readJson<Record<string, string>>(KEYBINDS_KEY, {}),
    };
    // "Null" is how a player leaves an action without a key.
    for (const k in merged) if (merged[k] === "Null") delete merged[k];
    return merged;
  }
  setKeybind(action: string, key: string): void {
    write(
      KEYBINDS_KEY,
      JSON.stringify({
        ...readJson<Record<string, string>>(KEYBINDS_KEY, {}),
        [action]: key,
      }),
    );
  }

  /** Who this browser is to a room; survives reloads and reconnects. */
  token(): string {
    const known = read("token");
    if (known !== null) return known;
    const token = crypto.randomUUID();
    write("token", token);
    return token;
  }
  username(): string {
    return read("username") ?? "";
  }
  setUsername(name: string): void {
    write("username", name);
  }
  civ(): string | null {
    return read("civ") || null;
  }
  setCiv(civ: string | null): void {
    write("civ", civ ?? "");
  }
  seen(what: string): boolean {
    return read(`seen.${what}`) === "true";
  }
  setSeen(what: string): void {
    write(`seen.${what}`, "true");
  }
}
