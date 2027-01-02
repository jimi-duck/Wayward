import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, type Material, Mesh, InstancedMesh, MeshStandardMaterial, Object3D, Points, PointsMaterial, SRGBColorSpace, type Texture, Vector3,
} from 'three';
import { FENCE } from '../content/race';
import { fenceSide, place, type Track, type TrackFence } from '../sim/race/track';
import { metal } from './kit';
import { GOLD } from './racetrack';
import { Ribbon } from './ribbon';

// ── Wreck Field: the hangar and its bulkhead doors ─────────────────────────
// (docs/RACE.md "Wreck Field".) Where the lane runs inside the wreck (Track.hall): a rib over it every RIB units, hull
// plating between the ribs with plates missing (space shows through), the hangar's lamps on the ribs, a heavy frame
// where it goes in, and torn plates bent out round the breach where it comes out. All of it is three draws: the ribs,
// the plating, the lamps. The doors (fences with `door`) are slabs that drop across the shut half from the roof and
// rise back into it, gold and black hazard paint on their lower edge and gold lamps on the frame that flash while one
// is coming down (caution). None of it is solid in the race: the lane is the race.

const RIB = 12;
/** The hangar's size round the lane: its walls this far out past each edge, the roof this high, the deck this far under. */
const WALL = 2.2, ROOF = 12.5, FLOOR = -2.5;
/** How far up a door's slab lifts to be open (into the roof), and how fast the open one goes up after a switch. */
const LIFT = 11, RISE = 0.18;
/** Warm hangar lamps: not teal (information) or gold (caution), just light. */
const LAMP = [1.5, 1.3, 1.0] as const;

const P = new Vector3(), O = new Object3D(), UP = new Vector3();

/** Boxes in the lane's frame, merged: each from sample i0 to i1 along, l0 to l1 across, y0 to y1 up, lifted with the
 *  ribbon. Every face its own corners, so the normals stay flat. */
class Boxes {
  private readonly pos: number[] = [];
  constructor(private readonly t: Track, private readonly rb: Ribbon) {}

  private corner(i: number, lat: number, y: number, tilt = 0): [number, number, number] {
    const p = place(this.t, i, lat);
    this.rb.pointAt(P.set(p.x, y + tilt, p.z), i, lat);
    return [P.x, P.y, P.z];
  }

  /** `lean`: the top pushed out across by that much (a plate bent out at a breach), `sag` the far end dropped. */
  add(i0: number, i1: number, l0: number, l1: number, y0: number, y1: number, lean = 0, sag = 0): void {
    const n = this.t.n, a = ((i0 % n) + n) % n, b = ((i1 % n) + n) % n;
    const c = (i: number, l: number, y: number): [number, number, number] => {
      const up = (y - y0) / Math.max(1e-6, y1 - y0);
      return this.corner(i, l + lean * up, y, i === b ? -sag * up : 0);
    };
    const v = [
      c(a, l0, y0), c(a, l1, y0), c(a, l1, y1), c(a, l0, y1),
      c(b, l0, y0), c(b, l1, y0), c(b, l1, y1), c(b, l0, y1),
    ];
    this.faces(v);
  }

  /** A slab along the cross-section segment a to b ([across, up]), `w` thick toward the outside (away from the lane's
   *  middle, up at the height of `mid`), from sample i0 to i1. */
  slab(i0: number, i1: number, a: readonly [number, number], b: readonly [number, number], w: number, mid = 4): void {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    let nx = dy / l, ny = -dx / l;
    if (nx * ((a[0] + b[0]) / 2) + ny * ((a[1] + b[1]) / 2 - mid) < 0) { nx = -nx; ny = -ny; }
    const q: Array<[number, number]> = [a as [number, number], b as [number, number], [b[0] + nx * w, b[1] + ny * w], [a[0] + nx * w, a[1] + ny * w]];
    this.quad(i0, i1, q);
  }

  /** The general piece: a four-cornered cross-section ([across, up] each), swept from sample i0 to i1. */
  quad(i0: number, i1: number, q: ReadonlyArray<readonly [number, number]>, sag = 0): void {
    const n = this.t.n, a = ((i0 % n) + n) % n, b = ((i1 % n) + n) % n;
    const v = [...q.map(([l, y]) => this.corner(a, l, y)), ...q.map(([l, y]) => this.corner(b, l, y - sag))];
    this.faces(v);
  }

  private faces(v: Array<[number, number, number]>): void {
    const mid = [0, 1, 2].map((d) => v.reduce((a, x) => a + x[d]!, 0) / 8);
    for (const [p, q, r, s] of [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]] as const) {
      const A = v[p]!, B = v[q]!, C = v[r]!;
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const out = nx * ((A[0] + C[0]) / 2 - mid[0]!) + ny * ((A[1] + C[1]) / 2 - mid[1]!) + nz * ((A[2] + C[2]) / 2 - mid[2]!);
      for (const k of out >= 0 ? [p, q, r, p, r, s] : [p, r, q, p, s, r]) this.pos.push(...v[k]!);
    }
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.computeVertexNormals();
    return g;
  }
}

/** A door slab's paint: dark plate with panel lines, gold and black hazard stripes along its lower edge. */
function doorTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3a3532'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 2;
  for (const y of [60, 120, 180]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (const x of [64, 128, 192]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 200); g.stroke(); }
  // the stripes: the bottom fifth (uv v = 0 at the slab's foot)
  g.save(); g.beginPath(); g.rect(0, 205, 256, 51); g.clip();
  for (let x = -60; x < 300; x += 32) {
    g.fillStyle = '#b89c52';
    g.beginPath(); g.moveTo(x, 256); g.lineTo(x + 16, 256); g.lineTo(x + 16 + 51, 205); g.lineTo(x + 51, 205); g.closePath(); g.fill();
  }
  g.restore();
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 200, 256, 5);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export class HallMarks {
  readonly root = new Object3D();
  private readonly lamps: Points | null = null;
  private readonly flicker: number[] = [];
  private time = 0;

  constructor(track: Track, glow: Texture, body: Material, rb: Ribbon = new Ribbon(track)) {
    const t = track, n = t.n, step = t.len / n;
    let start = -1;
    for (let i = 0; i < n; i++) if (t.hall[i] === 1 && t.hall[(i + n - 1) % n] !== 1) { start = i; break; }
    if (start < 0) return;
    let len = 0;
    while (t.hall[(start + len) % n] === 1 && len < n) len++;
    const ribs = new Boxes(t, rb), plates = new Boxes(t, rb), lp: number[] = [];
    let seed = 0x3ec7;
    const rnd = (): number => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
    const every = Math.max(2, Math.round(RIB / step)), count = Math.floor(len / every);
    const at = (k: number): number => start + k * every;
    // the hull's cross-section round the lane: walls, shoulders sloping in to the roof, a deck under the lane
    const profile = (h: number): Array<readonly [number, number]> => [[-h, FLOOR], [-h, 7], [-h + 3.5, ROOF], [h - 3.5, ROOF], [h, 7], [h, FLOOR]];
    for (let k = 0; k <= count; k++) {
      const i = at(k) % n, h = t.half[i]! + WALL, heavy = k === 0 || k === count, w = heavy ? 2.6 : 1.1, d = heavy ? 2 : 1;
      const pr = profile(h);
      // the rib: a beam along each side of the cross-section but the deck, and a girder under the deck
      for (let s2 = 0; s2 < pr.length - 1; s2++) ribs.slab(i, i + d, pr[s2]!, pr[s2 + 1]!, w);
      ribs.slab(i, i + d, [-h, FLOOR - 0.2], [h, FLOOR - 0.2], 0.9, FLOOR + 6);
      // two lamps under the roof beam (the last rib, past the breach, is dark)
      if (k < count) for (const s2 of [-0.42, 0.42]) {
        const p = place(t, i, s2 * h);
        rb.pointAt(P.set(p.x, ROOF - 0.5, p.z), i, s2 * h).toArray(lp, lp.length);
        this.flicker.push(rnd() < 0.12 ? 1 + rnd() * 5 : 0);
      }
      if (k === count) break;
      // the plating to the next rib: each side of the cross-section in panels, the deck too; a panel is gone here and
      // there, more of them toward the breach
      const j0 = i + d, j1 = at(k + 1), worn = 0.12 + 0.32 * (k / count) ** 2;
      for (let s2 = 0; s2 < pr.length - 1; s2++) {
        const A = pr[s2]!, B = pr[s2 + 1]!, cut = s2 === 2 ? 3 : 2;
        for (let c = 0; c < cut; c++) {
          if (rnd() < worn * (s2 === 2 ? 1.4 : 1)) continue;
          const u0 = c / cut + 0.01, u1 = (c + 1) / cut - 0.01, bent = (rnd() - 0.5) * 0.35;
          const p0 = [A[0] + (B[0] - A[0]) * u0, A[1] + (B[1] - A[1]) * u0] as const, p1 = [A[0] + (B[0] - A[0]) * u1, A[1] + (B[1] - A[1]) * u1 + bent] as const;
          plates.slab(j0, j1, p0, p1, 0.4);
        }
      }
      for (let c = 0; c < 3; c++) {
        if (rnd() < worn * 0.8) continue;
        const l0 = -h + (2 * h * c) / 3 + 0.1, l1 = -h + (2 * h * (c + 1)) / 3 - 0.1;
        plates.slab(j0, j1, [l0, FLOOR], [l1, FLOOR], 0.35, FLOOR + 6);
      }
    }
    // the breach: plates torn and bent out round the way out, and a few loose ones drifting past it
    const e = at(count) % n, he = t.half[e]! + WALL;
    for (let k = 0; k < 10; k++) {
      const s2 = k % 2 ? 1 : -1, y0 = FLOOR + rnd() * 10, y1 = y0 + 3 + rnd() * 3, out = s2 * (3 + rnd() * 6), len2 = 2 + Math.floor(rnd() * 4);
      plates.quad(e + 2, e + 2 + len2, [[s2 * he, y0], [s2 * (he + 0.4), y0], [s2 * (he + 0.4) + out, y1], [s2 * he + out, y1]], 1 + rnd() * 3);
    }
    for (let k = 0; k < 5; k++) {
      const l = (rnd() - 0.5) * he * 1.6, i = e + 3 + Math.floor(rnd() * 6), y = ROOF + 0.5 + rnd() * 3;
      plates.quad(i, i + 2 + Math.floor(rnd() * 2), [[l, y], [l + 3 + rnd() * 3, y], [l + 3, y + 0.4], [l, y + 0.4]], -2 - rnd() * 3);
    }
    // the plating is the wreck's own hull: darker and more worn than the kit's frames
    const hull = metal({ tint: 0x3b3531, roughness: 0.9, metalness: 0.42, bump: 0.008, scale: 0.9 });
    const rm = new Mesh(ribs.geometry(), body), pm = new Mesh(plates.geometry(), hull);
    rm.frustumCulled = pm.frustumCulled = false;
    rm.receiveShadow = pm.receiveShadow = true;
    this.root.add(rm, pm);
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(new Float32Array(lp), 3));
    lg.setAttribute('color', new BufferAttribute(new Float32Array(lp.length), 3));
    this.lamps = new Points(lg, new PointsMaterial({ map: glow, size: 2.2, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.lamps.frustumCulled = false;
    this.root.add(this.lamps);
    this.update(0);
  }

  update(dt: number): void {
    if (!this.lamps) return;
    this.time += dt;
    const col = this.lamps.geometry.getAttribute('color') as BufferAttribute, a = col.array as Float32Array;
    this.flicker.forEach((f, k) => {
      // a few failing lamps stutter; the rest burn steady
      const on = f === 0 ? 1 : Math.sin(this.time * (7 + f) + f * 3) > 0.35 || Math.sin(this.time * 1.3 + f) > 0.6 ? 1 : 0.15;
      a[k * 3] = LAMP[0] * on; a[k * 3 + 1] = LAMP[1] * on; a[k * 3 + 2] = LAMP[2] * on;
    });
    col.needsUpdate = true;
  }
}

export class DoorMarks {
  readonly root = new Object3D();
  private readonly doors: Array<{ f: TrackFence; base: Vector3[]; up: Vector3; turn: number; half: number; lift: [number, number] }> = [];
  private readonly slabs: InstancedMesh | null = null;
  private readonly lamps: Points | null = null;
  private readonly gold = GOLD.clone();

  constructor(private readonly track: Track, glow: Texture, body: Material, rb: Ribbon = new Ribbon(track)) {
    const t = track, doors = t.fences.filter((f) => f.door);
    if (!doors.length) return;
    const frames = new Boxes(t, rb), lp: number[] = [];
    for (const f of doors) {
      const i = f.i, h = t.half[i]! + WALL;
      // the door's own frame: heavy posts and a lintel round the lane, a slot over it for the slabs
      for (const s of [-1, 1]) frames.add(i - 1, i + 1, s * (h - 0.3), s * (h + 2.2), -2.5, ROOF + 1);
      frames.add(i - 1, i + 1, -h - 2.2, h + 2.2, ROOF - 1.4, ROOF + 1.6);
      for (const s of [-1, 1]) {
        const p = place(t, i, s * (h - 0.6));
        rb.pointAt(P.set(p.x, ROOF - 2.2, p.z), i, s * (h - 0.6)).toArray(lp, lp.length);
        const q = place(t, i, s * (h - 0.6));
        rb.pointAt(P.set(q.x, 1.2, q.z), i, s * (h - 0.6)).toArray(lp, lp.length);
      }
      // each half's slab stands over the middle of its half, at the lane (y 0 its foot)
      const base = [-1, 1].map((s) => {
        const lat = s * (t.half[i]! + 0.6) / 2, p = place(t, i, lat);
        return rb.pointAt(new Vector3(p.x, 0, p.z), i, lat);
      });
      rb.up(t.x[i]!, t.z[i]!, i, UP);
      this.doors.push({ f, base, up: UP.clone(), turn: Math.atan2(-t.tz[i]!, t.tx[i]!), half: t.half[i]! + 0.6, lift: [LIFT, LIFT] });
    }
    const fm = new Mesh(frames.geometry(), body);
    fm.frustumCulled = false;
    fm.receiveShadow = true;
    this.root.add(fm);
    // the slabs: a unit box, its foot at y 0, scaled to each half (as wide as the half, 0.9 thick, up to the lintel)
    const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    // a little of its own paint showing even in the hangar's dark, so a shut door reads as a door, stripes and all
    const tex = doorTexture();
    const paint = new MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x5a5a5a, roughness: 0.78, metalness: 0.35 });
    this.slabs = new InstancedMesh(box, paint, doors.length * 2);
    this.slabs.frustumCulled = false;
    this.slabs.castShadow = true;
    this.root.add(this.slabs);
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(new Float32Array(lp), 3));
    lg.setAttribute('color', new BufferAttribute(new Float32Array(lp.length), 3));
    this.lamps = new Points(lg, new PointsMaterial({ map: glow, size: 2.6, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.lamps.frustumCulled = false;
    this.root.add(this.lamps);
    this.update(0, 0);
  }

  update(clock: number, dt: number): void {
    if (!this.slabs || !this.lamps) return;
    const lc = this.lamps.geometry.getAttribute('color') as BufferAttribute, la = lc.array as Float32Array, g = this.gold;
    this.doors.forEach((d, k) => {
      const { side, left } = fenceSide(d.f, clock), warn = left < FENCE.warn;
      [-1, 1].forEach((s, n) => {
        // shut: down on the lane. The one about to shut comes down over the warning, reaching the lane as it switches;
        // the one opening goes up quickly after.
        const want = s === side ? 0 : warn ? LIFT * (left / FENCE.warn) : LIFT;
        const cur = d.lift[n]!;
        d.lift[n] = want < cur ? want : Math.min(want, cur + (LIFT / RISE) * Math.max(dt, 1 / 60));
        O.position.copy(d.base[n]!).addScaledVector(d.up, d.lift[n]!);
        O.rotation.set(0, d.turn, 0);
        O.scale.set(0.9, ROOF - 1.4, d.half);
        O.updateMatrix();
        this.slabs!.setMatrixAt(k * 2 + n, O.matrix);
        // the frame's lamps on that side: steady gold while shut, flashing while one comes down, dim while open
        const closing = warn && s !== side, v = s === side ? 0.9 : closing ? (Math.sin(clock * 30) > 0 ? 1.8 : 0.15) : 0.12;
        for (const m of [k * 4 + n * 2, k * 4 + n * 2 + 1]) { la[m * 3] = g.r * v; la[m * 3 + 1] = g.g * v; la[m * 3 + 2] = g.b * v; }
      });
    });
    this.slabs.instanceMatrix.needsUpdate = true;
    lc.needsUpdate = true;
  }
}
