import type { UserSettings } from "../UserSettings";

const system = window.matchMedia?.("(prefers-color-scheme: dark)") ?? null;
const PAGE = { light: "#dcc998", dark: "#111a24" };

// The player's choice; null follows the system.
let choice: boolean | null = null;
// Kept, not asked for each frame: Chrome drops the change event of a query
// whose `matches` is read just before it.
let night = system?.matches ?? false;
let current = false;
const subscribers = new Set<() => void>();

/** Whether the world is drawn by night: the player's choice, or the system's. */
export const isDark = (): boolean => choice ?? night;

function refresh(): void {
  const dark = isDark();
  document.documentElement.classList.toggle("dark", dark);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? PAGE.dark : PAGE.light);
  if (dark === current) return;
  current = dark;
  for (const cb of [...subscribers]) cb();
}
system?.addEventListener?.("change", (e) => {
  night = e.matches;
  refresh();
});

/** Calls `cb` when day turns to night or back. Returns the unsubscribe. */
export function onDarkChange(cb: () => void): () => void {
  subscribers.add(cb);
  return () => void subscribers.delete(cb);
}

/** Reads the player's choice and marks <html> with `dark`. */
export function applyDarkMode(settings: UserSettings): void {
  choice = settings.darkMode();
  refresh();
}
