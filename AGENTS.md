# Epochfront

Read [docs/Design.md](docs/Design.md) for what the game is, how it looks and where things live.

- `npm run dev`: game on 5173, rooms on 8787. `/?solo&seed=7&size=small&speed=blitz` starts a game against the AI at once; `window.session` is the running session.
- `npm test`, `npm run typecheck`, `npm run play -- --seed 7 --minutes 10` (AI-only match with a table per interval).
- `npm run deploy` builds and deploys to Cloudflare. Client and server must come from the same build: the wire format is positional.

Rules that break games when ignored:

- Everything under `packages/engine*` runs in lockstep on every client. No `Math.random`, dates, or approximate `Math` functions (`engine-lib/DetMath` has exact ones); iterate in insertion order.
- Ages and the rest are on only when the game config has `epoch`. Without it the engine must behave like upstream; its tests check that.
- An `Execution` that stores new state needs its snapshot type updated (`packages/engine/src/snapshot/README.md`).
- Icons come from `npm run icons` after changing a name in the data files.
