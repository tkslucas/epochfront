import type { TechId } from "@openfront/engine-api/epoch/Techs";
import { engrave, INK, line, swells } from "../../world/fog/Engravings";
import { tileHash } from "../../world/terrain/NoisePixels";

type Ctx = CanvasRenderingContext2D;
type Draw = (c: Ctx) => void;

const rand = (i: number, seed: number) => tileHash(i, seed, 47);
const TURN = Math.PI * 2;

function disc(x: number, y: number, rx: number, ry = rx): Path2D {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, 0, 0, TURN);
  return p;
}

const box = (x: number, y: number, w: number, h: number): Path2D =>
  new Path2D(`M${x} ${y}h${w}v${h}h${-w}Z`);

/** Broken strokes something stands on, thinning out to the sides. */
function ground(c: Ctx, x0: number, x1: number, y: number): void {
  for (let row = 0; row < 4; row++) {
    const inset = row * 60;
    for (let x = x0 + inset; x < x1 - inset;) {
      const length = 34 + 70 * rand(x, row);
      line(c, 6 - row, (p) => {
        p.moveTo(x, y + row * 19 + 5 * rand(x, 9));
        p.lineTo(Math.min(x1 - inset, x + length), y + row * 19);
      });
      x += length + 22 + 40 * rand(x, row + 5);
    }
  }
}

/** A cloud of round puffs, each shaded away from the sun. */
function puffs(c: Ctx, at: readonly (readonly [number, number, number])[]) {
  for (const [x, y, r] of at) {
    engrave(c, disc(x, y, r), 7);
    for (let k = 1; k <= 3; k++) {
      line(c, 3.4, (p) => {
        p.arc(x, y, r * (1 - k * 0.15), -0.15 + k * 0.1, 1.5 - k * 0.12);
      });
    }
  }
}

function cypress(c: Ctx, x: number, y: number, tall: number): void {
  const w = tall * 0.17;
  line(c, 7, (p) => {
    p.moveTo(x, y);
    p.lineTo(x, y - tall * 0.2);
  });
  engrave(
    c,
    new Path2D(
      `M${x} ${y - tall} C${x + w} ${y - tall * 0.6} ${x + w * 1.3} ${y - tall * 0.3} ${x + w * 0.5} ${y - tall * 0.12} L${x - w * 0.5} ${y - tall * 0.12} C${x - w * 1.3} ${y - tall * 0.3} ${x - w} ${y - tall * 0.6} ${x} ${y - tall}Z`,
    ),
    6,
    { gap: 10, angle: 1.1 },
  );
}

function house(c: Ctx, x: number, y: number, s: number): void {
  engrave(c, box(x, y - s * 0.6, s, s * 0.6), 6);
  engrave(
    c,
    new Path2D(
      `M${x - s * 0.1} ${y - s * 0.58} L${x + s * 0.25} ${y - s * 1.08} H${x + s * 0.8} L${x + s * 1.1} ${y - s * 0.58}Z`,
    ),
    6,
    { gap: 9, angle: 1.3 },
  );
  c.fillStyle = INK;
  c.fillRect(x + s * 0.4, y - s * 0.34, s * 0.2, s * 0.34);
}

const cannon: Draw = (c) => {
  ground(c, 110, 930, 770);
  // The trail, the barrel over it, then the wheel.
  engrave(c, new Path2D("M452 560 L540 600 L196 768 L122 768 L134 728Z"), 8, {
    gap: 13,
    angle: -0.45,
  });
  c.save();
  c.translate(470, 520);
  c.rotate(-0.24);
  const barrel = new Path2D(
    "M-250 -62 C-214 -80 -150 -78 -100 -74 L356 -46 L362 -62 L408 -62 L408 62 L362 62 L356 46 L-100 74 C-150 78 -214 80 -250 62Z",
  );
  engrave(c, barrel, 9);
  c.save();
  c.clip(barrel);
  for (let k = 0; k < 7; k++) {
    line(c, 3.6, (p) => {
      p.moveTo(-250 + k * 16, 60 - k * 9);
      p.lineTo(420, 44 - k * 6);
    });
  }
  c.restore();
  for (const x of [-204, -92, 60, 206, 330]) {
    line(c, x < 0 ? 12 : 8, (p) => {
      const half = 76 - Math.max(0, x + 100) * 0.064;
      p.moveTo(x, -half);
      p.quadraticCurveTo(x + 15, 0, x, half);
    });
  }
  engrave(c, disc(-282, 0, 34), 8, { gap: 11, angle: 0.8 });
  c.restore();
  engrave(c, disc(500, 640, 150), 12);
  line(c, 6, (p) => p.arc(500, 640, 120, 0, TURN));
  line(c, 11, (p) => {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TURN + 0.2;
      p.moveTo(500 + Math.cos(a) * 34, 640 + Math.sin(a) * 34);
      p.lineTo(500 + Math.cos(a) * 120, 640 + Math.sin(a) * 120);
    }
  });
  engrave(c, disc(500, 640, 34), 8);
  for (const [x, y] of [
    [742, 752],
    [812, 752],
    [882, 752],
    [777, 692],
    [847, 692],
    [812, 632],
  ])
    engrave(c, disc(x, y, 35), 7, { gap: 10, angle: 0.8, from: 0 });
};

const roads: Draw = (c) => {
  // Hills, the far one first, and the road that winds over them.
  const hill = (d: string) => engrave(c, new Path2D(d), 7);
  hill("M420 470 C560 330 760 330 930 480 L930 560 L420 560Z");
  hill("M80 560 C230 380 440 390 640 560 L640 640 L80 640Z");
  hill("M250 720 C480 520 790 520 960 720Z");
  for (let k = 0; k < 9; k++) {
    line(c, 3.4, (p) => {
      p.moveTo(700 + k * 26, 392 + k * k * 1.3);
      p.lineTo(724 + k * 28, 470 + k * 9);
      p.moveTo(790 + k * 18, 600 + k * 11);
      p.lineTo(800 + k * 19, 650 + k * 8);
    });
  }
  const road = new Path2D(
    "M330 900 C360 800 700 800 690 700 C680 630 380 640 392 556 C400 500 640 500 648 440 C652 410 628 392 604 380 L628 374 C672 386 704 410 700 446 C690 520 476 530 470 566 C468 616 800 610 812 706 C822 812 560 806 540 900Z",
  );
  engrave(c, road, 9);
  for (let k = 0; k < 10; k++) {
    const y = 884 - k * 14;
    line(c, 3.6, (p) => {
      p.moveTo(400 + k * 17, y);
      p.quadraticCurveTo(440 + k * 18, y - 14, 500 + k * 16, y - 6);
    });
  }
  house(c, 706, 392, 92);
  house(c, 812, 414, 78);
  engrave(c, box(770, 250, 46, 136), 6, { gap: 12, angle: 0 });
  engrave(c, new Path2D("M760 252 L793 180 L826 252Z"), 6);
  cypress(c, 250, 560, 190);
  cypress(c, 316, 590, 160);
  cypress(c, 880, 740, 210);
  cypress(c, 180, 800, 220);
  // A milestone.
  engrave(c, new Path2D("M610 880 V800 C610 764 676 764 676 800 V880Z"), 8, {
    gap: 11,
    angle: 1.2,
  });
};

const press: Draw = (c) => {
  ground(c, 150, 890, 850);
  for (const x of [262, 700]) {
    engrave(c, box(x, 214, 62, 630), 9, { gap: 13, angle: 1.45 });
    engrave(c, box(x - 26, 820, 114, 36), 8);
  }
  engrave(c, box(222, 170, 580, 74), 9, { gap: 13, angle: 0.04 });
  engrave(c, box(300, 370, 424, 52), 8);
  // The screw with its bar, and the plate it presses down.
  engrave(c, box(474, 240, 76, 250), 8);
  for (let k = 0; k < 8; k++) {
    line(c, 6, (p) => {
      p.moveTo(474, 268 + k * 26);
      p.lineTo(550, 252 + k * 26);
    });
  }
  engrave(c, new Path2D("M388 470 L862 420 L866 450 L392 502Z"), 7);
  engrave(c, box(366, 500, 292, 56), 9, { gap: 11, angle: 0.03 });
  engrave(c, new Path2D("M180 640 H846 L820 706 H206Z"), 9, {
    gap: 12,
    angle: 0.02,
  });
  engrave(c, new Path2D("M330 640 L356 586 H676 L700 640Z"), 7);
  for (let k = 0; k < 4; k++) {
    line(c, 4, (p) => {
      p.moveTo(372 - k * 5, 598 + k * 10);
      p.lineTo(660 + k * 5, 598 + k * 10);
    });
  }
  for (const [x, tilt] of [
    [836, 0.12],
    [872, -0.1],
  ]) {
    c.save();
    c.translate(x, 800);
    c.rotate(tilt);
    engrave(c, box(-48, -92, 104, 136), 6);
    for (let k = 0; k < 6; k++) {
      line(c, 4, (p) => {
        p.moveTo(-32, -70 + k * 17);
        p.lineTo(k % 3 === 2 ? 16 : 40, -70 + k * 17);
      });
    }
    c.restore();
  }
};

const fire: Draw = (c) => {
  ground(c, 90, 940, 800);
  // Planes in the smoke, over a burning forest.
  puffs(c, [
    [640, 300, 88],
    [742, 236, 70],
    [540, 372, 70],
    [700, 372, 78],
    [600, 440, 62],
  ]);
  const plane = (x: number, y: number, s: number) => {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.rotate(-0.12);
    engrave(
      c,
      new Path2D(
        "M-120 0 C-60 -22 40 -24 104 -8 C118 -4 118 8 104 12 C40 24 -60 16 -120 6Z",
      ),
      8,
    );
    engrave(c, new Path2D("M-120 0 L-142 -52 L-108 -50 L-84 -8Z"), 7);
    engrave(c, new Path2D("M-34 -62 H72 L62 -44 H-44Z"), 7);
    engrave(c, new Path2D("M-50 12 H60 L48 32 H-62Z"), 7, {
      gap: 8,
      angle: 0,
    });
    line(c, 6, (p) => {
      p.moveTo(-24, -44);
      p.lineTo(-34, 12);
      p.moveTo(44, -44);
      p.lineTo(34, 12);
      p.moveTo(116, -46);
      p.lineTo(120, 50);
    });
    c.restore();
  };
  plane(286, 236, 1.15);
  plane(180, 398, 0.78);
  const flame = (x: number, y: number, s: number, lean: number) => {
    const at = (dx: number, dy: number) =>
      `${x + (dx + lean * dy * 0.16) * s} ${y - dy * s}`;
    const shape = (k: number) =>
      new Path2D(
        `M${at(-62 * k, 0)} C${at(-104 * k, 90 * k)} ${at(-34 * k, 128 * k)} ${at(-44 * k, 214 * k)} C${at(4 * k, 188 * k)} ${at(18 * k, 226 * k)} ${at(6 * k, 306 * k)} C${at(66 * k, 246 * k)} ${at(54 * k, 176 * k)} ${at(70 * k, 150 * k)} C${at(110 * k, 92 * k)} ${at(94 * k, 30 * k)} ${at(58 * k, 0)}Z`,
      );
    engrave(c, shape(1), 9);
    engrave(c, shape(0.6), 6, { gap: 12, angle: 1.35 });
  };
  cypress(c, 160, 800, 210);
  cypress(c, 886, 800, 230);
  flame(740, 790, 1.05, 0.5);
  flame(330, 790, 0.96, 0.2);
  flame(532, 806, 1.3, 0.4);
};

const factory: Draw = (c) => {
  ground(c, 90, 940, 790);
  for (const [x, top, s] of [
    [650, 330, 1],
    [790, 400, 0.85],
  ]) {
    puffs(c, [
      [x + 96 * s, top - 152 * s, 58 * s],
      [x + 176 * s, top - 190 * s, 44 * s],
      [x + 28 * s, top - 96 * s, 46 * s],
      [x + 6 * s, top - 34 * s, 30 * s],
    ]);
    engrave(
      c,
      new Path2D(`M${x - 30} ${top} H${x + 30} L${x + 46} 700 H${x - 46}Z`),
      9,
      { gap: 16, angle: 0 },
    );
    engrave(c, box(x - 40, top - 4, 80, 26), 8);
  }
  // Roofs like saw teeth, lit from the north.
  const wall = new Path2D(
    "M130 790 V520 L250 420 V520 L370 420 V520 L490 420 V520 L610 420 V790Z",
  );
  engrave(c, wall, 10);
  for (let k = 0; k < 4; k++) {
    const x = 130 + k * 120;
    engrave(c, new Path2D(`M${x} 520 L${x + 120} 420 V520Z`), 7, {
      gap: 11,
      angle: 1.5,
    });
  }
  engrave(c, box(610, 610, 290, 180), 10, { gap: 14, angle: 0 });
  c.fillStyle = INK;
  for (let k = 0; k < 5; k++) c.fillRect(164 + k * 90, 580, 50, 70);
  for (let k = 0; k < 4; k++) c.fillRect(640 + k * 64, 656, 36, 46);
  const gate = new Path2D("M330 790 V722 C330 674 420 674 420 722 V790Z");
  engrave(c, gate, 8, { gap: 11, angle: 1.57 });
};

const rocket: Draw = (c) => {
  ground(c, 150, 880, 826);
  puffs(c, [
    [292, 790, 66],
    [742, 790, 68],
    [386, 760, 78],
    [640, 764, 80],
    [214, 816, 40],
    [820, 818, 42],
    [512, 780, 84],
  ]);
  const body = new Path2D(
    "M512 90 C606 196 626 330 618 470 L600 656 H424 L406 470 C398 330 418 196 512 90Z",
  );
  engrave(c, new Path2D("M412 470 L292 640 L300 726 L424 640Z"), 9, {
    gap: 13,
    angle: 1.1,
  });
  engrave(c, new Path2D("M612 470 L732 640 L724 726 L600 640Z"), 9, {
    gap: 10,
    angle: 1.1,
  });
  engrave(c, body, 10);
  c.save();
  c.clip(body);
  for (let k = 0; k < 40; k++) {
    const y = 130 + k * 14;
    line(c, 3.6, (p) => {
      p.moveTo(640, y);
      p.quadraticCurveTo(600, y + 8, 548 + 16 * (k % 2), y + 7);
    });
  }
  c.restore();
  engrave(c, disc(500, 342, 46), 9);
  line(c, 5, (p) => p.arc(500, 342, 30, 0, TURN));
  line(c, 8, (p) => {
    p.moveTo(430, 214);
    p.quadraticCurveTo(512, 240, 594, 214);
    p.moveTo(408, 520);
    p.quadraticCurveTo(512, 548, 616, 520);
  });
  engrave(c, new Path2D("M494 500 H530 L540 712 H484Z"), 8, {
    gap: 10,
    angle: 1.57,
  });
  // Stars it is meant for.
  c.fillStyle = INK;
  for (const [x, y, r] of [
    [236, 236, 34],
    [330, 126, 20],
    [772, 180, 38],
    [700, 330, 18],
    [838, 380, 24],
    [180, 430, 20],
  ]) {
    c.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TURN - Math.PI / 2;
      const at = k % 2 === 0 ? r : r * 0.3;
      c.lineTo(x + Math.cos(a) * at, y + Math.sin(a) * at);
    }
    c.fill();
  }
};

const mushroom: Draw = (c) => {
  ground(c, 120, 910, 846);
  engrave(
    c,
    new Path2D(
      "M396 850 C452 780 452 640 430 500 H596 C574 640 576 780 632 850Z",
    ),
    9,
  );
  for (let k = 0; k < 9; k++) {
    line(c, 4, (p) => {
      p.moveTo(520 + k * 9, 500);
      p.bezierCurveTo(512 + k * 8, 640, 520 + k * 8, 770, 548 + k * 9, 846);
    });
  }
  puffs(c, [
    [300, 838, 46],
    [728, 838, 48],
    [388, 822, 54],
    [640, 822, 56],
  ]);
  // The ring around its neck, then the head.
  const ring = new Path2D();
  ring.ellipse(512, 590, 214, 48, 0, 0, TURN);
  ring.ellipse(512, 584, 150, 26, 0, 0, TURN, true);
  c.fillStyle = INK;
  engrave(c, ring, 8);
  engrave(c, new Path2D("M438 520 H588 L584 612 H444Z"), 0.1);
  line(c, 8, (p) => {
    p.moveTo(434, 520);
    p.quadraticCurveTo(440, 566, 440, 604);
    p.moveTo(592, 520);
    p.quadraticCurveTo(586, 566, 586, 604);
  });
  puffs(c, [
    [270, 430, 78],
    [756, 430, 78],
    [350, 474, 70],
    [676, 474, 70],
    [512, 490, 84],
    [226, 344, 66],
    [798, 344, 66],
    [330, 268, 104],
    [696, 268, 104],
    [512, 214, 128],
    [420, 366, 112],
    [608, 366, 112],
  ]);
};

const freighter: Draw = (c) => {
  // Boxes stacked on deck, each row shorter than the one under it.
  const [w, h] = [104, 62];
  [6, 6, 5, 3].forEach((count, row) => {
    for (let k = 0; k < count; k++) {
      const x = 300 + k * w;
      const y = 566 - (row + 1) * h;
      const plain = (k + row) % 3 === 0;
      engrave(
        c,
        box(x, y, w, h),
        7,
        plain
          ? undefined
          : { gap: 11, angle: (k + row) % 3 === 1 ? 1.57 : 0.02 },
      );
    }
  });
  engrave(c, box(138, 300, 126, 270), 9);
  engrave(c, box(112, 262, 178, 44), 8, { gap: 10, angle: 0 });
  engrave(c, box(176, 176, 54, 88), 8, { gap: 11, angle: 1.57 });
  puffs(c, [
    [196, 128, 36],
    [140, 86, 44],
    [68, 66, 30],
  ]);
  c.fillStyle = INK;
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 3; k++)
      c.fillRect(154 + k * 36, 334 + row * 66, 22, 28);
  engrave(
    c,
    new Path2D(
      "M74 560 H930 L990 520 C984 610 948 690 892 744 H150 C108 700 82 640 74 560Z",
    ),
    10,
    { gap: 15, angle: 0.01, from: 110, to: 260 },
  );
  line(c, 6, (p) => {
    p.moveTo(84, 606);
    p.lineTo(960, 606);
  });
  engrave(c, disc(878, 652, 17), 7);
  swells(c, 30, 1010, 752, 4);
};

/** A walled city seen from above, laid out a little too neatly. */
const city: Draw = (c) => {
  const o = 512;
  const wall = 268;
  for (let side = 0; side < 4; side++) {
    c.save();
    c.translate(o, o);
    c.rotate((side * Math.PI) / 2);
    // Causeways, and trees between where they end.
    for (let k = -2; k <= 2; k++) {
      const x = k * 92;
      const far = wall + 96 + 34 * rand(k + 2, side);
      engrave(c, box(x - 15, -far, 30, far - wall + 10), 6);
      line(c, 4, (p) => {
        for (let y = wall + 20; y < far; y += 20) {
          p.moveTo(x - 15, -y);
          p.lineTo(x + 15, -y);
        }
      });
      engrave(c, disc(x, -far - 16, 20), 6);
    }
    c.restore();
  }
  engrave(c, box(o - wall, o - wall, wall * 2, wall * 2), 11, {
    gap: 13,
    angle: 0.785,
  });
  engrave(c, box(o - 226, o - 226, 452, 452), 7);
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    engrave(c, disc(o + x * wall, o + y * wall, 42), 9);
    engrave(c, disc(o + x * wall, o + y * wall, 20), 6);
  }
  // Blocks of houses around the hall that thinks.
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 6; col++) {
      if (row > 0 && row < 5 && col > 0 && col < 5) continue;
      const [x, y] = [o - 210 + col * 71, o - 210 + row * 71];
      engrave(c, box(x, y, 60, 60), 5, {
        gap: 9,
        angle: rand(col, row + 20) > 0.5 ? 0.02 : 1.57,
      });
    }
  }
  engrave(c, box(o - 124, o - 124, 248, 248), 9);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * TURN;
    line(c, 5, (p) => {
      p.moveTo(o + Math.cos(a) * 84, o + Math.sin(a) * 84);
      p.lineTo(
        o + Math.cos(a) * (k % 2 === 0 ? 116 : 102),
        o + Math.sin(a) * (k % 2 === 0 ? 116 : 102),
      );
    });
  }
  const eye = new Path2D("M438 512 Q512 438 586 512 Q512 586 438 512Z");
  engrave(c, eye, 8);
  c.fillStyle = INK;
  c.fill(disc(o, o, 25));
};

/** How each technology still unknown looks on the chart. */
export const VIGNETTES: Partial<Record<TechId, Draw>> = {
  cannon,
  roads,
  printing_press: press,
  firebomb: fire,
  industry: factory,
  rockets: rocket,
  hydrogen_bomb: mushroom,
  container_ships: freighter,
  ai: city,
};
