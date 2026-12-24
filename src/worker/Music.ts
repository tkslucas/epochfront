/** Pieces of music, whose names change with their content. */
export const MUSIC_PATH = /^\/assets\/[^/]+\.m4a$/;

const RANGE = /^bytes=(\d*)-(\d*)$/;

interface Assets {
  fetch(url: URL): Promise<Response>;
}

/** Serves a piece in parts, which Safari insists on and assets don't offer. */
export async function music(
  request: Request,
  assets: Assets,
): Promise<Response> {
  const file = await assets.fetch(new URL(request.url));
  // A missing file comes back as the page itself.
  if (!file.ok || file.headers.get("content-type")?.includes("text/html")) {
    await file.body?.cancel();
    return new Response("Not found", { status: 404 });
  }
  const headers = new Headers({
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=31536000, immutable",
    "content-type": "audio/mp4",
  });
  const range = request.headers.get("range");
  if (range === null) return new Response(file.body, { headers });

  const piece = await file.blob();
  const part = partOf(range, piece.size);
  if (part === null) return new Response(piece, { headers });
  if (part === "beyond") {
    headers.set("content-range", `bytes */${piece.size}`);
    return new Response(null, { status: 416, headers });
  }
  const { from, to } = part;
  headers.set("content-range", `bytes ${from}-${to}/${piece.size}`);
  return new Response(piece.slice(from, to + 1), { status: 206, headers });
}

interface Part {
  from: number;
  /** The last byte, included. */
  to: number;
}

/** Null for a range we don't understand, which is served whole. */
export function partOf(range: string, size: number): Part | "beyond" | null {
  const [, first, last] = RANGE.exec(range) ?? [];
  if (first === undefined || (first === "" && last === "")) return null;
  const from = first === "" ? Math.max(0, size - Number(last)) : Number(first);
  const to = first === "" || last === "" ? size - 1 : Number(last);
  if (from >= size) return "beyond";
  return to < from ? null : { from, to: Math.min(to, size - 1) };
}
