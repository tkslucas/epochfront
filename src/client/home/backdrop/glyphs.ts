/** Settlements through the ages on a 24 grid standing on its bottom edge. */
export interface Glyph {
  body: string;
  /** In the owner's color. */
  roof: string;
  /** Ink only. */
  line?: string;
}

export const SETTLEMENTS: readonly Glyph[] = [
  { body: "M6 22v-7h12v7z", roof: "M3 16L12 6l9 10z", line: "M11 22v-4h3v4" },
  {
    body: "M4 20h16v2H4zM6 12h2.4v8H6zM10.8 12h2.4v8h-2.4zM15.6 12H18v8h-2.4z",
    roof: "M3 12l9-6 9 6z",
  },
  {
    body: "M3 22V10h2v2h2v-2h2v5h1V6h2v2h2V6h2v9h1v-5h2v2h2v-2h2v12z",
    roof: "M12 6V1l6 2-6 2z",
    line: "M11 22v-4h3v4",
  },
  {
    body: "M4 22v-8h16v8z",
    roof: "M6.5 14a5.5 6 0 0 1 11 0z",
    line: "M12 8V4M7 22v-4M12 22v-4M17 22v-4",
  },
  {
    body: "M2 22v-8l5-3v3l5-3v3l4-2V3h3v19z",
    roof: "M2 14l5-3v3l5-3v3l4-2v3H2z",
    line: "M5 19h2M10 19h2",
  },
  {
    body: "M3 22V12h5V4h7v5h6v13z",
    roof: "M8 4h7v3H8zM3 12h5v2H3zM15 9h6v2h-6z",
    line: "M11 10v9M5.500 16v4M18 13v7",
  },
  {
    body: "M3 22c2.500-5 2.500-9 1.500-13h6c-1 4-1 8 1.500 13zM14 22V8h7v14z",
    roof: "M4.500 9h6v2.500h-6zM14 8h7v3h-7z",
    line: "M17.500 8V3",
  },
  {
    body: "M12 1c3 3 4 7 4 12l1 6H7l1-6c0-5 1-9 4-12z",
    roof: "M8 13l-4 6v3l4-3zM16 13l4 6v3l-4-3zM12 1c1.500 1.500 2.500 3.500 3.200 6H8.800C9.500 4.500 10.500 2.500 12 1z",
    line: "M12 19v3",
  },
];

export const SAIL = {
  hull: "M2 16h20l-3 5H6z",
  sail: "M11 3v11H4c2-3 5-7 7-11zM13 5c3 2 5 6 6 9h-6z",
};
export const STEAMER = {
  hull: "M1 15h22l-3 6H4z",
  sail: "M7 11h10v4H7zM9 5h2.500v6H9zM14 5h2.500v6H14z",
};
export const PLANE =
  "M12 2l2 7 8 5v2l-8-2-1 5 3 2v1l-4-1-4 1v-1l3-2-1-5-8 2v-2l8-5z";
