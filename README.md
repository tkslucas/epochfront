# Epochfront

Take one people from the first fire to the stars. A real-time territory game in the browser: click to expand, trade, ally and fight, while eight ages pass and the map turns from parchment into a living 3D world.

![Choosing where to settle on a parchment map of an unexplored world](docs/pictures/start.jpg)

![Medieval cities on a coast in the 3D world](docs/pictures/land.jpg)

Every game ends with its story: the map replayed from the first year to the last.

![The end of a game: the map replayed, who held what, and the standings](docs/pictures/story.jpg)

Epochfront is a fork of [OpenFront](https://github.com/openfrontio/OpenFrontIO) and is not affiliated with it. OpenFront's engine, multiplayer model and fast land rush are the core; ages, the three paths (attack, gold and science) with their technologies and doctrines, districts, wonders, natural wonders, generated worlds, the 3D renderer, the interface, the soundtrack and the server are new.

## Play

```bash
npm install --ignore-scripts
npm run dev        # http://localhost:5173, with the rooms server on 8787
```

`/?solo&seed=7&size=small&speed=blitz&civ=brazil` starts a game against the AI at once.

## How it works

- Every client runs the same deterministic simulation in a worker. The server collects orders, seals them into a turn every 100 ms and relays them, so a room costs almost nothing.
- Rooms are Cloudflare Durable Objects and fit the free plan. Someone joining late replays the log, then takes command of an AI nation.
- Content is data in `packages/engine-api/src/epoch`. See [docs/Design.md](docs/Design.md).

```bash
npm test                 # simulation, server and generator tests
npm run play -- --seed 7 # an AI-only match, printed minute by minute
npm run deploy           # build and deploy to Cloudflare
npm run live -- meet https://… # real browsers against a deployed game
```

Put `SITE_URL=https://…` in `.env.production.local` so that links to your game show its picture in chats.

## License

Code: [AGPL-3.0](LICENSE) with OpenFront's additional terms. © OpenFront and Contributors; changes © 2026 Epochfront contributors. If you run a modified version for others, you must offer them its source.

Assets under `resources/` are OpenFront's, [CC BY-SA 4.0](LICENSE-ASSETS). OpenFront's proprietary assets are not included. Everything else is in [CREDITS.md](CREDITS.md).
