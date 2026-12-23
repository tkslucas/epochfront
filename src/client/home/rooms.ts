import type { RoomInfo, RoomSettings } from "@openfront/shared/Protocol";

/** Open rooms, lobbies first. Null when the server can't be reached. */
export async function openRooms(
  signal: AbortSignal,
): Promise<RoomInfo[] | null> {
  try {
    const res = await fetch("/api/rooms", { signal });
    return res.ok ? ((await res.json()) as RoomInfo[]) : null;
  } catch {
    return null;
  }
}

export async function findRoom(
  id: string,
): Promise<RoomInfo | "missing" | null> {
  try {
    const res = await fetch(`/api/rooms/${id}`);
    if (res.status === 404) return "missing";
    return res.ok ? ((await res.json()) as RoomInfo) : null;
  } catch {
    return null;
  }
}

export async function createRoom(
  settings: RoomSettings,
  name: string,
): Promise<{ id: string } | "slow" | null> {
  try {
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ settings, name }),
    });
    if (res.status === 429) return "slow";
    return res.ok ? ((await res.json()) as { id: string }) : null;
  } catch {
    return null;
  }
}

/** The room everyone in this one goes on to when they play again. */
export async function nextRoom(id: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/rooms/${id}/next`, { method: "POST" });
    return res.ok ? ((await res.json()) as { id: string }).id : null;
  } catch {
    return null;
  }
}

/** A room's code, from the code itself or a link to it. */
export function readCode(text: string): string | null {
  const [, id] = /(?:^|\/r\/)([A-Za-z0-9]{8,10})\/?$/.exec(text.trim()) ?? [];
  return id ?? null;
}

export const roomLink = (id: string): string => `${location.origin}/r/${id}`;

export function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  if (m === 0) return `${Math.max(1, Math.floor(seconds))} s`;
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
