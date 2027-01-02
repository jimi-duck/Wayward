import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  Matrix4, Mesh, MeshStandardMaterial, Object3D, Points, PointsMaterial, ShaderMaterial, Sprite, SpriteMaterial, type Texture, Vector2, Vector3,
} from 'three';
import { MOVER } from '../content/race';
import { moverAt, place, type Track, type TrackMover } from '../sim/race/track';
import { night, noise3, rng } from './racedeep';
import { Ribbon } from './ribbon';

// ── the Deep's moving hazards: Thren Reef's tendrils and Comet Tail's ice ─────────────────────────
// (docs/RACE.md "Thren Reef", "Comet Tail".) A tendril grows from the reef under the lane and sways through it, passing
// the lane where the race has it (moverAt), its tip curling over; the reef itself is clumps of spines below and
// beside the lane, glowing at their tips. A lump of comet ice drifts across the lane where the race has it, with the
// lumps before and after it in its stream drawn too, so they come and go out in the dark rather than pop. A track with
// a long boost strip has its comet: the head off behind the strip's start, its tail streaming down over it.

const V = new Vector3(), P = new Vector3(), Q = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), M = new Matrix4(), O = new Object3D();

/** A tendril: its root this far under the lane, its tip this far over it; its radius at the root, at the lane and at
 *  the tip (the race's is TrackMover.r at the lane). */
export const TENDRIL = { depth: 30, above: 20, root: 3.6, tip: 0.5 } as const;
/** The Thren glow: a violet, never red or teal. */
const GLOW = new Color(0.55, 0.22, 0.85);

/** Adds the reef's glow (per vertex, `aGlow` 0..1) and the night side's light to a standard material. */
function reefMaterial(o: { color: number; key: string; instanced?: boolean }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: o.color, roughness: 0.86, metalness: 0.02, envMapIntensity: 0.3 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${night(0.35, 0.08)}\n  totalEmissiveRadiance += vec3(${GLOW.r.toFixed(2)}, ${GLOW.g.toFixed(2)}, ${GLOW.b.toFixed(2)}) * vGlow * 0.9;`);
  };
  m.customProgramCacheKey = () => o.key;
  return m;
}

/** A tendril along +Y from its root: it meets the lane at y = TENDRIL.depth and curls over toward +Z above it, a
 *  glowing band every few units over the lane and its tip lit. */
function tendrilGeometry(r: number): BufferGeometry {
  const sides = 8, rings = 22, L = TENDRIL.depth + TENDRIL.above, pos: number[] = [], nrm: number[] = [], glow: number[] = [], idx: number[] = [];
  for (let k = 0; k <= rings; k++) {
    const y = (k / rings) * L, over = Math.max(0, y - TENDRIL.depth) / TENDRIL.above;
    // ribbed, like a stalk of kelp grown hard
    const rad = (y < TENDRIL.depth ? TENDRIL.root + (r - TENDRIL.root) * (y / TENDRIL.depth) : r + (TENDRIL.tip - r) * over) * (1 + 0.1 * Math.sin(y * 1.4));
    const cz = over * over * 5;
    const band = y > TENDRIL.depth - 8 ? Math.max(0, 1 - Math.abs((((y - TENDRIL.depth + 8) % 4.5) + 4.5) % 4.5 - 2.25) / 0.6) * 0.8 : 0;
    const g = Math.max(band, Math.max(0, over - 0.75) * 4);
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      pos.push(c * rad, y, cz + sn * rad);
      V.set(c, 0.15, sn).normalize();
      nrm.push(V.x, V.y, V.z);
      glow.push(g);
      if (k < rings && s < sides) { const o = k * (sides + 1) + s; idx.push(o, o + sides + 1, o + 1, o + 1, o + sides + 1, o + sides + 2); }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
  geo.setAttribute('aGlow', new Float32BufferAttribute(glow, 1));
  geo.setIndex(idx);
  return geo;
}

/** A spine of the reef: a cone from its foot (y 0) to a lit tip (y 1). */
function spineGeometry(): BufferGeometry {
  const g = new ConeGeometry(1, 1, 6, 3).translate(0, 0.5, 0).toNonIndexed();
  const p = g.getAttribute('position') as BufferAttribute, glow = new Float32Array(p.count);
  for (let k = 0; k < p.count; k++) glow[k] = Math.max(0, p.getY(k) - 0.75) * 1.6;
  g.setAttribute('aGlow', new BufferAttribute(glow, 1));
  g.computeVertexNormals();
  return g;
}

/** Thren Reef's tendrils and the reef round the lane. */
export class ReefMarks {
  readonly root = new Group();
  private readonly tendrils: InstancedMesh | null = null;
  private readonly sway: TrackMover[];

  constructor(private readonly track: Track, private readonly rb: Ribbon = new Ribbon(track)) {
    const t = track;
    this.sway = t.movers.filter((m) => m.kind === 'sway' && !m.look);
    if (!this.sway.length) return;
    const r = Math.max(...this.sway.map((m) => m.r));
    this.tendrils = new InstancedMesh(tendrilGeometry(r), reefMaterial({ color: 0x2e2234, key: 'reef-tendril' }), this.sway.length);
    this.tendrils.frustumCulled = false;
    this.tendrils.castShadow = true;
    this.root.add(this.tendrils);
    this.update(0);
    // the reef: clumps of spines under and beside the lane, clear of it everywhere round the lap
    const rnd = rng(t.def.seed ^ 0x5eef), feet: Array<[number, number, number, number]> = [], step = t.len / t.n;
    const clear = (x: number, z: number, room: number): boolean => {
      for (let i = 0; i < t.n; i += 3) if (Math.hypot(x - t.x[i]!, z - t.z[i]!) < t.half[i]! + room) return false;
      return true;
    };
    for (let along = 0; along < t.len; along += 26) {
      const i = Math.floor(along / step) % t.n;
      for (const side of [-1, 1]) {
        if (rnd() < 0.3) continue;
        const lat = side * (t.half[i]! + 12 + rnd() * rnd() * 70), p = place(t, i, lat);
        if (!clear(p.x, p.z, 10)) continue;
        feet.push([p.x, t.y[i]! - 6 - rnd() * 22, p.z, rnd()]);
      }
    }
    const per = 5, spines = new InstancedMesh(spineGeometry(), reefMaterial({ color: 0xc9b8a8, key: 'reef-spine' }), feet.length * per);
    const bone = new Color(0xb9ab9c), dusk = new Color(0x5a4266), c = new Color();
    let k = 0;
    for (const [x, y, z, s] of feet) {
      const big = 0.6 + s * 1.2;
      for (let j = 0; j < per; j++) {
        const h = (8 + rnd() * 22) * big, w = (1 + rnd() * 1.6) * big;
        O.position.set(x + (rnd() - 0.5) * 6 * big, y, z + (rnd() - 0.5) * 6 * big);
        O.rotation.set((rnd() - 0.5) * 0.9, rnd() * 6.3, (rnd() - 0.5) * 0.9);
        O.scale.set(w, h, w);
        O.updateMatrix();
        spines.setMatrixAt(k, O.matrix);
        spines.setColorAt(k, c.copy(bone).lerp(dusk, rnd() * 0.6));
        k++;
      }
    }
    spines.frustumCulled = false;
    this.root.add(spines);
  }

  /** The tendrils where the race has them at `clock`. */
  update(clock: number): void {
    if (!this.tendrils) return;
    const t = this.track;
    this.sway.forEach((m, k) => {
      const lat = moverAt(m, t.half[m.i]!, clock), q = place(t, m.i, m.off), c = place(t, m.i, lat);
      // root under the lane below its middle of sway, the stalk leaning out to where the race has it at the lane
      const root = this.rb.pointAt(P.set(q.x, -TENDRIL.depth, q.z), m.i, m.off), cross = this.rb.pointAt(Q.set(c.x, 0, c.z), m.i, lat);
      Y.subVectors(cross, root).divideScalar(TENDRIL.depth);
      X.set(t.tx[m.i]!, 0, t.tz[m.i]!);
      V.copy(Y).normalize();
      X.addScaledVector(V, -X.dot(V)).normalize();
      Z.crossVectors(X, V).normalize();
      // the tip curls toward the way it is swinging
      if (dsway(m, clock) < 0) Z.negate();
      M.makeBasis(X, Y, Z).setPosition(root);
      this.tendrils!.setMatrixAt(k, M);
    });
    this.tendrils.instanceMatrix.needsUpdate = true;
  }
}

/** Which way a sway mover is swinging at `clock` (the sign of its speed across the lane). */
function dsway(m: TrackMover, clock: number): number {
  const u = (clock + m.phase) / m.period;
  return Math.cos((u - Math.floor(u)) * Math.PI * 2) * m.amp;
}

/** Comet Tail's drifting ice, and its comet. */
export class CometMarks {
  readonly root = new Group();
  private readonly ice: InstancedMesh | null = null;
  private readonly drift: TrackMover[];
  private readonly spin: Float32Array;
  private dust: Points | null = null;
  private dustBase: Float32Array | null = null;
  private readonly axis = new Vector3();
  private readonly head = new Vector3();
  private dustLen = 1;
  private time = 0;

  constructor(private readonly track: Track, glow: Texture, private readonly rb: Ribbon = new Ribbon(track)) {
    const t = track;
    this.drift = t.movers.filter((m) => m.kind === 'drift');
    const rnd = rng(t.def.seed ^ 0xc0e7);
    this.spin = new Float32Array(this.drift.length * 3 * 3).map(() => (rnd() - 0.5) * 1.6);
    if (this.drift.length) {
      const g = new IcosahedronGeometry(1, 2), p = g.getAttribute('position') as BufferAttribute;
      for (let k = 0; k < p.count; k++) { V.fromBufferAttribute(p, k); V.multiplyScalar(0.72 + 0.4 * noise3(V.x * 1.7 + 3, V.y * 1.7, V.z * 1.7) + 0.12 * noise3(V.x * 4.3, V.y * 4.3 + 5, V.z * 4.3)); p.setXYZ(k, V.x, V.y, V.z); }
      g.computeVertexNormals();
      const mat = new MeshStandardMaterial({ color: 0x8fa4b4, roughness: 0.55, metalness: 0.02, flatShading: true, envMapIntensity: 0.4 });
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${night(0.22, 0.12)}`);
      };
      mat.customProgramCacheKey = () => 'comet-ice';
      this.ice = new InstancedMesh(g, mat, this.drift.length * 3);
      this.ice.frustumCulled = false;
      this.ice.castShadow = true;
      this.root.add(this.ice);
    }
    // the comet: behind the start of the longest strip (the tail's stream), its tail streaming down over it
    let best = -1, bestLen = 0;
    t.strips.forEach((s, k) => { const len = ((s.i1 - s.i0 + t.n) % t.n) * (t.len / t.n); if (len > bestLen) { bestLen = len; best = k; } });
    if (best >= 0 && bestLen >= 200 && this.drift.length) this.comet(t.strips[best]!, bestLen, glow, rnd);
    this.update(0, 0);
  }

  private comet(s: Track['strips'][number], len: number, glow: Texture, rnd: () => number): void {
    const t = this.track, a = s.i0, b = s.i1;
    this.axis.set(t.x[b]! - t.x[a]!, 0, t.z[b]! - t.z[a]!).normalize();
    const side = new Vector3(-this.axis.z, 0, this.axis.x);
    // the head: far back along the stream and up, a little off to one side
    const head = new Vector3(t.x[a]!, t.y[a]! + 140, t.z[a]!).addScaledVector(this.axis, -520).addScaledVector(side, 90);
    const coma = new Sprite(new SpriteMaterial({ map: glow, color: new Color(0.55, 0.75, 0.95), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    coma.position.copy(head); coma.scale.setScalar(260);
    const core = new Sprite(coma.material.clone()); core.material.color.setRGB(1.1, 1.15, 1.2); core.position.copy(head); core.scale.setScalar(70);
    // two tails, as a real comet has: a broad pale one of dust, curving down and away, and a thin blue one of gas
    // running straight. Each is a ribbon turned about its own line to face the camera (so it reads as a soft plume
    // from any side), brightest down its middle and near the head.
    const tail = len + 900, segs = 32, uv = new Float32Array((segs + 1) * 4), idx: number[] = [];
    for (let k = 0; k <= segs; k++) {
      uv.set([k / segs, -1, k / segs, 1], k * 4);
      if (k < segs) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    }
    const ribbon = new BufferGeometry();
    ribbon.setAttribute('position', new BufferAttribute(new Float32Array((segs + 1) * 6), 3));
    ribbon.setAttribute('aUV', new BufferAttribute(uv, 2));
    ribbon.setIndex(idx);
    const down = new Vector3(0, -1, 0);
    const tails: [Color, number, number, number, number, Vector3][] = [
      // colour, strength, radius at the head, radius at the end, length, bend (how far the end curves off)
      [new Color(0.8, 0.75, 0.66), 0.65, 16, 250, tail, down.clone().multiplyScalar(170).addScaledVector(side, 140)],
      [new Color(0.36, 0.62, 1.0), 0.5, 7, 60, tail * 1.15, down.clone().multiplyScalar(60)],
    ];
    const meshes = tails.map(([col, k, r0, r1, l, bend]) => {
      const m = new Mesh(ribbon, new ShaderMaterial({
        uniforms: {
          uCol: { value: col }, uK: { value: k }, uHead: { value: head.clone() }, uAxis: { value: this.axis.clone() },
          uLen: { value: l }, uR: { value: new Vector2(r0, r1) }, uBend: { value: bend },
        },
        vertexShader: /* glsl */ `
          uniform vec3 uHead, uAxis, uBend; uniform float uLen; uniform vec2 uR;
          attribute vec2 aUV; varying vec2 vUV;
          void main() {
            vUV = aUV;
            float u = aUV.x;
            vec3 p = uHead + uAxis * u * uLen + uBend * u * u;
            vec3 dir = normalize(uAxis * uLen + uBend * 2.0 * u);
            vec3 across = normalize(cross(dir, cameraPosition - p));
            gl_Position = projectionMatrix * viewMatrix * vec4(p + across * aUV.y * mix(uR.x, uR.y, u), 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uCol; uniform float uK; varying vec2 vUV;
          void main() {
            float a = exp(-vUV.y * vUV.y * 4.0) * smoothstep(0.0, 0.03, vUV.x) * pow(max(1.0 - vUV.x, 0.0), 1.6) * uK;
            gl_FragColor = vec4(uCol * a, a);
          }`,
        transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
      }));
      m.frustumCulled = false;
      m.renderOrder = 2;
      return m;
    });
    // dust streaming down the tail past the lane: each mote's share of the way down it, and where it sits across it
    const n = 420, base = new Float32Array(n * 4), pos = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const u = rnd(), r = 20 + 170 * Math.sqrt(rnd()), ang = rnd() * Math.PI * 2;
      V.copy(side).multiplyScalar(Math.cos(ang) * r);
      base.set([u, V.x, Math.sin(ang) * r * 0.6, V.z], k * 4);
    }
    this.head.copy(head);
    const dg = new BufferGeometry();
    dg.setAttribute('position', new BufferAttribute(pos, 3));
    this.dust = new Points(dg, new PointsMaterial({ map: glow, color: new Color(0.42, 0.52, 0.66), size: 1.3, sizeAttenuation: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    this.dust.frustumCulled = false;
    this.dustBase = base;
    this.root.add(...meshes, coma, core, this.dust);
    this.dustLen = tail;
  }

  /** The ice where the race has it at `clock`, and the tail's dust moved on by `dt`. */
  update(clock: number, dt: number): void {
    const t = this.track;
    if (this.ice) {
      let k = 0;
      this.drift.forEach((m) => {
        const half = t.half[m.i]!, span = half + MOVER.edge, lat = moverAt(m, half, clock), dir = m.off < 0 ? -1 : 1;
        // this lump, the one before it (still out past the far edge... coming) and the one after (gone out past it)
        for (const c of [-1, 0, 1]) {
          const l = lat + c * dir * 2 * span, p = place(t, m.i, l);
          O.position.set(p.x, m.r * 0.55, p.z);
          O.rotation.set(clock * this.spin[k * 3]!, clock * this.spin[k * 3 + 1]!, clock * this.spin[k * 3 + 2]!);
          O.scale.setScalar(m.r * 1.12);
          O.updateMatrix();
          this.rb.pointAt(O.position, m.i, l);
          O.updateMatrix();
          this.ice!.setMatrixAt(k++, O.matrix);
        }
      });
      this.ice.instanceMatrix.needsUpdate = true;
    }
    if (this.dust && this.dustBase) {
      this.time += dt;
      const pos = this.dust.geometry.getAttribute('position') as BufferAttribute, arr = pos.array as Float32Array, base = this.dustBase, L = this.dustLen;
      for (let k = 0, j = 0; k < arr.length; k += 3, j += 4) {
        // each mote slides down the tail, spreading and sinking a little as it goes, and comes round again from the head
        const d = (base[j]! * L + this.time * 70) % L, f = 0.2 + (0.8 * d) / L;
        arr[k] = this.head.x + this.axis.x * d + base[j + 1]! * f;
        arr[k + 1] = this.head.y - (d / L) * 120 + base[j + 2]! * f;
        arr[k + 2] = this.head.z + this.axis.z * d + base[j + 3]! * f;
      }
      pos.needsUpdate = true;
    }
  }
}
