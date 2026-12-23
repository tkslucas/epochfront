import { AGES } from "@openfront/engine-api/epoch/Ages";
import { type CivDef, civDef } from "@openfront/engine-api/epoch/Civs";
import {
  describeMods,
  type ModKey,
  type Mods,
} from "@openfront/engine-api/epoch/Mods";
import { PlayerType } from "@openfront/engine-api/game/GameTypes";
import { html, type TemplateResult } from "lit";
import { icon } from "../ui/Icon";
import type { GameView, PlayerView } from "../view";

export const TICKS_PER_SECOND = 10;

/** 75 becomes "1:15". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** A wait: "24 s", "1:15", then whole hours. */
export const wait = (seconds: number): string =>
  seconds < 60
    ? `${Math.max(1, Math.ceil(seconds))}\u00a0s`
    : seconds < 3600
      ? clock(seconds)
      : `${Math.floor(seconds / 3600)}\u00a0h`;

/** Small yields keep a decimal: "1.3", "24". */
export const small = (n: number): string =>
  n < 10 ? n.toFixed(1) : String(Math.round(n));

export const signed = (n: number): string =>
  `${n > 0 ? "+" : ""}${Number.isInteger(n) ? n : n.toFixed(1)}`;

/** A share of the land: "0.4%", "12%". */
export function share(part: number): string {
  const p = part * 100;
  return p === 0 ? "0%" : p < 9.95 ? `${p.toFixed(1)}%` : `${Math.round(p)}%`;
}

export const landShare = (game: GameView, player: PlayerView): number =>
  player.numTilesOwned() / Math.max(1, game.numLandTiles());

/** Only the bonuses named, in words. */
export function modsAbout(mods: Mods, ...keys: ModKey[]): string[] {
  const some: Mods = {};
  for (const k of keys) if (mods[k] !== undefined) some[k] = mods[k];
  return describeMods(some);
}

export const civOf = (player: PlayerView): CivDef | null => {
  const epoch = player.epoch();
  return epoch === undefined ? null : civDef(epoch.civ);
};

export const isTribe = (player: PlayerView): boolean =>
  player.type() === PlayerType.Bot;

export const ageOf = (player: PlayerView) => AGES[player.age()];

/** A civilization's emblem on its color; tribes get a plain camp. */
export function emblem(
  player: PlayerView,
  size: "xs" | "sm" | "md" | "lg" = "sm",
): TemplateResult {
  const [seal, inner] = {
    xs: ["size-5", "size-3.5"],
    sm: ["size-7", "size-[1.15rem]"],
    md: ["size-9", "size-6"],
    lg: ["size-13", "size-9"],
  }[size];
  const color = player.territoryColor();
  return html`<span
    class="seal ${seal}"
    style="background-color:${color.toHex()};color:${
      color.isDark() ? "#fff6e2" : "#1b1510"
    }"
    aria-hidden="true"
    >${icon(civOf(player)?.icon ?? "campfire", inner)}</span
  >`;
}

/** The seat's owner for people, the civilization for nations. */
export function subtitle(player: PlayerView): string {
  const civ = civOf(player);
  if (isTribe(player) || civ === null) return "Tribe";
  return player.name() === civ.name
    ? ageOf(player).name
    : `${civ.name}, ${ageOf(player).name}`;
}

/** "a harbor", "an airfield". */
export const withArticle = (name: string): string =>
  `${/^[aeiou]/i.test(name) ? "an" : "a"} ${name.toLowerCase()}`;

/** A player's name; tribes say that they are one. */
export const nameOf = (p: PlayerView): string =>
  isTribe(p) && !/tribe/i.test(p.displayName())
    ? `${p.displayName()} tribe`
    : p.displayName();
