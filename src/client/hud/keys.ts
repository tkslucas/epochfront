import {
  type PlayerBuildableUnitType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { Platform } from "../Platform";
import type { UserSettings } from "../UserSettings";

export const BUILD_ACTION: Partial<Record<PlayerBuildableUnitType, string>> = {
  [UnitType.City]: "buildCity",
  [UnitType.Campus]: "buildCampus",
  [UnitType.Monument]: "buildMonument",
  [UnitType.Market]: "buildMarket",
  [UnitType.Port]: "buildPort",
  [UnitType.DefensePost]: "buildDefensePost",
  [UnitType.SiegeWorkshop]: "buildSiegeWorkshop",
  [UnitType.Factory]: "buildFactory",
  [UnitType.Warship]: "buildWarship",
  [UnitType.Airfield]: "buildAirfield",
  [UnitType.SAMLauncher]: "buildSamLauncher",
  [UnitType.MissileSilo]: "buildMissileSilo",
  [UnitType.Spaceport]: "buildSpaceport",
  [UnitType.Bomber]: "buildBomber",
  [UnitType.AtomBomb]: "buildAtomBomb",
  [UnitType.HydrogenBomb]: "buildHydrogenBomb",
  [UnitType.MIRV]: "buildMIRV",
};

/** What can be rebound, by group, in the order the settings show it. */
export const KEY_GROUPS: readonly {
  title: string;
  keys: readonly (readonly [action: string, label: string])[];
}[] = [
  {
    title: "Panels",
    keys: [
      ["openResearch", "Research"],
      ["openDoctrines", "Doctrines"],
      ["openWonders", "Wonders"],
      ["playerPanel", "Diplomacy with the player under the cursor"],
      ["emojiMenu", "Send an emoji"],
    ],
  },
  {
    title: "Troops",
    keys: [
      ["attackRatioDown", "Send fewer troops"],
      ["attackRatioUp", "Send more troops"],
      ["groundAttack", "Attack under the cursor"],
      ["boatAttack", "Send a boat"],
      ["retaliateAttack", "Counterattack"],
      ["selectAllWarships", "Select all warships"],
      ["boxSelectWarships", "Hold and drag to select warships"],
    ],
  },
  {
    title: "Diplomacy",
    keys: [
      ["requestAlliance", "Ask for an alliance"],
      ["breakAlliance", "Break an alliance"],
      ["targetPlayer", "Mark as a target"],
      ["donateTroops", "Give troops"],
      ["donateGold", "Give gold"],
    ],
  },
  {
    title: "Build",
    keys: [
      ["buildCity", "City"],
      ["buildCampus", "Campus"],
      ["buildMonument", "Monument"],
      ["buildMarket", "Market"],
      ["buildPort", "Port"],
      ["buildFactory", "Factory"],
      ["buildSpaceport", "Spaceport"],
      ["buildDefensePost", "Fortification"],
      ["buildSiegeWorkshop", "Siege workshop"],
      ["buildWarship", "Warship"],
      ["buildAirfield", "Airfield"],
      ["buildSamLauncher", "Air defense"],
      ["buildMissileSilo", "Missile silo"],
      ["buildBomber", "Air strike"],
      ["buildAtomBomb", "Atom bomb"],
      ["buildHydrogenBomb", "Hydrogen bomb"],
      ["buildMIRV", "Guided warheads"],
      ["preventStacking", "Hold to build new instead of upgrading"],
      ["swapDirection", "Flip a missile's arc"],
    ],
  },
  {
    title: "Camera",
    keys: [
      ["moveUp", "Up"],
      ["moveLeft", "Left"],
      ["moveDown", "Down"],
      ["moveRight", "Right"],
      ["zoomIn", "Zoom in"],
      ["zoomOut", "Zoom out"],
      ["centerCamera", "Back to your land"],
      ["toggleView", "Hold to see relations"],
      ["coordinateGrid", "Coordinate grid"],
    ],
  },
  {
    title: "Solo games",
    keys: [
      ["pauseGame", "Pause"],
      ["gameSpeedDown", "Slower"],
      ["gameSpeedUp", "Faster"],
    ],
  },
];

const NAMES: Record<string, string> = {
  Space: "Space",
  Period: ".",
  Comma: ",",
  Minus: "-",
  Equal: "=",
  Slash: "/",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
  BracketLeft: "[",
  BracketRight: "]",
  ArrowUp: "↑",
  ArrowLeft: "←",
  ArrowDown: "↓",
  ArrowRight: "→",
  ShiftLeft: "Shift",
  ShiftRight: "Right shift",
  ControlLeft: "Ctrl",
  ControlRight: "Right ctrl",
  AltLeft: "Alt",
  AltRight: "Right alt",
  MetaLeft: "⌘",
  MetaRight: "Right ⌘",
  Escape: "Esc",
};

/** "Shift+Digit1" becomes "⇧1". */
export function keyName(bind: string | undefined): string {
  if (bind === undefined || bind === "" || bind === "Null") return "";
  if (bind.startsWith("Shift+")) return `⇧${keyName(bind.slice(6))}`;
  return (
    NAMES[bind] ?? bind.replace(/^(Key|Digit)/, "").replace(/^Numpad/, "Num ")
  );
}

/** The key that does an action, or "" when there is none to show. */
export function keyFor(settings: UserSettings, action: string): string {
  if (!Platform.hasKeyboard) return "";
  return keyName(settings.keybinds(Platform.isMac)[action]);
}
