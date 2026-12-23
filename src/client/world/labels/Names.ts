import type { AttackTroopLabel } from "../../render/gl/passes/WorldTextPass";
import type { NameEntry, PlayerState, PlayerStatusData } from "../../render/types";
import type { GameView } from "../../view";
import type { Field } from "../terrain/Field";
import { type AgeFace, ageFace } from "./ageFaces";
import { Label, type Lettering, type Rgb } from "./Lettering";
import type { Mark } from "./Marks";
import { Tally, TALLY_SECONDS } from "./tally";

const CREAM: Rgb = [0.985, 0.945, 0.855];
const GOLD: Rgb = [1.0, 0.865, 0.545];
const TROOPS: Rgb = [0.90, 0.85, 0.75];
const INK: Rgb = [0.29, 0.204, 0.137];
const WONDER: Rgb = [0.93, 0.96, 0.90];

const MARK_COLORS: Record<Mark, Rgb> = {
  crown: [1.0, 0.80, 0.33],
  alliance: [0.62, 0.86, 0.52],
  request: [0.74, 0.90, 0.98],
  target: [1.0, 0.45, 0.36],
  embargo: [1.0, 0.62, 0.28],
  traitor: [0.98, 0.42, 0.40],
  disconnected: [0.76, 0.76, 0.76],
  strike: [1.0, 0.38, 0.28],
};

/** Letter heights in pixels: gone below the first, drawn between the others. */
const SMALLEST = 7;
const LEGIBLE = 13;
const LARGEST = 50;
/** Troops fade in between these, so the wide view has few of them. */
const COUNTED = 21;
const COUNTED_FULLY = 26;

interface Name {
  label: Label;
  /** The troops, under the name. */
  count: Label;
  counted: string;
  tally: Tally;
  /** Ours, or at war with us: its troops show at any size. */
  near: boolean;
  id: number;
  text: string;
  marks: string;
  emoji: string;
  face: AgeFace | null;
  goalX: number;
  goalZ: number;
  goalSize: number;
  own: boolean;
  shown: boolean;
}

export interface NamesView {
  heightAt(x: number, z: number): number;
  seenAt(x: number, z: number): number;
  localPlayer(): number;
  ageOf(smallID: number): number;
}

/** Everything written on the map: players, wonders, attacks, the unknown. */
export class Names {
  private readonly names = new Map<string, Name>();
  private readonly attacks: Label[] = [];
  private readonly attackText: string[] = [];
  private readonly wonders = new Map<number, Label>();
  private readonly unknown: Label[] = [];
  private readonly renamed = new Map<string, string>();
  private mouseX = -1e6;
  private mouseZ = -1e6;
  private hidden = false;
  private clock = 0;

  constructor(
    private readonly lettering: Lettering,
    private readonly view: NamesView,
    private readonly game: GameView,
  ) {}

  // ---- Players ----

  update(
    entries: ReadonlyMap<string, NameEntry>,
    players: ReadonlyMap<number, PlayerState>,
    snap: boolean,
    status?: ReadonlyMap<number, PlayerStatusData>,
  ): void {
    const spawning = this.game.inSpawnPhase();
    const beat = Math.floor(this.clock / TALLY_SECONDS);
    const me = this.view.localPlayer();
    const near = new Set([me]);
    const mine = players.get(me);
    for (const a of mine?.outgoingAttacks ?? []) near.add(a.targetID);
    for (const a of mine?.incomingAttacks ?? []) near.add(a.attackerID);
    for (const [id, entry] of entries) {
      let name = this.names.get(id);
      if (name === undefined) {
        const p = this.game.players().find((q) => q.id() === id);
        if (p === undefined) continue;
        name = {
          label: this.lettering.add(new Label()),
          count: this.lettering.add(new Label()),
          counted: "",
          tally: new Tally(),
          near: false,
          id: p.smallID(),
          text: p.displayName(),
          marks: "?",
          emoji: "",
          face: null,
          goalX: entry.x,
          goalZ: entry.y,
          goalSize: entry.size,
          own: false,
          shown: false,
        };
        this.names.set(id, name);
      }
      const state = players.get(name.id);
      const alive = state?.isAlive === true && entry.size > 0;
      name.shown = alive && !spawning;
      if (!alive) continue;
      name.near = near.has(name.id);
      name.tally.update(state.troops, beat);
      const first = name.goalSize === 0 || name.label.size === 1;
      name.goalX = entry.x + 0.5;
      name.goalZ = entry.y + 0.5;
      name.goalSize = Math.max(1, entry.size) * 1.08;
      if (snap || first) {
        name.label.x = name.goalX;
        name.label.z = name.goalZ;
        name.label.size = name.goalSize;
      }
      this.write(name, this.renamed.get(id) ?? name.text, state, status?.get(name.id));
    }
  }

  rename(names: ReadonlyMap<string, { displayName: string }>): void {
    for (const [id, n] of names) this.renamed.set(id, n.displayName);
  }

  private write(name: Name, text: string, state: PlayerState, status?: PlayerStatusData): void {
    const own = name.id === this.view.localPlayer();
    const marks: Mark[] = [];
    if (status?.crown) marks.push("crown");
    if (status?.nukeTargetsMe) marks.push("strike");
    if (status?.alliance) marks.push("alliance");
    if (status?.allianceReq) marks.push("request");
    if (status?.target) marks.push("target");
    if (status?.embargo) marks.push("embargo");
    if (status?.traitor) marks.push("traitor");
    if (status?.disconnected) marks.push("disconnected");
    const row = marks.join();
    let emoji = "";
    for (const e of state.outgoingEmojis ?? []) {
      if (e.recipientID === "AllPlayers") {
        emoji = e.message;
        break;
      }
    }
    // The one before stays until the new age's letters are here.
    const face = ageFace(this.view.ageOf(name.id)) ?? name.face;
    if (
      name.face === face &&
      name.marks === row &&
      name.emoji === emoji &&
      name.own === own &&
      name.text === text
    ) {
      return;
    }
    Object.assign(name, { text, marks: row, emoji, own, face });
    const { label } = name;
    const { glyphs } = this.lettering;
    label.clear();
    label.line(glyphs, text, face ?? "roman", 0.02, face?.scale ?? 1, own ? GOLD : CREAM);
    let x = (-(marks.length - 1) * 0.72) / 2;
    for (const m of marks) {
      label.put(glyphs.mark(m), x, 1.06, 0.6, MARK_COLORS[m]);
      x += 0.72;
    }
    if (emoji !== "") {
      label.put(glyphs.emoji(emoji), 0, marks.length > 0 ? 2.05 : 1.5, 1.35, CREAM);
    }
    this.lettering.touch();
  }

  /** A new count takes the place of the old one while neither can be seen. */
  private recount(n: Name, goal: number, dt: number): void {
    const { label: l, count: c } = n;
    const stale = n.counted !== n.tally.text;
    c.alpha += ((stale ? 0 : goal) - c.alpha) * (1 - Math.exp(-dt / 0.1));
    if (c.alpha < 0.02) c.alpha = 0;
    if (stale && c.alpha < 0.05) {
      n.counted = n.tally.text;
      c.clear();
      c.line(this.lettering.glyphs, n.counted, "roman", -0.76, 0.78, TROOPS);
      this.lettering.touch();
    }
    c.x = l.x;
    c.y = l.y;
    c.z = l.z;
    c.size = l.size;
    c.least = l.least;
    c.most = l.most;
  }

  // ---- Attacks ----

  setAttacks(labels: readonly AttackTroopLabel[]): void {
    while (this.attacks.length < labels.length) {
      this.attacks.push(this.lettering.add(new Label()));
      this.attackText.push("");
    }
    for (let i = 0; i < this.attacks.length; i++) {
      const label = this.attacks[i];
      const a = labels[i];
      if (a === undefined) {
        label.alpha = 0;
        continue;
      }
      const key = `${a.text}${a.colorR > 0.5}`;
      if (this.attackText[i] !== key) {
        this.attackText[i] = key;
        label.clear();
        const color: Rgb = [
          0.35 + 0.65 * a.colorR,
          0.35 + 0.65 * a.colorG,
          0.35 + 0.65 * a.colorB,
        ];
        label.line(this.lettering.glyphs, a.text, "roman", -0.3, 1, color);
        this.lettering.touch();
      }
      label.x = a.x + 0.5;
      label.z = a.y + 0.5;
      label.lean = 1;
      label.alpha = 1;
    }
  }

  // ---- Places ----

  setWonder(id: number, text: string, x: number, z: number): void {
    if (this.wonders.has(id)) return;
    const label = this.lettering.add(new Label());
    label.line(this.lettering.glyphs, text, "italic", -0.3, 1, WONDER, 0.045);
    label.x = x;
    label.z = z;
    this.wonders.set(id, label);
    this.lettering.touch();
  }

  /** What mapmakers wrote where they knew nothing. */
  nameTheUnknown(field: Field): void {
    const step = 16;
    const cols = Math.floor(field.width / step);
    const rows = Math.floor(field.rows / step);
    const run = (land: boolean): { x: number; z: number; w: number }[] => {
      const found: { x: number; z: number; w: number }[] = [];
      for (let y = 2; y < rows - 2; y++) {
        let from = -1;
        for (let x = 1; x < cols; x++) {
          let open = x < cols - 1;
          for (let k = -1; k <= 1 && open; k++) {
            open = field.isLand((y + k) * step * field.width + x * step) === land;
          }
          if (open && from < 0) from = x;
          if (!open && from >= 0) {
            found.push({ x: ((from + x) / 2) * step, z: y * step, w: (x - from) * step });
            from = -1;
          }
        }
      }
      return found.sort((a, b) => b.w - a.w);
    };
    const taken: { x: number; z: number }[] = [];
    const place = (land: boolean, texts: string[], face: "roman" | "italic", wide: number) => {
      for (const text of texts) {
        const spot = run(land).find(
          (s) => s.w > 110 && taken.every((t) => Math.hypot(t.x - s.x, (t.z - s.z) * 2) > 0.34 * field.width),
        );
        if (spot === undefined) continue;
        taken.push(spot);
        const label = this.lettering.add(new Label());
        label.ink = true;
        label.lean = 0;
        label.line(this.lettering.glyphs, text, face, -0.3, 1, INK, 0.3);
        label.x = spot.x;
        label.z = spot.z;
        label.size = Math.min(field.width * 0.026, (spot.w * wide) / (label.half * 2));
        this.unknown.push(label);
      }
    };
    place(true, ["TERRA INCOGNITA", "TERRA NONDUM COGNITA"], "roman", 0.66);
    this.lettering.touch();
  }

  // ---- Frames ----

  setMouse(x: number, z: number): void {
    this.mouseX = x;
    this.mouseZ = z;
  }

  hide(on: boolean): void {
    this.hidden = on;
  }

  /** `scale` is pixels a tile, `ratio` real pixels in each of them. */
  frame(dt: number, scale: number, angle: number, ratio: number, night: number): void {
    const { view } = this;
    this.clock += dt;
    const least = LEGIBLE / Math.min(1, ratio) / scale;
    const most = LARGEST / scale;
    const move = 1 - Math.exp(-dt / 0.22);
    const fade = 1 - Math.exp(-dt / 0.12);
    for (const n of this.names.values()) {
      const l = n.label;
      l.x += (n.goalX - l.x) * move;
      l.z += (n.goalZ - l.z) * move;
      const world = l.size;
      const next = world + (n.goalSize - world) * move;
      l.size = next;
      const pixels = next * scale;
      let goal = 0;
      if (n.shown && !this.hidden && pixels > SMALLEST) {
        goal = Math.min(1, (pixels - SMALLEST) / 3) * view.seenAt(l.x, l.z);
        const reach = Math.max(least, Math.min(next, most));
        if (Math.abs(this.mouseX - l.x) < l.half * reach && Math.abs(this.mouseZ - l.z) < reach) {
          goal *= 0.4;
        }
      }
      l.alpha += (goal - l.alpha) * fade;
      if (l.alpha < 0.004) l.alpha = 0;
      else l.y = view.heightAt(l.x, l.z) + 0.4;
      l.least = least;
      l.most = most;
      const drawn = Math.max(least, Math.min(next, most)) * scale;
      const room = (drawn - COUNTED) / (COUNTED_FULLY - COUNTED);
      this.recount(n, goal * (n.near ? 1 : Math.min(1, Math.max(0, room))), dt);
    }
    for (const l of this.attacks) {
      if (l.alpha === 0) continue;
      l.size = 15 / scale;
      l.y = view.heightAt(l.x, l.z) + 0.5;
    }
    for (const l of this.wonders.values()) {
      const goal = this.hidden ? 0 : view.seenAt(l.x, l.z) * Math.min(1, Math.max(0, (scale - 1.6) / 0.8));
      l.alpha += (goal - l.alpha) * fade;
      l.size = Math.min(26, Math.max(13, scale * 2.4)) / scale;
      l.lift = -Math.min(34, 10 + scale * 1.5);
      l.lean = 0.75;
      l.y = view.heightAt(l.x, l.z);
    }
    for (const l of this.unknown) {
      const seen = Math.max(
        view.seenAt(l.x, l.z),
        view.seenAt(l.x - l.half * l.size * 0.6, l.z),
        view.seenAt(l.x + l.half * l.size * 0.6, l.z),
      );
      const big = Math.min(1, Math.max(0, 2.2 - (l.size * scale) / 70));
      l.alpha += (0.5 * (1 - seen) * big - l.alpha) * fade;
      if (l.alpha < 0.004) l.alpha = 0;
    }
    this.lettering.frame(angle, 1 / scale, night);
  }
}
