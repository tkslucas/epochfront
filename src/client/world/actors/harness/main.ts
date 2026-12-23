import type { Feature, Fire, Moment } from "@openfront/engine-api/epoch/State";
import { RESOURCE_IDS } from "@openfront/engine-api/epoch/Resources";
import { WONDER_IDS } from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import "@fontsource/alegreya-sans/700.css";
import "@fontsource/alegreya-sans/800.css";
import "@fontsource/im-fell-english-sc/400.css";
import * as THREE from "three";
import type { UnitState } from "../../../render/types";
import type { WorldContext } from "../../context";
import { grade } from "../../Grade";
import * as models from "../../models";
import { lodOf } from "../core/Lod";
import { Actors } from "../index";

const W = 420;
const H = 300;
const noise = (x: number, z: number) => Math.sin(x * 0.061) * Math.cos(z * 0.053) + 0.5 * Math.sin(x * 0.13 + 2) * Math.sin(z * 0.11 + 1);
/** Land to the west with hills in the north, sea to the east. */
const height = (x: number, z: number) => {
  const shore = 285 + Math.sin(z * 0.05) * 14;
  const land = Math.min(1, Math.max(0, (shore - x) / 14));
  const hills = Math.max(0, noise(x, z) - 0.25) * 9 * Math.min(1, Math.max(0, (110 - z) / 60));
  return x > shore ? 0 : 0.35 * land + 0.4 * land * (1 + noise(x * 0.6, z * 0.6)) * 0.5 + hills * land;
};

const canvas = document.getElementById("c") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Number(new URLSearchParams(location.search).get("dpr") ?? 1));
renderer.setSize(innerWidth, innerHeight, false);
grade(renderer);
renderer.info.autoReset = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#15110e");
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 1, 4000);
const sun = new THREE.Vector3(-0.56, 0.62, -0.55).normalize();
const fog = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
fog.needsUpdate = true;
const climate = new THREE.DataTexture(new Uint8Array([115, 255, 0, 128]), 1, 1);
climate.needsUpdate = true;
const uniforms = {
  uClimate: { value: climate },
  uClimateScale: { value: new THREE.Vector2(1 / W, 1 / H) },
  uTime: { value: 0 },
  uSun: { value: sun },
  uSunColor: { value: new THREE.Color(1.62, 1.36, 0.98) },
  uSkyColor: { value: new THREE.Color(0.5, 0.62, 0.76) },
  uFogMap: { value: fog },
  uMapSize: { value: new THREE.Vector2(W, H) },
  uShadowMap: { value: null as THREE.Texture | null },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowOn: { value: 0 },
};

const owners = new Uint16Array(W * H);
const palette = ["#888888", "#c8372d", "#2f6fc4", "#e0a21c", "#7b3fa8", "#1f9a72", "#f2efe6", "#30343c", "#e88fb0"].map((c) => new THREE.Color(c));
const ages = new Map<number, number>();
const stage = { at: 0 };
const relations = new Uint8Array(16 * 16);
const player = { isPlayer: () => true, mod: () => 0 };
const config = {
  unitInfo: (t: UnitType) => (t === UnitType.Warship ? { maxHealth: 1000 } : { constructionDuration: 50 }),
  warshipVeterancyHealthBonus: () => 20,
  nukeMagnitudes: (t: UnitType) => (t === UnitType.HydrogenBomb ? { inner: 80, outer: 100 } : t === UnitType.AtomBomb ? { inner: 12, outer: 30 } : { inner: 12, outer: 18 }),
  samRange: (l: number) => 150 - 480 / (l + 5),
  SAMCooldown: () => 90,
  SiloCooldown: () => 90,
  deletionMarkDuration: () => 50,
  defensePostRange: () => 30,
};
const game = { myPlayer: () => null, ownerID: (t: number) => owners[t], ref: (x: number, z: number) => z * W + x, isLand: (t: number) => height((t % W) + 0.5, Math.floor(t / W) + 0.5) > 0, isWater: (t: number) => height((t % W) + 0.5, Math.floor(t / W) + 0.5) <= 0, playerBySmallID: () => player, motionPlans: () => new Map(), frameData: () => ({ relationMatrix: relations, relationSize: 16 }) };
let scale = 10;
const context = {
  renderer, scene, camera, config, game, width: W, height: H, sun, uniforms,
  heightAt: height,
  seenAt: () => 1,
  colorOf: (id: number) => ({ fill: palette[id] ?? palette[0], border: palette[id] ?? palette[0] }),
  ageOf: (id: number) => ages.get(id) ?? 0,
  stage: () => stage.at,
  localPlayer: () => 1,
  tilePixels: () => scale,
  tilt: () => 0.6,
  shake: () => {},
  bed: () => {},
  quality: { high: true, pixelRatio: 1 },
} as unknown as WorldContext;

const ACTOR_SUN = `
uniform highp sampler2DShadow uShadowMap; uniform mat4 uShadowMatrix; uniform float uShadowOn;
float actorSun(vec3 p) {
  if (uShadowOn < 0.01) return 1.0;
  vec3 q = (uShadowMatrix * vec4(p, 1.0)).xyz;
  vec2 e = min(q.xy, 1.0 - q.xy);
  if (min(e.x, e.y) < 0.0 || q.z > 1.0) return 1.0;
  float s = 1.4 / 2048.0;
  float l = texture(uShadowMap, q) * 0.28 + (texture(uShadowMap, q + vec3(s, s, 0.0)) + texture(uShadowMap, q + vec3(-s, s, 0.0)) + texture(uShadowMap, q + vec3(s, -s, 0.0)) + texture(uShadowMap, q + vec3(-s, -s, 0.0))) * 0.18;
  return mix(1.0, l, uShadowOn * smoothstep(0.0, 0.04, min(e.x, e.y)));
}`;
// A stand-in for the ground, tinted by owner.
const tint = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H);
tint.magFilter = tint.minFilter = THREE.LinearFilter;
const paintGround = () => {
  const d = tint.image.data as unknown as Uint8Array;
  for (let i = 0; i < W * H; i++) {
    const h = height((i % W) + 0.5, Math.floor(i / W) + 0.5);
    const c = h <= 0 ? [0.03, 0.16, 0.22] : h < 0.25 ? [0.8, 0.65, 0.36] : h > 5 ? [0.27, 0.24, 0.2] : [0.24, 0.39, 0.1];
    const o = palette[owners[i]];
    const k = owners[i] === 0 || h <= 0 ? 0 : 0.26;
    d[i * 4] = 255 * Math.sqrt(c[0] * (1 - k) + o.r * k);
    d[i * 4 + 1] = 255 * Math.sqrt(c[1] * (1 - k) + o.g * k);
    d[i * 4 + 2] = 255 * Math.sqrt(c[2] * (1 - k) + o.b * k);
    d[i * 4 + 3] = 255;
  }
  tint.needsUpdate = true;
};
const plane = new THREE.PlaneGeometry(W, H, W, H).rotateX(-Math.PI / 2).translate(W / 2, 0, H / 2);
const at = plane.attributes.position as THREE.BufferAttribute;
for (let i = 0; i < at.count; i++) at.setY(i, height(at.getX(i), at.getZ(i)));
plane.computeVertexNormals();
scene.add(
  new THREE.Mesh(
    plane,
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uTint: { value: tint } },
      vertexShader: "varying vec3 vN; varying vec2 vP; varying float vY; void main(){ vN = normal; vP = position.xz; vY = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform sampler2D uTint; ${ACTOR_SUN} uniform vec2 uMapSize; uniform vec3 uSun, uSunColor, uSkyColor; varying vec3 vN; varying vec2 vP; varying float vY;
        void main(){ vec3 c = texture2D(uTint, vP / uMapSize).rgb; c *= c; vec3 n = normalize(vN);
        gl_FragColor = vec4(c * (uSunColor * max(dot(n, uSun), 0.0) * 0.86 * actorSun(vec3(vP.x, vY, vP.y)) + uSkyColor * (0.34 + 0.22 * n.y) + vec3(0.075, 0.055, 0.03)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }),
  ),
);

const actors = new Actors(context);
const units = new Map<number, UnitState>();
let id = 1;
let tick = 10;
let now = 0;

const ref = (x: number, z: number) => Math.round(z) * W + Math.round(x);
function add(unitType: string, x: number, z: number, ownerID = 1, level = 1, more: Partial<UnitState> = {}): UnitState {
  const u: UnitState = {
    id: id++, unitType, ownerID, lastOwnerID: null, pos: ref(x, z), lastPos: ref(x, z), isActive: true, reachedTarget: false, retreating: false, targetable: true, waitTicks: 0, markedForDeletion: false,
    health: unitType === "Warship" ? 1000 : null, underConstruction: false, targetUnitId: null, targetTile: null, troops: 0, missileTimerQueue: [], lastDeparture: 0, level, veterancy: 0, hasTrainStation: false, trainType: null, loaded: null,
    variant: null, buildTicks: null, constructionStartTick: null, samUpgradeStartTick: null, samUpgradeStartRange: null, samUpgradeTargetLevel: null, samUpgradeDuration: null, ...more,
  };
  units.set(u.id, u);
  return u;
}

/** Units that move, by what each does every tick. */
const movers: { u: UnitState; step(n: number): [number, number] | null; n: number }[] = [];
const move = (u: UnitState, step: (n: number) => [number, number] | null) => movers.push({ u, step, n: 0 });
const every: ((tick: number) => void)[] = [];
const features = new Map<number, Feature>();
const scouts = new Map<number, unknown>();
let moments: (Moment & { tick: number })[] = [];
const epoch = { aiming: false, fires: [] as Fire[], visits: { countries: [] as number[], wonders: [] as string[] } };
const dead: UnitState[] = [];

function kill(u: UnitState, reachedTarget = false): void {
  u.isActive = false;
  u.reachedTarget = reachedTarget;
  dead.push(u);
}

function doTick(): void {
  tick++;
  for (const f of every) f(tick);
  for (let i = movers.length - 1; i >= 0; i--) {
    const m = movers[i];
    if (!m.u.isActive) {
      movers.splice(i, 1);
      continue;
    }
    const p = m.step(m.n++);
    m.u.lastPos = m.u.pos;
    if (p === null) kill(m.u, true);
    else m.u.pos = ref(p[0], p[1]);
  }
  actors.updateUnits(units, tick);
  actors.updateStructures(units);
  actors.updateEpoch({ features, moments, scouts, redirected: new Map(), off: new Map(), aiming: epoch.aiming, fires: epoch.fires.filter((f) => f.until > tick), own: { visits: epoch.visits }, shows: (f: Feature) => !f.gone } as never, game as never);
  moments = [];
  if (dead.length > 0) actors.applyDeadUnits(dead.map((u) => ({ unitType: u.unitType, pos: u.pos, reachedTarget: u.reachedTarget, ownerSmallID: u.ownerID })));
  for (const u of dead) units.delete(u.id);
  dead.length = 0;
}

/** Gives tiles to a player and tells the front. */
function claim(tiles: number[], owner: number): void {
  for (const t of tiles) owners[t] = owner;
  actors.onTiles(tiles, owners);
}

function look(x: number, z: number, pixels: number, pitch = 52): void {
  scale = pixels;
  const distance = innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360) / pixels;
  const p = (pitch * Math.PI) / 180;
  camera.position.set(x, Math.sin(p) * distance, z + Math.cos(p) * distance);
  camera.near = Math.max(0.5, distance * 0.05);
  camera.far = distance * 8;
  camera.updateProjectionMatrix();
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld(true);
}

let acc = 0;
function frame(dt: number): void {
  acc += dt;
  while (acc >= 0.1) {
    acc -= 0.1;
    doTick();
  }
  now += dt;
  uniforms.uTime.value = now;
  actors.frame(dt, now * 1000);
}
const draw = () => {
  renderer.info.reset();
  renderer.render(scene, camera);
};
/** Lets `seconds` pass at 60 frames a second and draws the last one. */
function run(seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) frame(1 / 60);
  draw();
}

const api = { models, lodOf, actors, units, add, move, kill, claim, look, run, frame, draw, every, features, scouts, ages, stage, epoch, WONDER_IDS, RESOURCE_IDS, owners, palette, paintGround, relations, height, ref, renderer, W, H, THREE, tell: (m: Moment) => moments.push({ ...m, tick }), tick: () => tick, doTick };
declare global {
  interface Window {
    H: typeof api;
  }
}
window.H = api;
actors.onTiles([], owners);
paintGround();
void document.fonts.ready.then(() => (document.body.dataset.ready = "1"));
