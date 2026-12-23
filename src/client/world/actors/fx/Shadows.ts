import { type Group, PlaneGeometry, type ShaderMaterial } from "three";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { GLASS, GROUND } from "../core/Glsl";
import { Stream } from "../core/Stream";

const VERTEX = /* glsl */ `
// iA: x, z, radius, reach; iB: strength, height above ground, 0, 0
attribute vec4 iA, iB;
uniform vec3 uSun;
varying vec2 vAt;
varying float vRadius;
varying float vReach;
varying float vStrength;
${GROUND}
void main() {
  vec2 away = -uSun.xz / max(uSun.y, 0.2);
  float slope = length(away);
  vec2 dir = away / max(slope, 0.001);
  float reach = min(iA.w * slope, iA.z * 2.2);
  float half2 = iA.z * 1.35;
  // The quad runs from behind the base to the end of the shadow.
  vec2 q = vec2(position.x * 2.0 * half2, mix(-half2, reach + half2, position.y + 0.5));
  vec2 at = iA.xy + away * iB.y + dir * q.y + vec2(-dir.y, dir.x) * q.x;
  vAt = q;
  vRadius = iA.z;
  vReach = reach;
  vStrength = iB.x * seenAt(iA.xy);
  gl_Position = projectionMatrix * viewMatrix * vec4(at.x, groundAt(at) + 0.06, at.y, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying float vRadius;
varying float vReach;
varying float vStrength;
void main() {
  float along = clamp(vAt.y, 0.0, vReach);
  float far = vReach > 0.0 ? along / vReach : 0.0;
  // Narrower and softer the further it falls.
  float r = vRadius * mix(1.0, 0.62, far);
  float d = length(vAt - vec2(0.0, along)) / r;
  float a = (1.0 - smoothstep(mix(0.62, 0.25, far), 1.3, d)) * mix(1.0, 0.55, far) * vStrength;
  gl_FragColor = vec4(vec3(0.05, 0.05, 0.09) * a, a);
  ${GLASS}
}`;

/** Soft shadows leaning away from the sun. */
export class Shadows {
  private readonly stream: Stream;
  private readonly material: ShaderMaterial;

  constructor(private readonly env: Env, group: Group) {
    this.material = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.stream = new Stream(new PlaneGeometry(1, 1, 4, 6), this.material, 2, 256, 4096);
    this.stream.mesh.renderOrder = 10;
    group.add(this.stream.mesh);
  }

  begin(): void {
    this.stream.begin();
  }

  /** `height` is how tall the thing is, `lift` how far off the ground. */
  cast(x: number, z: number, radius: number, height: number, strength: number, lift = 0): void {
    // Real shadows fall by themselves; only a hint of contact is left to add.
    if (this.env.uniforms.uShadowOn.value > 0.5 && this.env.shadowed) {
      if (lift > 0) return;
      height = 0;
      strength *= 0.55;
    }
    const o = this.stream.push();
    if (o < 0) return;
    const a = this.stream.data;
    a[o] = x;
    a[o + 1] = z;
    a[o + 2] = radius;
    a[o + 3] = height;
    a[o + 4] = strength;
    a[o + 5] = lift;
  }

  end(): void {
    this.stream.end();
  }

  dispose(): void {
    this.stream.dispose();
    this.material.dispose();
  }
}
