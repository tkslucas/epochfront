import { type Emoji, flattenedEmojiTable } from "@openfront/engine-api/Emoji";
import type { GraphicsOverrides } from "./render/gl/GraphicsOverrides";

export const USER_SETTINGS_CHANGED_EVENT = "event:user-settings-changed";
export const KEYBINDS_KEY = "keybinds";
export const VOLUME_KEY = "volume";

export type Quality = "auto" | "low" | "high";

export function getDefaultKeybinds(isMac: boolean): Record<string, string> {
  return {
    toggleView: "Space",
    preventStacking: "KeyH",
    coordinateGrid: "KeyM",
    performanceOverlay: "Shift+KeyD",
    buildCity: "Digit1",
    buildCampus: "Digit2",
    buildMarket: "Digit3",
    buildPort: "Digit4",
    buildDefensePost: "Digit5",
    buildSiegeWorkshop: "Digit6",
    buildFactory: "Digit7",
    buildWarship: "Digit8",
    buildAirfield: "Digit9",
    buildSamLauncher: "Shift+Digit1",
    buildMissileSilo: "Shift+Digit2",
    buildSpaceport: "Shift+Digit3",
    buildBomber: "Shift+Digit7",
    buildAtomBomb: "Shift+Digit8",
    buildHydrogenBomb: "Shift+Digit9",
    buildMIRV: "Shift+Digit0",
    openResearch: "KeyT",
    openWonders: "KeyV",
    sendScout: "KeyG",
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

  gameplayTips(): boolean {
    return read("gameplayTips") !== "false";
  }
  setGameplayTips(on: boolean): void {
    write("gameplayTips", String(on));
  }

  /** Null follows the system. */
  darkMode(): boolean | null {
    const raw = read("darkMode");
    return raw === null ? null : raw === "true";
  }
  setDarkMode(on: boolean): void {
    write("darkMode", String(on));
  }

  reduceMotion(): boolean | null {
    const raw = read("reduceMotion");
    return raw === null ? null : raw === "true";
  }
  setReduceMotion(on: boolean): void {
    write("reduceMotion", String(on));
  }

  /** How loud everything is, 0 to 1. */
  volume(): number {
    const v = Number(read(VOLUME_KEY) ?? 0.8);
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8;
  }
  setVolume(volume: number): void {
    write(VOLUME_KEY, String(volume));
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
