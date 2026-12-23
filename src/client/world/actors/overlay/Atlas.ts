import { BUILDINGS } from "@openfront/engine-api/epoch/Structures";
import { LANDMARKS } from "@openfront/engine-api/epoch/Landmarks";
import { RESOURCES } from "@openfront/engine-api/epoch/Resources";
import { WONDERS } from "@openfront/engine-api/epoch/Wonders";
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from "three";
import { ICONS } from "../../../ui/icons.gen";

export const ICON_COLUMNS = 10;
export const ICON_ROWS = 10;
const CELL = 128;

/** The first ten cells are digits. */
const CELLS = new Map<string, number>();
for (const { icon } of [...BUILDINGS, ...WONDERS, ...RESOURCES, ...LANDMARKS, { icon: "house" }, { icon: "spyglass" }])
  if (!CELLS.has(icon)) CELLS.set(icon, 10 + CELLS.size);

export const iconCell = (name: string): number => CELLS.get(name) ?? 10;

/** Icons and digits as white on clear, one cell each. */
export function iconAtlas(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = ICON_COLUMNS * CELL;
  canvas.height = ICON_ROWS * CELL;
  const g = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  texture.flipY = false;
  const corner = (cell: number): [number, number] => [(cell % ICON_COLUMNS) * CELL, Math.floor(cell / ICON_COLUMNS) * CELL];
  const digits = () => {
    g.clearRect(0, 0, 10 * CELL, CELL);
    g.fillStyle = "#fff";
    g.font = "800 118px 'Alegreya Sans', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    for (let i = 0; i < 10; i++) g.fillText(String(i), (i + 0.5) * CELL, CELL * 0.82);
    texture.needsUpdate = true;
  };
  digits();
  void document.fonts?.load("800 118px 'Alegreya Sans'").then(digits, () => {});
  for (const [name, cell] of CELLS) {
    const body = ICONS[name];
    if (body === undefined) continue;
    const image = new Image();
    image.onload = () => {
      const [x, y] = corner(cell);
      g.drawImage(image, x + 6, y + 6, CELL - 12, CELL - 12);
      texture.needsUpdate = true;
    };
    image.src = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${CELL}" height="${CELL}" color="#fff">${body}</svg>`)}`;
  }
  return texture;
}
