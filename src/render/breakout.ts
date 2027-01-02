import {
  AdditiveBlending, PlaneGeometry, BoxGeometry, CatmullRomCurve3, Points, PointsMaterial, CircleGeometry, Color, CylinderGeometry, DoubleSide, ShaderMaterial, Matrix4, Quaternion, Vector3, Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Sprite, SpriteMaterial, ExtrudeGeometry, IcosahedronGeometry, InstancedMesh, BufferGeometry, Float32BufferAttribute, LineBasicMaterial, Line, Shape,
  type Material, type Scene, type Texture,
} from 'three';
import type { World } from '../sim/world';
import { Sentinel, SENTINEL_LINK_Y } from './sentinel';
import { AUDIT_R, SAFE_R, relayOf, relayKey, sentinelOf, splitMasts, type Breakout } from '../sim/breakout';
import { RELAY_JAM_R, RELAY_R } from '../sim/traffic';
import { setBuoyMood } from './monuments';
import { GANTRY_R } from '../sim/gantry';
import { MARKET_R } from '../sim/market';
import { CORDON_SCAN, SHADOW } from '../sim/cordon';
import { DEPOT_AT } from '../sim/solids';
import { animateStation, buildStation, clothMats, disposeStation, pools } from './stations';

import { MOOD_AMBER, MOOD_LIGHT, portStyleOf, type Mood, type PortStyle } from '../sim/site';
import type { Effects } from './fx';
import { Kit, metal, seeded, type V3 } from './kit';
import { lavaRock, rockGeometry } from './rocks';
import { crystalMaterial, hullMaterials, parkedHull } from './enemies';
import { FleshMaterial, ribTube, shell } from './living';

// ── the Breakout's places, and the cutter ────────────────────────────────
// The Jump Gate: an old Accord gate, a ring of dead pylons round a slow
// amber swirl, lighting up as the drive spools. The port: Frontier Supply, a
// squat fuel depot on a rock-anchored spine, its docking ring drawn on the
// plane in cyan.

const AMBER = new Color(3.6, 2, 0.45);
/** A cordon's sweeps: red, the threat colour, faint until one has her. */
const SWEEP = new Color(2.6, 0.35, 0.3);
const CYAN = new Color(0.4, 2.4, 3.2);
/** The Registry launch's shadow at Gilt Market: steel blue, the player's hand (brand v1.1). */
const STEEL = new Color(0.9, 1.25, 1.9);
/** The gate's light strips at full: teal, held low so they read as lit panels, not a glow. */
const STRIP = new Color(0.3, 1.25, 1.4);
/** The strips while the gate holds her: a low, dull caution gold (brand: gold is caution only). */
const HELD = new Color(0.55, 0.4, 0.1);
/** The last gate's lamps: one on the face of each arc of its halo, and how long one flares for as it comes on. */
const LAMPS = 16;
const LAMP_FLARE = 0.5;

let mats: Record<string, Material> | null = null;
/** The materials the Breakout's structures share (also the situations' sites, render/site.ts). */
// lights are not fogged: the gate's neon and the lamps stay readable through the haze
export function materials(): Record<string, Material> {
  if (mats) return mats;
  // dark worked steel, never a pale grey (owner 2026-11-21): under the hard key a mid grey reads as a washed-out cut-out
  mats = {
    hull: metal({ tint: 0x474c54, roughness: 0.66, metalness: 0.45 }),
    paint: metal({ tint: 0xf2b21f, roughness: 0.62, metalness: 0.06 }),
    dark: metal({ tint: 0x3e3c3a, roughness: 0.55, metalness: 0.6, scale: 1.4 }),
    lamp: new MeshBasicMaterial({ color: new Color(3.2, 2.4, 1.5), toneMapped: false, fog: false }),
    amber: new MeshBasicMaterial({ color: AMBER, toneMapped: false, fog: false }),
    slate: metal({ tint: 0x45484d, roughness: 0.74, metalness: 0.5, scale: 0.7, bump: 0.006, worn: 0.4 }),
    strip: new MeshBasicMaterial({ color: STRIP.clone(), toneMapped: false, fog: false }),
    cyan: new MeshBasicMaterial({ color: CYAN, toneMapped: false, fog: false }),
  };
  return mats;
}


// ── structure helpers: the second and third levels of a megastructure ──────
const UP = new Vector3(0, 1, 0), tmpA = new Vector3(), tmpB = new Vector3(), tmpQ = new Quaternion(), tmpM = new Matrix4(), tmpS = new Vector3(1, 1, 1);

/** A round strut between two points: a girder chord, a brace, a cable. */
export function strut(k: Kit, key: string, a: V3, b: V3, r: number, seg = 5): void {
  tmpA.set(...a); tmpB.set(...b);
  const len = tmpA.distanceTo(tmpB);
  if (len < 1e-3) return;
  tmpQ.setFromUnitVectors(UP, tmpB.clone().sub(tmpA).normalize());
  tmpM.compose(tmpA.clone().add(tmpB).multiplyScalar(0.5), tmpQ, tmpS);
  k.addMatrix(key, new CylinderGeometry(r, r, len, seg), tmpM);
}

/** A hanging cable: a catenary in short struts, sagging by `sag` at the middle. */
export function cable(k: Kit, a: V3, b: V3, sag: number, r = 0.07, n = 7): void {
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n, here: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    strut(k, 'dark', prev, here, r, 4);
    prev = here;
  }
}

/** A lattice girder from a to b: two chords, zigzag braces, a node lamp every few bays. */
export function truss(k: Kit, a: V3, b: V3, depth: number, bays: number, lampEvery = 0): void {
  const up: V3 = [0, depth, 0];
  const at = (t: number, h: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + h, a[2] + (b[2] - a[2]) * t];
  strut(k, 'hull', at(0, 0), at(1, 0), 0.12, 4);
  strut(k, 'hull', at(0, up[1]), at(1, up[1]), 0.12, 4);
  for (let i = 0; i < bays; i++) {
    const t0 = i / bays, t1 = (i + 1) / bays;
    strut(k, 'dark', at(t0, i % 2 ? up[1] : 0), at(t1, i % 2 ? 0 : up[1]), 0.06, 4);
    if (lampEvery && i % lampEvery === 0) k.box('lamp', [0.18, 0.18, 0.18], at(t0, up[1] + 0.2));
  }
}

/** Hazard stripes across a plate: alternating paint and dark bars. */
export function stripes(k: Kit, x: number, y: number, z: number, along: 'x' | 'z', len: number, wid: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const o = -len / 2 + (i + 0.5) * (len / n);
    if (i % 2) continue;
    if (along === 'x') k.box('paint', [len / n * 0.9, 0.05, wid], [x + o, y, z], [0, 0.5, 0]);
    else k.box('paint', [wid, 0.05, len / n * 0.9], [x, y, z + o], [0, 0.5, 0]);
  }
}

/** A sector of a ring, as a block: radii r0..r1, heights y0..y1, angles a0..a1 (x = cos, z = sin). */
function arc(k: Kit, key: string, r0: number, r1: number, y0: number, y1: number, a0: number, a1: number, bevel = 0.05): void {
  const sh = new Shape(), pt = (r: number, a: number): [number, number] => [Math.cos(a) * r, -Math.sin(a) * r];
  sh.moveTo(...pt(r1, a0));
  sh.absarc(0, 0, r1, -a0, -a1, true);
  sh.lineTo(...pt(r0, a1));
  sh.absarc(0, 0, r0, -a1, -a0, false);
  sh.closePath();
  const g = new ExtrudeGeometry(sh, { depth: y1 - y0 - bevel * 2, curveSegments: Math.max(2, Math.ceil((a1 - a0) * 14)), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + bevel, 0);
  k.add(key, g);
}

const TAU = Math.PI * 2;
const polar = (r: number, a: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];

/** A gothic spire group on the ring's rim, pointing outward in the ring's plane: a stepped tower, a tapering mast, two needles, amber tip lamps. */
function spire(k: Kit, rnd: () => number, a: number, r0: number, h: number): void {
  const rot: V3 = [0, -a, 0], ca = Math.cos(a), sa = Math.sin(a);
  const pr = (t: number, o = 0, y = 0): V3 => [ca * (r0 + t) - sa * o, y, sa * (r0 + t) + ca * o];
  k.box('slate', [h * 0.42, 3, 3.4], pr(h * 0.21), rot);
  k.box('slate', [h * 0.3, 2.2, 2.6], pr(h * 0.57), rot);
  k.box('lamp', [0.5, 0.05, 1.2], pr(h * 0.25, 0, 1.52), rot);
  k.box('lamp', [0.5, 0.05, 1.2], pr(h * 0.25, 0, -1.52), rot);
  for (const t of [0.12, 0.3, 0.5, 0.7]) strut(k, 'dark', pr(h * t - 0.12), pr(h * t + 0.12), 1.1, 8);
  for (const y of [-1.53, 1.53]) k.box('strip', [h * 0.36, 0.05, 0.3], pr(h * 0.24, 0, y), rot);
  for (const y of [-0.62, 0.62]) strut(k, 'strip', pr(h * 0.55, 0, y), pr(h * 1.25, 0, y * 0.4), 0.05, 4);
  k.box('amber', [0.12, 0.12, 0.12], pr(h * 0.9));
  strut(k, 'slate', pr(h * 0.45), pr(h * 0.95), 0.6, 6);
  strut(k, 'slate', pr(h * 0.95), pr(h * 1.35), 0.32, 6);
  strut(k, 'dark', pr(h * 1.35), pr(h * 1.7), 0.07, 4);
  k.box('amber', [0.2, 0.2, 0.2], pr(h * 1.72));
  for (const d of [-1, 1]) {
    const nh = h * (0.7 + rnd() * 0.2);
    strut(k, 'slate', pr(0.2, d * 1.4, 0), pr(nh, d * 1.4, 0), 0.34, 6);
    strut(k, 'dark', pr(nh, d * 1.15, 0), pr(nh + 1.4, d * 1.15, 0), 0.07, 4);
    k.box('amber', [0.14, 0.14, 0.14], pr(nh + 1.45, d * 1.15, 0));
  }
}

/** The gate: a dark armoured ring of riveted plate lying in the flight plane, teal light strips along its inner edge, spires on top, buttressed on heavy bases. Units are metres. */
export function buildLane(): Group {
  const k = new Kit(), rnd = seeded(7731);
  const IN = 17.2, OUT = 22.4, TOP = 1.7, BOT = -2.1, N = 32, STEP = TAU / N;
  // the body: thirty-two plates round, with the seams showing, raised panels, an inner lip that carries the lights
  for (let i = 0; i < N; i++) {
    const a0 = i * STEP + 0.006, a1 = (i + 1) * STEP - 0.006, am = (a0 + a1) / 2;
    arc(k, 'slate', IN, OUT, BOT, TOP, a0, a1, 0.08);
    arc(k, 'dark', IN - 0.75, IN + 0.1, -1.2, 0.5, a0, a1, 0.04);
    // two raised panels on the face, one on the outer wall, one on the underside
    for (const h of [0, 1]) {
      const p0 = a0 + 0.012 + h * (STEP * 0.5), p1 = p0 + STEP * (0.38 + rnd() * 0.08);
      arc(k, rnd() < 0.3 ? 'dark' : 'slate', IN + 0.7 + rnd() * 0.4, OUT - 0.5 - rnd() * 0.5, TOP, TOP + 0.14 + rnd() * 0.16, p0, p1, 0.03);
    }
    arc(k, 'slate', OUT, OUT + 0.22, -1.6 + rnd() * 0.3, 1.3, a0 + 0.015, a1 - 0.015, 0.03);
    arc(k, 'dark', IN + 0.6, OUT - 0.6, BOT - 0.2, BOT, a0 + 0.02, a1 - 0.02, 0.02);
    // rivet rows along the seams, a recessed grille of bars, an X brace on one panel
    for (let r = 0; r < 6; r++) {
      const ar = a0 + 0.02 + (r / 5) * (STEP - 0.04);
      for (const rr of [IN + 0.35, OUT - 0.35]) { const [vx, vz] = polar(rr, ar); k.box('dark', [0.16, 0.1, 0.16], [vx, TOP + 0.05, vz]); }
      const [ox, oz] = polar(OUT + 0.22, ar);
      k.box('dark', [0.1, 0.16, 0.16], [ox, -1.2, oz], [0, -ar, 0]);
      k.box('dark', [0.1, 0.16, 0.16], [ox, 0.9, oz], [0, -ar, 0]);
    }
    const [bx, bz] = polar(IN + 1.6, am);
    for (let r = 0; r < 4; r++) { const [qx, qz] = polar(IN + 1.6 + r * 0.45, am); k.box('dark', [0.18, 0.2, 2.1], [qx, TOP + 0.1, qz], [0, -am, 0]); }
    if (i % 3 === 1) {
      const [xx, xz] = polar((IN + OUT) / 2 + 0.5, am);
      for (const d of [-0.62, 0.62]) k.box('dark', [4.6, 0.12, 0.2], [xx, TOP + 0.2, xz], [0, -am + d, 0]);
    }
    void bx; void bz;
    // a grille or a vent, a few small housings
    const [gx, gz] = polar(OUT - 1.4 - rnd() * 1.5, am + (rnd() - 0.5) * 0.04);
    k.box('dark', [1.2 + rnd(), 0.18, 0.9 + rnd() * 0.7], [gx, TOP + 0.09, gz], [0, -am, 0]);
    if (rnd() < 0.6) {
      const [hx, hz] = polar(IN + 1.2 + rnd() * 2, am + (rnd() - 0.5) * 0.05);
      k.box('dark', [0.6 + rnd() * 0.8, 0.35 + rnd() * 0.4, 0.5 + rnd() * 0.5], [hx, TOP + 0.3, hz], [0, -am, 0]);
    }
  }
  // the light strips: broken lengths of teal along the inner wall and the lip, never a full circle
  let a = rnd() * STEP;
  while (a < TAU - 0.3) {
    const len = STEP * (0.5 + rnd() * 1.1);
    arc(k, 'strip', IN - 0.78, IN - 0.7, -0.75, -0.3, a, a + len, 0);
    arc(k, 'strip', IN - 0.4, IN - 0.05, 0.505, 0.54, a, a + len, 0);
    a += len + STEP * (0.18 + rnd() * 0.35);
  }
  // more light: broken lines on both faces and the outer wall, out of step with the inner ones
  for (const [r0, r1, y0, y1] of [[19.5, 19.8, TOP + 0.17, TOP + 0.2], [21.1, 21.25, TOP + 0.17, TOP + 0.2], [19.5, 19.8, BOT - 0.2, BOT - 0.17], [OUT + 0.22, OUT + 0.26, -0.5, 0.1]] as const) {
    let q = rnd() * STEP;
    while (q < TAU - 0.3) {
      const len = STEP * (0.35 + rnd() * 0.9);
      arc(k, 'strip', r0, r1, y0, y1, q, q + len, 0);
      q += len + STEP * (0.25 + rnd() * 0.5);
    }
  }
  // a floating halo: sixteen separate armoured arcs round the ring, each lit on its inner edge, held off it by short struts
  for (let i = 0; i < 16; i++) {
    const h0 = i * (TAU / 16) + 0.05, h1 = h0 + (TAU / 16) * 0.62;
    arc(k, 'slate', 26, 27.4, -0.7, 0.7, h0, h1, 0.06);
    arc(k, 'strip', 25.9, 26, -0.25, 0.25, h0 + 0.02, h1 - 0.02, 0);
    if (i % 2 === 0) { const hm = (h0 + h1) / 2, [x0, z0] = polar(OUT + 0.3, hm), [x1, z1] = polar(26.1, hm); strut(k, 'dark', [x0, 0, z0], [x1, 0, z1], 0.25, 6); }
  }
  // clamps: eight heavy junction blocks over the seams, with a warm window each
  for (let i = 0; i < 8; i++) {
    const ac = i * (TAU / 8), [x, z] = polar((IN + OUT) / 2, ac), rot: V3 = [0, -ac, 0];
    arc(k, 'dark', IN - 0.5, OUT + 0.7, BOT - 0.5, TOP + 0.7, ac - 0.055, ac + 0.055, 0.12);
    const [lx, lz] = polar(OUT + 0.72, ac);
    k.box('lamp', [0.05, 0.3, 0.9], [lx, 0.6, lz], rot);
    const [wx, wz] = polar(IN - 0.6, ac);
    k.box('lamp', [0.05, 0.22, 0.7], [wx, -0.4, wz], rot);
    k.box('slate', [2.4, 0.5, 3.4], [x, TOP + 0.95, z], rot);
  }
  // spires on top and at the sides, leaning out a little
  for (const [sa, sh] of [[0.2, 6.5], [Math.PI / 2 - 0.3, 5], [Math.PI / 2 + 0.55, 7.5], [Math.PI - 0.1, 5], [4.1, 5.5], [Math.PI * 1.5 - 0.5, 8], [Math.PI * 1.5 + 0.35, 5], [5.7, 6]] as const) spire(k, rnd, sa, OUT - 0.5, sh * 1.3);
  // a few old cables hanging off the rim
  for (let i = 0; i < 5; i++) {
    const c = rnd() * TAU, [x, z] = polar(OUT + 0.2, c), [x2, z2] = polar(OUT + 2.2 + rnd() * 2, c + 0.2);
    cable(k, [x, 0, z], [x2, 0.5, z2], 1.5, 0.06, 5);
  }
  return k.build(materials());
}

/**
 * The last gate's lamps (owner's plan, 1 January 2027): dead until the First Sentinel calls the roll, then one comes on with every
 * name, from the foot of the ring up both sides to the top (sim/gathering.ts `rolled`). No other gate has them.
 */
function rollLamps(): InstancedMesh {
  const bay = TAU / LAMPS, len = bay * 0.56;
  const g = new RingGeometry(26.25, 27.2, 8, 1, -len / 2, len);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.82, 0);
  const m = new InstancedMesh(g, new MeshBasicMaterial({ color: new Color(1, 1, 1), toneMapped: false, fog: false }), LAMPS);
  // (the ring's own angles run from its foot: buildLane stands it up on that side)
  const at = Array.from({ length: LAMPS }, (_, i) => i * bay + 0.05 + bay * 0.31);
  const up = (a: number): number => Math.min(a, TAU - a);
  at.sort((p, q) => up(p) - up(q)).forEach((a, i) => { m.setMatrixAt(i, tmpM.makeRotationY(-a)); m.setColorAt(i, HELD); });
  m.visible = false;
  return m;
}

/** Where the ring's centre floats above the flight plane. */
const GATE_Y = 7;
/**
 * The gate's waking (owner, 28 November 2026; made short and all about the beam, 19 December 2026): the Sentinel's beam
 * races to the heart of the ring in BOLT_T, holds for BEAM_HOLD pouring light in while the surface ignites from the heart
 * out, and lets go over BEAM_OUT; the skin has settled by WAKE_T after the strike.
 */
const BOLT_T = 0.28;
const BEAM_HOLD = 0.85;
const BEAM_OUT = 0.3;
const WAKE_T = 1.5;
/** The ring's inner radius (where the membrane's lip is), metres. */
const RIM_R = 16.4;
const MEMBRANE_R = 44;
const smooth01 = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

// the beam: a ribbon from uA (the mast) to uB (the ring's heart), x 0 to 1 along it, y -1 to 1 across, turned to face the
// camera and never thinner on screen than a line; drawn from uTail to uHead (both 0 to 1 along it)
const BEAM_VERT = /* glsl */ `
  uniform vec3 uA;
  uniform vec3 uB;
  varying vec2 vUv;
  varying float vLen;
  void main() {
    vec3 d = uB - uA;
    vec3 p = uA + d * position.x;
    vec3 view = cameraPosition - p;
    vec3 side = normalize(cross(d, view));
    float w = max(0.9, length(view) * 0.006);
    p += side * position.y * w;
    vUv = vec2(position.x, position.y);
    vLen = length(d);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const BEAM_FRAG = /* glsl */ `
  uniform float uHead;
  uniform float uTail;
  uniform float uPower;
  uniform float uTime;
  varying vec2 vUv;
  varying float vLen;
  void main() {
    float u = vUv.x, v = vUv.y;
    if (u > uHead || u < uTail) discard;
    float m = vLen * u;
    // a white-hot core, a teal sheath, a soft glow
    float core = exp(-v * v * 90.0);
    float sheath = exp(-v * v * 14.0);
    float glow = exp(-v * v * 3.0) * 0.25;
    // packets of light running down it into the gate, and a thin filament winding round the core
    float packets = 0.65 + 0.35 * pow(max(0.5 + 0.5 * sin(m * 0.12 - uTime * 38.0), 0.0), 6.0);
    float wind = 0.22 * sin(m * 0.05 - uTime * 14.0) * smoothstep(0.0, 0.06, u);
    float fv = (v - wind) / 0.07;
    float filament = exp(-fv * fv) * 0.5;
    // the ends: a hot head, a frayed tail as it lets go
    float hk = max(uHead - u, 0.0) * vLen * 0.08;
    float headK = exp(-hk * hk);
    float ends = smoothstep(uTail, uTail + 0.04, u);
    float flick = 0.88 + 0.12 * sin(uTime * 61.0 + m * 0.3);
    vec3 col = vec3(1.4, 2.4, 2.6) * core * packets + vec3(0.25, 1.1, 1.3) * (sheath * 0.8 + filament) + vec3(0.1, 0.45, 0.55) * glow;
    col += vec3(1.2, 2.2, 2.4) * headK * sheath * step(uHead, 0.999);
    gl_FragColor = vec4(col * uPower * ends * flick, 1.0);
  }
`;

const MEMBRANE_VERT = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.zy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// inside the ring (radius 16.4) the skin of an open gate: deep water lit from within, slow caustics drifting over it, a brighter
// lip at the rim, scaled by uOpen. uWake 0 to 1 is the waking: a flash round the rim, rings closing on the centre, a burst, and
// the skin fills in behind it. uSkin is the crossing's blaze; outside the ring, uPulse 0 to 1 runs one thin bright wave out.
const MEMBRANE_FRAG = /* glsl */ `
  uniform float uSkin;
  uniform float uPulse;
  uniform float uTime;
  uniform float uOpen;
  uniform float uWake;
  varying vec2 vP;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) { return 0.55 * noise(p) + 0.3 * noise(p * 2.03 + 7.1) + 0.15 * noise(p * 4.1 + 3.3); }
  void main() {
    float r = length(vP);
    float x = r / 16.4;
    float inner = 1.0 - smoothstep(0.985, 1.0, x);
    vec3 col = vec3(0.0);
    // the open skin: a domain-warped drift, thin bright caustic lines where it folds, light gathered toward the centre
    if (uOpen > 0.001 && x < 1.0) {
      vec2 q = vP / 16.4;
      float t = uTime;
      vec2 w = vec2(fbm(q * 2.2 + vec2(t * 0.05, -t * 0.04)), fbm(q * 2.2 + vec2(-t * 0.045, t * 0.06) + 4.0));
      float n = fbm(q * 3.4 + w * 1.6 + vec2(0.0, t * 0.03));
      float caustic = pow(max(1.0 - abs(n * 2.0 - 1.0), 0.0), 6.0);
      float stand = 0.5 + 0.5 * sin(x * 19.0 - t * 1.4 + n * 3.0);
      vec3 deep = vec3(0.015, 0.12, 0.17), lit = vec3(0.45, 0.95, 1.1);
      float core = pow(max(1.0 - x, 0.0), 1.8);
      vec3 skin = mix(deep, lit, core * 0.55 + caustic * 0.35 + stand * 0.08);
      float lip = smoothstep(0.8, 0.99, x) * (0.6 + 0.4 * stand);
      skin += vec3(0.2, 0.7, 0.8) * lip;
      col += skin * uOpen * inner * 0.62;
    }
    // the waking: the beam lands at the heart; a hot point there, the surface igniting out from it to the rim on a bright
    // front, a flood of light behind the front that settles into the open skin, and one ripple out past the ring (uPulse)
    if (uWake >= 0.0 && uWake <= 1.0) {
      float k = uWake;
      float f = smoothstep(0.0, 0.42, k);
      float fr = (x - f) / 0.05;
      float front = exp(-fr * fr) * (1.0 - smoothstep(0.42, 0.55, k));
      float flood = step(x, f) * (1.0 - smoothstep(0.3, 0.85, k)) * (0.3 + 0.7 * (1.0 - x) * (1.0 - x));
      float heart = exp(-x * x * 30.0) * (1.0 - smoothstep(0.45, 0.8, k));
      // the surface shivers as it takes the light
      float shiver = 0.5 + 0.5 * sin(x * 40.0 - uTime * 18.0);
      col += vec3(0.9, 2.0, 2.3) * (front * 1.4 + heart * 2.2) * inner + vec3(0.35, 0.95, 1.1) * flood * (0.75 + 0.25 * shiver) * inner;
    }
    col += vec3(0.8, 1.45, 1.65) * uSkin * inner * pow(max(1.0 - x, 0.0), 1.4);
    if (uPulse >= 0.0 && uPulse <= 1.0) {
      float ring = 16.8 + uPulse * 26.0;
      float w = 0.9 + uPulse * 2.2;
      float e = (r - ring) / w;
      float k = exp(-e * e) * (1.0 - uPulse) * (1.0 - uPulse);
      col += vec3(0.9, 2.2, 2.6) * k * 2.0;
    }
    if (max(col.r, max(col.g, col.b)) < 0.004) discard;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** The depot: a hub with a habitat ring, docking arms, a tank farm, a mast. Fixed; the berth ring is drawn apart. */
/** Port windows: warm and small, well under the bloom line, so a lit deck reads as windows and not as lamps. */
let winMat: MeshBasicMaterial | null = null;
export function windowMaterial(): MeshBasicMaterial {
  return winMat ??= new MeshBasicMaterial({ color: new Color(1.5, 1.05, 0.55), toneMapped: false, fog: false });
}

/** A row of lit windows: `n` along a line, a few dark, so the deck reads as lived in. */
export function windowRow(k: Kit, rnd: () => number, from: V3, to: V3, n: number, size: [number, number, number], rot: V3 = [0, 0, 0], dark = 0.22): void {
  for (let i = 0; i < n; i++) {
    if (rnd() < dark) continue;
    const t = n > 1 ? i / (n - 1) : 0.5;
    k.box('win', size, [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t], rot);
  }
}

/** A pressure tank: a sphere in a ring cradle on four legs, a band round its waist, a manifold on top. */
export function tank(k: Kit, x: number, z: number, r: number, a: number, key = 'paint'): void {
  k.add(key, new SphereGeometry(r, 18, 12), [x, r + 0.9, z]);
  k.ring('dark', r * 1.01, 0.09, [x, r + 0.9, z], 'y', 20);
  k.ring('dark', r * 0.8, 0.07, [x, r + 0.9 + r * 0.6, z], 'y', 16);
  k.cyl('dark', 0.32, 0.4, 0.7, [x, r * 2 + 1.2, z], 'y', 8);
  k.cyl('hull', 0.5, 0.5, 0.18, [x, r * 2 + 1.6, z], 'y', 8);
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * TAU + a + 0.78, lx = x + Math.cos(t) * r * 0.78, lz = z + Math.sin(t) * r * 0.78;
    strut(k, 'dark', [lx, 0.2, lz], [x + Math.cos(t) * r * 0.5, r * 0.9 + 0.9, z + Math.sin(t) * r * 0.5], 0.1, 5);
  }
  k.cyl('dark', r * 1.1, r * 1.2, 0.3, [x, -0.1, z], 'y', 16);
  stripes(k, x, -0.3, z, 'x', r * 1.8, 0.5, 6);
}

/** A cargo container, stood on the deck: a corrugated slab with a lid band. */
export function crate(k: Kit, key: string, x: number, y: number, z: number, rot: number, w = 1.6, h = 1.0, d = 1.1): void {
  k.box(key, [w, h, d], [x, y, z], [0, rot, 0]);
  k.box('dark', [w + 0.04, 0.08, d + 0.04], [x, y + h / 2 + 0.02, z], [0, rot, 0]);
  for (let i = -1; i <= 1; i += 2) k.box('dark', [0.06, h, d + 0.05], [x + Math.cos(rot) * i * w * 0.32, y, z - Math.sin(rot) * i * w * 0.32], [0, rot, 0]);
}

/** The stone of a Holdfast's rock, the den and the seed. */
let stoneMat: Material | null = null;
export const stoneOf = (): Material => (stoneMat ??= metal({ tint: 0x4d473f, roughness: 0.95, metalness: 0.04, scale: 1.6, bump: 0.02, worn: 0.5 }));

/** The Dust Market: a round raft deck with a ring of awnings and lantern posts round a mast hung with a banner, two moored skiffs. */
export function buildMarket(lamp: Material): Group {
  const k = new Kit(), rnd = seeded(37);
  k.cyl('dark', 8.5, 9, 0.5, [0, 0, 0], 'y', 16);
  k.cyl('hull', 7.8, 8, 0.25, [0, 0.35, 0], 'y', 16);
  k.box('dark', [0.5, 9, 0.5], [0, 4.8, 0]);
  k.box('paint', [0.1, 3.4, 2.6], [0.4, 7.2, 1.4]);
  k.box('lamp', [0.5, 0.5, 0.5], [0, 9.6, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, x = Math.cos(a) * 5.8, z = Math.sin(a) * 5.8;
    k.box(`c${i % 4}`, [3.2, 0.14, 2.2], [x, 3.3, z], [0, -a, 0.18]);
    k.box(`c${(i + 2) % 4}`, [0.08, 0.5, 2.2], [x + Math.cos(a) * 1.6, 3.0, z + Math.sin(a) * 1.6], [0, -a, 0]);
    for (const e of [-1, 1]) k.box('dark', [0.1, 3, 0.1], [x + Math.sin(a) * e * 1.4, 1.8, z - Math.cos(a) * e * 1.4]);
    k.box('hull', [1.6, 0.9, 1.1], [x * 0.85, 0.9, z * 0.85], [0, -a, 0]);
    for (let c = 0; c < 2; c++) crate(k, `c${(i + c + 1) % 4}`, x * 0.85 + Math.sin(a) * (c - 0.5) * 1.2, 0.4, z * 0.85 - Math.cos(a) * (c - 0.5) * 1.2, -a, 0.5, 0.4, 0.4);
    k.box('lamp', [0.18, 0.18, 0.18], [x, 3.0, z]);
  }
  for (const e of [-1, 1]) { k.box('slate', [4, 0.8, 1.4], [e * 11, 0.3, e * 3], [0, 0.5 * e, 0]); k.box('win', [0.3, 0.14, 0.06], [e * 11, 0.9, e * 3 + 0.75]); }
  k.greebles('hull', rnd, -5, 5, -5, 5, 0.9, 10, 0.5);
  return k.build({ ...materials(), ...clothMats(), lamp, win: windowMaterial() }, 0.5);
}

/** The repair gantry: a hex cradle pad with two pylons and an overhead arm of clamp pads, hazard stripes on the pad. */
export function buildGantry(lamp: Material): Group {
  const k = new Kit(), rnd = seeded(29);
  k.cyl('dark', 9, 10, 0.7, [0, 0, 0], 'y', 6);
  k.cyl('hull', 7, 7.6, 0.4, [0, 0.5, 0], 'y', 6);
  stripes(k, 0, 0.75, 0, 'x', 12, 1.2, 4);
  // the pad's rim: lamps in the gantry's own colour (teal ready, amber refusing), so the pad says from afar whether it will mend you
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; k.box('lamp', [0.3, 0.14, 0.3], [Math.cos(a) * 8.6, 0.42, Math.sin(a) * 8.6]); }
  k.ring('paint', 4.2, 0.12, [0, 0.74, 0], 'y', 32);
  // the arm's welders and a crate of plate at the foot of each pylon
  for (const x of [-4, 4]) { k.box('paint', [0.5, 0.5, 0.5], [x, 3.4, 0]); k.box('lamp', [0.12, 0.12, 0.12], [x, 3.1, 0]); }
  for (const e of [-1, 1]) crate(k, 'slate', e * 7.5 - e * 1.6, 1.1, e * 3.5 + e * 1.4, 0.3, 1.4, 0.8, 0.9);
  for (const e of [-1, 1]) {
    k.box('hull', [1.4, 11, 1.4], [-7.5 + (e + 1) * 7.5, 5.8, e * 3.5]);
    k.box('dark', [1.8, 0.5, 1.8], [-7.5 + (e + 1) * 7.5, 0.6, e * 3.5]);
    k.box('lamp', [0.35, 0.35, 0.35], [-7.5 + (e + 1) * 7.5, 11.6, e * 3.5]);
  }
  k.box('paint', [16, 1.1, 2], [0, 11, 0]);
  for (const x of [-4, 4]) { strut(k, 'dark', [x, 10.4, 0], [x, 4.2, 0], 0.12, 4); k.box('hull', [1.6, 0.5, 1.4], [x, 3.9, 0]); }
  k.greebles('hull', rnd, -5, 5, -5, 5, 0.8, 8, 0.5);
  return k.build({ ...materials(), lamp }, 0.5);
}

/** The refinery barge: a long ore hull, a hopper, a grinder mouth at the bow (+x) ringed with teeth and tether winches along the flanks. Faces +x. */
export function buildBarge(lamp: Material): Group {
  const k = new Kit(), rnd = seeded(23);
  k.box('hull', [18, 3.4, 5.4], [0, 0, 0]);
  k.box('dark', [16, 0.5, 6], [-1, -1.5, 0]);
  k.box('paint', [7, 1.2, 4.6], [-4, 2.2, 0]);
  k.cyl('dark', 3.2, 3.2, 3, [-4.5, 3.6, 0], 'y', 10);
  k.cyl('hull', 3.4, 4.2, 2.6, [11, 0, 0], 'x', 14);
  k.ring('dark', 4.3, 0.35, [12.4, 0, 0], 'x', 14);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.box('dark', [0.9, 0.5, 0.5], [12.6, Math.sin(a) * 3.7, Math.cos(a) * 3.7], [a, 0, 0]); }
  for (const e of [-1, 1]) {
    k.box('hull', [2.4, 1.6, 1.8], [2, 0.4, e * 3.6]);
    k.box('dark', [0.5, 2.2, 0.5], [2.6, 1.6, e * 3.6]);
    k.box('lamp', [0.3, 0.3, 0.3], [2.6, 2.8, e * 3.6]);
    for (let j = 0; j < 4; j++) k.box('win', [0.5, 0.18, 0.06], [-6 + j * 2.4, 0.6, e * 2.75]);
  }
  k.box('lamp', [0.5, 0.5, 0.5], [-8.6, 4.8, 0]);
  k.box('amber', [0.14, 0.14, 4], [8.9, 1.9, 0]);
  strut(k, 'dark', [-9, 0, 0], [-12, 0, 2], 0.2, 5);
  k.greebles('hull', rnd, -8, 8, -2.4, 2.4, 1.8, 14, 0.7);
  return k.build({ ...materials(), lamp, win: windowMaterial() }, 0.5);
}

/** A rough lump of rock: an icosahedron pushed about by a few sines, squashed by `sq`. */
export function lump(r: number, n: number, sq: V3 = [1, 0.75, 1]): BufferGeometry {
  const g = new IcosahedronGeometry(r, 2), pos = g.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 1 + 0.2 * Math.sin(x * 0.8 + n) * Math.cos(y * 0.6 + z * 0.5 + n) + 0.1 * Math.sin(z * 1.6 + n * 2);
    pos.setXYZ(i, x * k * sq[0], y * k * sq[1], z * k * sq[2]);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * The raider den: a Gutter crew's base dug into a real rock. A plated hangar front is set into the rock's +x face, its
 * mouth lit inside in Gutter amber, a landing apron out in front with a hot rod parked on it and another in the bay; a
 * control blister over the mouth, two gun turrets on the crown (the den shoots: sim/den.ts), a mast carrying `lamp` (the
 * den's state: near-dark asleep, a slow red when awake) and radiator fins astern. Built in the Gutter fleet's own
 * colours, so it reads as theirs. Faces +x; the caller turns it toward her.
 */
export function buildDen(lamp: Material): Group {
  const g = new Group();
  // the rock: the same stone as the field's bulwarks, pushed long and low
  const rock = new Mesh(rockGeometry(57, 16, 4, 0.36, 6, [1, 1, 1], 0, { hero: 0.55, slices: 1 }), denStone ??= lavaRock(1.4, 1, 0.18));
  rock.scale.set(11, 7, 10);
  rock.position.set(-2.5, 0, 0);
  g.add(rock);
  const k = new Kit();
  // the hangar front: a hood swept back into the rock over a wide low mouth, plated cheeks either side
  k.loft('hull', [[6.4, 6.2, 1.6, 0.0, 0.7], [10.4, 6.0, 1.3, 0.0, 0.7], [12.2, 5.0, 0.55, 0.0, 0.8]], [0, 1.65, 0]);
  k.loft('hull', [[6.4, 6.0, 0.0, 1.4, 0.7], [10.6, 5.8, 0.0, 1.1, 0.7], [12.0, 4.9, 0.0, 0.5, 0.8]], [0, -1.75, 0]);
  for (const sd of [-1, 1]) {
    k.loft('paint', [[6.6, 0.9, 1.6, 1.6, 0.8], [10.6, 0.75, 1.4, 1.4, 0.8], [11.9, 0.3, 1.0, 1.0, 0.9]], [0, 0, sd * 4.55]);
    k.box('trim', [3.6, 0.06, 0.06], [10.1, 1.2, sd * 3.95]);
    // the bay's floor lights, running in
    for (let i = 0; i < 4; i++) k.box('glow', [0.36, 0.04, 0.1], [8.0 + i * 0.95, -1.7, sd * 2.9]);
  }
  k.box('trim', [0.08, 0.06, 7.6], [12.1, 1.66, 0]);
  // inside: a dark back wall, a dark deck and a lit gantry across the roof of the bay
  k.box('dark', [0.4, 3.4, 8.2], [7.2, 0, 0]);
  k.box('dark', [5, 0.1, 8], [9.5, -1.74, 0]);
  k.box('glow', [3.2, 0.06, 0.18], [9.6, 1.5, 0]);
  k.box('alarm', [0.08, 0.4, 6.4], [7.42, 0.9, 0]);
  // the apron: a deck out in front of the mouth, chamfered, its edge lines lit
  k.loft('dark', [[11.4, 4.1, 0.0, 0.45, 0.5], [18.4, 4.1, 0.0, 0.45, 0.5], [19.6, 3.2, 0.0, 0.3, 0.6]], [0, -1.8, 0]);
  for (const sd of [-1, 1]) k.box('glow', [7.8, 0.04, 0.08], [15.3, -1.78, sd * 3.7]);
  k.box('trim', [0.08, 0.04, 6.2], [19.3, -1.78, 0]);
  for (const sd of [-1, 1]) strut(k, 'dark', [16.5, -2.3, sd * 3.4], [11, -5.5, sd * 4.5], 0.18, 5);
  // the control blister over the mouth, its window a slit of amber
  k.loft('paint', [[7.2, 1.6, 0.9, 0.2, 0.6], [10.6, 1.7, 1.0, 0.2, 0.6], [11.9, 1.0, 0.45, 0.2, 0.7]], [0, 3.7, 0]);
  k.box('glow', [0.05, 0.16, 1.9], [11.75, 4.05, 0], [0, 0, 0.5]);
  // turrets on the crown: a squat base, a turned dome, twin barrels toward the approach
  for (const sd of [-1, 1]) {
    const x = 1.5, y = 6.1, z = sd * 4.2;
    k.cyl('dark', 1.2, 1.4, 0.8, [x, y, z], 'y', 10);
    k.lathe('hull', [[1.0, 0], [1.0, 0.35], [0.8, 0.8], [0.35, 1.05], [0, 1.1]], [x, y + 0.4, z], 14);
    for (const b of [-1, 1]) k.box('dark', [3.0, 0.16, 0.16], [x + 1.9, y + 0.95, z + b * 0.3], [0, 0, 0.12]);
    k.box('glow', [0.06, 0.12, 0.5], [x + 0.95, y + 1.05, z]);
  }
  // the mast: a lattice of struts, the den's lamp atop
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    strut(k, 'dark', [-4 + Math.cos(a) * 0.6, 5.6, Math.sin(a) * 0.6], [-4, 13, 0], 0.09, 4);
  }
  k.box('dark', [0.12, 0.12, 2.6], [-4, 11.5, 0]);
  k.box('alarm', [0.45, 0.45, 0.45], [-4, 13.25, 0]);
  // radiator fins astern, standing clear of the rock
  for (const sd of [-1, 1]) {
    k.box('dark', [0.3, 0.3, 3.2], [-10.5, 2.6, sd * 2.4]);
    k.box('patch', [5.2, 2.8, 0.1], [-12, 4.2, sd * 2.4]);
    k.box('trim', [5.2, 0.06, 0.14], [-12, 5.62, sd * 2.4]);
  }
  g.add(k.build({ ...hullMaterials('gutter'), alarm: lamp }, 0.5));
  // their hot rods: one on the apron, one in the bay, nose out
  for (const [x, y, z, sc] of [[15.4, -1.15, 0.4, 1.6], [9.4, -1.05, -1.6, 1.4]] as const) {
    const rod = parkedHull('scout', 'gutter');
    if (!rod) continue;
    rod.position.set(x, y, z);
    rod.scale.setScalar(sc);
    g.add(rod);
  }
  return g;
}
let denStone: Material | null = null;

/** The Thren crystal on a seed: the violet of their hulls (enemies.ts crystalMaterial). */
let seedCrystal: Material | null = null;
let seedStone: Material | null = null;
const SEED_FLESH = new FleshMaterial();
const FLIP = new Matrix4().makeRotationY(Math.PI);
/** The seed's body: its spine from the root crown to the neck, and its radius along it (wide low, drawn to a neck, a collar at the top). */
const SEED_SPINE: V3[] = [[0, -1.6, 0], [0.2, 0.6, 0.1], [0.05, 2.9, -0.1], [-0.15, 4.6, 0.05], [0, 5.7, 0]];
/** The rock it has taken: its size and its middle's height. */
const SEED_ROCK = [3.8, -4.0] as const;
const seedR = (t: number): number => 0.5 + 1.45 * Math.exp(-(((t - 0.3) / 0.24) ** 2)) + 0.5 * (1 - t) ** 3 + 0.3 * Math.exp(-(((t - 1) / 0.07) ** 2));

/**
 * The Thren seed (sim/thrseed.ts: "a growth on a rock"): something grown, not built, in the Thren's own living shell
 * (living.ts). It has taken a Cyrite-veined rock: ribbed roots wrap the stone, and out of it rises one tall bud, armoured
 * in overlapping scales set in a spiral the way a cone or an artichoke grows them, each scale a cupped plate with a lit
 * suture down its middle. The bud draws in to a neck and opens at the crown in six pointed petals round a cluster of
 * violet Cyrite and three lit stamens: the Thren follow the Cyrite. `lamp` is the light of its nodes
 * (the caller's: brighter as it grows, dim once studied or quiet). About 8 units across and 12 high; the caller scales it.
 */
export function buildSeed(lamp: Material): Group {
  const k = new Kit(), rnd = seeded(43);
  const curve = new CatmullRomCurve3(SEED_SPINE.map((p) => new Vector3(...p)));
  // the bud: a ribbed body under the scales, its seams lit
  k.add('flesh', ribTube(SEED_SPINE, seedR, { ribs: 14, radial: 18, steps: 4, depth: 0.1, glow: 1 }));
  // the scales: a golden-angle spiral up the bud, broad and low, smaller toward the neck, lying close like armour
  const M = new Matrix4(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), up = new Vector3(), rad = new Vector3(), at = new Vector3();
  const frame = (t: number, a: number, tilt: number, lift: number, push: number): void => {
    curve.getPointAt(t, at); curve.getTangentAt(t, up);
    rad.set(Math.cos(a), 0, Math.sin(a));
    rad.addScaledVector(up, -up.dot(rad)).normalize();
    X.copy(up).multiplyScalar(Math.cos(tilt)).addScaledVector(rad, Math.sin(tilt)).normalize();
    Y.copy(rad).multiplyScalar(Math.cos(tilt)).addScaledVector(up, -Math.sin(tilt)).normalize();
    Z.crossVectors(X, Y);
    M.makeBasis(X, Y, Z).setPosition(at.addScaledVector(rad, push).addScaledVector(X, lift));
  };
  const N = 22;
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1), t = 0.03 + 0.8 * f, a = i * 2.39996 + 0.3, R = seedR(t);
    const len = 1.6 - 0.95 * f, wide = 1.5 - 0.95 * f;
    frame(t, a, 0.16 + 0.12 * f, len * 0.6, R * 0.78);
    for (const sd of [-1, 1]) k.addMatrix('flesh', shell([0, -0.1, 0], [len, 0.34, wide], sd, { s0: -1, s1: 0.96, phi: 1.5, gap: 0.03, striae: 4, tip: 0.9 }), M);
    // a node of its light at the foot of each of the lower scales
    if (i < 12) k.add('lamp', new SphereGeometry(0.08, 6, 4), [at.x - X.x * len * 1.5, at.y - X.y * len * 1.5, at.z - X.z * len * 1.5]);
  }
  // the crown: the bud opening at the top, six long petals curling out round the heart, their seams lit
  const top = curve.getPointAt(0.96, new Vector3());
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.15 + rnd() * 0.12, len = 2.1 + rnd() * 0.4, open = 0.95 + rnd() * 0.3;
    frame(0.9, a, open, len * 0.85, 0.35);
    // turned end for end, so the shell's narrow end is the petal's point
    M.multiply(FLIP);
    for (const sd of [-1, 1]) k.addMatrix('flesh', shell([0, -0.05, 0], [len, 0.46, 1.0], sd, { s0: -1, s1: 0.98, phi: 1.95, gap: 0.03, striae: 5, tip: 1.7 }), M);
  }
  // the heart: Cyrite rising out of the open crown, one tall shard and a ring of smaller ones leaning out, three lit stamens
  k.shard('violet', [[0, 0], [0.34, 0.25], [0.28, 1.9], [0, 2.6]], [top.x, top.y - 0.4, top.z]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.5, l = 1.0 + rnd() * 0.7;
    k.shard('violet', [[0, 0], [0.17, 0.15], [0.14, l * 0.75], [0, l]], [top.x + Math.cos(a) * 0.3, top.y - 0.2, top.z + Math.sin(a) * 0.3], [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55]);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 1.0, c = Math.cos(a), sn = Math.sin(a), tip: V3 = [top.x + c * 1.1, top.y + 2.0 + i * 0.25, top.z + sn * 1.1];
    k.add('flesh', ribTube([[top.x + c * 0.3, top.y, top.z + sn * 0.3], [top.x + c * 0.6, top.y + 1.1, top.z + sn * 0.6], tip], (u) => 0.09 * (1 - u * 0.6), { ribs: 6, radial: 6, steps: 2, depth: 0.2, glow: 0.9 }));
    k.add('lamp', new SphereGeometry(0.12, 8, 6), tip);
  }
  k.add('lamp', new SphereGeometry(0.26, 10, 8), [top.x, top.y + 0.1, top.z]);
  // the roots: ribbed tendrils from the bud's foot, laid close over the rock and down its flanks, gripping it
  const RX = SEED_ROCK[0] * 1.15, RY = SEED_ROCK[0] * 0.68, RZ = SEED_ROCK[0] * 1.05, RC = SEED_ROCK[1];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.2 + rnd() * 0.3, c = Math.cos(a), sn = Math.sin(a), end = 1.75 + rnd() * 0.35;
    const path = [0.3, 0.7, 1.1, 1.45, end].map((th): V3 => [c * RX * Math.sin(th) * 1.05, RC + RY * Math.cos(th) * 1.08, sn * RZ * Math.sin(th) * 1.05]);
    k.add('flesh', ribTube(path, (u) => 0.36 * (1 - u * 0.8), { ribs: 11, radial: 8, steps: 2, depth: 0.22, glow: 0.55, squash: 0.5 }));
  }
  // Cyrite breaking out of the stone between the roots
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.5 + rnd() * 0.3, th = 0.9 + rnd() * 0.6, w = 0.18 + rnd() * 0.14, l = 0.9 + rnd() * 1.2;
    k.shard('violet', [[0, 0], [w, l * 0.15], [w * 0.8, l * 0.75], [0, l]], [Math.cos(a) * RX * Math.sin(th) * 0.95, RC + RY * Math.cos(th) * 0.95, Math.sin(a) * RZ * Math.sin(th) * 0.95], [rnd() * 0.4 - 0.2, -a, -(0.6 + th * 0.5)]);
  }
  const g = k.build({ flesh: SEED_FLESH, violet: seedCrystal ??= crystalMaterial(0x2a1040, 0xd030e0, 0.5, 'thren-violet'), lamp }, 0.5);
  // the rock it has taken: field stone, broken, a little flattened
  const geo = rockGeometry(71, 10, 3, 0.34, 3, [1.15, 0.68, 1.05]);
  geo.scale(SEED_ROCK[0], SEED_ROCK[0], SEED_ROCK[0]);
  geo.setAttribute('aHit', new Float32BufferAttribute(new Float32Array(geo.attributes.position!.count), 1));
  const rock = new Mesh(geo, seedStone ??= lavaRock(1.4, 0, 0.18, undefined, false));
  rock.position.set(0, SEED_ROCK[1], 0);
  rock.castShadow = rock.receiveShadow = true;
  g.add(rock);
  return g;
}

/** The Custody's relay post: a short mast on a hex base, a dish, and a lamp that shows what it is doing (`lamp` is the caller's own). Small and plain: a roadside box, not a station. */
export function buildRelayPost(lamp: Material): Group {
  const k = new Kit(), rnd = seeded(17);
  k.cyl('hull', 2.6, 3.2, 1.2, [0, 0, 0], 'y', 6);
  k.cyl('dark', 1.5, 1.7, 1.4, [0, 1.2, 0], 'y', 8);
  k.box('dark', [0.35, 8, 0.35], [0, 5, 0]);
  k.box('hull', [0.3, 0.3, 4.2], [0, 7.6, 0]);
  k.add('hull', new CylinderGeometry(1.8, 0.2, 0.5, 14, 1, true), [0, 8.8, 1.2], [0.5, 0, 0]);
  strut(k, 'dark', [0, 8.4, 0], [0, 8.8, 1.2], 0.08, 4);
  for (let i = 0; i < 3; i++) strut(k, 'dark', [Math.cos(i * 2.1) * 2.4, 0.4, Math.sin(i * 2.1) * 2.4], [0, 4.2, 0], 0.07, 4);
  k.box('lamp', [0.5, 0.5, 0.5], [0, 9.8, 0]);
  k.box('lamp', [0.3, 0.2, 0.3], [1.2, 1.7, 0.9]);
  k.box('amber', [0.9, 0.12, 0.12], [0, 2.1, 1.75]);
  k.greebles('hull', rnd, -1.5, 1.5, -1.5, 1.5, 2, 6, 0.5);
  return k.build({ ...materials(), lamp }, 0.5);
}

/** A holder's depot (render/stations.ts), named on its board. */
export function buildPort(style: PortStyle = 'frontier', own?: { lamp: Material; win: Material }, name = 'Frontier Supply'): Group {
  return buildStation(style, name, own);
}


/**
 * The company's audit dock (the first system past Cerro): a scanning arch standing over a lane, an office block behind it,
 * a quay of crates, and a mast with the company's amber light. Squarer and plainer than the depot: a checkpoint, not a harbour.
 * It faces -x, where the ship comes from.
 */
/** A split relay's Sentinels are small (content/road.ts LEG_RELAYS). */
const SPLIT_SCALE = 0.62;
/** The Sentinel stands this far down, so the ship's plane meets its spine between the lowest arms and the scanner housing (render/sentinel.ts). */
const SENTINEL_Y = -16;

function buildAudit(): Group {
  const k = new Kit(), rnd = seeded(31);
  // the arch: two pylons and a gantry beam over the lane, hazard stripes on the legs, a scan strip underneath
  for (const s of [-1, 1]) {
    k.box('dark', [2.2, 0.5, 2.2], [0, 0.1, s * 7.6]);
    k.box('hull', [1.5, 10, 1.5], [0, 5.2, s * 7.6]);
    k.box('paint', [1.56, 0.5, 1.56], [0, 1.6, s * 7.6]);
    k.box('paint', [1.56, 0.5, 1.56], [0, 3.2, s * 7.6]);
    k.box('dark', [2.0, 0.5, 2.0], [0, 10.4, s * 7.6]);
    k.box('amber', [0.35, 0.35, 0.35], [-0.9, 10.9, s * 7.6]);
    for (let j = 0; j < 4; j++) k.box('dark', [0.2, 2.4, 0.12], [-0.78, 6.4 + j * 0.4 - 1.2 + (j % 2) * 0.2, s * 7.6 + (j - 1.5) * 0.28]);
  }
  k.box('hull', [1.4, 1.6, 17.6], [0, 10.6, 0]);
  k.box('dark', [1.6, 0.3, 17.8], [0, 11.5, 0]);
  k.box('strip', [0.1, 0.16, 14], [-0.76, 9.7, 0]);
  for (let i = -3; i <= 3; i++) k.box('dark', [0.5, 0.5, 0.4], [-0.9, 10.6, i * 2.2]);
  truss(k, [0, 12.2, -7.6], [0, 12.2, 7.6], 1.0, 8, 3);
  // the audit lane under it: two rails, stripes across the deck
  for (const s of [-1, 1]) k.box('dark', [34, 0.4, 0.5], [-9, -0.4, s * 3.4]);
  stripes(k, -4, -0.1, 0, 'z', 6.8, 0.8, 7);
  // the office block behind, windows on its long face, a deck on the roof
  k.box('hull', [10, 4.4, 14], [12, 2.0, 0]);
  k.box('dark', [10.4, 0.4, 14.4], [12, 4.4, 0]);
  k.box('paint', [10.1, 0.35, 14.1], [12, 1.0, 0]);
  windowRow(k, rnd, [6.9, 3.0, -5.4], [6.9, 3.0, 5.4], 9, [0.06, 0.34, 0.5], [0, 0, 0]);
  windowRow(k, rnd, [6.9, 1.9, -5.4], [6.9, 1.9, 5.4], 9, [0.06, 0.3, 0.5], [0, 0, 0]);
  k.box('hull', [4, 2.4, 5], [13, 6.0, 2]);
  windowRow(k, rnd, [10.95, 6.0, -0.4], [10.95, 6.0, 4.4], 4, [0.06, 0.3, 0.5], [0, 0, 0]);
  // the company mast and its amber light
  k.box('dark', [0.7, 16, 0.7], [18, 9, -5]);
  k.box('dark', [2.4, 0.3, 0.3], [18, 12, -5]);
  k.box('amber', [0.22, 12, 0.22], [17.6, 8.5, -5]);
  k.box('lamp', [1.1, 1.1, 1.1], [18, 17.4, -5]);
  // tanks and a stack of crates on the quay, and a crane pylon
  for (const s of [-1, 1]) tank(k, 20, s * 12, 2.1, s);
  for (let i = 0; i < 8; i++) crate(k, ['paint', 'slate', 'hull'][i % 3]!, 4 + (i % 4) * 1.9, 0.4 + Math.floor(i / 4) * 1.0, -10.2 - Math.floor(i / 4) * 0.3, (rnd() - 0.5) * 0.3, 1.7, 0.95, 1.05);
  strut(k, 'paint', [8, 4.6, 8.4], [-3, 9, 8.4], 0.2, 5);
  k.box('dark', [0.5, 4.6, 0.5], [8, 2.3, 8.4]);
  k.greebles('hull', rnd, 7, 17, -6, 6, 4.4, 18, 0.7);
  return k.build({ ...materials(), win: windowMaterial() }, 0.6);
}

export function flatRing(r: number, w: number, color: Color, opacity: number): Mesh {
  const m = new Mesh(new RingGeometry(r - w, r, 64), new MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** Depots kept built at once: the one in view and the last two, so a quick jump back finds its depot ready. */
const DEPOTS_KEPT = 3;
/** The Expanse's hubs each have a look of their own: a plain depot, a Holdfast yard, a free port. */
const HUB_STYLES: PortStyle[] = ['frontier', 'holdfast', 'gutter'];
const hubStyle = (b: Breakout, name: string): PortStyle | null => (b.hubs ? HUB_STYLES[Math.max(0, b.hubs.findIndex((h) => h.name === name)) % HUB_STYLES.length]! : null);

export class BreakoutView {
  /** A line from the gate's Sentinel is on the radio: its scanner band pulses teal for `secs`. */
  speak(secs: number): void { this.sentinel.speak(secs); }
  private readonly lane = new Group();
  /** Kiln's cordon (sim/cordon.ts): one ring on the plane round each picket, the reach of its sweep. */
  private readonly sweeps = new Group();
  private readonly sweepRings: Group[] = [];
  /** The Registry launch's shadow, where a sweep reads the launch and not her. */
  private readonly shadow = flatRing(SHADOW, 1.6, STEEL, 0.5);
  /** The ring and its bases, turned to face the way you arrive. */
  private readonly gate = new Group();
  /** 0 to 1: how shut the gate looks (eased). */
  private shut = 0;
  private readonly tmpV = new Vector3();
  private faced: unknown = null;
  private readonly port = new Group();
  /** The depots built lately, by holder's look and name, oldest first; one shows. Built the first time a system wants it. */
  private readonly depots = new Map<string, Group>();
  private depot = '';
  /** The depot's own lamps and windows, tinted by its mood (sim/site.ts). */
  private readonly lamp = (materials().lamp as MeshBasicMaterial).clone();
  private readonly win = windowMaterial().clone();
  private readonly lampBase = this.lamp.color.clone();
  private readonly winBase = this.win.color.clone();
  private moodAmber = 0;
  /** The Custody relay post (sim/traffic.ts), where the system has one. */
  private readonly relay = new Group();
  private readonly relayLamp = (materials().lamp as MeshBasicMaterial).clone();
  private readonly relayScan: Mesh;
  /** The refinery barge (sim/barge.ts), its lamp, and the tether to the rock it is hauling. */
  private readonly barge = new Group();
  private readonly bargeLamp = (materials().lamp as MeshBasicMaterial).clone();
  private readonly tether: Line;
  /** The uplink line from her keel to a relay she is waking (sim/uplink.ts). */
  private readonly uplinkLine: Line;
  /** The gate's waking: the relay's bolt (a core and a glow), the flare where it strikes, and the clock since it was fired (-1: none). */
  private readonly bolt: Mesh;
  private readonly boltHead: Sprite;
  private readonly boltFlare: Sprite;
  private wakeT = -1;
  private struck = false;
  /** The Sentinel's beam is in the air or the ring is still taking its light (render/sector.ts turns the shot to the gate for it). */
  get waking(): boolean { return this.wakeT >= 0 && this.wakeT < BOLT_T + WAKE_T; }
  /** The last gate's lamps, and how long each has been on (-1: it is not). */
  private readonly lamps = rollLamps();
  private readonly lampOn: number[] = Array.from({ length: LAMPS }, () => -1);
  private readonly lampC = new Color();
  /** How open the gate's skin is, 0 to 1 (eased); and whether it was open last frame, and for which system (null before the first look). */
  private open = 0;
  private wasOpen: { b: unknown; open: boolean } | null = null;
  /** The repair gantry (sim/gantry.ts) and its lamp. */
  private readonly gantry = new Group();
  private readonly gantryLamp = (materials().lamp as MeshBasicMaterial).clone();
  private readonly gantryRing: Mesh;
  /** The Dust Market raft (sim/market.ts) and its lamp. */
  private readonly market = new Group();
  private readonly marketLamp = (materials().lamp as MeshBasicMaterial).clone();
  /** The raider den (sim/den.ts) and its lamp: seen only once it shows. */
  private readonly den = new Group();
  private readonly denLamp = (materials().lamp as MeshBasicMaterial).clone();
  /** The Thren seed (sim/thrseed.ts) and its vein lamp. */
  private readonly seedG = new Group();
  private readonly seedLamp = (materials().lamp as MeshBasicMaterial).clone();
  private moodLight = 0.8;
  /** The company's audit dock, where the system has one. */
  private readonly audit = new Group();
  private readonly auditRing: Mesh;
  /** The gate's Sentinel (render/sentinel.ts) and how far the override has run (0 to 1, eased). */
  private readonly mast = new Group();
  private readonly sentinel = new Sentinel();
  private mastLit = 0;
  /** A split relay's masts other than the one she wakes now. */
  private splitOthers: Array<{ g: Group; s: Sentinel }> = [];
  private auditFaced: unknown = null;
  private readonly throat: Mesh;
  private readonly laneRing: Mesh;
  private readonly portRing: Mesh;
  private readonly lanehaze: Sprite;
  private readonly portField: Mesh;
  private readonly portDome: Mesh;
  private shieldLevel = 0;
  /** The Expanse's other hubs, by name: built when a sector has them, freed when it does not. The one nearest the ship is the port's own group. */
  private readonly hubGroups = new Map<string, Group>();
  private scene!: Scene;
  /** The skin across the ring: faint while the drive charges, a bright ripple as the ship goes through. */
  private readonly membrane: Mesh;
  private time = 0;
  /** The way through the ring: the direction a ship leaves by, as the sector's jump latched it. */
  get axis(): number { return this.gate.rotation.y; }

  constructor(scene: Scene, glow: Texture) {
    this.scene = scene;
    const ring = buildLane();
    ring.rotation.z = -Math.PI / 2;
    ring.position.y = GATE_Y;
    ring.add(this.lamps);
    this.gate.add(ring);
    this.lane.add(this.gate);
    this.throat = new Mesh(new RingGeometry(3, 16.4, 48, 1), new MeshBasicMaterial({ color: new Color(0.1, 0.5, 0.62), toneMapped: false, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }));
    this.throat.geometry.rotateY(Math.PI / 2);
    this.throat.position.y = GATE_Y;
    this.laneRing = flatRing(16, 0.3, CYAN, 0.5);
    this.laneRing.position.y = 0.2;
    this.gate.add(this.throat);
    this.membrane = new Mesh(new CircleGeometry(MEMBRANE_R, 56).rotateY(Math.PI / 2), new ShaderMaterial({
      vertexShader: MEMBRANE_VERT, fragmentShader: MEMBRANE_FRAG,
      uniforms: { uSkin: { value: 0 }, uPulse: { value: -1 }, uTime: { value: 0 }, uOpen: { value: 0 }, uWake: { value: -1 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false, fog: false,
    }));
    this.membrane.position.y = GATE_Y;
    this.membrane.renderOrder = 2;
    this.membrane.visible = false;
    this.gate.add(this.membrane);
    // a soft teal haze behind the ring, so the gate sits in the air round it instead of being cut out of the dark
    this.lanehaze = new Sprite(new SpriteMaterial({ map: glow, color: new Color(0.1, 0.4, 0.5), toneMapped: false, transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, fog: false }));
    this.lanehaze.scale.setScalar(110);
    this.lanehaze.position.y = GATE_Y;
    this.gate.add(this.lanehaze);
    this.lane.add(this.laneRing);
    // the Sentinel's beam: one ribbon turned to the camera between the mast and the ring (BEAM_VERT), a glow at its head, a flare at the gate
    {
      const ribbon = new PlaneGeometry(1, 2, 48, 1);
      ribbon.translate(0.5, 0, 0);
      this.bolt = new Mesh(ribbon, new ShaderMaterial({
        vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
        uniforms: { uA: { value: new Vector3() }, uB: { value: new Vector3() }, uHead: { value: 0 }, uTail: { value: 0 }, uPower: { value: 0 }, uTime: { value: 0 } },
        transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false, fog: false,
      }));
      this.bolt.frustumCulled = false;
      this.bolt.visible = false;
      scene.add(this.bolt);
      this.boltHead = new Sprite(new SpriteMaterial({ map: glow, color: new Color(0.6, 1.6, 1.9), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      this.boltHead.visible = false;
      scene.add(this.boltHead);
      this.boltFlare = new Sprite(new SpriteMaterial({ map: glow, color: new Color(0.5, 1.3, 1.5), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      this.boltFlare.visible = false;
      scene.add(this.boltFlare);
    }
    // the depot stands off to one side of its berth; the cyan ring is where you dock
    this.portRing = flatRing(9, 0.25, CYAN, 0.6);
    this.portRing.position.y = 1.4;
    this.portField = flatRing(SAFE_R, 0.3, CYAN, 0.1);
    this.portField.position.y = -0.4;
    this.portDome = new Mesh(new SphereGeometry(SAFE_R, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), new MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false }));
    this.portDome.visible = false;
    this.port.add(this.portRing, this.portField, this.portDome);
    this.mast.add(this.sentinel.root);
    this.mast.visible = false;
    // a split relay's other two masts (content/road.ts LEG_RELAYS): the ones woken stay lit, the ones to come stay dark
    for (let i = 0; i < 2; i++) {
      const x = new Sentinel(), g = new Group();
      g.add(x.root); g.scale.setScalar(SPLIT_SCALE); g.visible = false;
      this.splitOthers.push({ g, s: x });
      scene.add(g);
    }
    this.audit.add(buildAudit());
    this.auditRing = flatRing(AUDIT_R, 0.3, AMBER, 0.3);
    this.auditRing.position.y = 0.4;
    this.audit.add(this.auditRing);
    this.relay.add(buildRelayPost(this.relayLamp));
    this.relayScan = flatRing(RELAY_R, 0.25, AMBER, 0.06);
    this.relayScan.position.y = 0.3;
    const jamRing = flatRing(RELAY_JAM_R, 0.2, CYAN, 0.1);
    jamRing.position.y = 0.3;
    this.relay.add(this.relayScan, jamRing);
    this.relay.visible = false;
    this.barge.add(buildBarge(this.bargeLamp));
    this.barge.visible = false;
    this.gantry.add(buildGantry(this.gantryLamp));
    this.gantryRing = flatRing(GANTRY_R, 0.25, CYAN, 0.4);
    this.gantryRing.position.y = 1.2;
    this.gantry.add(this.gantryRing);
    pools(this.gantry, CYAN.clone().multiplyScalar(0.3), [[0, 0.8, 0, 7]], 0.35);
    this.gantry.visible = false;
    this.market.add(buildMarket(this.marketLamp));
    const mring = flatRing(MARKET_R, 0.25, CYAN, 0.3);
    mring.position.y = 0.6;
    this.market.add(mring);
    pools(this.market, new Color(1.6, 1.15, 0.55), [[0, 0.5, 0, 8]], 0.22);
    this.market.visible = false;
    this.den.add(buildDen(this.denLamp));
    this.den.visible = false;
    this.seedG.add(buildSeed(this.seedLamp));
    this.seedG.visible = false;
    const tg = new BufferGeometry();
    tg.setAttribute('position', new Float32BufferAttribute(new Float32Array(6), 3));
    this.tether = new Line(tg, new LineBasicMaterial({ color: new Color(0.1, 0.5, 0.62), transparent: true, opacity: 0.5, toneMapped: false, fog: false }));
    this.tether.frustumCulled = false;
    this.tether.visible = false;
    const ug = new BufferGeometry();
    ug.setAttribute('position', new Float32BufferAttribute(new Float32Array(6), 3));
    this.uplinkLine = new Line(ug, new LineBasicMaterial({ color: new Color(0.25, 1.4, 1.6), transparent: true, opacity: 0.6, toneMapped: false, fog: false, blending: AdditiveBlending, depthWrite: false }));
    this.uplinkLine.frustumCulled = false;
    this.uplinkLine.visible = false;
    scene.add(this.uplinkLine);
    this.lane.visible = this.port.visible = this.audit.visible = false;
    this.sweeps.add(this.shadow);
    scene.add(this.sweeps, this.lane, this.port, this.audit, this.mast, this.relay, this.barge, this.tether, this.gantry, this.market, this.den, this.seedG);

  }

  /**
   * The depot of a look, built the first time and kept while it is one of the last few shown; it stands off to one side
   * of its berth. Every port on the road has its own name, so older depots are freed rather than kept for good.
   */
  private depotOf(st: PortStyle, name: string): Group {
    const key = `${st}|${name}`;
    let g = this.depots.get(key);
    if (g) {
      this.depots.delete(key);
    } else {
      g = buildPort(st, { lamp: this.lamp, win: this.win }, name);
      g.position.set(DEPOT_AT.x, 0, DEPOT_AT.z);
      g.visible = false;
      this.port.add(g);
    }
    this.depots.set(key, g);
    for (const [k, old] of this.depots) {
      if (this.depots.size <= DEPOTS_KEPT) break;
      if (k === key) continue;
      this.depots.delete(k);
      disposeStation(old);
    }
    return g;
  }

  /** The Expanse's hubs other than the nearest: each its own depot and docking ring, so the whole sector is dotted with them. */
  private stepHubs(b: Breakout | null, dt: number): void {
    const want = new Set(b?.hubs?.map((h) => h.name) ?? []);
    for (const [name, g] of this.hubGroups) {
      if (want.has(name)) continue;
      this.scene.remove(g);
      g.traverse((o) => { if (o.userData.station) disposeStation(o as Group); });
      this.hubGroups.delete(name);
    }
    if (!b?.hubs) return;
    for (const h of b.hubs) {
      let g = this.hubGroups.get(h.name);
      if (!g) {
        g = new Group();
        const d = buildPort(hubStyle(b, h.name) ?? 'frontier', { lamp: this.lamp, win: this.win }, h.name);
        d.position.set(DEPOT_AT.x, 0, DEPOT_AT.z);
        d.userData.station = true;
        const ring = flatRing(9, 0.25, CYAN, 0.45), field = flatRing(SAFE_R, 0.3, CYAN, 0.1);
        ring.position.y = 1.4; field.position.y = -0.4;
        g.add(d, ring, field);
        this.scene.add(g);
        this.hubGroups.set(h.name, g);
      }
      g.position.set(h.x, -2, h.z);
      g.visible = h !== b.port;
      if (g.visible) animateStation(g.children[0] as Group, this.time, dt);
    }
  }

  /** The lamps and window rows follow the port's mood: warm and dim when calm, brighter when busy, amber when it watches or is shut. Never red. */
  private lights(mood: Mood, dt: number): void {
    const k = Math.min(1, dt * 3);
    this.moodAmber += (MOOD_AMBER[mood] - this.moodAmber) * k;
    this.moodLight += (MOOD_LIGHT[mood] - this.moodLight) * k;
    const pulse = mood === 'shut' ? 0.88 + 0.12 * Math.sin(this.time * 4) : 1;
    const f = this.moodLight * pulse;
    this.lamp.color.copy(this.lampBase).lerp(AMBER, this.moodAmber).multiplyScalar(f);
    setBuoyMood(this.moodAmber);
    this.win.color.copy(this.winBase).lerp(AMBER.clone().multiplyScalar(0.45), this.moodAmber).multiplyScalar(f);
  }

  /** `jump`: the ship is going through the ring: seconds in, seconds to the crossing, and how bright the ring should stand (render/warp.ts). */
  update(world: World, ship: { x: number; z: number; heading: number }, fx: Effects, dt: number, jump: { t: number; cross: number; flare: number } | null = null): void {
    this.time += dt;
    const b = world.bk ?? world.review?.bk ?? null;
    this.lane.visible = !!b;
    this.port.visible = !!b?.port;
    this.audit.visible = !!b?.audit;
    // the cordon's sweeps, while it has not seen her: faint, brighter inside one, pulsing as exposure climbs. A favour's patrols
    // (sim/mission.ts slip: Brook's crate) sweep searchlights the same way, in the same red, and so does a patrol she is sneaking past
    const cd = b && world.cordon?.state === 'cold' ? world.cordon : null;
    const run = !cd && b && world.stage?.taken && !world.stage.result ? world.stage.run : null;
    const sw = cd ? cd.sweeps(world) : run?.goal.kind === 'slip' ? run.lights(world) : run?.sweeps(world) ?? [];
    const exposure = cd ? cd.exposure : run ? run.exposed : 0;
    while (this.sweepRings.length < sw.length) {
      // a ring on the plane: the sweep's reach. Nothing taller (a wall or a dome washes the view red from inside it)
      const g = new Group();
      g.add(flatRing(CORDON_SCAN, 1.2, SWEEP, 0.22));
      this.sweepRings.push(g);
      this.sweeps.add(g);
    }
    for (const [i, r] of this.sweepRings.entries()) {
      const s = sw[i];
      r.visible = !!s;
      if (!s) continue;
      r.position.set(s.x, -0.5, s.z);
      r.scale.setScalar(s.r / CORDON_SCAN);
      const hot = (run || cd!.inside) && Math.hypot(s.x - ship.x, s.z - ship.z) < s.r;
      const pulse = hot ? Math.sin(this.time * (4 + 8 * exposure)) ** 2 : 0;
      ((r.children[0] as Mesh).material as MeshBasicMaterial).opacity = hot ? 0.45 + 0.3 * pulse : 0.22;
    }
    const la = cd?.launch ?? null;
    this.shadow.visible = !!la;
    if (la) {
      this.shadow.position.set(la.x, -0.5, la.z);
      (this.shadow.material as MeshBasicMaterial).opacity = cd!.shaded ? 0.8 : 0.45 + 0.3 * Math.sin(this.time * 3) ** 2;
    }
    const rp = world.traffic?.relayPost ?? null;
    this.relay.visible = !!b && !!rp;
    if (b && rp) {
      this.relay.position.set(rp.x, -2, rp.z);
      // amber while it scans (brighter as it locks), cool and dim once jammed
      const off = world.runTime < rp.jammedUntil;
      this.relayLamp.color.copy(off ? CYAN : AMBER).multiplyScalar(off ? 0.12 : 0.55 + 0.35 * Math.sin(this.time * 3) + 0.4 * Math.min(1, rp.lock / 3));
      (this.relayScan.material as MeshBasicMaterial).opacity = off ? 0.01 : 0.05 + 0.2 * Math.min(1, rp.lock / 3);
    }
    const mk = world.market;
    this.market.visible = !!b && !!mk;
    if (b && mk) {
      this.market.position.set(mk.x, -2, mk.z);
      this.market.rotation.y += dt * 0.05;
      this.marketLamp.color.copy(mk.state === 'shut' ? AMBER : new Color(3.2, 2.4, 1.5)).multiplyScalar(mk.state === 'sold' ? 0.2 : 0.8);
    }
    const gn = world.gantry;
    this.gantry.visible = !!b && !!gn;
    if (b && gn) {
      this.gantry.position.set(gn.x, -2, gn.z);
      const warn = gn.state === 'shut' || gn.state === 'refuses', spent = gn.state === 'spent';
      this.gantryLamp.color.copy(warn ? AMBER : CYAN).multiplyScalar(spent ? 0.08 : gn.state === 'working' ? 0.8 + 0.4 * Math.sin(this.time * 8) : 0.5);
      (this.gantryRing.material as MeshBasicMaterial).opacity = spent ? 0.04 : 0.25 + 0.35 * (gn.hold / 6) + (warn ? 0.1 : 0);
    }
    const dn = world.den;
    this.den.visible = !!b && !!dn && dn.seen && dn.state !== 'moving';
    if (b && dn && this.den.visible) {
      this.den.position.set(dn.x, -2, dn.z);
      this.den.rotation.y = Math.atan2(-(ship.z - dn.z), ship.x - dn.x);
      // a dull red while awake, near-dark when only seen; a flash when hit
      this.denLamp.color.set(1.9, 0.28, 0.2).multiplyScalar((dn.state === 'awake' ? 0.5 + 0.2 * Math.sin(this.time * 5) : 0.12) + dn.hitT * 4);
    }
    const sd = world.thrSeed;
    this.seedG.visible = !!b && !!sd && sd.state !== 'dead';
    if (b && sd && this.seedG.visible) {
      this.seedG.position.set(sd.x, -1, sd.z);
      this.seedG.scale.setScalar(sd.r / 7 * 1.4);
      this.seedG.rotation.y += dt * 0.04;
      this.seedLamp.color.set(1.1, 0.7, 2.6).multiplyScalar(sd.state === 'quiet' || sd.state === 'studied' ? 0.12 : 0.35 + 0.5 * sd.growth + 0.15 * Math.sin(this.time * 2.2) + sd.hitT * 4);
    }
    const bg = world.barge;
    this.barge.visible = !!b && !!bg;
    this.tether.visible = false;
    // the uplink's line from her keel to the mast, while it charges: it flickers, brighter as the relay wakes
    const wr = world.wakeRelay;
    this.uplinkLine.visible = !!b && world.uplinking && !!wr;
    if (this.uplinkLine.visible && wr) {
      const pos = this.uplinkLine.geometry.attributes.position as Float32BufferAttribute;
      pos.setXYZ(0, world.ship.x, 0.3, world.ship.z);
      pos.setXYZ(1, wr.x, SENTINEL_Y + SENTINEL_LINK_Y, wr.z);
      pos.needsUpdate = true;
      (this.uplinkLine.material as LineBasicMaterial).opacity = 0.35 + 0.4 * world.uplink + 0.2 * Math.sin(this.time * 23);
    }
    if (b && bg) {
      this.barge.position.set(bg.x, -2, bg.z);
      this.barge.rotation.y = bg.face;
      // warm while it works, amber while it runs from a fight
      this.bargeLamp.color.copy(bg.mood === 'fleeing' ? AMBER : new Color(3.2, 2.4, 1.5)).multiplyScalar(bg.mood === 'fleeing' ? 0.7 + 0.3 * Math.sin(this.time * 6) : 0.9);
      if (bg.target) {
        const pos = this.tether.geometry.attributes.position as Float32BufferAttribute;
        pos.setXYZ(0, bg.x + Math.cos(bg.face) * 12.6, -2, bg.z - Math.sin(bg.face) * 12.6);
        pos.setXYZ(1, bg.target.x, 0, bg.target.z);
        pos.needsUpdate = true;
        this.tether.visible = true;
      }
    }
    if (!b) return;
    this.lane.position.set(b.lane.x, -1.5, b.lane.z);
    // the ring faces the way you come in: it follows your bearing from afar and holds still once you are near (the review world always follows)
    if (this.faced !== b || world.review || Math.hypot(ship.x - b.lane.x, ship.z - b.lane.z) > 150) { this.faced = b; this.gate.rotation.y = Math.atan2(-(ship.z - b.lane.z), ship.x - b.lane.x); }
    if (b.port) {
      this.port.position.set(b.port.x, -2, b.port.z);
      const st = hubStyle(b, b.port.name) ?? (b.def.first ? 'frontier' : portStyleOf(b.def.holder)), key = `${st}|${b.port.name}`;
      if (key !== this.depot || !this.depots.get(key)?.visible) {
        const old = this.depots.get(this.depot);
        if (old) old.visible = false;
        this.depot = key;
        this.depotOf(st, b.port.name).visible = true;
      }
      const dep = this.depots.get(key);
      if (dep) animateStation(dep, this.time, dt);
      this.lights(world.portMood, dt);
    } else if (this.moodAmber > 0) { this.moodAmber = 0; setBuoyMood(0); }
    this.stepHubs(b, dt);
    // a road gate's relay (the Narrows and every arrival after it): dark until the key is answered, then lit section by section from the bottom over a few seconds
    const relay = relayOf(b);
    // Cerro's Sentinel stands too, locked down like every other: it is never woken in the opening
    const stand = sentinelOf(b);
    this.mast.visible = !!stand;
    for (const o of this.splitOthers) o.g.visible = false;
    if (stand && !relay) {
      this.mast.position.set(stand.x, SENTINEL_Y, stand.z);
      this.sentinel.root.rotation.y = Math.atan2(-stand.x, -stand.z);
      this.mastLit = 0;
      this.sentinel.setState('locked');
      this.sentinel.setRefusing(false);
      this.sentinel.setOverrideProgress(0);
      this.sentinel.update(dt);
      this.sentinel.detailFor(Math.hypot(ship.x - stand.x, ship.z - stand.z));
    }
    if (relay) {
      this.mast.position.set(relay.x, SENTINEL_Y, relay.z);
      // its scanner aperture faces the way she comes in (+z, render/sentinel.ts)
      this.sentinel.root.rotation.y = Math.atan2(-relay.x, -relay.z);
      const lit = world.flags.has(relayKey(b.def)) || (b.def.script === 'narrows' && world.flags.has('relay_broadcast'));
      // a relay she wakes herself lights as the uplink charges (sim/uplink.ts): a section at a time, the top at the core
      const split = b.def.twist === 'split';
      // (a split relay's mast lights over its own stage)
      // a hearing (sim/relaywake.ts): the link lights the lowest runs, a convinced Sentinel climbs the rest as it opens the gate, a
      // forced one climbs with her override while its amber still sweeps; forced and awake, it sits dark in lockdown
      const ph = world.sentinelPhase, LINKED = 0.35;
      const goal = lit ? 1 : b.def.script === 'narrows' ? 0 : ph === 'connect' ? world.uplinkShown * LINKED : ph === 'ask' ? LINKED : ph === 'trust' ? LINKED + (1 - LINKED) * world.uplink : split ? Math.max(0, Math.min(1, world.uplink * 3 - (b.split ?? 0))) : world.uplink;
      this.mast.scale.setScalar(split ? SPLIT_SCALE : 1);
      if (split) {
        const at = Math.min(2, b.split ?? 0), masts = splitMasts(b);
        let k = 0;
        masts.forEach((p, i) => {
          // (the mast she wakes now is the main one, where the relay stands)
          if (Math.hypot(p.x - relay.x, p.z - relay.z) < 1) return;
          const o = this.splitOthers[k++];
          if (!o) return;
          o.g.visible = true;
          o.g.position.set(p.x, SENTINEL_Y * SPLIT_SCALE, p.z);
          const on = lit || i < at;
          o.s.setState(on ? 'open' : 'locked');
          o.s.update(dt);
          o.s.detailFor(Math.hypot(ship.x - p.x, ship.z - p.z) / SPLIT_SCALE);
        });
      }
      this.mastLit = goal > this.mastLit ? Math.min(goal, this.mastLit + dt / 2) : goal;
      // locked until the key is in; overriding as the uplink charges; open for all traffic once it has taken
      this.sentinel.setState(lit ? (world.sentinelForced ? 'lockdown' : 'open') : this.mastLit > 0.001 ? 'overriding' : 'locked');
      this.sentinel.setRefusing(ph === 'force');
      this.sentinel.setOverrideProgress(this.mastLit);
      this.sentinel.update(dt);
      this.sentinel.detailFor(Math.hypot(ship.x - relay.x, ship.z - relay.z));
    }
    if (b.audit) {
      this.audit.position.set(b.audit.x, -2, b.audit.z);
      // the yard faces the way you came in, and holds still from there
      if (this.auditFaced !== b) { this.auditFaced = b; this.audit.rotation.y = b.audit.face ?? Math.atan2(-(ship.z - b.audit.z), ship.x - b.audit.x) + Math.PI; }
      (this.auditRing.material as MeshBasicMaterial).opacity = 0.22 + 0.1 * Math.sin(this.time * 1.7);
    }
    // the gate (owner, 28 November 2026): shut while a relay or a place still waits on her, open for good once it does not. Opening in
    // sight is a moment: a woken relay fires a bolt into the ring, the strike runs rings in to the centre, and the skin fills and stays
    const shut = world.gateWhy !== '' && !jump;
    this.shut += ((shut ? 1 : 0) - this.shut) * Math.min(1, dt * 3);
    const nowOpen = !shut;
    if (this.wasOpen?.b !== b) this.wasOpen = { b, open: nowOpen };
    else if (nowOpen && !this.wasOpen.open) { this.wasOpen.open = true; this.wakeT = relay && Math.hypot(relay.x - b.lane.x, relay.z - b.lane.z) < 2500 ? 0 : BOLT_T; }
    else this.wasOpen.open = nowOpen;
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.wakeT >= 0 && calm) this.wakeT = BOLT_T + WAKE_T;
    if (this.wakeT >= 0) this.wakeT += dt;
    const waking = this.wakeT >= 0 && this.wakeT < BOLT_T + WAKE_T;
    const wk = waking ? Math.max(-1, (this.wakeT - BOLT_T) / WAKE_T) : -1;
    // the skin: shut, gone; waking, it fills in once the rings meet; open, it stays
    const openGoal = shut ? 0 : waking ? smooth01((wk - 0.05) / 0.45) : 1;
    this.open = waking ? openGoal : this.open + (openGoal - this.open) * Math.min(1, dt * 2);
    // the beam: from the top of the mast to the heart of the ring. Its head races in, it holds there pouring light into the ring,
    // then lets go from the mast end, the last of it running into the gate
    const top = this.mast.visible ? this.sentinel.top.getWorldPosition(this.tmpV) : null;
    const beamEnd = BOLT_T + BEAM_HOLD + BEAM_OUT;
    const boltOn = waking && !!top && this.wakeT < beamEnd;
    this.bolt.visible = this.boltHead.visible = boltOn;
    const gx = b.lane.x, gy = GATE_Y - 1.5, gz = b.lane.z;
    if (boltOn && top) {
      const bu = (this.bolt.material as ShaderMaterial).uniforms;
      const head = smooth01(this.wakeT / BOLT_T), tail = smooth01((this.wakeT - BOLT_T - BEAM_HOLD) / BEAM_OUT);
      (bu.uA!.value as Vector3).copy(top);
      (bu.uB!.value as Vector3).set(gx, gy, gz);
      bu.uHead!.value = head;
      bu.uTail!.value = tail;
      // it swells as it lands and thins as it goes
      bu.uPower!.value = (0.75 + 0.5 * Math.exp(-Math.pow((this.wakeT - BOLT_T) / 0.18, 2))) * (1 - tail * 0.6);
      bu.uTime!.value = this.time;
      // the light at its head as it flies, then at the mast, where it comes from
      const h = this.wakeT < BOLT_T ? head : 0;
      this.boltHead.position.set(top.x + (gx - top.x) * h, top.y + (gy - top.y) * h, top.z + (gz - top.z) * h);
      this.boltHead.scale.setScalar(this.wakeT < BOLT_T ? 10 : 7 * (1 - tail));
      (this.boltHead.material as SpriteMaterial).opacity = this.wakeT < BOLT_T ? 0.95 : 0.7 * (1 - tail);
    }
    // the strike: sparks and a burst of light off the heart of the ring, once
    if (waking && wk >= 0 && !this.struck) {
      this.struck = true;
      fx.burst(gx, gy, gz, 34, [0.8, 2.2, 2.7], 26, 0.32, 0.8);
      fx.light(gx, gy, gz, [0.4, 0.9, 1], 3600, BEAM_HOLD + 0.4);
    }
    if (!waking) this.struck = false;
    // where it lands: a hot flare at the heart while the beam holds
    const fl = waking && wk >= 0 ? Math.max(0, 1 - Math.max(0, this.wakeT - BOLT_T - BEAM_HOLD) / BEAM_OUT) * (1 - wk) : 0;
    // the ring's own strips: lit as the light pours in, easing to their open level
    const charge = waking && wk >= 0 ? Math.sin(Math.PI * Math.min(1, wk / 0.9)) : 0;
    this.boltFlare.visible = fl > 0.01;
    if (this.boltFlare.visible) {
      this.boltFlare.position.set(gx, gy, gz);
      this.boltFlare.scale.setScalar((10 + 8 * Math.sin(this.time * 31) * Math.sin(this.time * 17)) * (0.6 + 0.4 * fl));
      (this.boltFlare.material as SpriteMaterial).opacity = 0.85 * fl;
    }
    this.throat.rotation.x += dt * 0.2;
    (this.lanehaze.material as SpriteMaterial).opacity = 0.022 + 0.034 * this.open + 0.08 * charge;
    (this.throat.material as MeshBasicMaterial).opacity = (1 - 0.8 * this.shut) * (0.015 + 0.025 * this.open + 0.4 * (jump?.flare ?? 0));
    // (the flat marker ring on the plane lets go as the jump begins: nothing cuts across the view)
    const away = jump ? 1 - smooth01(jump.t / 0.3) : 1;
    (this.laneRing.material as MeshBasicMaterial).opacity = (0.25 + 0.25 * this.open + 0.12 * Math.sin(this.time * 3) * this.open) * away;
    // the last gate: a lamp for every name as it is called, and the ring itself coming round from amber as they do
    const gt = world.gathering, rolled = gt?.rolled(world) ?? 0;
    this.lamps.visible = !!gt;
    if (gt) {
      for (let i = 0; i < LAMPS; i++) {
        this.lampOn[i] = rolled * LAMPS <= i + 0.01 ? -1 : Math.max(0, this.lampOn[i]!) + dt;
        const t = this.lampOn[i]!;
        if (t < 0) this.lampC.copy(HELD).multiplyScalar(0.5);
        else this.lampC.copy(STRIP).multiplyScalar((calm ? 1.2 : 1.2 + 1.6 * Math.exp(-t / LAMP_FLARE)) + 1.5 * (jump?.flare ?? 0));
        this.lamps.setColorAt(i, this.lampC);
      }
      this.lamps.instanceColor!.needsUpdate = true;
    }
    // the light strips: full when open, a dull low amber while the gate holds her (world.gateWhy), from any distance
    (materials().strip as MeshBasicMaterial).color.copy(STRIP).multiplyScalar(0.4 + 0.45 * this.open + 1.1 * charge + 1.5 * (jump?.flare ?? 0)).lerp(HELD, this.shut * 0.85 * (1 - 0.8 * rolled));
    // the crossing: the skin blazes, then a ripple runs out of the ring (the waking sends one too as its rings meet)
    const skin = jump ? (0.6 + 0.4 * smooth01(jump.t / 0.2)) * (1 - smooth01((jump.t - jump.cross - 0.15) / 0.55)) : 0;
    const u = (this.membrane.material as ShaderMaterial).uniforms;
    u.uSkin!.value = skin;
    u.uOpen!.value = this.open * (jump ? 1 - smooth01((jump.t - jump.cross) / 0.6) : 1);
    u.uWake!.value = wk;
    u.uPulse!.value = jump && jump.t > jump.cross ? (jump.t - jump.cross) / 0.9 : wk >= 0.4 ? (wk - 0.4) / 0.6 : -1;
    u.uTime!.value = this.time;
    this.membrane.visible = skin > 0.01 || this.open > 0.01 || wk >= 0 || (jump !== null && jump.t > jump.cross && jump.t < jump.cross + 1);
    const inside = world.safe ? 0.08 : 0;
    // the depot shield while a fight is on: the edge brightens and a faint dome fades in
    this.shieldLevel += ((world.shield ? 1 : 0) - this.shieldLevel) * Math.min(1, dt * 6);
    (this.portField.material as MeshBasicMaterial).opacity = 0.09 + inside + 0.02 * Math.sin(this.time * 1.2 + 1) + 0.3 * this.shieldLevel;
    (this.portDome.material as MeshBasicMaterial).opacity = 0.1 * this.shieldLevel;
    this.portDome.visible = this.shieldLevel > 0.01;
    (this.portRing.material as MeshBasicMaterial).opacity = 0.35 + 0.25 * Math.sin(this.time * 2.4) + b.dockT;
  }
}
