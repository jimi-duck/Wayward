import { BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3, type Group, type Material, type Scene } from 'three';
import { instancedCaster } from './casters';

// ── a hull breaks in two ──────────────────────────────────────────────────
// A fighter killed outright does not vanish into the fireball: its hull parts across the middle, and the two halves
// drift apart, tumbling and charred, burning at the break, until each goes up a couple of seconds later. The halves are
// the hull's own model cut once per model (cached), drawn as one-hull InstancedMeshes on the fleet's own materials, so
// no new shader program is ever linked mid-fight. Lit slits and windows (MeshBasicMaterial) go dark with the hull.
// None on the calm effects (reduced motion, the Low and Phone tiers): render/sector.ts decides.

/** At most this many broken hulls at once; a kill past it explodes as before. */
const MAX = 3;
/** Seconds the halves drift before each goes up. */
export const BREAK_LIFE = 2.4;
/** The halves' char: the instance colour (the fleet's soot), near black. */
const CHAR = new Color(0.32, 0.3, 0.29);

interface Half { ims: InstancedMesh[]; pos: Vector3; vel: Vector3; axis: Vector3; rate: number; q: Quaternion; }
interface Break { halves: [Half, Half]; age: number; scale: number; key: object; burnT: number }

export interface BreakFx {
  /** Sparks and fire from the torn edge: a small burst at a point. */
  burn(x: number, y: number, z: number, size: number): void;
  /** Each half's end: a small explosion. */
  pop(x: number, y: number, z: number, size: number): void;
}

/** Splits non-lamp parts of a model at x = cut (model space, nose +X): the aft half and the fore half, per part. */
export function splitModel(root: Group): { parts: Array<{ fore: BufferGeometry; aft: BufferGeometry; mat: Material }>; cut: number } {
  const meshes = (root.children as Mesh[]).filter((m) => m.isMesh && !(m.material instanceof MeshBasicMaterial));
  let lo = Infinity, hi = -Infinity;
  for (const m of meshes) { m.geometry.computeBoundingBox(); lo = Math.min(lo, m.geometry.boundingBox!.min.x); hi = Math.max(hi, m.geometry.boundingBox!.max.x); }
  // a touch forward of the middle: the heavier aft half carries the drives
  const cut = lo + (hi - lo) * 0.55;
  const parts = meshes.map((m) => {
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const pos = g.attributes.position!;
    const names = Object.keys(g.attributes);
    const fore: number[] = [], aft: number[] = [];
    for (let t = 0; t < pos.count; t += 3) {
      const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
      (cx >= cut ? fore : aft).push(t);
    }
    const take = (tris: number[]): BufferGeometry => {
      const out = new BufferGeometry();
      for (const n of names) {
        const a = g.attributes[n]!, size = a.itemSize, src = a.array as ArrayLike<number>;
        const arr = new (src.constructor as Float32ArrayConstructor)(tris.length * 3 * size);
        let o = 0;
        for (const t of tris) for (let v = 0; v < 3; v++) for (let c = 0; c < size; c++) arr[o++] = src[(t + v) * size + c]!;
        out.setAttribute(n, new BufferAttribute(arr, size, a.normalized));
      }
      return out;
    };
    return { fore: take(fore), aft: take(aft), mat: m.material as Material };
  }).filter((p) => p.fore.attributes.position!.count > 0 || p.aft.attributes.position!.count > 0);
  return { parts, cut };
}

export class HullBreaks {
  private readonly cache = new WeakMap<Group, ReturnType<typeof splitModel>>();
  private readonly live: Break[] = [];
  private readonly spare = new Map<object, Break[]>();
  private readonly m = new Matrix4();
  private readonly s = new Vector3();
  private readonly dq = new Quaternion();

  constructor(private readonly scene: Scene) {}

  /** How many are breaking now (for the tests and the bench). */
  get count(): number { return this.live.length; }

  /**
   * Break a hull: `root` its model (cached by it), `pose` where it was drawn last (unit model scaled by `scale`), `vel` its
   * velocity. False when too many are already breaking.
   */
  spawn(root: Group, pose: Matrix4, scale: number, vel: Vector3, rnd: () => number): boolean {
    if (this.live.length >= MAX) return false;
    let split = this.cache.get(root);
    if (!split) { split = splitModel(root); this.cache.set(root, split); }
    if (!split.parts.length) return false;
    const b = this.spare.get(root)?.pop() ?? this.make(root, split);
    const pos = new Vector3(), q = new Quaternion();
    pose.decompose(pos, q, this.s);
    // the hull's own nose, in the world: the halves part along it
    const nose = new Vector3(1, 0, 0).applyQuaternion(q);
    b.halves.forEach((h, i) => {
      const dir = i === 0 ? 1 : -1;
      h.pos.copy(pos).addScaledVector(nose, dir * scale * 0.12);
      h.q.copy(q);
      h.vel.copy(vel).multiplyScalar(0.55).addScaledVector(nose, dir * (1.6 + rnd() * 1.4) * Math.max(1, scale * 0.5));
      h.vel.y += (rnd() - 0.5) * 0.8;
      h.axis.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      h.rate = (0.5 + rnd() * 0.9) * (i === 0 ? 1 : -1);
      for (const im of h.ims) { im.visible = true; this.scene.add(im); }
    });
    b.age = 0; b.scale = scale; b.burnT = 0;
    this.live.push(b);
    this.place(b);
    return true;
  }

  update(dt: number, fx: BreakFx | null): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i]!;
      b.age += dt;
      for (const h of b.halves) {
        h.pos.addScaledVector(h.vel, dt);
        h.vel.multiplyScalar(Math.max(0, 1 - 0.25 * dt));
        h.q.premultiply(this.dq.setFromAxisAngle(h.axis, h.rate * dt));
      }
      // the torn edges burn, less as they cool
      if ((b.burnT -= dt) <= 0 && fx) {
        b.burnT = 0.12 + b.age * 0.05;
        for (const h of b.halves) fx.burn(h.pos.x, h.pos.y, h.pos.z, b.scale * 0.35 * (1 - b.age / BREAK_LIFE * 0.6));
      }
      if (b.age >= BREAK_LIFE) {
        if (fx) b.halves.forEach((h, k) => fx.pop(h.pos.x, h.pos.y, h.pos.z, b.scale * (k === 0 ? 0.32 : 0.42)));
        for (const h of b.halves) for (const im of h.ims) { im.visible = false; this.scene.remove(im); }
        this.live.splice(i, 1);
        const list = this.spare.get(b.key) ?? [];
        list.push(b);
        this.spare.set(b.key, list);
        continue;
      }
      this.place(b);
    }
  }

  /** Every part of a broken hull, for warming the programs with the fleet's (they are the fleet's own, so this is a check). */
  private make(root: Group, split: ReturnType<typeof splitModel>): Break {
    const half = (which: 'fore' | 'aft'): Half => ({
      ims: split.parts.filter((p) => p[which].attributes.position!.count > 0).map((p) => {
        const im = new InstancedMesh(p[which], p.mat, 1);
        im.setColorAt(0, CHAR);
        im.frustumCulled = false;
        im.receiveShadow = true;
        instancedCaster(im);
        im.visible = false;
        return im;
      }),
      pos: new Vector3(), vel: new Vector3(), axis: new Vector3(0, 1, 0), rate: 0, q: new Quaternion(),
    });
    return { halves: [half('fore'), half('aft')], age: 0, scale: 1, key: root, burnT: 0 };
  }

  private place(b: Break): void {
    for (const h of b.halves) {
      this.m.compose(h.pos, h.q, this.s.setScalar(b.scale));
      for (const im of h.ims) { im.setMatrixAt(0, this.m); im.instanceMatrix.needsUpdate = true; }
    }
  }
}
