import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, FrontSide, Group, IcosahedronGeometry, InstancedBufferAttribute,
  InstancedBufferGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Object3D, OneFactor, OneMinusSrcAlphaFactor,
  CustomBlending, PlaneGeometry, Points, PointsMaterial, AdditiveBlending, ShaderMaterial, type Texture, Vector2, Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { BORE, boreSpan, moonOf, type Moon } from '../sim/race/moon';
import { place, type Track } from '../sim/race/track';
import { Ribbon } from './ribbon';

// ── The Deep Cup's set pieces: Hollow Moon's moon and Nebula Run's gas ─────
// (docs/RACE.md "Hollow Moon", "Nebula Run".) The moon is a ball of cratered rock (sim/race/moon.ts moonOf says where)
// with a hole where the lane goes in and one where it comes out, boulders round each. Inside, the bore is a tube of
// dark rock round the lane that opens into the hollow, a chamber five ship-lengths high where crystal pillars stand on
// the lane. Nothing lights the inside but the racers: each ship throws a warm pool of light on the rock round it, and
// the lane a faint teal wash on the floor. Tube and pillars are one shader (no sun in there), so the inside is three
// draws: tube, pillars, glints. The gas is soft clouds round the lane where it runs through a bank (Track.gas); the
// murk itself is the fog (the race view thickens it while the camera is in gas).

/** How far a ship's light reaches (units) and its colour: warm, not teal (information) or gold (caution). */
const SHIP_LIGHT = { reach: 8, cut: 60, rgb: [1.2, 1.08, 0.96] } as const;
/** Value noise in the shaders: vnoise(p) is 0..1, smooth over a unit. */
const NOISE = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;
/** The moon's night side, as GLSL after the emissive map: a little of the nebula's light from above (k of the
 *  surface's own colour, so the craters keep their shape) and the sun's rim round the edge (`rim` of it: less on
 *  things that pass near the camera, where a big share of them is edge). */
export const night = (k: number, rim = 0.45): string => /* glsl */ `
  float fill = 0.25 + 0.75 * max(dot(normal, normalize(vec3(-0.35, 0.8, 0.5))), 0.0);
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
  totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)} * fill + vec3(0.5, 0.42, 0.33) * rim * ${rim.toFixed(2)};`;
/** How much of its own colour the moon gives off on its night side (the nebula's light on it). */
const MOON_NIGHT = 0.3;
/** The tube's faces round its ring. */
const SEG = 40;
/** The crystals' pale violet and their glow: of the Deep, and none of the brand's roles. */
const CRYSTAL = new Color(0.22, 0.24, 0.42), CRYSTAL_GLOW = new Color(0.025, 0.025, 0.07), CRYSTAL_BAND = new Color(0.12, 0.11, 0.3);

const V = new Vector3(), O = new Object3D();

/** A seeded generator for the drawing (never the race's). */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Smooth value noise in 3D, 0 to 1. */
export function noise3(x: number, y: number, z: number): number {
  const h = (i: number, j: number, k: number): number => {
    let n = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = x - xi, v = y - yi, w = z - zi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), sw = w * w * (3 - 2 * w);
  const l = (a: number, b: number, f: number): number => a + (b - a) * f;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), su), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), su), sv),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), su), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), su), sv), sw);
}

/** A point `lat` across the lane at sample i and `up` off its face, lifted with the ribbon. */
function laneAt(rb: Ribbon, i: number, lat: number, up: number, out = new Vector3()): Vector3 {
  const p = place(rb.track, i, lat);
  return out.copy(rb.pointAt(V.set(p.x, up, p.z), i, lat));
}

/** The inside's shader: rock or crystal lit only by the racers' lights (a warm pool round each), with grain and bumps
 *  of its own from noise in the world, its glow (the lane's teal wash), and in the hollow crystal veins that catch the
 *  light. No sun reaches in here. */
function caveMaterial(ships: Vector3[], o: { amb: number; grain: number; bump: number; veins: boolean; crystal?: boolean }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uShips: { value: ships },
      uLight: { value: new Vector3(...SHIP_LIGHT.rgb) },
      uAmb: { value: o.amb },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aCol;
      attribute vec3 aGlow;
      attribute float aOpen;
      varying vec3 vCol, vGlow, vW, vN;
      varying float vOpen;
      void main() {
        vCol = aCol; vGlow = aGlow; vOpen = aOpen;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uShips[8];
      uniform vec3 uLight;
      uniform float uAmb;
      varying vec3 vCol, vGlow, vW, vN;
      varying float vOpen;
      ${NOISE}
      void main() {
        vec3 n = normalize(vN);
        float g1 = vnoise(vW * 0.21), g2 = vnoise(vW * 0.83 + 5.0);
        float h = g1 * 0.7 + g2 * 0.3;
        // bumps: the grain's slope across the screen tilts the normal
        vec3 dpx = dFdx(vW), dpy = dFdy(vW);
        float hx = dFdx(h), hy = dFdy(h);
        vec3 r1 = cross(dpy, n), r2 = cross(n, dpx);
        float det = dot(dpx, r1);
        vec3 grad = sign(det) * (hx * r1 + hy * r2);
        n = normalize(abs(det) * n - grad * ${o.bump.toFixed(2)});
        vec3 alb = vCol * mix(1.0, (0.55 + 0.9 * g1) * (0.8 + 0.4 * g2), ${o.grain.toFixed(2)});
        vec3 lit = vec3(uAmb) * (0.6 + 0.8 * g1);
        for (int k = 0; k < 8; k++) {
          vec3 L = uShips[k] - vW;
          float d2 = dot(L, L), d = sqrt(d2) + 1e-3;
          float a = 1.0 / (1.0 + d2 / ${(SHIP_LIGHT.reach ** 2).toFixed(1)}) * (1.0 - smoothstep(${(SHIP_LIGHT.cut * 0.5).toFixed(1)}, ${SHIP_LIGHT.cut.toFixed(1)}, d));
          lit += uLight * a * (0.15 + 0.85 * max(dot(n, L / d), 0.0));
        }
        vec3 col = alb * lit + vGlow;
        ${o.veins ? `// crystal veins in the hollow's walls: faint of their own, bright where a light falls
        float rv = 1.0 - abs(2.0 * vnoise(vW * 0.11 + vec3(3.0, 0.0, 1.0)) - 1.0);
        float v = smoothstep(0.94, 0.99, rv) * smoothstep(0.35, 0.7, vnoise(vW * 0.035)) * (0.2 + vOpen) * (1.0 - smoothstep(-0.3, 0.3, n.y));
        col += v * (vec3(${CRYSTAL_GLOW.r.toFixed(3)}, ${CRYSTAL_GLOW.g.toFixed(3)}, ${CRYSTAL_GLOW.b.toFixed(3)}) * 2.5 + vec3(${CRYSTAL.r.toFixed(3)}, ${CRYSTAL.g.toFixed(3)}, ${CRYSTAL.b.toFixed(3)}) * (lit - vec3(uAmb)) * 1.6);` : ''}
        ${o.crystal ? `// crystal: each face a little different, streaks running up inside it, and its edges catching the light
        vec3 fn = normalize(vN);
        float face = 0.35 + 1.1 * hash(floor(fn * 4.0 + 9.0));
        float streak = smoothstep(0.5, 0.9, vnoise(vec3(vW.x * 0.7, vW.y * 0.025, vW.z * 0.7)));
        float fr = pow(1.0 - abs(dot(fn, normalize(cameraPosition - vW))), 2.5);
        col = (alb * lit * 0.55 + vGlow * 0.5) * face
          + vec3(${CRYSTAL_GLOW.r.toFixed(3)}, ${CRYSTAL_GLOW.g.toFixed(3)}, ${CRYSTAL_GLOW.b.toFixed(3)}) * streak * 2.5
          + vec3(0.16, 0.2, 0.55) * fr * (0.3 + 0.7 * streak);` : ''}
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: FrontSide, toneMapped: false,
  });
}

/** The bore's tube: rings round the lane from a little outside one portal to a little outside the other, its floor just
 *  under the lane, rock pushed out by noise (more in the hollow), turned to face in. */
function tubeGeometry(t: Track, rb: Ribbon, moon: Moon): BufferGeometry {
  const span = boreSpan(t)!, n = t.n, lip = 4, pos: number[] = [], col: number[] = [], glow: number[] = [], opens: number[] = [], idx: number[] = [];
  const count = (span.i1 - span.i0 + n) % n, rings: number[] = [];
  for (let k = -lip; k <= count + lip; k += 2) rings.push(k);
  const bore0 = moon.tube[span.i0]!, bore1 = moon.tube[(span.i1 + n - 1) % n]!;
  const P = new Vector3();
  rings.forEach((k) => {
    const i = (span.i0 + k + n) % n, rad = moon.tube[i]! || (k < 0 ? bore0 : bore1), half = t.half[i]!;
    const open = Math.max(0, Math.min(1, (rad - bore0) / (BORE.hollow - bore0))), c = rad - BORE.floor;
    for (let s = 0; s <= SEG; s++) {
      const a = (s / SEG) * Math.PI * 2;
      laneAt(rb, i, rad * Math.sin(a), c - rad * Math.cos(a), P);
      const n1 = noise3(P.x * 0.045, P.y * 0.045, P.z * 0.045), n2 = noise3(P.x * 0.14 + 7, P.y * 0.14, P.z * 0.14);
      // rock pushed out (never in over the lane), more in the hollow; the seam round the ring meets itself
      const out = rad * ((0.03 + 0.1 * open) * n1 + 0.025 * n2);
      const r2 = rad + out;
      laneAt(rb, i, r2 * Math.sin(a), c - r2 * Math.cos(a), P);
      pos.push(P.x, P.y, P.z);
      // basalt, lighter in the bands the noise picks out
      const k2 = 0.13 + 0.12 * n1 + 0.06 * n2;
      col.push(k2 * 0.96, k2 * 0.97, k2 * 1.02);
      // the lane's teal wash on the floor under it, and crystal veins in the hollow's walls
      const lat = r2 * Math.sin(a), up = c - r2 * Math.cos(a);
      // the lane's teal on the floor under it and the rock low beside its rails
      const edge = Math.abs(lat) - half, wash = (up < 1 ? Math.max(0, 1 - Math.abs(lat) / (half + 9)) * 0.35 : 0) + (up < 10 ? Math.max(0, 1 - Math.abs(edge - 6) / 12) * (1 - up / 10) * 0.3 : 0);
      glow.push(0.006 * wash, 0.05 * wash, 0.055 * wash);
      opens.push(open);
    }
  });
  const row = SEG + 1;
  for (let r = 0; r < rings.length - 1; r++) for (let s = 0; s < SEG; s++) {
    const a = r * row + s, b = a + 1, c2 = a + row, d = c2 + 1;
    idx.push(a, c2, b, b, c2, d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aCol', new BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('aGlow', new BufferAttribute(new Float32Array(glow), 3));
  g.setAttribute('aOpen', new BufferAttribute(new Float32Array(opens), 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  // faces inward: the normal at a floor point should point up, toward the lane
  const ny = g.getAttribute('normal').getY(0);
  if (ny < 0) {
    for (let k = 0; k < idx.length; k += 3) { const x = idx[k + 1]!; idx[k + 1] = idx[k + 2]!; idx[k + 2] = x; }
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

/** The moon: a ball of cratered rock, the surface kept smooth round each portal so its lip meets the hole. */
function moonGeometry(moon: Moon, rnd: () => number): BufferGeometry {
  const g = mergeVertices(new IcosahedronGeometry(1, 32).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.getAttribute('position') as BufferAttribute, col = new Float32Array(p.count * 3);
  const craters = Array.from({ length: 46 }, () => {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    return { d: new Vector3(s * Math.cos(th), u, s * Math.sin(th)), r: 0.05 + rnd() * rnd() * 0.28, deep: 0.5 + rnd() * 0.6 };
  });
  const portals = moon.portals.map((q) => ({ d: new Vector3(q.x - moon.x, q.y - moon.y, q.z - moon.z).normalize(), r: q.r / moon.r }));
  const D = new Vector3();
  for (let k = 0; k < p.count; k++) {
    D.fromBufferAttribute(p, k).normalize();
    let h = 0, dark = 0;
    for (const c of craters) {
      const a = Math.acos(Math.max(-1, Math.min(1, D.dot(c.d)))) / c.r;
      if (a > 1.4) continue;
      // a bowl with a raised rim
      h += a < 1 ? -(1 - a * a) * c.deep * c.r * 0.5 : Math.exp(-((a - 1.05) ** 2) / 0.02) * c.r * 0.12;
      if (a < 1) dark += (1 - a) * 0.5;
    }
    h += (noise3(D.x * 6, D.y * 6, D.z * 6) - 0.5) * 0.03 + (noise3(D.x * 19, D.y * 19, D.z * 19) - 0.5) * 0.012;
    // smooth round the portals
    let calm = 1;
    for (const q of portals) calm = Math.min(calm, Math.max(0, Math.min(1, (Math.acos(Math.max(-1, Math.min(1, D.dot(q.d)))) - q.r * 1.1) / (q.r * 1.6))));
    h *= calm;
    p.setXYZ(k, D.x * moon.r * (1 + h), D.y * moon.r * (1 + h), D.z * moon.r * (1 + h));
    const m = noise3(D.x * 2.2 + 3, D.y * 2.2, D.z * 2.2), v = 0.24 + 0.16 * m - 0.1 * Math.min(1, dark);
    col.set([v * 1.02, v, v * 0.97], k * 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.translate(moon.x, moon.y, moon.z);
  return g;
}

/** A column of crystal standing on the lane from the floor to the roof: slim at the lane, flaring into the rock. */
/** How much of the crystal's colour a pillar's body takes: darker than the veins, so its lit edges carry it. */
const PILLAR_BODY = 0.35;
function pillarGeometry(height: number, r: number, rnd: () => number): BufferGeometry {
  const prof: Vector2[] = [];
  const at = [-BORE.floor - 3, -1, 0, 7, 16, height * 0.3, height * 0.55, height * 0.8, height + 4];
  const w = [r * 1.7, r * 1.1, r, r, r * 1.08, r * 1.5, r * 1.9, r * 2.4, r * 3.2];
  at.forEach((y, k) => prof.push(new Vector2(w[k]! * (0.94 + rnd() * 0.12), y)));
  const g = new LatheGeometry(prof, 9, rnd() * Math.PI).toNonIndexed();
  g.computeVertexNormals();
  const p = g.getAttribute('position') as BufferAttribute, col = new Float32Array(p.count * 3), glow = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) {
    const y = p.getY(k), band = Math.max(0, 1 - Math.abs(y - 3) / 6), f = 0.85 + 0.3 * noise3(p.getX(k) * 0.4, y * 0.15, p.getZ(k) * 0.4);
    col.set([CRYSTAL.r * f * PILLAR_BODY, CRYSTAL.g * f * PILLAR_BODY, CRYSTAL.b * f * PILLAR_BODY], k * 3);
    glow.set([CRYSTAL_GLOW.r + CRYSTAL_BAND.r * band, CRYSTAL_GLOW.g + CRYSTAL_BAND.g * band, CRYSTAL_GLOW.b + CRYSTAL_BAND.b * band], k * 3);
  }
  g.setAttribute('aCol', new BufferAttribute(col, 3));
  g.setAttribute('aGlow', new BufferAttribute(glow, 3));
  g.setAttribute('aOpen', new BufferAttribute(new Float32Array(p.count), 1));
  return g;
}

export class MoonMarks {
  readonly root = new Group();
  /** The racers' lights, where they are (world units); those not in use sit far below. */
  private readonly ships = Array.from({ length: 8 }, () => new Vector3(0, -1e5, 0));
  private glints: Points | null = null;
  private glintBase: Float32Array | null = null;
  private glintPhase: Float32Array | null = null;
  private time = 0;
  private tick = 0;

  constructor(t: Track, glow: Texture, rb: Ribbon = new Ribbon(t)) {
    const moon = moonOf(t);
    if (!moon) return;
    const rnd = rng(t.def.seed ^ 0x3007);
    // the ball, its holes cut where the portals are
    // not in the haze: the race's fog would eat a ball this big down to the patch round the portal
    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0.02, envMapIntensity: 0.35, fog: false });
    const holes = moon.portals.map((q) => new Vector3(q.x, q.y, q.z));
    const radii = moon.portals.map((q) => q.r);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uHole = { value: holes };
      shader.uniforms.uHoleR = { value: radii };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMoonW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMoonW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      // grain on the dust; on the night side a little of the nebula's light from above (so the craters keep their
      // shape), the sun's rim round the edge, and the lane's teal spilling out round each portal
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vMoonW;\nuniform vec3 uHole[2];\nuniform float uHoleR[2];\n${NOISE}`)
        .replace('void main() {', `void main() {
  float spill = 0.0;
  for (int k = 0; k < 2; k++) { float d = distance(vMoonW, uHole[k]); if (d < uHoleR[k]) discard; spill += 1.0 - smoothstep(uHoleR[k], uHoleR[k] * 1.7, d); }
  float grain = vnoise(vMoonW * 0.11) * 0.6 + vnoise(vMoonW * 0.47 + 3.0) * 0.4;`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 0.72 + 0.56 * grain;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${night(MOON_NIGHT)}\n  totalEmissiveRadiance += vec3(0.012, 0.1, 0.11) * spill;`);
    };
    mat.customProgramCacheKey = () => 'moon-ball';
    const ball = new Mesh(moonGeometry(moon, rnd), mat);
    ball.receiveShadow = true;
    this.root.add(ball);
    // the tube and the pillars, lit by the racers
    const cave = caveMaterial(this.ships, { amb: 0.05, grain: 1, bump: 1.6, veins: true });
    const tube = new Mesh(tubeGeometry(t, rb, moon), cave);
    tube.frustumCulled = false;
    this.root.add(tube);
    if (t.pillars.length) {
      const parts = t.pillars.map((k) => {
        const rad = moon.tube[k.i]! || BORE.hollow, g = pillarGeometry(2 * rad - BORE.floor, k.r, rnd);
        const p = place(t, k.i, k.lat);
        O.position.set(p.x, 0, p.z); O.rotation.set(0, 0, 0); O.scale.setScalar(1);
        rb.standAt(O, k.i, k.lat).updateMatrix();
        return g.applyMatrix4(O.matrix);
      });
      const pm = new Mesh(mergeGeometries(parts)!, caveMaterial(this.ships, { amb: 0.05, grain: 0.15, bump: 0.2, veins: false, crystal: true }));
      pm.frustumCulled = false;
      this.root.add(pm);
    }
    // boulders round each portal, where the lane's lip meets the hole
    const rock = new MeshStandardMaterial({ color: 0x5d5853, roughness: 0.95, metalness: 0.02, flatShading: true });
    rock.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${night(0.4)}`);
    };
    rock.customProgramCacheKey = () => 'moon-boulder';
    const boulder = new IcosahedronGeometry(1, 1);
    const bp = boulder.getAttribute('position') as BufferAttribute;
    for (let k = 0; k < bp.count; k++) { V.fromBufferAttribute(bp, k); V.multiplyScalar(0.8 + 0.4 * noise3(V.x * 2, V.y * 2, V.z * 2)); bp.setXYZ(k, V.x, V.y, V.z); }
    boulder.computeVertexNormals();
    const per = 22, rocks = new InstancedMesh(boulder, rock, per * 2);
    const M = new Matrix4(), N = new Vector3(), T1 = new Vector3(), T2 = new Vector3();
    moon.portals.forEach((q, j) => {
      N.set(q.x - moon.x, q.y - moon.y, q.z - moon.z).normalize();
      T1.set(0, 1, 0).cross(N).normalize(); T2.copy(N).cross(T1);
      for (let k = 0; k < per; k++) {
        const a = (k / per) * Math.PI * 2 + rnd() * 0.2, d = q.r * (0.98 + rnd() * 0.3), s = 2.5 + rnd() * rnd() * 7;
        O.position.set(q.x, q.y, q.z).addScaledVector(T1, Math.cos(a) * d).addScaledVector(T2, Math.sin(a) * d).addScaledVector(N, s * 0.2);
        O.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
        O.scale.set(s, s * (0.6 + rnd() * 0.4), s);
        O.updateMatrix();
        M.copy(O.matrix);
        rocks.setMatrixAt(j * per + k, M);
      }
    });
    rocks.castShadow = true;
    this.root.add(rocks);
    // glints: crystal in the walls catching the light
    const gp: number[] = [], base: number[] = [];
    const span = boreSpan(t)!, count = (span.i1 - span.i0 + t.n) % t.n;
    for (let k = 0; k < 300; k++) {
      const i = (span.i0 + Math.floor(rnd() * count)) % t.n, rad = moon.tube[i]!, open = (rad - moon.tube[span.i0]!) / (BORE.hollow - moon.tube[span.i0]!);
      if (rnd() > 0.25 + open) continue;
      const a = 0.5 + rnd() * (Math.PI * 2 - 1), r2 = rad * 0.97;
      laneAt(rb, i, r2 * Math.sin(a), rad - BORE.floor - r2 * Math.cos(a), V);
      gp.push(V.x, V.y, V.z);
      const b = 0.5 + rnd() * 0.8;
      base.push(CRYSTAL.r * b, CRYSTAL.g * b, CRYSTAL.b * b * 1.1);
    }
    const gg = new BufferGeometry();
    gg.setAttribute('position', new BufferAttribute(new Float32Array(gp), 3));
    const gc = new BufferAttribute(new Float32Array(base), 3);
    gc.setUsage(DynamicDrawUsage);
    gg.setAttribute('color', gc);
    this.glints = new Points(gg, new PointsMaterial({ map: glow, size: 1.8, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.glints.frustumCulled = false;
    this.glintBase = new Float32Array(base);
    this.glintPhase = Float32Array.from({ length: base.length / 3 }, () => rnd() * 100);
    this.root.add(this.glints);
  }

  /** The racers where they are drawn (lifted), up to eight; `dt` 0 holds the glints still (reduced motion). */
  update(ships: ReadonlyArray<{ x: number; y: number; z: number }>, dt: number): void {
    for (let k = 0; k < 8; k++) {
      const s = ships[k];
      if (s) this.ships[k]!.set(s.x, s.y + 2.5, s.z); else this.ships[k]!.set(0, -1e5, 0);
    }
    const g = this.glints;
    if (!g || dt <= 0) return;
    this.time += dt;
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 1 / 15;
    const c = g.geometry.getAttribute('color') as BufferAttribute, base = this.glintBase!, ph = this.glintPhase!;
    for (let k = 0; k < ph.length; k++) {
      const f = 0.45 + 0.55 * Math.max(0, Math.sin(this.time * 2.3 + ph[k]!)) ** 6 * 2.2;
      c.setXYZ(k, base[k * 3]! * f, base[k * 3 + 1]! * f, base[k * 3 + 2]! * f);
    }
    c.needsUpdate = true;
  }
}

/** A soft cloud, white in the red channel: fractal noise inside a round falloff. */
function cloudTexture(seed: number): CanvasTexture {
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!, img = x.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = (i + 0.5) / S - 0.5, v = (j + 0.5) / S - 0.5, r = Math.hypot(u, v) * 2;
    let n = 0, a = 0.5, f = 3;
    for (let o = 0; o < 4; o++) { n += a * noise3(u * f + seed, v * f, o * 3.1); a *= 0.5; f *= 2.1; }
    const k = Math.max(0, Math.min(1, (1 - r) * 1.6)) ** 1.6 * Math.max(0, Math.min(1, (n - 0.28) * 2.2));
    const o2 = (j * S + i) * 4;
    img.data[o2] = img.data[o2 + 1] = img.data[o2 + 2] = Math.round(k * 255);
    img.data[o2 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return new CanvasTexture(c);
}

export class GasMarks {
  readonly root = new Group();

  /** `tint`: the sky's two nebula colours, so the banks are of the cloud round the track. */
  constructor(t: Track, rb: Ribbon, tint: readonly [Color, Color]) {
    if (!t.gas.some((v) => v)) return;
    const rnd = rng(t.def.seed ^ 0x6a5);
    const pos: number[] = [], size: number[] = [], col: number[] = [], rot: number[] = [];
    const runs: Array<[number, number]> = [];
    for (let i = 0; i < t.n; i++) if (t.gas[i] && !t.gas[(i + t.n - 1) % t.n]) { let j = i; while (t.gas[j % t.n] && j < i + t.n) j++; runs.push([i, j - i]); }
    const C = new Color();
    for (const [i0, len] of runs) {
      const pad = Math.round(30 / (t.len / t.n)), count = Math.round((len * (t.len / t.n)) / 8);
      for (let k = 0; k < count; k++) {
        const i = (i0 - pad + Math.floor(rnd() * (len + 2 * pad)) + t.n) % t.n, half = t.half[i]!;
        // beside the lane at any height, or over it well above the racers
        const over = rnd() < 0.3, side = rnd() < 0.5 ? -1 : 1;
        const lat = over ? (rnd() - 0.5) * (half * 2 + 40) : side * (half + 14 + rnd() * 90), up = over ? 18 + rnd() * 30 : -30 + rnd() * 55;
        laneAt(rb, i, lat, up, V);
        pos.push(V.x, V.y, V.z);
        size.push(over ? 40 + rnd() * 50 : 30 + rnd() * 70);
        C.copy(tint[0]).lerp(tint[1], rnd()).multiplyScalar(0.5 + rnd() * 0.5);
        // never red: a warm cloud leans to violet
        if (C.r > C.b) C.b = C.r;
        col.push(C.r, C.g, C.b);
        rot.push(rnd() * Math.PI * 2);
      }
    }
    const g = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('uv', quad.getAttribute('uv'));
    g.setAttribute('iPos', new InstancedBufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('iSize', new InstancedBufferAttribute(new Float32Array(size), 1));
    g.setAttribute('iTint', new InstancedBufferAttribute(new Float32Array(col), 3));
    g.setAttribute('iRot', new InstancedBufferAttribute(new Float32Array(rot), 1));
    g.instanceCount = size.length;
    const mat = new ShaderMaterial({
      uniforms: { uTex: { value: cloudTexture(t.def.seed % 97) } },
      vertexShader: /* glsl */ `
        attribute vec3 iPos;
        attribute float iSize;
        attribute vec3 iTint;
        attribute float iRot;
        varying vec2 vUv;
        varying vec3 vTint;
        varying float vA;
        void main() {
          vec4 mv = viewMatrix * vec4(iPos, 1.0);
          float c = cos(iRot), s = sin(iRot);
          mv.xy += mat2(c, s, -s, c) * position.xy * iSize;
          float d = -mv.z;
          // gone as the camera comes close (no wall of cloud in its face), and far out
          vA = smoothstep(iSize * 0.25, iSize * 0.9, d) * (1.0 - smoothstep(600.0, 900.0, d));
          vUv = uv;
          vTint = iTint;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying vec2 vUv;
        varying vec3 vTint;
        varying float vA;
        void main() {
          float a = texture2D(uTex, vUv).r * vA * 0.55;
          gl_FragColor = vec4(vTint * a, a);
        }`,
      transparent: true, depthWrite: false, toneMapped: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    });
    const m = new Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 2;
    this.root.add(m);
  }
}
