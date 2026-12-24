# Epochfront

A real-time territory game built on OpenFront's engine, with Civilization's arc: ages, a tech tree, golden ages, districts, wonders and a world to discover. No turns.

**Core kept from OpenFront:** click to expand, one troop pool, attack ratio, alliances, boats, trade, trains, nukes, deterministic lockstep simulation.

## What a game feels like

1. You pick a start on a parchment map: only coastlines are drawn.
2. The ground around your land turns from paper into a 3D world as you grow. Villages, resources and natural wonders appear. Seeing any of a civilization's or tribe's land shows all of it from then on.
3. Every technology is named after the one thing it gives, with that thing's icon, plus at most one bonus. The build bar shows all of them from the start, the locked ones small and dim. Strategic resources show up when you learn to use them, sometimes on someone else's land. Scouts last two minutes, shown as a ring that empties around their badge; they go where you send them, explore by themselves after that, and a click turns them elsewhere. Their price doubles every age and rises by half for each one out, up to five times (`scoutPrice`). Any country's building teaches some science once per age, and a wonder lends its effect for two minutes, its owner keeping it; both are always safe (`engine/src/epoch/Errands.ts`).
4. Two of an age's three technologies carry you into the next. Some also need one from another path, and everything from the Medieval age on starts with Commerce. Each age has its own lettering, on the map and in the interface, and no color of its own: colors belong to the paths. Your cities, ships and armies change with it, and it brings a golden age: pick which within 30 seconds, or your path picks. The same goes for what to learn: with nothing chosen for 30 seconds, the marked technology starts by itself.
5. You win by land (65%), by the star voyage (spaceport, three stages, the last with AI, and a countdown everyone sees), or by heritage (build 6 wonders and keep them for 3 minutes; captured ones give their bonus but don't count). A wonder takes a minute and does one thing; only Colossus, the Golden Gate Bridge and the Sydney Opera House need the coast. The price goes by age, and up 40% for each one you built and still hold.

## Few buildings that grow

A building keeps its slot on the build bar and one technology changes what it is (`turn` in `Structures.ts`): commerce, whose caravans walk dirt trails to nearby cities and ports, gets stone roads with Roads and becomes industry with railways at Industry. Towns need no technology, commerce comes with Commerce, harbors and warships with Harbor. Forts only defend. The bar has four groups: towns and forts, units you steer (scouts, warships), wonders and the spaceport, and weapons. Units have the same badge on the map from afar.

## The tree is a map

Each age is a slab of its own material (stone, oak, paper, steel, sky: `panels/tree/materials.ts`), cut to its own edge. You see up to the next age; the rest lies under the torn chart unexplored land is drawn on. Each technology still unknown is a place there, engraved like the sea monsters, without a name, on land made for it (`unknownLand.ts`, `vignettes.ts`), with dotted trails for what leads where. Another strip is torn off as each age passes. A technology shows only its icon and name; hovering tells the rest, wonders too.

## Weapons you aim

Build a launcher near the front, then pick a target in its reach (`WEAPONS` in `Structures.ts`, `ShotExecution.ts`). Catapults hit forts and troops. Cannons reach farther and take a level off any building. Airfields send planes that drop a line of fire: nobody crosses it until it is out, and missile batteries can shoot the planes down. Silos, with the hydrogen bomb and MIRV, reach the whole map and keep the planes. There is no atom bomb.

## Fights at sea

The engine fires one shell at a time; the client shows it as a volley from the side that faces the target (`things/Broadsides.ts`): fire arrows, then cannons in powder smoke, turrets and beams, by age. The first shot lands when the engine's does, the others hit or raise a splash. Our own sea fights are also heard.

## Scouts against scouts

From the Modern age scouts can also steal from anyone but allies: gold from commerce and harbors, science from towns, a wonder's effect for two minutes; they can switch a fort or launcher off for 20 seconds, and missile batteries from the Space age. A thief is in plain sight for the ten seconds it takes, with a bar that fills, and a rival's scout on your land makes a soft sound and a mark at the edge of the screen. Forts stop armies, scouts stop scouts: one sent to your own building stands guard and catches every thief who comes close (`Spies.ts`). Guards last two minutes like any scout, so you watch for thieves instead of paying once.

## Three paths

Attack, gold and science (`Paths.ts`) run through everything: the three countries to choose from (Rome, Britain, Greece), the three rows of the tech tree and the three golden ages. The other countries lead rivals, each on one of the paths. There are two currencies, gold and science, no culture and no doctrines. No building makes science: cities find a little, and from Printing Press on the three most learned allies and trade with other civilizations teach the rest (`alliesTeach`, `tradeTeaches` in `Rules.ts`).

## Twists

The usual rules are one card on the first screen; the other two carry twists such as Random start or Double gold, tagged on their map. `TWISTS` in `packages/shared/src/RoomDefaults.ts` lists them, `toGameConfig` in `Protocol.ts` says what each does, and solo games and private rooms can combine any. The maps on the cards are charts like the one the game opens on: `home/chart/sheet.ts` draws the paper and coasts in a worker, as `paper.glsl` does, and `drawings.ts` the mountains, creatures and frame.

## Data

All content is data in `packages/engine-api/src/epoch/`: paths, ages, techs, golden ages, wonders, civs, resources, landmarks, buildings. `State.ts` is what the engine tells the client (`GameUpdateType.Epoch`). Rules both sides compute live in `packages/engine-lib/src/epoch/`.

## Layout

| Path                               | What                                                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `packages/engine*`                 | Simulation. Deterministic: seeded PRNG, `DetMath`, no DOM, no dates                                      |
| `packages/engine-lib/src/worldgen` | Generated worlds from a seed                                                                             |
| `packages/shared/src/Protocol.ts`  | Client and room messages, room settings                                                                  |
| `src/worker`                       | Cloudflare Worker and Durable Objects: rooms relay turns, they don't simulate                            |
| `src/client/world`                 | 3D renderer (three.js)                                                                                   |
| `src/client/world/models`          | Procedural geometry                                                                                      |
| `src/client/hud`                   | In-game interface (Lit): map bottom left, news bottom right, gold, troops and science over the build bar |
| `src/client/home`                  | Home page and lobby                                                                                      |
| `src/client/sound`                 | Mixer, effects and cues; `music` picks and streams the soundtrack                                        |
| `src/client/render`                | OpenFront's 2D renderer, for machines without a graphics card                                            |

## Look

The more something matters, the bigger its symbol on the map: resources, buildings, villages, natural wonders, wonders. Each age has its own lettering for the names of its countries (`world/labels/ageFaces.ts`).

A cartographer's map that comes alive: a warm, sunlit tabletop diorama, never grey or gritty.

- **Unexplored:** parchment `#e6d5ae`, ink `#4a3423`, engraved coastlines.
- **World:** stylised low-poly, flat-shaded, sun from the north-west, soft long shadows. Grass `#86a857`, dry grass `#c2ad66`, forest `#4b7747`, rock `#8e8579`, snow `#f4f1e8`, sand `#e7d3a1`, shallows `#55b5b4`, deep water `#1c4a66`.
- **Settled land:** fields around cities, and a way from each building to the nearest city of the same people: dirt at first, then gravel, then asphalt.
- **Things grow out of the land**, with no disc under them: grass, sand or snow comes up to the walls, paving crumbles into it, trees close in unevenly, and what reaches over the sea gets a beach with rocks.
- **Turned buildings** show it: a market gives way to a factory, an airfield to a missile silo, and a fort gets a siege engine of its age before its walls. Caravans walk the dirt roads until railways replace them.
- **Dark mode** is night on the same map: light, haze and sky turn blue and dim, and more windows are lit. Unexplored land is warm gray and the sea dark blue, so neither passes for the other.
- **Ownership** reads at a glance: roofs, sails and banners in the owner's color, a bright ribbon on borders, territory tinted.
- **Interface:** dark ink panels `rgba(17,23,27,.88)`, brass hairlines `#b08d57`, text `#f1e8d6`, muted `#b5a990`, good `#8fc27a`, bad `#e2705a`. The accent is the current age's (`AGES[].accent`).
- **Type:** IM Fell English for titles and map names, Alegreya Sans for everything else, tabular numbers.
- Icons are from game-icons.net (CC BY 3.0) by the names in the data files.

## Sound

Recordings of real players, one soundtrack that grows with the ages: lyre, flute and frame drum, then lute, whistle and choir, a baroque orchestra, a symphony orchestra, and that orchestra with something wide around it.

- **An age** has its own playlist (`sound/music/pieces.ts`). It opens with the first piece, then goes on at random, with some quiet between pieces.
- **Learning an age** fades the old piece out, plays the age's cue, then starts the new one.
- **War** has bolder playlists, one of blades and one of guns. It takes a few seconds of heavy fighting to start and a long calm to end (`WarWatch.ts`).
- **Pieces** are streamed, one at a time, and set to -18 LUFS. Cues step in front of them.

## How the world is drawn

Everything is drawn straight to the screen, without passes over the finished picture. No models or textures are loaded: all are made by code, at the start or shortly before they are needed.

| Where, in `src/client/world`      | What                                                                                                                                                                                                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `light.glsl`, `Grade.ts`          | Light by day and night, haze and the film curve that ground, trees and models share                                                                                                                                                    |
| `terrain/ground.frag.glsl`        | Land, water and borders, all in one shader over a height map                                                                                                                                                                           |
| `land.glsl`                       | The colors of land by climate, which the ground and the lawns of models share                                                                                                                                                          |
| `terrain/Field.ts`                | Heights, level places for buildings, and shores filled in where one overhangs the sea. Only drawn: to the game it is still sea                                                                                                         |
| `terrain/Soil.ts`, `Trail.ts`     | Ways, fields, and the prints of models. The plots must match `tilled` in the ground shader                                                                                                                                             |
| `models/kit/Footprint.ts`         | What a model is from above: paving and water, worn earth, shade. Its floor lies just under the ground, which is drawn after it and lets paving and water through. Paint a lawn or a hill with `asLand` for it to take the land's color |
| `terrain/Trees.ts`, `Forest.ts`   | Tree shapes, and where they stand                                                                                                                                                                                                      |
| `models/kit`                      | What models are built from: `Mesh`, `Parts`, `Props`, `Nature`, and `Paint` for color, grain, gloss and glow                                                                                                                           |
| `models/kit/Bake.ts`              | Packs a model for the GPU and bakes in the shade its parts throw on each other                                                                                                                                                         |
| `models/kit/Motion.ts`, `Life.ts` | What moves by itself: sails, flags and cranes, and the people, carts, boats and birds about. `m.move(motion, draw)` hangs what `draw` adds on a joint; draw additions in `m.aside` so that the rest keeps its dice                     |
| `models/index.ts`                 | Every model by name, and `padOf`: the ground each building covers, kept level and free of trees                                                                                                                                        |
| `models/structures`               | Buildings, one drawing for each of the five ages, `Siege.ts` for forts that have turned                                                                                                                                                |
| `actors/core/Models.ts`           | Draws all models of one shape at once                                                                                                                                                                                                  |
| `actors/core/Stir.ts`             | Moves the parts that hang on joints, in the vertex shader. Only near models draw them with it, as it costs a lot; from below 9 pixels a unit all is still and people are gone                                                          |
| `actors/core/Lod.ts`              | Simpler versions of models for afar. What buildings may turn into next is made ahead, a little a frame                                                                                                                                 |
| `actors/core/Sunlight.ts`         | The shadow map, drawn for every other frame                                                                                                                                                                                            |
| `actors/things/Helm.ts`           | Turns the engine's tile paths into the smooth courses boats are seen on                                                                                                                                                                |

See the models side by side with `npx vite -c src/client/world/models/preview/vite.config.ts`. `models.test.ts` has the limits on their size and triangles. To see one move: `node src/client/world/actors/harness/shoot.mjs alive:City-1-12:60`, or `turns:City-1:36` for how it is built, taken and lost.

Soldiers are drawn by one shader that knows what each does (`MARCH` in `Models.ts`): march in, fight, turn and run, or fall. Those who lose a tile run for their own land, in their own color and age (`rout` in `Fronts.ts`).

## Conventions

- Sentence case, no emojis, American spelling. No helper text under a label unless it says what the label can't.
- Comments: at most two lines, only for what the code can't say.
- World units are tiles: `x` east, `z` south, `y` up. Tile `(x, y)` is centered on `(x + 0.5, y + 0.5)`.
- Troops are stored ×10; show them with `renderTroops`.
- Check with `npx tsc --noEmit` and `npx vitest run <file>`. Never start long-running servers on ports 8787 or 5173 without stopping them.
