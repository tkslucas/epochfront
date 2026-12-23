import { Platform } from "../Platform";

/** What opens the menu of a place on the map. */
export const openMenu = (): string =>
  Platform.isTouch ? "Tap" : "Right-click";

/** Sends troops wherever they can get to, at any distance. */
export const sendTo = (place: string): string =>
  `${openMenu()} ${place}, then the middle button,`;

/** The same for land beside one's own, where a click is enough. */
export const spreadTo = (place: string): string =>
  Platform.isTouch ? sendTo(place) : `Click ${place}`;
