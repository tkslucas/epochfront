import { ICONS } from "./icons.gen";

const files = import.meta.glob<string>(
  ["../{hud,panels,world,ui}/**/*.ts", "!**/dev/**", "!**/*.gen.ts"],
  { query: "?raw", import: "default", eager: true },
);

it("every icon the game names is in the set", () => {
  const missing = Object.entries(files).flatMap(([file, text]) =>
    [...text.matchAll(/\bicon(?:: |\()\s*"([\w-]+)"/g)]
      .filter(([, name]) => ICONS[name] === undefined)
      .map(([, name]) => `${file}: ${name}`),
  );
  expect(Object.keys(files).length).toBeGreaterThan(50);
  expect(missing).toEqual([]);
});
