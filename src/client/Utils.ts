import IntlMessageFormat from "intl-messageformat";
import messages from "./messages.json";

const formats = new Map<string, IntlMessageFormat>();

function lookup(key: string): string | undefined {
  let at: unknown = messages;
  for (const part of key.split(".")) {
    if (typeof at !== "object" || at === null) return undefined;
    at = (at as Record<string, unknown>)[part];
  }
  return typeof at === "string" ? at : undefined;
}

/** The text of a message the engine sends by key. Unknown keys come back. */
export function translateText(
  key: string,
  params: Record<string, string | number> = {},
): string {
  let format = formats.get(key);
  if (format === undefined) {
    const text = lookup(key);
    if (text === undefined) return key;
    format = new IntlMessageFormat(text, "en");
    formats.set(key, format);
  }
  try {
    return String(format.format(params));
  } catch {
    return lookup(key) ?? key;
  }
}

export function createCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.touchAction = "none";
  return canvas;
}

const aspects = new Map<string, Promise<number | null>>();

/** Width over height of an SVG file, or null when it can't be read. */
export function getSvgAspectRatio(src: string): Promise<number | null> {
  let aspect = aspects.get(src);
  if (aspect === undefined) {
    aspect = new Promise((resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve(
          img.naturalHeight === 0 ? null : img.naturalWidth / img.naturalHeight,
        );
      img.onerror = () => resolve(null);
      img.src = src;
    });
    aspects.set(src, aspect);
  }
  return aspect;
}
