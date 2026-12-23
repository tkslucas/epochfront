const TYPES = ["City", "Factory", "Defense Post", "City", "Factory", "SAM Launcher", "Missile Silo", "Spaceport", "City"];

const step = (seconds) => window.H.run(seconds);
const split = () => {
  const { H } = window;
  for (let i = 0; i < H.W * H.H; i++) H.owners[i] = H.height((i % H.W) + 0.5, Math.floor(i / H.W) + 0.5) <= 0 ? 0 : i % H.W < 200 ? 1 : 2;
  H.paintGround();
  H.actors.onTiles([], H.owners);
};

export const SCENES = {
  /** A stone, a ball and a row of firebombs, from launcher to landing; `a` is the weapon. */
  async shots({ page, sheet, a = "0" }) {
    await page.evaluate(split);
    await page.evaluate((w) => {
      const { H } = window;
      H.ages.set(1, w + 1).set(2, w + 1);
      H.stage.at = w;
      H.add("Missile Silo", 176, 170, 1, 2);
      H.add("Defense Post", 216, 170, 2);
      H.add("City", 226, 158, 2, 4);
      H.add("City", 238, 178, 2, 8);
      H.run(4);
      const from = [176, 170];
      const to = [w === 0 ? 216 : 232, 170];
      const speed = [3, 6, 7][w];
      const n = Math.ceil((to[0] - from[0]) / speed);
      const u = H.add("Atom Bomb", from[0], from[1], 1, 1, { variant: w, targetTile: H.ref(...to) });
      H.move(u, (k) => (k <= n ? [from[0] + ((to[0] - from[0]) * k) / n, 170] : null));
      H.every.push(() => {
        if (u.isActive || window.burnt || w < 2) return;
        window.burnt = true;
        H.epoch.fires = [{ a: H.ref(to[0] - 42, 170), b: H.ref(to[0] + 42, 170), radius: 8, until: H.tick() + 100 }];
      });
      H.look(206, 170, 14, 45);
    }, Number(a));
    await sheet(`shots-${a}`, (a === "2" ? [0.3, 0.4, 0.5, 0.4, 1, 3, 4, 2, 3] : [0.2, 0.3, 0.3, 0.3, 0.4, 0.5]).map((s) => [`+${s}`, (s) => H.run(s), s]), 3);
  },

  /** Scouts at work: exploring, on guard, stealing and carrying it home. */
  async errands({ page, sheet, a = "3" }) {
    await page.evaluate(split);
    await page.evaluate((age) => {
      const { H } = window;
      H.ages.set(1, age).set(2, age);
      H.add("City", 226, 170, 2, 8);
      H.add("City", 180, 170, 1, 4);
      const walk = (id, player, x, z, more = {}) => H.scouts.set(id, { id, player, path: Array.from({ length: 20 }, (_, i) => H.ref(x + i * 4, z)), from: H.tick(), pace: 1, until: 9999, ends: H.tick() + 700, task: null, ...more });
      const stays = (x, z) => ({ path: [H.ref(x, z)] });
      const task = (job, hides, loot = null) => ({ unit: 1, tile: 0, owner: 2, job, hides, loot });
      walk(1, 1, 170, 184);
      walk(2, 1, 0, 0, { ...stays(220, 162), task: task("science", H.tick() + 90) });
      walk(3, 2, 0, 0, { ...stays(232, 180), task: task("guard", H.tick() + 700) });
      walk(4, 1, 200, 178, { task: task("gold", null, 40000) });
      walk(5, 2, 0, 0, { ...stays(186, 162), task: task("gold", H.tick() + 60) });
      H.epoch.visits.countries = [2];
      H.epoch.aiming = true;
      H.look(204, 172, 18, 48);
    }, Number(a));
    await sheet(`errands-${a}`, [[18, 2], [6, 0.5], [2.6, 0.5], [1.3, 0.5]].map(([px, s]) => [`${px} px a tile`, ([px, s]) => (H.look(204, 172, px, 48), H.run(s)), [px, s]]), 2);
  },

  /** A trail, a paved road and rails. */
  async roads({ page, sheet }) {
    await page.evaluate(split);
    await page.evaluate(() => {
      const { H } = window;
      const rail = new Uint8Array(H.W * H.H);
      for (let x = 150; x < 230; x++) rail[H.ref(x, 170)] = 2;
      H.actors.uploadRailroadState(rail);
      H.look(190, 170, 24, 48);
    });
    await sheet("roads", [0, 1, 2].map((k) => [`stage ${k}`, (k) => ((H.stage.at = k), H.run(3)), k]), 3);
  },

  /** Ships that arrive tie up; those sunk go down. */
  async arrive({ page, sheet }) {
    await page.evaluate(() => {
      let x = 330;
      while (H.height(x, 140) <= 0) x--;
      window.shore = x;
      const sail = (type, z, n, sunk) => {
        const u = H.add(type, x + 1 + n * 0.8, z, 2);
        H.move(u, (k) => {
          if (k < n) return [x + 1 + (n - k) * 0.8, z];
          if (!sunk) return null;
          H.kill(u);
          return [x + 1, z];
        });
      };
      sail("Trade Ship", 134, 20);
      sail("Transport", 142, 20);
      sail("Trade Ship", 150, 14, true);
      H.look(x + 3, 142, 26, 48);
    });
    await sheet("arrive", [1.9, 0.3, 0.3, 0.4, 0.4, 0.5].map((s) => [`+${s}`, (s) => H.run(s), s]), 3);
  },

  /** One of each building; `a` is the age, `b` pixels a tile. */
  async town({ page, shot, a = "4", b = "14" }) {
    await page.evaluate(split);
    await page.evaluate(([types, age, px]) => {
      const { H } = window;
      H.ages.set(1, age).set(2, age);
      types.forEach((t, i) => H.add(t, 150 + (i % 4) * 17, 150 + Math.floor(i / 4) * 17, i % 3 === 2 ? 2 : 1, [1, 3, 6, 12][i % 4]));
      H.add("Port", 279, 165, 1, 3);
      H.look(176, 166, px);
      H.run(4);
    }, [TYPES, Number(a), Number(b)]);
    await shot(`town-${a}-${b}`);
  },

  /** The same towns from close to far. */
  async zoom({ page, sheet }) {
    await page.evaluate(split);
    await page.evaluate((types) => {
      const { H } = window;
      H.ages.set(1, 4).set(2, 3);
      for (let i = 0; i < 150; i++) {
        const x = 40 + (i % 15) * 16 + Math.sin(i * 5) * 3;
        const z = 80 + Math.floor(i / 15) * 16 + Math.cos(i * 3) * 3;
        if (H.height(x, z) > 0.2) H.add(types[(i * 7) % 11], x, z, x < 200 ? 1 : 2, 1 + ((i * 5) % 13));
      }
      const at = (id, kind, what, x, z, name = "") => H.features.set(id, { id, kind, what, name, tile: H.ref(x, z), owner: 0, gone: false });
      at(1, "village", "", 172, 172);
      at(2, "resource", "iron", 188, 150);
      at(3, "resource", "wheat", 156, 156);
      at(4, "landmark", "volcano", 150, 190, "Mount Ember");
      at(5, "resource", "gems", 205, 180);
      H.add("Wonder", 178, 188, 1, 1, { variant: 1 });
      H.run(2);
    }, TYPES);
    await sheet("zoom", [22, 9, 4.5, 2.8, 2.1, 1.2].map((px) => [`${px} px a tile`, (p) => (window.H.look(178, 176, p, p < 2 ? 80 : 55), window.H.run(0.3)), px]), 2);
  },

  async build({ page, sheet }) {
    await page.evaluate(split);
    await page.evaluate(() => {
      const { H } = window;
      H.ages.set(1, 3).set(2, 3);
      H.run(0.5);
      window.site = ["City", "Market", "Wonder"].map((t, i) => H.add(t, 160 + i * 16, 170, 1, 1, { underConstruction: true, constructionStartTick: H.tick() + 1, buildTicks: 50, variant: t === "Wonder" ? 9 : null }));
      H.look(176, 170, 22);
    });
    const done = () => {
      for (const u of window.site) Object.assign(u, { underConstruction: false, constructionStartTick: null });
      window.H.tell({ kind: "wonder_built", player: 1, wonder: "taj_mahal", tile: window.site[2].pos });
      window.H.run(0.35);
    };
    const fall = () => {
      window.H.kill(window.site[0]);
      window.site[1].ownerID = 2;
      window.H.run(0.5);
    };
    await sheet("build", [["1 s", step, 1], ["3 s", step, 2], ["4.8 s", step, 1.8], ["done", done], ["fireworks", step, 1.6], ["later", step, 2], ["city falls, monument taken", fall], ["1.2 s", step, 0.7], ["4 s", step, 2.6]], 3);
  },

  async age({ page, sheet }) {
    await page.evaluate(split);
    await page.evaluate((types) => {
      const { H } = window;
      H.ages.set(1, 3).set(2, 2);
      H.add("City", 150, 175, 1, 12);
      for (let i = 0; i < 16; i++) H.add(types[i % 7 === 4 ? 0 : i % 7], 118 + (i % 6) * 16, 150 + Math.floor(i / 6) * 17, 1, 1 + (i % 6));
      H.look(152, 170, 11);
      H.run(2);
    }, TYPES);
    const go = () => {
      window.H.ages.set(1, 4);
      window.H.tell({ kind: "age", player: 1, age: 4, first: true });
      window.H.run(0.5);
    };
    await sheet("age", [["before", step, 0], ["0.5 s", go], ["1.2 s", step, 0.7], ["1.9 s", step, 0.7], ["3 s", step, 1.1], ["5 s", step, 2]], 2);
  },

  async ships({ page, sheet, a = "3", b = "18" }) {
    await page.evaluate(split);
    await page.evaluate(([age, px]) => {
      const { H } = window;
      H.ages.set(1, age).set(2, age);
      const sail = (type, x, z, owner, dx, dz, more) => H.move(H.add(type, x, z, owner, 1, more), (n) => [x + Math.round(n * dx), z + Math.round(n * dz + Math.sin(n * 0.06) * 6)]);
      sail("Transport", 306, 140, 1, 0.8, 0.5);
      sail("Trade Ship", 318, 132, 2, 0.5, 0.7);
      sail("Trade Ship", 340, 134, 1, 0.2, 0.8);
      const w = sail("Warship", 312, 160, 1, 0.7, 0.05, { veterancy: 2, health: 520 });
      sail("Warship", 350, 150, 2, -0.3, 0.6, { veterancy: 0, health: 200 });
      H.actors.setSelectedUnits([w.id ?? 4]);
      H.look(330, 158, px);
      H.run(3.5);
      H.actors.showMoveIndicator(338, 172, 1);
    }, [Number(a), Number(b)]);
    await sheet(`ships-${a}`, [["", step, 0.3], ["", step, 1.2]], 1);
  },

  /** A trader, a boat of troops and a warship abreast, in each age and from afar. */
  async boats({ page, shot, sheet }) {
    await page.evaluate(split);
    await page.evaluate(() => {
      const { H } = window;
      ["Trade Ship", "Transport", "Warship"].forEach((type, i) => H.move(H.add(type, 318 + i * 11, 150, i === 0 ? 2 : 1, 1), (n) => [318 + i * 11, 150 + Math.round(n * 0.25)]));
      H.run(2);
    });
    const seen = ([age, px]) => {
      const { H } = window;
      H.ages.set(1, age).set(2, age);
      H.look(330, 154, px);
      H.run(0.3);
    };
    const views = [[0, 24], [1, 24], [2, 24], [3, 24], [4, 24], [2, 7], [2, 3], [2, 2], [2, 1.3]];
    await sheet("boats", views.map((v) => [`age ${v[0]}, ${v[1]} px a tile`, seen, v]), 3);
    await shot("boats-far");
  },

  async rails({ page, shot, a = "4", b = "20" }) {
    await page.evaluate(split);
    await page.evaluate(([age, px]) => {
      const { H } = window;
      H.ages.set(1, age);
      H.add("Factory", 150, 165, 1, 6);
      H.add("City", 190, 182, 1, 6);
      const path = [];
      let x = 150, z = 171;
      while (x < 200) {
        path.push([x, z]);
        if (x > 160 && x < 176 && z < 179) path.push([x + 1, z++]);
        x++;
      }
      const rail = new Uint8Array(H.W * H.H);
      const side = (p, q) => (q === undefined ? -1 : q[1] < p[1] ? 0 : q[1] > p[1] ? 1 : q[0] < p[0] ? 2 : 3);
      path.forEach((p, i) => {
        let s = side(p, path[i - 1]), e = side(p, path[i + 1]);
        if (s < 0) s = e ^ 1;
        if (e < 0) e = s ^ 1;
        const k = [s, e].sort().join("");
        rail[H.ref(...p)] = { "01": 1, 23: 2, "02": 3, "03": 4, 12: 5, 13: 6 }[k];
      });
      H.actors.uploadRailroadState(rail);
      for (let c = 0; c < 6; c++) H.move(H.add("Train", ...path[0], 1, 1, { trainType: c === 0 ? 0 : 2, loaded: c % 2 === 1 }), (n) => path[Math.min(path.length - 1, Math.max(0, n * 1 - c * 2))]);
      H.look(174, 176, px);
      H.run(3.6);
    }, [Number(a), Number(b)]);
    await shot(`rails-${b}`);
  },

  async nuke({ page, sheet, a = "Atom Bomb", b = "7" }) {
    await page.evaluate(split);
    await page.evaluate(([type, px, types]) => {
      const { H } = window;
      H.ages.set(1, 6).set(2, 6);
      for (let i = 0; i < 40; i++) H.add(types[i % 9], 130 + (i % 8) * 16, 110 + Math.floor(i / 8) * 17, 2, 1 + (i % 12));
      const u = H.add(type, 60, 200, 1, 1, { targetTile: H.ref(190, 150) });
      const p = [[60, 200], [92, 130], [157, 90], [190, 150]];
      const at = (k, t) => (1 - t) ** 3 * p[0][k] + 3 * (1 - t) ** 2 * t * p[1][k] + 3 * (1 - t) * t * t * p[2][k] + t ** 3 * p[3][k];
      H.move(u, (n) => (n >= 26 ? (u.pos = H.ref(190, 150), [...H.units.values()].filter((s) => Math.hypot((s.pos % H.W) - 190, Math.floor(s.pos / H.W) - 150) < 28 && s.id !== u.id).forEach((s) => H.kill(s)), null) : [at(0, n / 25), at(1, n / 25)]));
      H.every.push(() => H.actors.updateNukeTelegraphs(u.isActive ? [{ x: 190, y: 150, innerRadius: type === "Atom Bomb" ? 12 : 80, outerRadius: type === "Atom Bomb" ? 30 : 100, relation: 2 }] : []));
      H.look(180, 150, px, 42);
    }, [a, Number(b), TYPES]);
    await sheet(`nuke-${a.split(" ")[0]}`, [["in flight", step, 2.1], ["0.05 s", step, 0.65], ["0.4 s", step, 0.35], ["1.2 s", step, 0.8], ["2.5 s", step, 1.3], ["5 s", step, 2.5], ["9 s", step, 4], ["14 s", step, 5]], 2);
  },

  /** A MIRV climbs and splits, and its 350 warheads come down on a country. */
  async mirv({ page, sheet, log, a = "4.5" }) {
    await page.evaluate(split);
    await page.evaluate(([px, types]) => {
      const { H } = window;
      H.ages.set(1, 7).set(2, 7);
      for (let i = 0; i < 60; i++) H.add(types[i % 9], 120 + (i % 10) * 16, 90 + Math.floor(i / 10) * 17, 2, 1 + (i % 12));
      const from = [150, 158];
      H.move(H.add("MIRV", 40, 210, 1, 1, { targetTile: H.ref(190, 140) }), (n) => {
        if (n < 20) return [40 + n * 5.5, 210 - n * 2.6];
        for (let i = 0; i < 350; i++) {
          const r = Math.sqrt((i + 0.5) / 350) * 75;
          const to = [190 + r * Math.cos(i * 2.4), 140 + r * Math.sin(i * 2.4) * 0.8];
          const ticks = 12 + (i % 25);
          const w = H.add("MIRV Warhead", ...from, 1, 1, { targetTile: H.ref(...to) });
          H.move(w, (k) => (k >= ticks ? null : from.map((c, j) => c + ((to[j] - c) * (k + 1)) / ticks)));
        }
        return null;
      });
      H.look(170, 145, px, 42);
    }, [Number(a), TYPES]);
    const costly = (seconds) => {
      const { H } = window;
      let worst = 0;
      for (let i = 0; i < seconds * 60; i++) {
        const t = performance.now();
        H.frame(1 / 60);
        worst = Math.max(worst, performance.now() - t);
      }
      (window.worst ??= []).push(worst.toFixed(1));
      H.draw();
    };
    await sheet("mirv", [["climbing", costly, 1.6], ["split", costly, 1.1], ["falling", costly, 0.7], ["landing", costly, 1], ["the last ones", costly, 1.3], ["3 s later", costly, 3]], 2);
    log("slowest frame of each, in ms of CPU:", (await page.evaluate(() => window.worst)).join(", "));
  },

  /** A plane drops an atom bomb and turns away; another is shot down. `a` its age, `b` pixels a tile. */
  async air({ page, sheet, a = "3", b = "13" }) {
    await page.evaluate(split);
    await page.evaluate(([age, px, types]) => {
      const { H } = window;
      H.ages.set(1, age).set(2, age);
      for (let i = 0; i < 12; i++) H.add(types[i % 9], 170 + (i % 4) * 17, 130 + Math.floor(i / 4) * 17, 2, 1 + (i % 12));
      H.add("Missile Silo", 60, 150, 1, 1);
      const p = H.add("Atom Bomb", 60, 150, 1, 1, { targetTile: H.ref(200, 150) });
      H.move(p, (n) => (n > 20 ? (p.pos = H.ref(200, 150), null) : [60 + n * 7, 150]));
      const c = H.add("Atom Bomb", 60, 175, 1, 1, { targetTile: H.ref(230, 160) });
      H.move(c, (n) => (n === 12 ? (H.kill(c), [140, 170]) : [60 + n * 7, 175 - n * 0.6]));
      const s = H.add("SAMMissile", 190, 165, 2, 1, { targetUnitId: c.id });
      H.move(s, (n) => (n > 11 ? null : [190 - n * 4, 165 + n * 0.3]));
      H.look(150, 155, px, 45);
    }, [Number(a), Number(b), TYPES]);
    await sheet(`air-${a}-${b}`, [["0.5 s", step, 0.5], ["1 s", step, 0.5], ["1.4 s", step, 0.4], ["1.7 s", step, 0.3], ["2 s", step, 0.3], ["2.2 s", step, 0.2], ["2.6 s", step, 0.4], ["3.4 s", step, 0.8], ["5 s", step, 1.6]], 3);
  },

  /** Scouts of each age and a spy, walking. */
  async scouts({ page, sheet, a = "60" }) {
    await page.evaluate(split);
    await page.evaluate((px) => {
      const { H } = window;
      for (let i = 0; i < 4; i++) {
        H.ages.set(i + 1, Math.min(i, 2));
        const path = Array.from({ length: 60 }, (_, k) => H.ref(150 + k, 150 + i * 4));
        H.scouts.set(i + 1, { id: i + 1, player: i + 1, path, from: 0, until: 900, left: 900, away: null, spy: i === 3, task: null });
      }
      H.look(158, 156, px, 38);
    }, Number(a));
    await sheet("scouts", [["1 s", step, 1], ["+0.1 s", step, 0.1], ["+0.2 s", step, 0.1], ["+0.3 s", step, 0.1]], 2);
  },

  /** A border pushed east; `a` ages, `b` pixels a tile. */
  async front({ page, sheet, a = "1", b = "24" }) {
    await page.evaluate(split);
    await page.evaluate(([age, px]) => {
      const { H } = window;
      H.ages.set(1, age).set(2, age);
      const edge = new Float32Array(H.H).fill(200);
      H.every.push(() => {
        const tiles = [];
        for (let z = 60; z < 260; z++) {
          if (Math.random() > 0.16 + 0.1 * Math.sin(z * 0.1)) continue;
          tiles.push(H.ref(Math.round(edge[z]), z));
          edge[z]++;
        }
        H.claim(tiles, 1);
        if (H.tick() % 5 === 0) H.paintGround();
      });
      H.look(206, 165, px);
    }, [Number(a), Number(b)]);
    await sheet(`front-${a}-${b}`, [["3 s", step, 3], ["+0.3 s", step, 0.3], ["+0.6 s", step, 0.3], ["+0.9 s", step, 0.3]], 2);
  },

  async orders({ page, sheet }) {
    await page.evaluate(split);
    await page.evaluate((types) => {
      const { H } = window;
      H.ages.set(1, 6).set(2, 6);
      for (let i = 0; i < 20; i++) H.add(types[i % 11], 110 + (i % 5) * 34, 110 + Math.floor(i / 5) * 26, i % 5 < 3 ? 1 : 2, 1 + (i % 6));
      H.look(180, 160, 9);
      H.run(1);
      window.ghost = (more) => ({ ghostType: "City", tileX: 176, tileY: 160, radiusTileX: 0, radiusTileY: 0, canBuild: true, canUpgrade: false, cost: 1250000, showCost: true, canAfford: true, ghostRailPaths: [], overlappingRailroads: [], ownerID: 1, upgradeTargetTile: null, rangeRadius: 0, rangeWarning: "none", ...more });
    }, TYPES);
    const g = (more) => {
      const { H } = window;
      H.actors.updateGhostPreview(null);
      H.actors.updateGhostPreview(window.ghost(more));
      H.run(0.5);
    };
    const rail = () => {
      const { H } = window;
      const p = [];
      for (let i = 0; i < 24; i++) p.push(H.ref(176 + i, 166));
      const q = [];
      for (let i = 0; i < 14; i++) q.push(H.ref(176 - i, 166 + i), H.ref(176 - i - 1, 166 + i));
      H.actors.updateGhostPreview(window.ghost({ ghostRailPaths: [p, q], ghostType: "Factory" }));
      H.actors.triggerBlockedFlash(205, 172);
      H.run(0.3);
    };
    const atom = () => {
      const { H } = window;
      H.actors.updateGhostPreview(window.ghost({ ghostType: "Atom Bomb", tileX: 215, tileY: 150, rangeRadius: 30 }));
      H.actors.updateNukeTrajectory({ p0x: 118, p0y: 190, p1x: 140, p1y: 130, p2x: 190, p2y: 110, p3x: 215, p3y: 150, tUntargetableStart: 0.3, tUntargetableEnd: 0.55, tSamIntercept: 0.8 });
      H.look(170, 155, 7, 48);
      H.run(0.3);
    };
    const boats = () => {
      const { H } = window;
      H.actors.updateGhostPreview(null);
      H.actors.updateNukeTrajectory(null);
      H.actors.updateAttackRings([{ x: 286, y: 150, unitId: 3 }]);
      H.actors.setHighlightStructureTypes(["Siege Workshop", "Defense Post"]);
      H.actors.applyBonusEvents([{ playerID: "a", smallID: 1, tile: H.ref(180, 160), gold: 12500, troops: 0 }]);
      H.actors.applyConquestEvents([{ x: 210, y: 175, gold: 1450000 }]);
      H.look(210, 160, 7, 55);
      H.run(0.6);
    };
    await sheet("orders", [["build", g, {}], ["upgrade", g, { canUpgrade: true, upgradeTargetTile: 162 * 420 + 178, multiplier: 5, canBuild: false }], ["cannot", g, { canBuild: false, canAfford: false, ghostType: "Defense Post" }], ["rails, blocked", rail], ["atom bomb", atom], ["boats, ranges, gains", boats]], 2);
  },

  async moments({ page, sheet }) {
    await page.evaluate(split);
    await page.evaluate(() => {
      const { H } = window;
      H.ages.set(1, 6).set(2, 6);
      H.add("Spaceport", 170, 165, 1, 3);
      H.features.set(1, { id: 1, kind: "village", what: "", name: "", tile: H.ref(200, 172), owner: 0, gone: false });
      H.features.set(4, { id: 4, kind: "landmark", what: "crystals", name: "Prism Hollow", tile: H.ref(145, 172), owner: 0, gone: false });
      H.look(172, 158, 12, 40);
      H.run(1);
      H.tell({ kind: "voyage", player: 1, stage: 3, tile: H.ref(170, 165) });
      H.tell({ kind: "landmark", player: 1, tile: H.ref(145, 172), landmark: "crystals", name: "Prism Hollow" });
      H.tell({ kind: "village", player: 1, tile: H.ref(200, 172), reward: "gold", amount: 5000 });
      H.features.get(1).gone = true;
    });
    await sheet("moments", [["0.5 s", step, 0.5], ["1.4 s", step, 0.9], ["3 s", step, 1.6], ["5 s", step, 2], ["7 s", step, 2], ["10 s", step, 3]], 2);
  },

  /** Late game; prints what a frame costs. */
  async stress({ page, shot, log, a = "3" }) {
    await page.evaluate(split);
    const out = await page.evaluate(async ([types, px]) => {
      const { H } = window;
      for (let i = 1; i < 9; i++) H.ages.set(i, i % 8);
      let n = 0;
      for (let z = 8; z < 292 && n < 1500; z += 6) for (let x = 6; x < 280 && n < 1500; x += 6.5) if (H.height(x, z) > 0.1) { H.add(types[n % 11], x, z, 1 + (n % 8), 1 + (n % 14)); n++; }
      for (let i = 0; i < 600; i++) {
        const x = 300 + (i % 20) * 5.5, z = 10 + Math.floor(i / 20) * 9;
        H.move(H.add(["Trade Ship", "Warship", "Transport"][i % 3], x, z, 1 + (i % 8), 1, { health: i % 3 === 1 ? 600 : null }), (k) => [x + Math.sin(k * 0.05 + i) * 6, z + Math.cos(k * 0.05 + i) * 6]);
      }
      for (let i = 0; i < 300; i++) {
        const x = 30 + (i % 20) * 12, z = 20 + Math.floor(i / 20) * 18;
        H.move(H.add("Train", x, z, 1 + (i % 8), 1, { trainType: i % 5 === 0 ? 0 : 2 }), (k) => [x + (k % 60), z]);
      }
      const edge = new Float32Array(H.H).fill(120);
      H.every.push(() => {
        const t = [];
        for (let z = 10; z < 290; z++) if (Math.random() < 0.5) t.push(H.ref(Math.round(edge[z]++) % 280, z));
        H.claim(t, 1 + (H.tick() % 8));
      });
      const results = [];
      const gl = H.renderer.getContext();
      const pixel = new Uint8Array(4);
      const { actors } = H;
      const group = actors.group;
      for (const p of [px, 6, 12, 1.4]) {
        H.look(200, 150, p);
        H.run(2);
        const cpu = [];
        for (let i = 0; i < 120; i++) {
          const t0 = performance.now();
          actors.frame(1 / 60, 0);
          cpu.push(performance.now() - t0);
          H.draw();
        }
        const ticks = [];
        for (let i = 0; i < 10; i++) {
          const t0 = performance.now();
          H.doTick();
          ticks.push(performance.now() - t0);
        }
        // The GPU's share: whole frames with and without the actors, each waited for.
        const whole = (show) => {
          group.visible = show;
          const t0 = performance.now();
          for (let i = 0; i < 40; i++) {
            if (show) actors.frame(1 / 60, 0);
            H.draw();
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          }
          group.visible = true;
          return (performance.now() - t0) / 40;
        };
        const best = (show) => Math.min(whole(show), whole(show), whole(show));
        whole(true);
        const without = best(false);
        const withAll = best(true);
        const sort = (v) => v.sort((q, r) => q - r);
        results.push({ px: p, cpuBest: +sort(cpu)[3].toFixed(2), cpuMedian: +cpu[60].toFixed(2), cpu95: +cpu[114].toFixed(2), tick: +sort(ticks)[5].toFixed(2), frameWith: +withAll.toFixed(2), frameWithout: +without.toFixed(2), calls: H.renderer.info.render.calls, ...actors.stats() });
      }
      H.look(200, 150, px);
      H.run(0.1);
      return results;
    }, [TYPES, Number(a)]);
    for (const r of out) log(JSON.stringify(r));
    await shot(`stress-${a}`);
  },
};

/** Triangles of each model, whole and simplified. */
SCENES.count = async ({ page, log }) => {
  log(
    await page.evaluate(async () => {
      const { models: m, lodOf } = window.H;
      const n = (g) => g.attributes.position.count / 3;
      const rows = [];
      const sum = [0, 0, 0];
      let slow = 0;
      for (const type of m.STRUCTURE_TYPES)
        for (const age of [1, 4, 7]) {
          const row = [];
          for (const tier of [0, 1, 2, 3]) {
            const t0 = performance.now();
            const g = m.structureModel(type, age, tier);
            slow = Math.max(slow, performance.now() - t0);
            const c = [n(g), n(lodOf(g, 5)), n(lodOf(g, 2))];
            c.forEach((v, i) => (sum[i] += v));
            row.push(c.join("/"));
          }
          rows.push(`${type} ${age}: ${row.join("  ")}`);
        }
      for (const k of m.UNIT_MODEL_KINDS) rows.push(`${k}: ${[1, 4, 7].map((a) => ((g) => [n(g), n(lodOf(g, 5)), n(lodOf(g, 2))].join("/"))(m.unitModel(k, a))).join("  ")}`);
      return `${rows.join("\n")}\ntotals ${sum}, slowest ${slow.toFixed(1)} ms`;
    }),
  );
};

/** GPU time by the driver's own clock, with and without the actors. */
SCENES.gpu = async ({ page, log }) => {
  await page.evaluate(split);
  log(
    await page.evaluate(async (types) => {
      const { H } = window;
      const gl = H.renderer.getContext();
      const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      if (!ext) return "no timer queries";
      for (let i = 1; i < 9; i++) H.ages.set(i, i % 8);
      let n = 0;
      for (let z = 8; z < 292 && n < 1500; z += 6) for (let x = 6; x < 280 && n < 1500; x += 6.5) if (H.height(x, z) > 0.1) { H.add(types[n % 11], x, z, 1 + (n % 8), 1 + (n % 14)); n++; }
      for (let i = 0; i < 600; i++) H.add(["Trade Ship", "Warship", "Transport"][i % 3], 300 + (i % 20) * 5.5, 10 + Math.floor(i / 20) * 9, 1 + (i % 8), 1, { health: i % 3 === 1 ? 600 : null });
      const rows = [];
      const time = async (show) => {
        const times = [];
        for (let i = 0; i < 24; i++) {
          const q = gl.createQuery();
          H.actors.group.visible = show;
          gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          if (show) H.actors.frame(1 / 60, 0);
          H.draw();
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          await new Promise((r) => setTimeout(r, 30));
          for (let k = 0; k < 50 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((r) => setTimeout(r, 10));
          times.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        }
        times.sort((a, b) => a - b);
        return `${times[2].toFixed(2)} (median ${times[12].toFixed(2)})`;
      };
      for (const p of [1.4, 3, 4.5, 6, 12, 24]) {
        H.look(200, 150, p);
        H.run(1);
        rows.push(`${p} px: without ${await time(false)}  with ${await time(true)}  triangles ${H.actors.stats().triangles}`);
      }
      return rows.join("\n");
    }, TYPES),
  );
};

/** Which part of the actors the GPU spends its time on. */
SCENES.parts = async ({ page, log }) => {
  await page.evaluate(split);
  log(
    await page.evaluate(async (types) => {
      const { H } = window;
      const gl = H.renderer.getContext();
      const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      for (let i = 1; i < 9; i++) H.ages.set(i, i % 8);
      let n = 0;
      for (let z = 8; z < 292 && n < 1500; z += 6) for (let x = 6; x < 280 && n < 1500; x += 6.5) if (H.height(x, z) > 0.1) { H.add(types[n % 11], x, z, 1 + (n % 8), 1 + (n % 14)); n++; }
      for (let i = 0; i < 600; i++) H.add(["Trade Ship", "Warship", "Transport"][i % 3], 300 + (i % 20) * 5.5, 10 + Math.floor(i / 20) * 9, 1 + (i % 8), 1, { health: i % 3 === 1 ? 600 : null });
      const { group } = H.actors;
      const { models, shadows, badges, bars } = H.actors.kit;
      const parts = { nothing: [], models: [models.casters], blobs: [shadows.stream.mesh], badges: [badges.stream.mesh], bars: [bars.stream.mesh], all: group.children };
      const rows = [];
      for (const p of [1.4, 3, 6, 12]) {
        H.look(200, 150, p);
        H.run(1);
        const row = [];
        for (const [name, meshes] of Object.entries(parts)) {
          const times = [];
          for (let i = 0; i < 16; i++) {
            H.actors.frame(1 / 60, 0);
            const kept = group.children.map((c) => c.visible);
            group.children.forEach((c) => (c.visible = c.visible && meshes.includes(c)));
            const q = gl.createQuery();
            gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
            H.draw();
            gl.endQuery(ext.TIME_ELAPSED_EXT);
            group.children.forEach((c, k) => (c.visible = kept[k]));
            await new Promise((r) => setTimeout(r, 25));
            while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) await new Promise((r) => setTimeout(r, 5));
            times.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
          }
          times.sort((a, b) => a - b);
          row.push(`${name} ${times[1].toFixed(2)}`);
        }
        rows.push(`${p} px: ${row.join("  ")}`);
      }
      return rows.join("\n");
    }, TYPES),
  );
};

/** Something close up at four moments: `a` is a type-age-level, a wonder, resource, landmark or village by name; `b` pixels a tile. */
SCENES.alive = async ({ page, sheet, a = "City-1-12", b = "60" }) => {
  await page.evaluate(split);
  await page.evaluate(([what, px]) => {
    const { H } = window;
    const [name, age, level = "1"] = what.split("-");
    const wonder = H.WONDER_IDS.indexOf(name);
    const [x, z] = name === "Port" ? [279, 165] : [176, 166];
    H.ages.set(1, parseInt(age ?? "4"));
    H.turned.on = age?.endsWith("t") ?? false;
    if (wonder >= 0) H.add("Wonder", x, z, 1, 1, { variant: wonder });
    else if (age !== undefined) H.add(name.replace("_", " "), x, z, 1, Number(level));
    else H.features.set(1, { id: name.startsWith("village") ? Number(name.slice(7)) : 1, kind: name.startsWith("village") ? "village" : H.RESOURCE_IDS.includes(name) ? "resource" : "landmark", what: name, name: "", tile: H.ref(x, z), owner: 0, gone: false });
    H.look(x, z - (wonder >= 0 ? 4 : name === "City" ? 2 : 0), px, 40);
    H.run(5);
  }, [a, Number(b)]);
  await sheet(`alive-${a}-${b}`, [["", step, 0], ["+0.4 s", step, 0.4], ["+1 s", step, 0.6], ["+3 s", step, 2]], 2);
};

/** Going up, finished, a tier up, a new age, taken and brought down: `a` is a type-age, `b` pixels a tile. */
SCENES.turns = async ({ page, sheet, a = "City-1", b = "36" }) => {
  await page.evaluate(split);
  await page.evaluate(([what, px]) => {
    const { H } = window;
    const [name, age] = what.split("-");
    H.ages.set(1, Number(age)).set(2, Number(age));
    window.site = H.add(name.replace("_", " "), 176, 166, 1, 1, { underConstruction: true, constructionStartTick: H.tick() + 1, buildTicks: 50 });
    H.look(176, 165, px, 40);
  }, [a, Number(b)]);
  const change = (more, seconds) => [(o) => { Object.assign(window.site, o[0]); window.H.run(o[1]); }, [more, seconds]];
  await sheet(`turns-${a}-${b}`, [
    ["2 s", step, 2], ["4 s", step, 2],
    ["finished", ...change({ underConstruction: false, constructionStartTick: null }, 0.35)], ["+0.5 s", step, 0.5], ["+2 s", step, 1.5],
    ["a tier up", ...change({ level: 6 }, 0.45)], ["+0.4 s", step, 0.4], ["+3 s", step, 2.6],
    ["taken", ...change({ ownerID: 2 }, 0.3)], ["+1.2 s", step, 1.2], ["+4 s", step, 2.8],
    ["down", () => { window.H.kill(window.site); window.H.run(0.4); }], ["+0.4 s", step, 0.4], ["+0.9 s", step, 0.5], ["+2 s", step, 1.1],
  ], 3);
};
