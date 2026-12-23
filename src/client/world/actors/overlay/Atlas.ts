import { BUILDINGS } from "@openfront/engine-api/epoch/Structures";
import { LANDMARKS } from "@openfront/engine-api/epoch/Landmarks";
import { RESOURCES } from "@openfront/engine-api/epoch/Resources";
import { WONDERS } from "@openfront/engine-api/epoch/Wonders";
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from "three";
import { ICONS } from "../../../ui/icons.gen";

export const ICON_COLUMNS = 10;
export const ICON_ROWS = 10;
const CELL = 128;
/** Room around an icon for its outline, and the share of a cell left for it. */
const MARGIN = 14;
/** Its width on the icons' own grid of 512. */
const OUTLINE = 34;
export const ICON_SHARE = 1 - (2 * MARGIN) / CELL;

/** The first ten cells are digits. */
const CELLS = new Map<string, number>();
for (const { icon } of [...BUILDINGS, ...WONDERS, ...RESOURCES, ...LANDMARKS, ...BUILDINGS.flatMap((b) => (b.turns ?? []).flatMap(({ icon }) => (icon === undefined ? [] : [{ icon }]))), { icon: "three-huts" }, { icon: "spyglass" }, { icon: "spy" }, { icon: "crossed-swords" }])
  if (!CELLS.has(icon)) CELLS.set(icon, 10 + CELLS.size);

export const iconCell = (name: string): number => CELLS.get(name) ?? 10;

/** Icons in white on a wider red outline, so green is the icon and alpha both; digits have none. */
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
  texture.premultiplyAlpha = true;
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
    const [x, y] = corner(cell);
    const draw = (color: string, extra: string) => {
      const image = new Image();
      const side = CELL - 2 * MARGIN;
      image.src = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-OUTLINE} ${-OUTLINE} ${512 + 2 * OUTLINE} ${512 + 2 * OUTLINE}" width="${CELL}" height="${CELL}" color="${color}" ${extra}>${body}</svg>`)}`;
      const out = (side / 512) * OUTLINE;
      return image.decode().then(() => () => g.drawImage(image, x + MARGIN - out, y + MARGIN - out, side + 2 * out, side + 2 * out));
    };
    void Promise.all([draw("#f00", `stroke="#f00" stroke-width="${OUTLINE * 2}" stroke-linejoin="round"`), draw("#fff", "")]).then((layers) => {
      for (const layer of layers) layer();
      texture.needsUpdate = true;
    }, () => {});
  }
  return texture;
}
