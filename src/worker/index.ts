import {
  defaultRoomSettings,
  RoomInfoSchema,
  RoomSettingsSchema,
} from "@openfront/shared/Protocol";
import { z } from "zod";
import { directory } from "./DirectoryObject";
import { newID, newSeed } from "./Ids";
import { music, MUSIC_PATH } from "./Music";
import { readable } from "./RoomList";
import { type RoomObject, WORKER_BUILD } from "./RoomObject";

export { DirectoryObject } from "./DirectoryObject";
export { RoomObject } from "./RoomObject";

const PrivateRoomSchema = z.object({
  name: RoomInfoSchema.shape.name.optional(),
  settings: RoomSettingsSchema.optional(),
});
const MAX_BODY_BYTES = 4096;

const ROOM_PATH = /^\/(api\/rooms|ws)\/([A-Za-z0-9]{8,10})$/;
const NEXT_PATH = /^\/api\/rooms\/([A-Za-z0-9]{8,10})\/next$/;
const SERVER_PATH = /^\/(api|ws)(\/|$)/;

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    try {
      if (MUSIC_PATH.test(pathname)) return await music(request, env.ASSETS);
      if (pathname === "/api/rooms") {
        if (request.method === "GET") {
          return json((await directory(env).rooms()).filter(readable));
        }
        if (request.method === "POST") return await makeRoom(request, env);
        return fail(405, "GET or POST only");
      }
      const [, before] = NEXT_PATH.exec(pathname) ?? [];
      if (before !== undefined) {
        if (request.method !== "POST") return fail(405, "POST only");
        if (await isBusy(env.NEW_ROOMS, request)) return fail(429, "Slow down");
        const next = await env.ROOMS.getByName(before).next();
        return next === null ? fail(404, "No such room") : json({ id: next });
      }
      const [, area, id] = ROOM_PATH.exec(pathname) ?? [];
      if (area === undefined) {
        // Link previews and old browsers don't say they navigate, so a page
        // that isn't a file, like /r/<id>, reaches the Worker.
        if (!SERVER_PATH.test(pathname)) return await env.ASSETS.fetch(request);
        return fail(404, "Not found");
      }
      if (request.method !== "GET") return fail(405, "GET only");
      const room = env.ROOMS.getByName(id);
      if (area === "ws") return await enter(request, env, room);
      const info = await room.info();
      return info === null ? fail(404, "No such room") : json(info);
    } catch (error) {
      const detail = {
        event: "request failed",
        pathname,
        error: String(error),
      };
      console.error(JSON.stringify(detail));
      return fail(503, "Try again in a moment");
    }
  },
} satisfies ExportedHandler<Env>;

async function makeRoom(request: Request, env: Env): Promise<Response> {
  if (await isBusy(env.NEW_ROOMS, request)) return fail(429, "Slow down");
  const size = Number(request.headers.get("content-length") ?? 0);
  if (size > MAX_BODY_BYTES) return fail(413, "Too large");
  const body: unknown =
    size === 0 ? {} : await request.json().catch(() => null);
  const wish = PrivateRoomSchema.safeParse(body);
  if (!wish.success) return fail(400, z.prettifyError(wish.error));

  const seed = newSeed();
  const settings = wish.data.settings ?? defaultRoomSettings(seed);
  // Seed 0 asks for any world.
  if (settings.world.seed === 0) settings.world.seed = seed;
  const name = wish.data.name?.trim() ?? "";
  const id = newID();
  const room = await env.ROOMS.getByName(id).create({
    id,
    open: false,
    name: name === "" ? "Private world" : name,
    settings,
  });
  return room === null ? fail(503, "Try again") : json({ id }, 201);
}

async function enter(
  request: Request,
  env: Env,
  room: DurableObjectStub<RoomObject>,
): Promise<Response> {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return fail(426, "WebSocket only");
  }
  if (await isBusy(env.ENTRIES, request)) return fail(429, "Slow down");
  const signed = new Request(request);
  signed.headers.set(WORKER_BUILD, env.BUILD);
  return room.fetch(signed);
}

/** Whether this address has done it too often in the last minute. */
async function isBusy(limit: RateLimit, request: Request): Promise<boolean> {
  const key = request.headers.get("cf-connecting-ip") ?? "";
  return !(await limit.limit({ key })).success;
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

function fail(status: number, error: string): Response {
  return json({ error }, status);
}
