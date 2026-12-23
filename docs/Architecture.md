# Architecture

The simulation doesn't run on the server. Every client runs its own copy in a worker, fed the same orders in the same order, so it must be deterministic.

1. A player acts; the client sends an **intent** to the room.
2. Every 100 ms the room seals the intents it has into a numbered **turn** and sends it to everyone.
3. Each client hands the turn to its worker, which makes an **execution** for each intent and runs one tick. Executions are the only thing that changes game state.
4. The worker sends **updates** to the page; `GameView` mirrors them and the renderer and interface draw from it.
5. Every ten ticks clients report a hash of their state, and the room tells anyone who has drifted.

| Package | Holds |
| --- | --- |
| `engine-api` | Types, intents, game config, updates, and all content data |
| `engine-lib` | Rules and helpers used on both sides: config, grid, PRNG, world generator |
| `engine` | The simulation: executions, players, units, pathfinding, epochs, AI |
| `shared` | Room protocol and map loading |
| `zbin` | Binary encoding of zod schemas |

`engine` never fetches anything: its host passes the map in.
