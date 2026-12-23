import { OWNER_MASK } from "../render/gl/utils/TileCodec";
import type { GameView } from "../view";

const EVERY_MS = 1000;

/** The map at minimap size: who owns each cell, and who borders whom. */
export class OwnerGrid {
  readonly width: number;
  readonly height: number;
  /** Tiles per cell. */
  readonly step: number;
  readonly owners: Uint16Array;
  readonly land: Uint8Array;
  private readonly refs: Uint32Array;
  private neighbors = new Map<number, Set<number>>();
  private at = -Infinity;
  private terrain = -1;
  /** Goes up with every refresh. */
  version = 0;

  constructor(
    private readonly game: GameView,
    maxWidth: number,
    maxHeight: number,
  ) {
    this.step = Math.max(game.width() / maxWidth, game.height() / maxHeight, 1);
    this.width = Math.max(1, Math.floor(game.width() / this.step));
    this.height = Math.max(1, Math.floor(game.height() / this.step));
    const cells = this.width * this.height;
    this.owners = new Uint16Array(cells);
    this.land = new Uint8Array(cells);
    this.refs = new Uint32Array(cells);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        this.refs[y * this.width + x] = game.ref(
          Math.floor((x + 0.5) * this.step),
          Math.floor((y + 0.5) * this.step),
        );
      }
    }
  }

  /** Samples again when a second has passed. */
  refresh(): void {
    const now = performance.now();
    if (now - this.at < EVERY_MS) return;
    this.at = now;
    this.version++;
    const { game, refs, owners, land, width } = this;
    if (this.terrain !== game.terrainVersion()) {
      this.terrain = game.terrainVersion();
      for (let i = 0; i < refs.length; i++) land[i] = +game.isLand(refs[i]);
    }
    const state = game.tileStateBuffer();
    for (let i = 0; i < refs.length; i++)
      owners[i] = state[refs[i]] & OWNER_MASK;

    this.neighbors = new Map();
    const touch = (a: number, b: number) => {
      if (a === b || a === 0 || b === 0) return;
      this.of(a).add(b);
      this.of(b).add(a);
    };
    for (let i = 0; i < owners.length; i++) {
      if ((i + 1) % width !== 0) touch(owners[i], owners[i + 1]);
      if (i + width < owners.length) touch(owners[i], owners[i + width]);
    }
  }

  /** smallIDs of everyone whose land touches this player's. */
  neighborsOf(smallID: number): ReadonlySet<number> {
    return this.neighbors.get(smallID) ?? NONE;
  }

  private of(id: number): Set<number> {
    let set = this.neighbors.get(id);
    if (set === undefined) this.neighbors.set(id, (set = new Set()));
    return set;
  }
}

const NONE: ReadonlySet<number> = new Set();
