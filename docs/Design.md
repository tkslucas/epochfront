# Epochfront

A real-time territory game built on OpenFront's engine, with Civilization's arc: ages, a tech tree, golden ages, districts, wonders and a world to discover. No turns.

**Core kept from OpenFront:** click to expand, one troop pool, attack ratio, alliances, boats, trade, trains, nukes, deterministic lockstep simulation.

## What a game feels like

1. You pick a start on a parchment map: only coastlines are drawn.
2. The ground around your land turns from paper into a 3D world as you grow. Villages, resources and natural wonders appear. Seeing any of a civilization's or tribe's land shows all of it from then on.
3. Every technology opens one or two things on the build bar, which shows all of them from the start, the locked ones small and dim. Strategic resources show up when you learn to use them, sometimes on someone else's land. Scouts (each one out makes the next half as much dearer) go where you send them, then wander toward villages and natural wonders in sight until their supplies run out; your land and your allies' use none, every find restocks them, and a click turns them elsewhere (`engine/src/epoch/Scouting.ts`). With Printing Press they become spies: they hide for ten seconds where a rival makes gold or science, or in a fort, to take a tenth of the gold saved, copy up to a minute of science, or stop the fort for 20 seconds. Gold and science count once they are on friendly land, working forts catch those within 15 tiles, and a visited building is on its guard for a minute (`engine/src/epoch/Spying.ts`).
4. Two of an age's three technologies carry you into the next. Some also need one from another path (a small badge on its icon in the tree), so by the end of the Renaissance everyone has the first three. Each age has its own lettering, on the map and in the interface, and no color of its own: colors belong to the paths. Your cities, ships and armies change with it, and it brings a golden age: pick which within 30 seconds, or your path picks. The same goes for what to learn: with nothing chosen for 30 seconds, the marked technology starts by itself.
5. You win by land (65%), by the star voyage (spaceport, three stages, the last with AI, and a countdown everyone sees), or by heritage (hold 8 wonders for 3 minutes).

## Few buildings that grow

A building keeps its slot on the build bar and one technology changes what it is (`turn` in `Structures.ts`): commerce, whose caravans walk dirt roads to nearby cities and ports, becomes industry with railways at Industrialization, airfields become missile silos at Nuclear Fission (atom bombs take the slot of air strikes), and forts also help your own attacks nearby from Castles on. OpenFront's hydrogen bomb and MIRV stay in the engine, unused (`LEFT_OUT`). Units you steer, scouts and warships, have their own group on the bar and the same badge on the map from afar.

## Three paths

Attack, gold and science (`Paths.ts`) run through everything: the three countries to choose from (Rome, Britain, Greece), the three rows of the tech tree and the three golden ages. The other countries lead rivals, each on one of the paths. There are two currencies, gold and science, no culture and no doctrines. No building makes science: cities find a little, and from Philosophy on the three most learned allies and trade with other civilizations teach the rest (`alliesTeach`, `tradeTeaches` in `Rules.ts`).

## Twists

The usual rules are one card on the first screen; the other two carry twists such as Random start or Double gold, tagged on their map. `TWISTS` in `packages/shared/src/RoomDefaults.ts` lists them, `toGameConfig` in `Protocol.ts` says what each does, and solo games and private rooms can combine any.

## Data


All content is data in `packages/engine-api/src/epoch/`: paths, ages, techs, golden ages, wonders, civs, resources, landmarks, buildings. `State.ts` is what the engine tells the client (`GameUpdateType.Epoch`). Rules both sides compute live in `packages/engine-lib/src/epoch/`.

## Layout

| Path | What |
| --- | --- |
| `packages/engine*` | Simulation. Deterministic: seeded PRNG, `DetMath`, no DOM, no dates |
| `packages/engine-lib/src/worldgen` | Generated worlds from a seed |
| `packages/shared/src/Protocol.ts` | Client and room messages, room settings |
| `src/worker` | Cloudflare Worker and Durable Objects: rooms relay turns, they don't simulate |
| `src/client/world` | 3D renderer (three.js) |
| `src/client/world/models` | Procedural geometry |
| `src/client/hud` | In-game interface (Lit): map bottom left, news bottom right, gold, troops and science over the build bar |
| `src/client/home` | Home page and lobby |
| `src/client/audio` | Generated music and cues |
| `src/client/render` | OpenFront's 2D renderer, for machines without a graphics card |

## Look

The more something matters, the bigger its symbol on the map: resources, buildings, villages, natural wonders, wonders. Each age has its own lettering for the names of its countries (`world/labels/ageFaces.ts`).

A cartographer's map that comes alive: a warm, sunlit tabletop diorama, never grey or gritty.

- **Unexplored:** parchment `#e6d5ae`, ink `#4a3423`, engraved coastlines.
- **World:** stylised low-poly, flat-shaded, sun from the north-west, soft long shadows. Grass `#86a857`, dry grass `#c2ad66`, forest `#4b7747`, rock `#8e8579`, snow `#f4f1e8`, sand `#e7d3a1`, shallows `#55b5b4`, deep water `#1c4a66`.
- **Ownership** reads at a glance: roofs, sails and banners in the owner's color, a bright ribbon on borders, territory tinted.
- **Interface:** dark ink panels `rgba(17,23,27,.88)`, brass hairlines `#b08d57`, text `#f1e8d6`, muted `#b5a990`, good `#8fc27a`, bad `#e2705a`. The accent is the current age's (`AGES[].accent`).
- **Type:** IM Fell English for titles and map names, Alegreya Sans for everything else, tabular numbers.
- Icons are from game-icons.net (CC BY 3.0) by the names in the data files.

## Conventions

- Sentence case, no emojis, American spelling. No helper text under a label unless it says what the label can't.
- Comments: at most two lines, only for what the code can't say.
- World units are tiles: `x` east, `z` south, `y` up. Tile `(x, y)` is centered on `(x + 0.5, y + 0.5)`.
- Troops are stored ×10; show them with `renderTroops`.
- Check with `npx tsc --noEmit` and `npx vitest run <file>`. Never start long-running servers on ports 8787 or 5173 without stopping them.
