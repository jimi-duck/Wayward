import {
  AdditiveBlending, BackSide, CylinderGeometry, DoubleSide, PlaneGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sprite, SpriteMaterial, ShaderMaterial, Vector3, Color,
  type Scene, type Texture,
} from 'three';
import { clamp } from '../core/math';
import { JUMP_T } from '../sim/breakout';

// ── the jump: through the ring, into the lane ─────────────────────────────
// The drive charges on the way in; when the ship reaches the ring it does not
// vanish, it goes through. The path is plain arithmetic on the seconds since
// the drive let go (`pose`), so the ship, the camera, the ring and the screen
// flash all read one clock and a still frame of any moment can be drawn.
//
//   0.0 – 0.5   the nose swings to the ring's axis and the ship settles to its middle
//   ~0.4        she crosses the ring: it blazes, a ripple runs out of it
//   0.5 – 2.2   the speed builds: stars stretch to lines, the camera widens and drops low,
//               a pale teal tube closes round the path with a light at its far end
//   2.2 – 2.9   the hull draws long and thin into the light, the screen goes to pale teal
//
// Everything past the ship is light on top of the sector (additive, no depth
// writes) and cheap: one instanced draw of thin ribbons, one open tube, one sprite.

const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Seconds the speed takes to build, and the top speed (units a second). */
const RAMP = 2.4;
const TOP = 1500;

/** Where the jump started, in the gate's frame: the way out through the ring (a unit vector) and the ship's offset from the ring's centre. */
export interface Launch {
  gx: number; gz: number;
  /** The exit direction through the ring. */
  dx: number; dz: number;
  /** Metres along the exit direction at the start (negative: still on the near side) and sideways. */
  a0: number; l0: number;
  heading0: number; headingOut: number;
  /** Speed along the exit direction at the start. */
  v0: number;
  /** Seconds in at which the ship crosses the ring's plane. */
  cross: number;
}

/** The heading (the sim's, radians: forward is cos h, -sin h) that points along (dx, dz). */
const headingOf = (dx: number, dz: number) => Math.atan2(-dz, dx);

/**
 * Latch the jump: `axis` is the ring's normal on the side the ship came in
 * (render/breakout.ts), so the way out is the other side, unless the ship is
 * already pointing out of this one.
 */
export function launchFrom(gate: { x: number; z: number }, axis: number, ship: { x: number; z: number; vx: number; vz: number; heading: number }): Launch {
  let dx = -Math.cos(axis), dz = Math.sin(axis);
  const fx = Math.cos(ship.heading), fz = -Math.sin(ship.heading);
  if (fx * dx + fz * dz < 0) { dx = -dx; dz = -dz; }
  const rx = ship.x - gate.x, rz = ship.z - gate.z;
  const l: Launch = {
    gx: gate.x, gz: gate.z, dx, dz,
    a0: rx * dx + rz * dz, l0: rx * -dz + rz * dx,
    heading0: ship.heading, headingOut: headingOf(dx, dz),
    v0: Math.max(28, ship.vx * dx + ship.vz * dz),
    cross: 0,
  };
  // the crossing time, from the path itself
  let lo = 0, hi = JUMP_T;
  for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (along(l, mid) < 0) lo = mid; else hi = mid; }
  l.cross = (lo + hi) / 2;
  return l;
}

/** Metres along the exit direction (from the ring's plane) `t` seconds into the jump. */
function along(l: Launch, t: number): number {
  const u = Math.min(1, t / RAMP);
  // the speed is a smooth ramp, so the distance is its integral: u³ - u⁴/2
  return l.a0 + l.v0 * t * 0.8 + TOP * RAMP * (u * u * u - u * u * u * u / 2) + (t > RAMP ? TOP * (t - RAMP) : 0);
}

/** How fast the ship is going, 0 to 1 of the top speed. */
export const rush = (t: number) => smooth(0.25, RAMP, t);

export interface WarpPose { x: number; z: number; heading: number; rush: number }

export function pose(l: Launch, t: number): WarpPose {
  const a = along(l, t), side = l.l0 * (1 - smooth(0, Math.max(0.3, l.cross), t));
  let dh = l.headingOut - l.heading0;
  dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  return {
    x: l.gx + l.dx * a + -l.dz * side,
    z: l.gz + l.dz * a + l.dx * side,
    heading: l.heading0 + dh * smooth(0, 0.5, t),
    rush: rush(t),
  };
}

/** Seconds in when the tunnel is closed round the ship and the sector's rock is put away behind it. */
export const TUNNEL_SHUT = 1.45;

/** The pale teal screen at the end: 0 until the last moments, 1 at the end of the jump. */
export const whiteout = (t: number) => smooth(2.3, 2.85, t);

/** How far the hull is drawn out along its length at `t`: 1 for none. */
export const stretch = (t: number) => 1 + 2.2 * smooth(1.9, 2.75, t);

/** The camera: how much wider the lens is, and how far the framing drops (0 to 1), at `t`. */
export const lens = (t: number) => smooth(0.3, 1.9, t);

/** How bright the ring is at `t` (1 at the crossing, easing off after), on top of its own state. */
export function flare(l: Launch | null, t: number): number {
  if (!l || t < 0) return 0;
  return smooth(0, Math.max(0.12, l.cross - 0.1), t) * (1 - smooth(l.cross + 0.2, l.cross + 1.6, t));
}

// ── the way out: back into real space ─────────────────────────────────────
// The owner, 19 December 2026: the arrival should be the ship leaving the wormhole, not a pan. The next system opens on
// the throat still round her at full speed; its light rushes up to meet her, and at the breach a rift tears open behind
// her and throws her out into real space. She sheds the speed in a second or so while the rift folds shut behind her,
// and the camera (render/sector.ts) cuts at the flash to stand ahead of her, looking back at the rift, then eases round
// behind her as it always does. Like the jump, one clock (seconds since the world let go of the arrival) drives it all.
//
//   0.0 – 1.0   still in the throat: ribbons at full stretch, the tube round her, the light ahead swelling
//   1.0         the breach: a flash, the rift opens behind her, she is thrown clear
//   1.0 – 2.6   she slows to her own speed; the rift holds, then folds to a point and is gone with a last spark

/** Seconds in the throat before the breach, and the whole way out. */
export const BREACH = 1.0;
export const EXIT_T = 3.2;
/** How far behind the ship's real place she comes out (metres), and how long she takes to shed that lead. */
const EXIT_BACK = 110;
const EXIT_SLOW = 1.5;

/** Metres behind her real place the ship is drawn, `t` seconds into the way out: held in the throat, then thrown clear and slowing. */
export function exitBack(t: number): number {
  if (t < BREACH) return EXIT_BACK;
  const k = clamp(1 - (t - BREACH) / EXIT_SLOW, 0, 1);
  return EXIT_BACK * k * k * k;
}

/** How fast the ship is going on the way out, 0 to 1 of the jump's top speed. */
export const exitRush = (t: number) => 1 - smooth(BREACH - 0.05, BREACH + 0.5, t);
/** The tube round her: full in the throat, gone just after the breach. */
export const exitTube = (t: number) => 0.95 * (1 - smooth(BREACH - 0.12, BREACH + 0.2, t));
/** How far the hull is drawn out: as long as she went in, snapping back as she comes out. */
export const exitStretch = (t: number) => 1 + 0.6 * (1 - smooth(BREACH - 0.05, BREACH + 0.4, t));
/** The camera's wide jump lens: held in the throat, let go at the breach, where the shot cuts. */
export const exitLens = (t: number) => (t < BREACH ? 1 : 0);
/** The rift behind her: how open (0 to 1, overshooting a little as it tears), and how bright. */
export function rift(t: number): { open: number; glow: number } {
  const x = t - BREACH;
  if (x < -0.12 || x > 2.0) return { open: 0, glow: 0 };
  // tears open in a fifth of a second (a little past full, then back), holds, folds shut from 1.0 s to 1.75 s
  const tear = smooth(-0.12, 0.12, x), over = 0.08 * Math.sin(Math.PI * clamp(x / 0.45, 0, 1));
  const fold = 1 - smooth(1.0, 1.75, x);
  return { open: (tear + over) * fold, glow: smooth(-0.12, 0.02, x) * (1 - 0.55 * smooth(0.05, 0.6, x)) * (0.35 + 0.65 * fold) };
}
/** The last spark where the rift closes: 0 to 1 and back, about 1.75 s after the breach. */
export const pinch = (t: number) => Math.max(0, 1 - Math.abs(t - BREACH - 1.78) / 0.2);

// ── the light ─────────────────────────────────────────────────────────────

const STREAK_VERT = /* glsl */ `
  attribute vec2 aCorner;   // x: 0 tail to 1 head; y: -1 to 1 across
  attribute vec4 aSeed;     // angle, radius, phase, length (all 0 to 1)
  uniform vec3 uCam;
  uniform vec3 uDir;
  uniform vec3 uU;
  uniform vec3 uV;
  uniform float uRush;
  uniform float uSpan;
  uniform float uBehind;
  uniform float uTravel;
  varying vec2 vUv;
  varying float vFade;
  varying vec3 vCol;
  void main() {
    float ang = aSeed.x * 6.2831853;
    float rad = mix(3.5, 70.0, aSeed.y * aSeed.y);
    vec3 lat = (cos(ang) * uU + sin(ang) * uV) * rad;
    float along = mod(aSeed.z * uSpan - uTravel, uSpan) - uBehind;
    vec3 head = uCam + uDir * along + lat;
    float len = (4.0 + 56.0 * aSeed.w) * (0.1 + 1.9 * uRush);
    vec3 tail = head - uDir * len;
    vec3 p = mix(tail, head, aCorner.x);
    vec3 view = p - uCam;
    float dist = length(view);
    vec3 side = normalize(cross(uDir, view));
    float w = max(0.06, dist * 0.0042);
    p += side * aCorner.y * w;
    float x = (along + uBehind) / uSpan;
    vFade = smoothstep(0.0, 0.1, x) * (1.0 - smoothstep(0.82, 1.0, x)) * smoothstep(2.0, 14.0, dist);
    vUv = vec2(aCorner.x, aCorner.y);
    vCol = mix(vec3(0.25, 0.9, 1.5), vec3(1.5, 2.0, 2.4), aSeed.y * aSeed.w);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const STREAK_FRAG = /* glsl */ `
  uniform float uRush;
  varying vec2 vUv;
  varying float vFade;
  varying vec3 vCol;
  void main() {
    float a = pow(vUv.x, 1.4) * pow(1.0 - abs(vUv.y), 2.2);
    gl_FragColor = vec4(vCol * a * vFade * uRush * 1.15, 1.0);
  }
`;

const TUBE_VERT = /* glsl */ `
  uniform vec3 uCam;
  uniform vec3 uDir;
  uniform float uTravel;
  varying float vAng;
  varying float vAlong;
  varying float vFar;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vec3 r = w.xyz - uCam;
    vAlong = dot(r, uDir) + uTravel;
    vFar = clamp(dot(r, uDir) / 700.0, 0.0, 1.0);
    vAng = atan(dot(r, normalize(cross(uDir, vec3(0.0, 1.0, 0.0)))), r.y);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const TUBE_FRAG = /* glsl */ `
  uniform float uOpacity;
  uniform float uTime;
  uniform float uDetail;
  varying float vAng;
  varying float vAlong;
  varying float vFar;
  void main() {
    // the wall of a throat: slow swirling filaments, fine bright lines racing past, and hoops sweeping toward the ship like the gate's own ripple
    float swirl = pow(0.5 + 0.5 * sin(vAng * 6.0 + vAlong * 0.02 + sin(vAlong * 0.011 + uTime) * 1.5), 7.0);
    float lines = pow(clamp(0.5 + 0.5 * sin(vAng * 17.0 - vAlong * 0.03 + uTime * 2.0), 0.0, 1.0), 14.0);
    float hoops = pow(clamp(0.5 + 0.5 * sin(vAlong * 0.05 - uTime * 9.0), 0.0, 1.0), 16.0);
    float pat = mix(0.25, swirl * 0.7 + lines * 0.5, uDetail);
    vec3 wall = mix(vec3(0.008, 0.04, 0.11), vec3(0.03, 0.2, 0.38), 0.35 + 0.65 * vFar);
    vec3 col = wall + vec3(0.1, 0.75, 1.0) * pat * (0.25 + 0.9 * vFar) + vec3(0.5, 1.2, 1.5) * hoops * uDetail * (0.2 + 0.8 * vFar) * 0.6;
    col += vec3(1.5, 1.95, 2.15) * pow(vFar, 5.0);
    gl_FragColor = vec4(col, uOpacity * mix(0.5, 0.96, vFar));
  }
`;

export class WarpView {
  private readonly streaks: Mesh;
  private readonly tube: Mesh;
  private readonly core: Sprite;
  private readonly sMat: ShaderMaterial;
  private readonly tMat: ShaderMaterial;
  private readonly dir = new Vector3();
  private readonly u = new Vector3(0, 1, 0);
  private readonly v = new Vector3();
  private time = 0;
  /** Metres run on the way out that the ship does not really fly (she is held at the mouth while the throat races past). */
  private virtual = 0;

  constructor(scene: Scene, glow: Texture, count: number) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('aCorner', new Float32BufferAttribute([0, -1, 0, 1, 1, 1, 1, -1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(count * 4);
    // a fixed spread, so the same jump looks the same: a golden-ratio walk, not random
    for (let i = 0; i < count; i++) {
      seed[i * 4] = (i * 0.61803398875) % 1;
      seed[i * 4 + 1] = ((i * 0.7548776662) + 0.3) % 1;
      seed[i * 4 + 2] = ((i * 0.5698402909) + 0.1) % 1;
      seed[i * 4 + 3] = ((i * 0.8191725134) + 0.6) % 1;
    }
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    g.instanceCount = count;
    this.sMat = new ShaderMaterial({
      vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG,
      uniforms: {
        uCam: { value: new Vector3() }, uDir: { value: this.dir }, uU: { value: this.u }, uV: { value: this.v },
        uRush: { value: 0 }, uSpan: { value: 760 }, uBehind: { value: 40 }, uTravel: { value: 0 },
      },
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false, fog: false,
    });
    this.streaks = new Mesh(g, this.sMat);
    this.streaks.frustumCulled = false;
    this.streaks.visible = false;
    this.streaks.renderOrder = 4;

    this.tMat = new ShaderMaterial({
      vertexShader: TUBE_VERT, fragmentShader: TUBE_FRAG,
      uniforms: { uCam: { value: new Vector3() }, uDir: { value: this.dir }, uOpacity: { value: 0 }, uTime: { value: 0 }, uDetail: { value: 1 }, uTravel: { value: 0 } },
      transparent: true, depthWrite: false, side: BackSide, toneMapped: false, fog: false,
    });
    // a tube along +Y by default, 700 long; turned onto the exit direction each frame
    const geo = new CylinderGeometry(34, 34, 700, 40, 1, true);
    geo.translate(0, 350 - 30, 0);
    this.tube = new Mesh(geo, this.tMat);
    this.tube.frustumCulled = false;
    this.tube.visible = false;
    this.tube.renderOrder = 3;

    this.core = new Sprite(new SpriteMaterial({ map: glow, color: new Color(0.55, 1.5, 1.9), blending: AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false, fog: false }));
    this.core.visible = false;
    this.core.renderOrder = 5;
    scene.add(this.streaks, this.tube, this.core);
  }

  /** Fewer ribbons and a plain tube on the cheapest tier. */
  setDetail(plain: boolean): void {
    this.tMat.uniforms.uDetail!.value = plain ? 0 : 1;
  }

  /** Draw the light for `t` seconds into the jump (negative: nothing). */
  update(t: number, camera: { position: Vector3 }, dx: number, dz: number, dt: number, still: boolean): void {
    const on = t >= 0.25;
    this.show(on);
    if (!on) return;
    this.time += dt;
    const cam = camera.position;
    this.virtual = 0;
    this.draw(cam, dx, dz, rush(t), smooth(0.5, TUNNEL_SHUT, t), 560, 70 + 520 * Math.pow(rush(t), 1.4), smooth(0.5, 1.6, t) * 0.9, still);
  }

  /**
   * The way out, `t` seconds into it (render/sector.ts; negative: nothing). The throat is still round her at full speed, its
   * light rushing up to meet her; at the breach the tube lets go and the ribbons die back as she slows into real space.
   */
  updateExit(t: number, camera: { position: Vector3 }, dx: number, dz: number, dt: number, still: boolean): void {
    const on = t >= 0 && t < BREACH + 0.7;
    this.show(on);
    if (!on) { this.virtual = 0; return; }
    this.time += dt;
    const r = exitRush(t);
    // the ship hardly moves in the throat (she is held just short of the mouth); the ribbons and the wall run on her speed
    this.virtual += dt * TOP * r;
    const near = smooth(0, BREACH, t);
    this.draw(camera.position, dx, dz, r, exitTube(t), 560 - 420 * near, 200 + 420 * near * near, 0.85 * (1 - smooth(BREACH - 0.2, BREACH, t)), still);
  }

  private show(on: boolean): void {
    this.streaks.visible = this.tube.visible = this.core.visible = on;
  }

  private draw(cam: Vector3, dx: number, dz: number, r: number, tube: number, coreAt: number, coreSize: number, coreA: number, still: boolean): void {
    this.dir.set(dx, 0, dz);
    this.v.crossVectors(this.dir, this.u).normalize();
    const travel = cam.x * dx + cam.z * dz + this.virtual;
    // less to look at with reduced motion: the tube and the light, ribbons held short
    const calm = still ? 0.35 : 1;
    this.sMat.uniforms.uRush!.value = r * calm;
    this.sMat.uniforms.uTravel!.value = travel;
    this.tMat.uniforms.uTravel!.value = travel;
    (this.sMat.uniforms.uCam!.value as Vector3).copy(cam);
    this.tMat.uniforms.uCam!.value.copy(cam);
    this.tMat.uniforms.uTime!.value = still ? 0 : this.time * 1.6;
    this.tMat.uniforms.uOpacity!.value = tube;
    // the tube lies along the exit direction, starting just behind the camera
    this.tube.position.copy(cam);
    this.tube.quaternion.setFromUnitVectors(this.u, this.dir);
    // the light at the far end
    this.core.position.set(cam.x + dx * coreAt, cam.y, cam.z + dz * coreAt);
    this.core.scale.setScalar(coreSize);
    (this.core.material as SpriteMaterial).opacity = coreA;
  }

  dispose(): void {
    this.streaks.geometry.dispose();
    this.sMat.dispose();
    this.tube.geometry.dispose();
    this.tMat.dispose();
    (this.core.material as SpriteMaterial).dispose();
  }
}

// ── the rift she comes out of ──────────────────────────────────────────────
// A round tear in space standing across her path: a dark throat with the tunnel's teal filaments turning in it, a hot
// ragged lip, a soft corona, and thin shards of light flung out at the breach. Additive light behind the ship (depth
// tested, never written), one quad. Gone when it is shut.

const RIFT_VERT = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIFT_FRAG = /* glsl */ `
  uniform float uOpen;
  uniform float uGlow;
  uniform float uTime;
  uniform float uShards;
  varying vec2 vP;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  void main() {
    float r = length(vP), a = atan(vP.y, vP.x);
    float R = max(uOpen, 1e-3);
    // the lip wavers: a ragged, turning edge
    float edge = R * (1.0 + 0.07 * (noise(a * 5.0 + uTime * 3.0) - 0.5) + 0.04 * (noise(a * 13.0 - uTime * 5.0) - 0.5));
    float x = r / edge;
    vec3 col = vec3(0.0);
    if (x < 1.0) {
      // the throat: dark at the heart, filaments spiralling in toward it, lit toward the lip
      float spin = a * 3.0 + log(max(x, 0.02)) * 4.0 - uTime * 2.4;
      float fil = pow(0.5 + 0.5 * sin(spin), 6.0) * smoothstep(0.05, 0.6, x);
      vec3 deep = vec3(0.01, 0.05, 0.09);
      col = deep * 0.4 + vec3(0.04, 0.25, 0.34) * fil * 0.12 + vec3(0.15, 0.6, 0.72) * pow(x, 14.0) * 0.4;
      // a pale light at its far end, where she came from
      col += vec3(0.5, 1.1, 1.3) * exp(-x * x * 40.0) * 0.12;
    }
    // the hot lip, and the corona round it
    float e = (r - edge) / (0.018 + 0.012 * uGlow);
    col += vec3(0.45, 1.0, 1.15) * exp(-e * e) * (0.55 + 0.45 * uGlow);
    float out1 = max(r - edge, 0.0);
    col += vec3(0.15, 0.55, 0.7) * exp(-out1 * 9.0) * 0.18 * uGlow * step(edge, r);
    // shards flung out at the breach
    float id = floor(a / 6.2831853 * 28.0 + 14.0);
    float ray = pow(max(0.0, 1.0 - abs(fract(a / 6.2831853 * 28.0) - 0.5) * 9.0), 2.0);
    float reach = edge + uShards * (0.4 + 1.1 * hash(id * 7.1));
    float on = step(edge, r) * (1.0 - smoothstep(reach - 0.25, reach, r)) * step(0.45, hash(id));
    col += vec3(0.6, 1.5, 1.8) * ray * on * (1.0 - uShards) * 0.6;
    // a hole in space, not only light: the throat covers what is behind it, the lip and corona add to it
    float hole = (1.0 - smoothstep(0.92, 1.0, x)) * 0.9 * smoothstep(0.02, 0.2, uOpen);
    float alpha = clamp(max(hole, max(col.r, max(col.g, col.b)) * 0.8), 0.0, 1.0);
    alpha *= step(0.001, uOpen + uGlow);
    gl_FragColor = vec4(col, alpha);
  }
`;

export class RiftView {
  private readonly mesh: Mesh;
  private readonly mat: ShaderMaterial;
  private readonly spark: Sprite;
  private readonly look = new Vector3();
  private time = 0;

  constructor(scene: Scene, glow: Texture) {
    this.mat = new ShaderMaterial({
      vertexShader: RIFT_VERT, fragmentShader: RIFT_FRAG,
      uniforms: { uOpen: { value: 0 }, uGlow: { value: 0 }, uTime: { value: 0 }, uShards: { value: 0 } },
      transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false, fog: false,
    });
    // a quad four rift-radii across (radius 1 in its own units), scaled to the rift's size
    this.mesh = new Mesh(new PlaneGeometry(4, 4), this.mat);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    // after the sky's dome (renderOrder 1000), which would otherwise paint over a hole that writes no depth
    this.mesh.renderOrder = 1001;
    this.spark = new Sprite(new SpriteMaterial({ map: glow, color: new Color(0.7, 1.7, 2.0), blending: AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
    this.spark.visible = false;
    this.spark.renderOrder = 1002;
    scene.add(this.mesh, this.spark);
  }

  /** The rift `t` seconds into the way out, standing at (x, z) across the direction (dx, dz) she leaves it by. */
  update(t: number, x: number, z: number, dx: number, dz: number, size: number, dt: number, still: boolean): void {
    const r = t < 0 ? { open: 0, glow: 0 } : rift(t), sp = t < 0 ? 0 : pinch(t);
    this.mesh.visible = r.open > 0.002 || r.glow > 0.002;
    this.spark.visible = sp > 0.01;
    if (!this.mesh.visible && !this.spark.visible) return;
    this.time += still ? 0 : dt;
    this.mesh.position.set(x, 1.5, z);
    this.look.set(x + dx, 1.5, z + dz);
    this.mesh.lookAt(this.look);
    this.mesh.scale.setScalar(size);
    const u = this.mat.uniforms;
    u.uOpen!.value = r.open;
    u.uGlow!.value = r.glow;
    u.uTime!.value = this.time;
    u.uShards!.value = clamp((t - BREACH + 0.05) / 0.6, 0, 1);
    this.spark.position.set(x, 1.5, z);
    this.spark.scale.setScalar(size * (0.6 + 1.6 * sp));
    (this.spark.material as SpriteMaterial).opacity = sp;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    (this.spark.material as SpriteMaterial).dispose();
  }
}
