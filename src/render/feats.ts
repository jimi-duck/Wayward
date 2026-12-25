import { AdditiveBlending, BoxGeometry, BufferAttribute, Color, DynamicDrawUsage, Group, InstancedMesh, type Material, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, type Scene } from 'three';
import type { World } from '../sim/world';
import type { RingDef, TriDef } from '../content/feats';
import { featBearing, featDone } from '../content/feats';
import { ringAt, ringChunks, spotAt } from '../sim/feats';
import { Kit, metal } from './kit';

// ── feats: a hub's optional set pieces (sim/feats.ts) ─────────────────────
// A triangulation's three Warden posts, each throwing a faint teal bearing
// once she has flown past it, so the crossing shows on its own; the sealed
// cache where they cross. A dead gate's ring: two bands of the gate's own
// plating turning opposite ways round it, and the breaker's plate at the core.
// Teal is information (brand v1.1); nothing here is red, and the ring is
// wreckage, not a beacon.

const TEAL = new Color(0.3, 1.25, 1.4);
const POST_SCALE = 3.2, POST_Y = -4, CACHE_Y = -0.6, PLATE_Y = 0;

let featMats: Record<string, Material> | null = null;
function mats(): Record<string, Material> {
  if (featMats) return featMats;
  featMats = {
    hull: metal({ tint: 0x5a5f66, roughness: 0.55, metalness: 0.5, scale: 1.6, worn: 0.8 }),
    dark: metal({ tint: 0x34373c, roughness: 0.6, metalness: 0.45, scale: 1.8, worn: 0.8 }),
    // the Wardens' slate grey, worn to primer at the edges
    slate: metal({ tint: 0x55636a, roughness: 0.6, metalness: 0.3, scale: 1.2, painted: true, worn: 0.9 }),
    cold: metal({ tint: 0x2e2c2b, roughness: 0.82, metalness: 0.4, worn: 0.75, scale: 1.2 }),
    rust: metal({ tint: 0x4a3a30, roughness: 0.9, metalness: 0.3, worn: 1, scale: 1.3 }),
    lamp: new MeshBasicMaterial({ color: TEAL, toneMapped: false }),
    off: new MeshBasicMaterial({ color: new Color(0.02, 0.07, 0.08) }),
  };
  return featMats;
}

/** An old Warden listening post: a squat slate float, a lattice mast, a dish turned to its bearing, a slow teal lamp. */
function post(): Group {
  const k = new Kit();
  k.lathe('slate', [[0, -1.2], [0.7, -1.1], [1.1, -0.6], [1.15, 0.1], [0.8, 0.5], [0, 0.55]], [0, 0, 0], 16);
  k.ring('dark', 1.16, 0.08, [0, -0.2, 0], 'y', 16);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.pipeTo('hull', [Math.cos(a) * 0.4, 0.5, Math.sin(a) * 0.4], [Math.cos(a) * 0.08, 4.2, Math.sin(a) * 0.08], 0.05); }
  for (const y of [1.5, 2.6, 3.6]) k.ring('hull', 0.36 - y * 0.07, 0.03, [0, y, 0], 'y', 10);
  // the dish, on an arm, looking along +X (the bearing)
  k.pipeTo('hull', [0, 2.2, 0], [0.9, 2.4, 0], 0.05);
  k.lathe('dark', [[0, 0], [0.5, 0.08], [0.85, 0.3], [0.9, 0.34]], [1.05, 2.4, 0], 14);
  k.box('hull', [0.08, 0.08, 0.08], [1.05, 2.4, 0]);
  k.cyl('dark', 0.12, 0.14, 0.14, [0, 4.25, 0], 'y', 10);
  const g = k.build(mats(), 0.04);
  const lamp = new Mesh(new BoxGeometry(0.22, 0.22, 0.22), mats().lamp);
  lamp.position.set(0, 4.45, 0);
  g.add(lamp);
  g.userData.lamp = lamp;
  // big enough to pick out at a few hundred units: a post is the size of a small tug
  g.scale.setScalar(POST_SCALE);
  return g;
}

/** A thin bearing line on the plane, from a post along its heading: faint teal, additive, fading out at the far end. */
function bearingLine(len: number): Mesh {
  const geo = new PlaneGeometry(len, 0.3, 24, 1);
  geo.translate(len / 2, 0, 0);
  geo.rotateX(-Math.PI / 2);
  // fade in from the post and out past the crossing, so it reads as a bearing and not a wall
  const pos = geo.attributes.position!, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) / len, a = Math.min(1, u * 8) * Math.min(1, (1 - u) * 4); col.set([a, a, a], i * 3); }
  geo.setAttribute('color', new BufferAttribute(col, 3));
  const m = new Mesh(geo, new MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(0.4), vertexColors: true, transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  m.renderOrder = 5;
  return m;
}

/** A Warden cache: a sealed slate cylinder in a cradle, banded, with a hatch that stands open once she has it. */
function cache(): Group {
  const k = new Kit();
  k.cyl('slate', 1.4, 1.4, 4.2, [0, 0, 0], 'x', 18);
  for (const x of [-1.7, -0.5, 0.7, 1.8]) k.ring('dark', 1.42, 0.09, [x, 0, 0], 'x', 18);
  k.cyl('dark', 1.1, 1.3, 0.3, [-2.2, 0, 0], 'x', 18);
  k.cyl('dark', 1.1, 1.3, 0.3, [2.2, 0, 0], 'x', 18, false);
  for (const sx of [-1.3, 1.3]) { k.box('hull', [0.3, 0.3, 3.4], [sx, -1.4, 0]); k.box('hull', [0.3, 1.2, 0.3], [sx, -0.9, 1.4]); k.box('hull', [0.3, 1.2, 0.3], [sx, -0.9, -1.4]); }
  const g = k.build(mats(), 0.05);
  const hk = new Kit();
  hk.box('slate', [1.4, 0.12, 1.6], [0, 0, 0.8]);
  hk.box('dark', [1.2, 0.06, 0.2], [0, 0.06, 1.5]);
  const hatch = hk.build(mats(), 0);
  hatch.position.set(0, 1.38, -0.8);
  g.add(hatch);
  const lamp = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), mats().lamp);
  lamp.position.set(2.4, 0.9, 0);
  g.add(lamp);
  g.userData = { hatch, lamp };
  return g;
}

/** The breaker's plate at a dead gate's core: a heavy stamped plate torn off its housing, a cable trailing, one cold panel. */
function plate(): Group {
  const k = new Kit();
  k.box('cold', [3.2, 0.3, 2.2], [0, 0, 0], [0.2, 0, 0.1]);
  k.box('rust', [2.6, 0.08, 1.6], [0, 0.2, 0], [0.2, 0, 0.1]);
  for (const [x, z] of [[-1.4, -0.9], [1.4, -0.9], [-1.4, 0.9], [1.4, 0.9]] as const) k.cyl('dark', 0.12, 0.12, 0.4, [x, 0.1, z], 'y', 8);
  k.pipeTo('dark', [1.5, 0, 0.3], [3.6, -0.6, 1.4], 0.08);
  k.pipeTo('dark', [3.6, -0.6, 1.4], [4.6, -0.2, 2.9], 0.08);
  const g = k.build(mats(), 0.05);
  const lamp = new Mesh(new BoxGeometry(0.5, 0.04, 0.3), mats().lamp);
  lamp.position.set(-0.6, 0.3, 0.2);
  lamp.rotation.set(0.2, 0, 0.1);
  g.add(lamp);
  g.userData.lamp = lamp;
  return g;
}

interface TriView { posts: Group[]; lines: Mesh[]; cache: Group }
interface RingView { chunks: InstancedMesh; plate: Group; n: number }

export class FeatView {
  private readonly root = new Group();
  private readonly tris = new Map<string, TriView>();
  private readonly rings = new Map<string, RingView>();
  private readonly dummy = new Object3D();
  private time = 0;

  constructor(scene: Scene) {
    scene.add(this.root);
  }

  update(world: World, dt: number): void {
    this.time += dt;
    const list = world.bk && world.mode === 'breakout' ? world.feats.list() : [];
    for (const [id, v] of this.tris) { const on = list.some((f) => f.id === id); for (const o of [...v.posts, ...v.lines, v.cache]) o.visible = on && o.visible; if (!on) v.cache.visible = false; }
    for (const [id, v] of this.rings) { const on = list.some((f) => f.id === id); v.chunks.visible = v.plate.visible = on; }
    for (const f of list) {
      if (f.kind === 'triangulate') this.tri(world, f);
      else this.ring(world, f);
    }
  }

  private tri(w: World, f: TriDef): void {
    let v = this.tris.get(f.id);
    const at = spotAt(w, f.at);
    if (!v) {
      const posts = f.posts.map(() => post()), lines = f.posts.map((p) => { const a = spotAt(w, p); return bearingLine(Math.hypot(at.x - a.x, at.z - a.z) + 160); });
      v = { posts, lines, cache: cache() };
      for (const o of [...posts, ...lines, v.cache]) this.root.add(o);
      this.tris.set(f.id, v);
    }
    const done = w.flags.has(featDone(f.id));
    f.posts.forEach((p, i) => {
      const a = spotAt(w, p), g = v.posts[i]!, line = v.lines[i]!, heading = Math.atan2(-(at.z - a.z), at.x - a.x);
      const got = w.flags.has(featBearing(f.id, i));
      g.visible = true;
      g.position.set(a.x, POST_Y + 0.25 * Math.sin(this.time * 0.4 + i), a.z);
      g.rotation.set(0.05 * Math.sin(this.time * 0.3 + i), heading, 0);
      // the lamp blinks the post's call; once read, it holds steady
      (g.userData.lamp as Mesh).visible = got || Math.sin(this.time * 2.2 + i * 2.1) > 0.55;
      line.visible = got && !done;
      line.position.set(a.x, -0.5, a.z);
      line.rotation.y = heading;
    });
    const shown = f.posts.every((_, i) => w.flags.has(featBearing(f.id, i)));
    v.cache.visible = shown;
    v.cache.position.set(at.x, CACHE_Y + 0.2 * Math.sin(this.time * 0.5), at.z);
    v.cache.rotation.set(0.08, 0.6 + this.time * 0.02, 0.05);
    const u = v.cache.userData as { hatch: Group; lamp: Mesh };
    u.hatch.rotation.x = done ? -1.9 : 0;
    u.lamp.visible = !done && Math.sin(this.time * 3) > 0;
  }

  private ring(w: World, f: RingDef): void {
    const c = ringAt(w);
    let v = this.rings.get(f.id);
    if (!c) { if (v) v.chunks.visible = v.plate.visible = false; return; }
    const list = ringChunks(f, w.runTime, c.x, c.z);
    if (!v) {
      const m = mats();
      const chunks = new InstancedMesh(new BoxGeometry(1, 1, 1), m.hull, list.length);
      chunks.instanceMatrix.setUsage(DynamicDrawUsage);
      chunks.frustumCulled = false;
      v = { chunks, plate: plate(), n: list.length };
      this.root.add(chunks, v.plate);
      this.rings.set(f.id, v);
    }
    const d = this.dummy;
    list.forEach((k, i) => {
      // plates and spars of the gate's own skin, each its own shape, turning slowly as the band carries it
      const h = Math.sin(i * 91.7) * 4375.85, j = h - Math.floor(h);
      d.position.set(k.x, (j - 0.5) * 3, k.z);
      d.rotation.set(j * 6 + this.time * 0.1 * (j - 0.5), i * 1.3, j * 2.1);
      d.scale.set(3.2 * k.s * (0.6 + j), 0.6 + j * 0.9, 3.2 * k.s * (1.4 - j * 0.6));
      d.updateMatrix();
      v!.chunks.setMatrixAt(i, d.matrix);
    });
    v.chunks.count = Math.min(v.n, list.length);
    v.chunks.instanceMatrix.needsUpdate = true;
    v.chunks.visible = true;
    // the plate rides the core until she has it
    v.plate.visible = !w.flags.has(featDone(f.id));
    v.plate.position.set(c.x, PLATE_Y + 0.3 * Math.sin(this.time * 0.6), c.z);
    v.plate.rotation.y = this.time * 0.05;
    (v.plate.userData.lamp as Mesh).visible = Math.sin(this.time * 1.4) > -0.2;
  }
}
