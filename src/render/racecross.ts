import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, Object3D, Points, PointsMaterial, type Texture, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FREIGHT } from '../content/race';
import { freighterAt, place, type Track, type TrackCross } from '../sim/race/track';
import { haulerModel } from './monuments';
import { GOLD, TEAL } from './racetrack';
import type { KitParts } from './racekit';
import { Ribbon } from './ribbon';

// ── Lantern Mile: the freighter crossings and the lanterns ─────────────────
// (docs/RACE.md "Freighters".) A freighter comes down out of the traffic above onto the lane, crosses it nose first and
// dives away under the far side; the next one comes back the other way. All of them are one hauler drawn as instances
// (a draw a material for every crossing together). At each crossing: gold beacons either side that blink while one is
// coming or on the lane (caution), dashed gold lines across the lane where it crosses, and a row of teal lamps out along
// the freighter lane that run in toward the lane ahead of the next one (information: which side it comes from). None of
// it is red: red is a hit.

const additive = (color: Color): MeshBasicMaterial =>
  new MeshBasicMaterial({ color, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, forceSinglePass: true });

/** How far past the lane's edge a freighter is drawn; past it, it is high above or deep below and out of sight. */
const DRAWN = 90;
/** The dive off the lane: height (up coming in, down going out) for the units past the edge, squared. */
const DIVE = 0.02;
/** The freighter lane's lamps: how far out they run, and the gap between them. */
const RUN = { out: 66, every: 6 } as const;

const M = new Matrix4(), O = new Object3D(), P = new Vector3();
/** A freighter's hazard lamps on the unit hauler (render/monuments.ts haulerModel, nose +X). */
const HAZARD: ReadonlyArray<readonly [number, number, number]> = [[0.58, 0.14, 0], [-0.52, 0.11, 0], [0, 0.11, 0.2], [0, 0.11, -0.2], [-0.25, 0.11, 0.2], [-0.25, 0.11, -0.2]];

/** A freighter's place off the middle of the lane: its height (coming in from above, going out below) and its pitch. */
function dive(lat: number, dir: number, half: number): { y: number; pitch: number } {
  const past = Math.max(0, Math.abs(lat) - half - 2), coming = lat * dir < 0;
  return { y: (coming ? 1 : -1) * DIVE * past * past, pitch: -Math.atan(2 * DIVE * past) };
}

export class CrossMarks {
  readonly root = new Object3D();
  private readonly ships: InstancedMesh[] = [];
  private readonly parts: Matrix4[] = [];
  private readonly beacons: Points | null = null;
  /** Each freighter's hazard lamps (gold): nose and tail blinking, either side of its cargo in turn. */
  private readonly lamps: Points | null = null;
  private readonly gold = GOLD.clone().multiplyScalar(1.5);
  private readonly teal = TEAL.clone().multiplyScalar(0.5);

  constructor(private readonly track: Track, glow: Texture, private readonly rb: Ribbon = new Ribbon(track)) {
    const t = track;
    if (!t.crossers.length) return;
    // the hauler, once per material, three instances a crossing (the one on the lane and the ones either side of it)
    const model = haulerModel();
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      const im = new InstancedMesh(m.geometry, m.material as Material, t.crossers.length * 3);
      im.frustumCulled = false;
      im.castShadow = true;
      this.ships.push(im);
      this.parts.push(m.matrixWorld.clone());
      this.root.add(im);
    });
    const lg0 = new BufferGeometry(), per = t.crossers.length * 3 * HAZARD.length;
    lg0.setAttribute('position', new BufferAttribute(new Float32Array(per * 3), 3));
    lg0.setAttribute('color', new BufferAttribute(new Float32Array(per * 3), 3));
    this.lamps = new Points(lg0, new PointsMaterial({ map: glow, size: 2.6, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.lamps.frustumCulled = false;
    this.root.add(this.lamps);
    // the beacons (two a side, on posts' height), then the lamps out along the freighter lane
    const pos: number[] = [];
    for (const c of t.crossers) {
      const h = t.half[c.i]!;
      for (const s of [-1, 1]) for (const a of [-FREIGHT.beam - 1.5, FREIGHT.beam + 1.5]) this.at(c.i, a, s * (h + 1.6), 2.6).toArray(pos, pos.length);
    }
    for (const c of t.crossers) {
      const h = t.half[c.i]!;
      for (const s of [-1, 1]) for (let d = 4; d <= RUN.out; d += RUN.every) this.at(c.i, 0, s * (h + d), -0.4).toArray(pos, pos.length);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(pos.length), 3));
    this.beacons = new Points(g, new PointsMaterial({ map: glow, size: 2.2, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.beacons.frustumCulled = false;
    this.root.add(this.beacons);
    // dashed gold lines across the lane either side of where they cross, just over it
    const quads: number[] = [], idx: number[] = [];
    for (const c of t.crossers) {
      const h = t.half[c.i]!;
      for (const a of [-FREIGHT.beam, FREIGHT.beam]) for (let x = -h + 0.5; x < h - 0.5; x += 2.6) {
        const b = quads.length / 3;
        for (const [u, v] of [[x, a - 0.2], [x + 1.6, a - 0.2], [x + 1.6, a + 0.2], [x, a + 0.2]] as const) this.at(c.i, v, u, 0.06).toArray(quads, quads.length);
        idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      }
    }
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(new Float32Array(quads), 3));
    lg.setIndex(idx);
    const lines = new Mesh(lg, Object.assign(additive(GOLD.clone().multiplyScalar(0.7)), { side: 2 }));
    lines.frustumCulled = false;
    this.root.add(lines);
  }

  /** A point `along` units down the lane from sample i, `lat` across it, `up` over it. */
  private at(i: number, along: number, lat: number, up: number): Vector3 {
    const t = this.track, step = t.len / t.n, j = (i + Math.round(along / step) + t.n) % t.n, p = place(t, i, lat);
    const x = p.x + t.tx[i]! * along, z = p.z + t.tz[i]! * along;
    return this.rb.pointAt(P.set(x, up, z), j, lat).clone();
  }

  update(clock: number): void {
    const t = this.track;
    if (!t.crossers.length) return;
    let n = 0;
    const lp = this.lamps!.geometry.getAttribute('position') as BufferAttribute, lc = this.lamps!.geometry.getAttribute('color') as BufferAttribute;
    const lpa = lp.array as Float32Array, lca = lc.array as Float32Array, on = Math.sin(clock * 9) > 0 ? 1 : 0.15;
    t.crossers.forEach((c) => {
      const half = t.half[c.i]!;
      // the freighter on its pass now, the last one going away and the next one coming in
      for (const dk of [-1, 0, 1]) {
        const lat = this.latOf(c, half, clock, dk);
        if (lat === null) continue;
        const { lat: x, dir } = lat, d = dive(x, dir, half);
        const p = place(t, c.i, x);
        this.rb.pointAt(P.set(p.x, 0.6 + d.y, p.z), c.i, Math.max(-half, Math.min(half, x)));
        O.position.copy(P);
        O.rotation.set(0, Math.atan2(-(t.tx[c.i]! * dir), -t.tz[c.i]! * dir), d.pitch, 'YZX');
        O.scale.set(FREIGHT.len, FREIGHT.len * 1.5, FREIGHT.len * 1.2);
        O.updateMatrix();
        this.ships.forEach((im, k) => im.setMatrixAt(n, M.multiplyMatrices(O.matrix, this.parts[k]!)));
        HAZARD.forEach((h, q) => {
          const j = n * HAZARD.length + q;
          P.set(h[0], h[1], h[2]).applyMatrix4(O.matrix).toArray(lpa, j * 3);
          const v = q < 2 ? on : 1 - on * 0.85;
          lca[j * 3] = this.gold.r * v; lca[j * 3 + 1] = this.gold.g * v; lca[j * 3 + 2] = this.gold.b * v;
        });
        n++;
      }
    });
    for (const im of this.ships) { im.count = n; im.instanceMatrix.needsUpdate = true; }
    this.lamps!.geometry.setDrawRange(0, n * HAZARD.length);
    lp.needsUpdate = lc.needsUpdate = true;
    // the beacons blink while one is coming (FREIGHT.warn) or on the lane; the lane's lamps run in ahead of the next
    if (!this.beacons) return;
    const col = this.beacons.geometry.getAttribute('color') as BufferAttribute, a = col.array as Float32Array;
    let k = 0;
    const blink = Math.sin(clock * 14) > 0 ? 1 : 0.2;
    for (const c of t.crossers) {
      const f = freighterAt(c, t.half[c.i]!, clock), on = f.moving && Math.abs(f.lat) < t.half[c.i]! + FREIGHT.len / 2;
      const soon = !f.moving && f.next < FREIGHT.warn;
      const lit = on || soon || (f.moving && f.lat * f.dir < 0 && Math.abs(f.lat) < t.half[c.i]! + FREIGHT.speed * FREIGHT.warn);
      for (let q = 0; q < 4; q++, k++) {
        const v = lit ? blink : 0.12;
        a[k * 3] = this.gold.r * v; a[k * 3 + 1] = this.gold.g * v; a[k * 3 + 2] = this.gold.b * v;
      }
    }
    for (const c of t.crossers) {
      // the side the next one comes in from (while one is on its pass, the side it came from)
      const f = freighterAt(c, t.half[c.i]!, clock), side = -f.dir;
      for (const s of [-1, 1]) for (let d = 4; d <= RUN.out; d += RUN.every, k++) {
        const chase = s === side ? Math.max(0, Math.cos((d / RUN.out) * 6 + clock * 9)) ** 6 : 0;
        const v = 0.35 + 1.4 * chase;
        a[k * 3] = this.teal.r * v; a[k * 3 + 1] = this.teal.g * v; a[k * 3 + 2] = this.teal.b * v;
      }
    }
    col.needsUpdate = true;
  }

  /** Where freighter `dk` passes from now (0 the one on its pass, -1 the last, 1 the next), if it is near enough to see. */
  private latOf(c: TrackCross, half: number, clock: number, dk: number): { lat: number; dir: 1 | -1 } | null {
    const span = half + FREIGHT.reach, v = clock + c.phase, k = Math.floor(v / c.period) + dk, u = v - k * c.period;
    const dir: 1 | -1 = (k % 2 === 0) !== !!c.flip ? 1 : -1, lat = dir * (-span + FREIGHT.speed * u);
    return Math.abs(lat) > half + DRAWN ? null : { lat, dir };
  }
}

/** Lantern Mile's lanterns: a post each side every `lanterns` units, an arm over the edge and a lantern on it. */
export class LanternMarks {
  readonly root = new Object3D();
  private readonly glow: Points | null = null;
  private readonly base: Float32Array = new Float32Array(0);
  private time = 0;

  constructor(track: Track, glowTex: Texture, kit: KitParts, rb: Ribbon = new Ribbon(track)) {
    const t = track, every = t.def.lanterns;
    if (!every) return;
    const step = t.len / t.n, gap = Math.max(1, Math.round(every / step)), spots: Array<{ i: number; lat: number; s: number }> = [];
    for (let i = 0; i < t.n; i += gap) {
      if (t.warp[i]) continue;
      for (const s of [-1, 1]) if (t.open[i] !== s) spots.push({ i, lat: s * (t.half[i]! + 3.2), s });
    }
    // the post, its arm out over the edge, and the lantern's hook and hood over the flame, one shape in the kit's metal
    const post = new BoxGeometry(0.28, 5.2, 0.28).translate(0, 2.2, 0);
    const arm = new BoxGeometry(0.16, 0.16, 1.9).translate(0, 4.7, -0.95);
    const hook = new BoxGeometry(0.08, 0.35, 0.08).translate(0, 4.45, -1.8);
    const hood = new BoxGeometry(0.7, 0.12, 0.7).translate(0, 4.25, -1.8);
    const shape = mergeGeometries([post, arm, hook, hood].map((g) => g.toNonIndexed()))!;
    const posts = new InstancedMesh(shape, kit.body, Math.max(1, spots.length));
    posts.count = spots.length;
    posts.frustumCulled = false;
    posts.castShadow = true;
    const lp = new Float32Array(spots.length * 3);
    spots.forEach((sp, k) => {
      const p = place(t, sp.i, sp.lat);
      // the arm reaches in toward the lane: -Z of the post faces the middle
      O.position.set(p.x, -0.2, p.z);
      O.rotation.set(0, Math.atan2(-t.tz[sp.i]!, t.tx[sp.i]!) + (sp.s > 0 ? 0 : Math.PI), 0);
      O.scale.setScalar(1);
      rb.standAt(O, sp.i, sp.lat).updateMatrix();
      posts.setMatrixAt(k, O.matrix);
      const q = place(t, sp.i, sp.s * (t.half[sp.i]! + 1.4));
      rb.pointAt(P.set(q.x, 3.85, q.z), sp.i, sp.s * (t.half[sp.i]! + 1.4)).toArray(lp, k * 3);
    });
    this.root.add(posts);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(lp, 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(lp.length), 3));
    this.glow = new Points(g, new PointsMaterial({ map: glowTex, size: 2.4, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.glow.frustumCulled = false;
    this.root.add(this.glow);
    // each lantern's own flame: a warm white, softer than the gold of a warning
    this.base = new Float32Array(spots.length);
    for (let k = 0; k < spots.length; k++) this.base[k] = (k * 0.6180339) % 1;
    this.update(0);
  }

  update(dt: number): void {
    if (!this.glow) return;
    this.time += dt;
    const col = this.glow.geometry.getAttribute('color') as BufferAttribute, a = col.array as Float32Array;
    for (let k = 0; k < this.base.length; k++) {
      const ph = this.base[k]! * 40, f = 0.85 + 0.1 * Math.sin(this.time * 7.3 + ph) + 0.05 * Math.sin(this.time * 17.1 + ph * 2.3);
      a[k * 3] = 1.55 * f; a[k * 3 + 1] = 1.2 * f; a[k * 3 + 2] = 0.82 * f;
    }
    col.needsUpdate = true;
  }
}
