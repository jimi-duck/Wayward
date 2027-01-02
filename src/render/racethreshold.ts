import {
  AdditiveBlending, BufferAttribute, BufferGeometry, type Camera, CircleGeometry, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, Group, Matrix4,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Points, PointsMaterial, RingGeometry, ShaderMaterial, SphereGeometry, type Texture, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { THRESHOLD } from '../content/race';
import type { Track } from '../sim/race/track';
import { Ribbon } from './ribbon';
import { singularity } from './singularity';

// ── the Crown's great things: Gravity Well's black hole and the Threshold's ring ──────────────────────────
// (docs/RACE.md "Gravity Well", "Threshold Crown".) The hole is the open game's singularity (render/singularity.ts:
// a traced disc and lensed sky on one quad) set down at the bend's centre, a little under the lane, its disc warm
// white. Inside the bend's open edge a band of teal streaks runs with the race, faster toward the edge: that's the
// sling. The gold dashes on the edge itself (the lane's open side) say where it stops being a sling.
// The Threshold is a ring of dark weathered stone in blocks, a gold inlay round its mouth, spires on its shoulder
// and roots hanging under it, standing across the ends of a half-circle bend; inside it a slow blue and violet
// swirl. The lane flies through the swirl into the bend and back out: it fades close to the camera, so going
// through it is a shimmer, not a wall.

const P = new Vector3(), F = new Vector3(), U = new Vector3(), V = new Vector3(), N = new Vector3(), M = new Matrix4();

/** The hole: its shadow's radius (the traced disc reaches about 4.4 times that), how far it sits under the lane, the
 *  traced disc's tilt toward the camera, the flat disc's reach round it (units), and how far off the camera's line the
 *  traced picture still draws (beside the camera its quad would fold up; the flat disc and the shadow carry it there). */
export const HOLE = { horizon: 16, down: 26, tilt: 0.16, disc: 92, facing: 0.8 } as const;
const HOLE_TINT = new Color(1.25, 1.0, 0.78), SLING_TEAL = new Color(0.22, 0.82, 0.78);

export class WellMarks {
  readonly root = new Group();
  private readonly mats: ShaderMaterial[] = [];
  private traced: Mesh | null = null;

  constructor(track: Track, rb: Ribbon = new Ribbon(track)) {
    const t = track, h = t.hole, step = t.len / t.n;
    if (!h) return;
    let i0 = 0;
    while (!(t.well[i0] && !t.well[(i0 + t.n - 1) % t.n]) && i0 < t.n) i0++;
    let count = 0;
    while (t.well[(i0 + count) % t.n] && count < t.n) count++;
    const side = t.well[i0]!, m = (i0 + (count >> 1)) % t.n;
    const y = rb.pointAt(P.set(t.x[m]!, 0, t.z[m]!), m, 0).y - HOLE.down;
    // seen ahead, the traced hole (drawn after the flat disc, which it covers); beside the camera, the flat disc in the
    // lane's plane swirling round a black shadow
    const hole = singularity(HOLE.horizon, HOLE_TINT, HOLE.tilt);
    hole.position.set(h.x, y, h.z);
    hole.renderOrder = 3;
    this.traced = hole;
    const shadow = new Mesh(new SphereGeometry(HOLE.horizon * 0.98, 32, 16), new MeshBasicMaterial({ color: 0x000000, fog: false }));
    shadow.position.copy(hole.position);
    const dm = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uIn: { value: HOLE.horizon * 1.15 }, uOut: { value: HOLE.disc } },
      vertexShader: /* glsl */ `
        varying vec2 vP; varying vec3 vW;
        void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uIn, uOut; varying vec2 vP; varying vec3 vW;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          float r = length(vP), u = clamp((r - uIn) / (uOut - uIn), 0.0, 1.0);
          // turning faster toward the middle; streaks drawn round the disc, rings across it
          float a = atan(vP.y, vP.x) + uTime * 0.6 / (0.25 + u);
          float streak = noise(vec2(a * 9.0, u * 26.0)) * 0.6 + noise(vec2(a * 23.0, u * 70.0)) * 0.4;
          // bright out to the rim, so the part beside the lane reads too, hottest at the middle
          float lit = (0.3 + 0.9 * pow(max(1.0 - u, 0.0), 1.6)) * (0.5 + 0.7 * streak);
          // the side turning toward the camera brighter (the films' Doppler look)
          vec3 toCam = normalize(cameraPosition - vW);
          vec2 spin = normalize(vec2(-vP.y, vP.x));
          lit *= 0.75 + 0.5 * max(dot(vec3(spin.x, 0.0, -spin.y), toCam), 0.0);
          vec3 col = mix(vec3(1.0, 0.62, 0.3), vec3(1.25, 1.12, 0.95), smoothstep(0.35, 0.0, u));
          float edge = smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.93, 1.0, u));
          float al = min(1.0, lit * edge * 1.25);
          gl_FragColor = vec4(col * al, al);
        }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
    });
    // the disc lies in the lane's plane (flat: x and -z of the track are the ring's x and y)
    const disc = new Mesh(new RingGeometry(HOLE.horizon * 1.15, HOLE.disc, 128, 1), dm);
    disc.rotation.x = -Math.PI / 2;
    disc.position.copy(hole.position);
    disc.renderOrder = 2;
    this.mats.push(dm);
    this.root.add(shadow, disc, hole);
    // the sling: a band from the middle of the inside half out to the edge, over the well and a little either side
    const pos: number[] = [], uv: number[] = [], span: number[] = [], idx: number[] = [];
    const lead = Math.round(20 / step), n = count + lead * 2;
    for (let j = 0; j <= n; j++) {
      const i = (i0 - lead + j + t.n) % t.n, edge = t.half[i]! - 0.3, from = edge * 0.35;
      for (const [lat, u] of [[from, 0], [edge, 1]] as const) {
        const p = { x: t.x[i]! - t.tz[i]! * side * lat, z: t.z[i]! + t.tx[i]! * side * lat };
        rb.pointAt(P.set(p.x, 0.06, p.z), i, side * lat).toArray(pos, pos.length);
        uv.push(u, j * step); span.push(n * step);
      }
      if (j > 0) { const a = (j - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setAttribute('aSpan', new Float32BufferAttribute(span, 1));
    g.setIndex(idx);
    const mat = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCol: { value: SLING_TEAL } },
      vertexShader: /* glsl */ `
        attribute float aSpan; varying vec2 vUv; varying float vSpan;
        void main() { vUv = uv; vSpan = aSpan; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec3 uCol; varying vec2 vUv; varying float vSpan;
        void main() {
          // five rows of dashes across the band, each running on with the race, the ones by the edge fastest
          float row = floor(vUv.x * 5.0), across = fract(vUv.x * 5.0);
          float run = fract(vUv.y / 8.0 - uTime * (0.9 + 0.5 * row) + row * 0.37);
          float dash = smoothstep(0.0, 0.08, run) * (1.0 - smoothstep(0.32, 0.5, run));
          float line = 1.0 - smoothstep(0.12, 0.3, abs(across - 0.5));
          float ends = smoothstep(0.0, 20.0, vUv.y) * (1.0 - smoothstep(vSpan - 20.0, vSpan, vUv.y));
          float a = (0.03 + 0.3 * dash * line) * (0.35 + 0.65 * vUv.x) * ends;
          gl_FragColor = vec4(uCol * a, a);
        }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
    });
    const band = new Mesh(g, mat);
    band.frustumCulled = false;
    band.renderOrder = 1;
    this.root.add(band);
    this.mats.push(mat);
  }

  /** The marks' clock, and where the camera is looking: the traced hole draws only when it is well in front. */
  update(clock: number, cam?: Camera): void {
    for (const m of this.mats) m.uniforms.uTime!.value = clock;
    if (!this.traced || !cam) return;
    cam.getWorldDirection(F);
    P.copy(this.traced.position).sub(cam.position).normalize();
    this.traced.visible = F.dot(P) > HOLE.facing;
  }
}

/** A block of the ring: an annular sector from angle a0 to a1, r0 to r1, z0 to z1 (its axis +Z), in one colour. */
function sector(a0: number, a1: number, r0: number, r1: number, z0: number, z1: number, c: Color, arcs: number): BufferGeometry {
  const pos: number[] = [];
  const at = (a: number, r: number, z: number): [number, number, number] => [Math.cos(a) * r, Math.sin(a) * r, z];
  const quad = (p: [number, number, number], q: [number, number, number], r: [number, number, number], s: [number, number, number]): void => { pos.push(...p, ...q, ...r, ...p, ...r, ...s); };
  for (let k = 0; k < arcs; k++) {
    const a = a0 + ((a1 - a0) * k) / arcs, b = a0 + ((a1 - a0) * (k + 1)) / arcs;
    quad(at(a, r0, z1), at(a, r1, z1), at(b, r1, z1), at(b, r0, z1));
    quad(at(a, r1, z0), at(a, r0, z0), at(b, r0, z0), at(b, r1, z0));
    quad(at(a, r1, z1), at(a, r1, z0), at(b, r1, z0), at(b, r1, z1));
    quad(at(a, r0, z0), at(a, r0, z1), at(b, r0, z1), at(b, r0, z0));
  }
  quad(at(a0, r0, z0), at(a0, r1, z0), at(a0, r1, z1), at(a0, r0, z1));
  quad(at(a1, r0, z1), at(a1, r1, z1), at(a1, r1, z0), at(a1, r0, z0));
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  const col = new Float32Array(pos.length);
  for (let k = 0; k < col.length; k += 3) { col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** A spire or a root: a four-sided point from the rim at angle a, reaching `len` out (below 0: hanging in). */
function spire(a: number, r: number, len: number, w: number, c: Color): BufferGeometry {
  const g = new ConeGeometry(w, Math.abs(len), 4, 1).toNonIndexed();
  g.deleteAttribute('uv');
  // the cone points up +Y: stand it on the rim, pointing out along the radius
  g.translate(0, Math.abs(len) / 2, 0);
  g.rotateZ(a - Math.PI / 2 + (len < 0 ? Math.PI : 0));
  g.translate(Math.cos(a) * r, Math.sin(a) * r, 0);
  const col = new Float32Array(g.getAttribute('position').count * 3);
  for (let k = 0; k < col.length; k += 3) { col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}

export class ThresholdMarks {
  readonly root = new Group();
  private readonly mats: ShaderMaterial[] = [];

  constructor(track: Track, glow: Texture, rb: Ribbon = new Ribbon(track)) {
    const t = track, th = t.threshold;
    if (!th) return;
    const ri = th.r * THRESHOLD.inner, ro = th.r * THRESHOLD.outer, d = THRESHOLD.deep;
    const y = rb.pointAt(P.set(t.x[th.i0]!, 0, t.z[th.i0]!), th.i0, 0).y;
    // the ring stands across the bend's ends: its axis along the lane there
    N.set(t.tx[th.i0]!, 0, t.tz[th.i0]!).normalize();
    V.set(0, 1, 0);
    U.crossVectors(V, N).normalize();
    M.makeBasis(U, V, N.crossVectors(U, V)).setPosition(th.x, y, th.z);
    // the stone: forty blocks, every one a little different in depth, reach and shade, with a groove between
    const parts: BufferGeometry[] = [];
    let s = t.def.seed ^ 0x7e5;
    const rnd = (): number => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; };
    const stone = new Color(0x38342f), dark = new Color(0x22201d), gold = new Color(0x8f7238), c = new Color();
    const blocks = 40, gap = 0.006;
    for (let k = 0; k < blocks; k++) {
      const a0 = (k / blocks) * Math.PI * 2 + gap, a1 = ((k + 1) / blocks) * Math.PI * 2 - gap;
      const deep = d * (0.9 + rnd() * 0.25), out = ro + (rnd() - 0.3) * 8;
      c.copy(stone).lerp(dark, rnd() * 0.6);
      parts.push(sector(a0, a1, ri, out, -deep / 2, deep / 2, c, 3));
      // every fourth block a buttress standing proud of the rim
      if (k % 4 === 1) parts.push(sector(a0 + 0.01, a1 - 0.01, out - 2, out + 10 + rnd() * 8, -deep * 0.4, deep * 0.4, dark, 2));
    }
    // the gold inlay round the mouth, proud of both faces
    for (const z of [-1, 1]) parts.push(sector(0, Math.PI * 2, ri + 3, ri + 5, z * (d * 0.5 + 0.2), z * (d * 0.5 + 1.0), gold, 96));
    // spires on the left shoulder, roots hanging under
    for (const [a, len, w] of [[1.62, 150, 9], [1.78, 95, 7], [1.95, 120, 8], [2.2, 70, 6], [1.38, 60, 5]] as const) parts.push(spire(a, ro - 4, len, w, dark));
    for (const [a, len, w] of [[4.55, 90, 6], [4.75, 60, 5], [4.95, 110, 7], [5.2, 45, 4]] as const) parts.push(spire(a, ro - 4, len, w, dark));
    const sm = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.15, envMapIntensity: 0.35 });
    // carved: grooves round the faces every few units, worn darker in patches (from the ring's own coordinates)
    sm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        varying vec3 vRing;`).replace('#include <begin_vertex>', `#include <begin_vertex>
        vRing = position;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRing;
        float rhash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float rnoise(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(rhash(i), rhash(i + vec3(1, 0, 0)), f.x), mix(rhash(i + vec3(0, 1, 0)), rhash(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(rhash(i + vec3(0, 0, 1)), rhash(i + vec3(1, 0, 1)), f.x), mix(rhash(i + vec3(0, 1, 1)), rhash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`).replace('#include <color_fragment>', `#include <color_fragment>
        {
          float rad = length(vRing.xy);
          float groove = 1.0 - smoothstep(0.0, 0.35, abs(fract(rad / 5.5) - 0.5) * 5.5);
          float band = 1.0 - smoothstep(0.0, 0.5, abs(fract(vRing.z / 9.0) - 0.5) * 9.0);
          float wear = rnoise(vRing * 0.05) * 0.55 + rnoise(vRing * 0.21) * 0.3 + rnoise(vRing * 0.9) * 0.15;
          diffuseColor.rgb *= (0.55 + 0.75 * wear) * (1.0 - 0.45 * groove) * (1.0 - 0.25 * band);
        }`);
    };
    sm.customProgramCacheKey = () => 'threshold-stone';
    const ring = new Mesh(mergeGeometries(parts), sm);
    ring.matrixAutoUpdate = false;
    ring.matrix.copy(M);
    this.root.add(ring);
    // lamps round the mouth, pale gold
    const lamps: number[] = [];
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      for (const z of [-1, 1]) lamps.push(Math.cos(a) * (ri + 4.5), Math.sin(a) * (ri + 4.5), z * (d * 0.5 + 2));
    }
    const lg = new BufferGeometry();
    lg.setAttribute('position', new Float32BufferAttribute(lamps, 3));
    const lit = new Points(lg, new PointsMaterial({ map: glow, color: new Color(1.0, 0.86, 0.6), size: 9, sizeAttenuation: true, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }));
    lit.matrixAutoUpdate = false;
    lit.matrix.copy(M);
    this.root.add(lit);
    // the portal: a slow swirl filling the mouth, fading close to the camera
    const pm = new ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vP; varying float vNear;
        void main() {
          vP = position.xy / ${ri.toFixed(1)};
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNear = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vP; varying float vNear;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x);
          // the swirl: noise in coordinates wound tighter toward the middle and turning slowly
          float w = a + 2.2 / (r + 0.35) - uTime * 0.12;
          vec2 p = vec2(cos(w), sin(w)) * (1.2 + r * 3.0);
          float n = noise(p * 1.6) * 0.6 + noise(p * 3.7 + 7.1) * 0.3 + noise(p * 8.3 - 3.0) * 0.1;
          vec3 deep = vec3(0.1, 0.17, 0.52), violet = vec3(0.42, 0.26, 0.78), pale = vec3(0.72, 0.84, 1.0);
          vec3 col = mix(deep, violet, smoothstep(0.35, 0.75, n));
          col = mix(col, pale, smoothstep(0.62, 0.95, n) * 0.6 + (1.0 - smoothstep(0.0, 0.35, r)) * 0.35);
          float rim = smoothstep(0.75, 1.0, r) * (1.0 - smoothstep(0.97, 1.0, r));
          float alpha = (0.12 + 0.3 * n + 0.35 * rim) * (1.0 - smoothstep(0.985, 1.0, r)) * smoothstep(12.0, 70.0, vNear);
          gl_FragColor = vec4(col * alpha, alpha);
        }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
    });
    const portal = new Mesh(new CircleGeometry(ri - 0.5, 96), pm);
    portal.matrixAutoUpdate = false;
    portal.matrix.copy(M);
    portal.frustumCulled = false;
    this.root.add(portal);
    this.mats.push(pm);
  }

  update(clock: number): void {
    for (const m of this.mats) m.uniforms.uTime!.value = clock;
  }
}
