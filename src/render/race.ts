import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, Object3D, OctahedronGeometry, PlaneGeometry, Points, PointsMaterial, RepeatWrapping, RingGeometry, Scene, Sprite, SpriteMaterial, SRGBColorSpace, type Texture, TorusGeometry, Vector3, type WebGLRenderer,
} from 'three';
import { duelShip, type DuelShip, type DuelShipId } from '../content/duel';
import { FENCE, ITEM, RACE_SHIPS } from '../content/race';
import { spawnAlien, type Alien, type Faction } from '../sim/enemies';
import type { Bulwark } from '../sim/field';
import { stage } from '../sim/race/drive';
import { fenceSide, place, type Track, type TrackFence } from '../sim/race/track';
import type { RaceEvent, RaceWorld } from '../sim/race/world';
import { Rng } from '../sim/rng';
import { newShip } from '../sim/ship';
import { hex } from '../ui/palette';
import { buildLane } from './breakout';
import { Sentinel, sentinelAt, SENTINEL_LINK_Y } from './sentinel';
import { buildStation, animateStation } from './stations';
import { CameraRig, type CameraSubject } from './camera';
import { EnemyView } from './enemies';
import { Environment } from './environment';
import { Effects, type RGB } from './fx';
import { Post } from './post';
import type { QualityTier } from './quality';
import { fitRenderer } from './renderer';
import { RockView } from './rocks';
import { skyFor } from './sky';
import { Streaks } from './streaks';
import { cloudTexture, glowTexture } from './textures';

// ── a race, drawn ──────────────────────────────────────────────────────────
// One scene from behind this device's own ship (docs/RACE.md). The ships are the factions' own hulls (EnemyView), under
// the game's sky, rock and post chain. The lane is marked, not walled: a faint teal edge line and a buoy light every few
// lengths each side, gold chevron boards on the outside of the bends (caution), teal rings round the lane where the
// checkpoints are, the start line a band of lights, teal chevrons on the boost strips. Nothing on the track is red: red
// stays for a hit.

const factionOf = (d: DuelShip): Faction => d.army;
const TINT: Record<Faction, RGB> = { gutter: [3, 1.6, 0.5], custody: [1.4, 2, 3], office: [3, 2.4, 0.8], voice: [0.8, 2.6, 1.4], thren: [2.6, 1, 2.6] };
const col = (name: string, k = 1): Color => new Color(hex(name)).multiplyScalar(k);
/** Past 1 for the bloom: the lane's lights are information (teal), the bends' boards caution (gold). */
const TEAL = col('teal', 1.6);
const GOLD = col('caution', 1.5);
const DRIFT_RGB: [RGB, RGB] = [[0.9, 2.4, 2.6], [1.3, 1.9, 3]];
/** The Sentinel fences' beams: caution, like the Duel's fence. */
const FENCE_RGB = col('caution', 2.2);

interface Pilot { ship: DuelShipId; alien: Alien; px: number; pz: number; ph: number; hitT: number; }

function makeAlien(id: DuelShipId, seat: number, rng: Rng): Alien {
  const d = duelShip(id);
  const a = spawnAlien(d.kind as Exclude<DuelShip['kind'], 'wayward'>, newShip(), 0, rng, { x: 0, y: 0, z: 0 }, { variant: d.kind });
  a.faction = factionOf(d);
  a.id = 80_000 + seat;
  a.cloak = 0; a.y = a.cruiseY = 0; a.r = d.r;
  return a;
}

/** A strip of quads along the line, `a` to `b` across the lane (right +), at height y. */
function ribbon(t: Track, a: (i: number) => number, b: (i: number) => number, y: number): BufferGeometry {
  const n = t.n, pos = new Float32Array((n + 1) * 2 * 3), uv = new Float32Array((n + 1) * 2 * 2), idx: number[] = [];
  for (let k = 0; k <= n; k++) {
    const i = k % n, p0 = place(t, i, a(i)), p1 = place(t, i, b(i));
    pos.set([p0.x, y, p0.z, p1.x, y, p1.z], k * 6);
    uv.set([0, k * (t.len / t.n) / 8, 1, k * (t.len / t.n) / 8], k * 4);
    // no lane through a warp
    if (k < n && !t.warp[i] && !t.warp[(i + 1) % n]) { const o = k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** White at one edge (u 0) fading to nothing at the other: the glow inside the lane's edges. */
function fadeTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 4;
  const g = c.getContext('2d')!, grad = g.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, '#5a5a5a'); grad.addColorStop(1, '#000000');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 4);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** A chevron on a transparent ground, for the bends' boards and the strips. */
function chevronTexture(rows: number): Texture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128 * rows;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  for (let r = 0; r < rows; r++) {
    const y = r * 128;
    g.beginPath();
    g.moveTo(24, y + 100); g.lineTo(64, y + 40); g.lineTo(104, y + 100); g.lineTo(84, y + 100); g.lineTo(64, y + 70); g.lineTo(44, y + 100);
    g.closePath(); g.fill();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  return tex;
}

/** The marks that make the lane: edges, buoys, boards, rings, the line and the strips. Built once from the track. */
class TrackMarks {
  readonly root = new Group();
  private readonly stripTex = chevronTexture(1);
  private readonly stripMats: MeshBasicMaterial[] = [];
  private readonly ringMats: MeshBasicMaterial[] = [];
  private readonly buoyMat: PointsMaterial;
  private t = 0;

  constructor(private readonly track: Track, glow: Texture) {
    const t = track;
    // the lane: a breath of fill, a glow fading in from each edge, then a thin edge line
    const fill = new MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(0.012), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide });
    const inner = new MeshBasicMaterial({ map: fadeTexture(), color: TEAL.clone().multiplyScalar(0.11), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide });
    const edge = new MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(0.42), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide });
    this.root.add(new Mesh(ribbon(t, (i) => -t.half[i]!, (i) => t.half[i]!, -0.7), fill));
    for (const s of [-1, 1]) {
      this.root.add(new Mesh(ribbon(t, (i) => s * t.half[i]!, (i) => s * (t.half[i]! - 7), -0.66), inner));
      this.root.add(new Mesh(ribbon(t, (i) => s * t.half[i]! - 0.3, (i) => s * t.half[i]! + 0.3, -0.62), edge));
    }
    // buoys: a light each side every 14 units
    const every = Math.max(1, Math.round(14 / (t.len / t.n))), pts: number[] = [];
    for (let i = 0; i < t.n; i += every) if (!t.warp[i]) for (const s of [-1, 1]) { const p = place(t, i, s * (t.half[i]! + 0.8)); pts.push(p.x, 0.2, p.z); }
    const bg = new BufferGeometry();
    bg.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3));
    this.buoyMat = new PointsMaterial({ map: glow, color: TEAL.clone().multiplyScalar(0.9), size: 1.5, sizeAttenuation: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
    this.root.add(new Points(bg, this.buoyMat));
    // the bends' boards: gold chevrons standing on the outside, facing the racer, pointing the way the lane turns
    const board = new MeshBasicMaterial({ map: chevronTexture(1), color: GOLD, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide });
    const boardGeo = new PlaneGeometry(3.2, 3.2);
    const spots: Matrix4[] = [];
    const o = new Object3D();
    const stepB = Math.max(1, Math.round(9 / (t.len / t.n)));
    for (let i = 0; i < t.n; i += stepB) {
      const b = t.bend[i]!;
      if (Math.abs(b) < 1 / 48) continue;
      const out = b > 0 ? -1 : 1; // a right-hander's outside is on the left
      const p = place(t, i, out * (t.half[i]! + 3.2));
      o.position.set(p.x, 1.1, p.z);
      // face back down the lane
      o.lookAt(p.x - t.tx[i]!, 1.1, p.z - t.tz[i]!);
      // the chevron points up in the texture: turn it to point the way the lane turns
      o.rotateZ(b > 0 ? -Math.PI / 2 : Math.PI / 2);
      o.updateMatrix();
      spots.push(o.matrix.clone());
    }
    if (spots.length) {
      const boards = new InstancedMesh(boardGeo, board, spots.length);
      spots.forEach((mm, k) => boards.setMatrixAt(k, mm));
      boards.frustumCulled = false;
      this.root.add(boards);
    }
    // the rings: a teal hoop round the lane at each checkpoint; the line's brighter, with a band of lights across
    t.rings.forEach((ri, k) => {
      const r = t.half[ri]! + 3.5;
      const mat = new MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(k === 0 ? 1.1 : 0.5), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
      this.ringMats.push(mat);
      const ring = new Mesh(new TorusGeometry(r, k === 0 ? 0.42 : 0.26, 6, 72), mat);
      ring.position.set(t.x[ri]!, 0, t.z[ri]!);
      ring.lookAt(t.x[ri]! + t.tx[ri]!, 0, t.z[ri]! + t.tz[ri]!);
      this.root.add(ring);
    });
    const lp: number[] = [];
    for (let a = -t.half[0]!; a <= t.half[0]!; a += 1.6) { const p = place(t, 0, a); lp.push(p.x, -0.5, p.z); }
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(new Float32Array(lp), 3));
    this.root.add(new Points(lg, new PointsMaterial({ map: glow, color: col('ink-hi', 1.4), size: 1.6, sizeAttenuation: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })));
    // boost strips: teal chevrons on the lane that run forward
    for (const sp of t.strips) {
      const mat = new MeshBasicMaterial({ map: this.stripTex.clone(), color: TEAL.clone().multiplyScalar(0.9), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide });
      const len = ((sp.i1 - sp.i0 + t.n) % t.n) * (t.len / t.n);
      mat.map!.repeat.set(1, Math.max(1, Math.round(len / sp.w)));
      this.stripMats.push(mat);
      // a ribbon only over the strip's samples
      const n = ((sp.i1 - sp.i0 + t.n) % t.n) + 1, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx: number[] = [];
      for (let k = 0; k < n; k++) {
        const i = (sp.i0 + k) % t.n, a = place(t, i, sp.off - sp.w / 2), b = place(t, i, sp.off + sp.w / 2);
        pos.set([a.x, -0.55, a.z, b.x, -0.55, b.z], k * 6);
        uv.set([0, -k / (n - 1), 1, -k / (n - 1)], k * 4);
        if (k < n - 1) { const oo = k * 2; idx.push(oo, oo + 1, oo + 2, oo + 1, oo + 3, oo + 2); }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(pos, 3));
      g.setAttribute('uv', new BufferAttribute(uv, 2));
      g.setIndex(idx);
      this.root.add(new Mesh(g, mat));
    }
  }

  update(dt: number): void {
    this.t += dt;
    for (const m of this.stripMats) if (m.map) m.map.offset.y = -(this.t * 1.6) % 1;
    // the buoys breathe, slowly, never a flicker
    this.buoyMat.size = 1.5 + 0.15 * Math.sin(this.t * 1.7);
  }
}

/** A web on the lane: rings and spokes, white on clear (tinted gold: it slows, it doesn't hurt). */
function webTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#ffffff'; g.lineWidth = 2.2;
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); g.stroke(); }
  for (const r of [14, 28, 42, 58]) {
    g.beginPath();
    for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI * 2, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r; if (k) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** A jump gate at each end of a warp: the game's ring standing across the lane, a turning skin in its throat and a soft
 *  glow, so it reads from down the lane. Flares when a ship goes through. */
class GateMarks {
  readonly root = new Group();
  private readonly skins: Mesh[] = [];
  private readonly mat = new MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(0.55), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide, opacity: 0.5 });
  private flare = 0;
  private t = 0;

  constructor(track: Track, glow: Texture) {
    for (const w of track.warps) for (const i of [w.i0, w.i1]) {
      const r = track.half[i]! + 2.5, g = new Group();
      const ring = buildLane();
      ring.scale.setScalar((r * 1.12) / 17.2);
      ring.rotation.z = -Math.PI / 2;
      const skin = new Mesh(new RingGeometry(0.4, r * 1.02, 48, 2).rotateY(Math.PI / 2), this.mat);
      skin.renderOrder = 2;
      this.skins.push(skin);
      const halo = new Sprite(new SpriteMaterial({ map: glow, color: TEAL.clone().multiplyScalar(0.6), transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.4 }));
      halo.scale.setScalar(r * 3.4);
      g.add(ring, skin, halo);
      // across the lane, facing along it (the exit faces the way out)
      g.position.set(track.x[i]!, 0, track.z[i]!);
      g.rotation.y = Math.atan2(-track.tz[i]!, track.tx[i]!);
      this.root.add(g);
    }
  }

  hit(): void { this.flare = 0.6; }

  update(dt: number): void {
    this.t += dt;
    this.flare = Math.max(0, this.flare - dt);
    for (const sk of this.skins) sk.rotation.x = this.t * 0.8;
    this.mat.opacity = 0.42 + 0.08 * Math.sin(this.t * 1.6) + this.flare * 0.6;
  }
}

/** A Sentinel fence across half the lane: a Sentinel at each edge and amber beams from the edge to the middle on the side
 *  it blocks. The beams blink in the last moment before it changes sides. */
class FenceMarks {
  readonly root = new Group();
  private readonly beams: Array<{ f: TrackFence; left: Group; right: Group; mat: MeshBasicMaterial; sheet: MeshBasicMaterial }> = [];
  private readonly towers: Sentinel[] = [];

  constructor(track: Track) {
    for (const f of track.fences) {
      const i = f.i, h = track.half[i]! + 1.5, mat = new MeshBasicMaterial({ color: FENCE_RGB.clone(), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
      // a faint wash between the beams, so the shut half reads as a wall from down the lane
      const sheet = new MeshBasicMaterial({ color: FENCE_RGB.clone().multiplyScalar(0.1), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide });
      const across = Math.atan2(-track.tz[i]!, track.tx[i]!);
      for (const side of [-1, 1]) {
        const s = sentinelAt('locked');
        s.root.scale.setScalar(0.32);
        const p = place(track, i, side * (h + 1));
        s.root.position.set(p.x, -SENTINEL_LINK_Y * 0.32, p.z);
        s.root.rotation.y = across + (side < 0 ? -Math.PI / 2 : Math.PI / 2);
        this.towers.push(s);
        this.root.add(s.root);
      }
      // each half: three beams from the edge to the centre line, across the lane (the holder's +Z is the lane's right)
      const half = (side: number): Group => {
        const holder = new Group();
        for (const y of [-0.6, 0.4, 1.4]) {
          const beam = new Mesh(new CylinderGeometry(0.07, 0.07, h, 5, 1, true), mat);
          beam.rotation.x = Math.PI / 2;
          beam.position.set(0, y, side * h / 2);
          holder.add(beam);
        }
        const wash = new Mesh(new PlaneGeometry(h, 2.4).rotateY(Math.PI / 2), sheet);
        wash.position.set(0, 0.4, side * h / 2);
        holder.add(wash);
        holder.position.set(track.x[i]!, 0, track.z[i]!);
        holder.rotation.y = across;
        this.root.add(holder);
        return holder;
      };
      this.beams.push({ f, left: half(-1), right: half(1), mat, sheet });
    }
  }

  update(clock: number, dt: number, eye: Vector3): void {
    for (const b of this.beams) {
      const { side, left } = fenceSide(b.f, clock);
      b.left.visible = side < 0;
      b.right.visible = side > 0;
      const warn = left < FENCE.warn;
      b.mat.opacity = warn ? (Math.sin(clock * 28) > 0 ? 1 : 0.25) : 0.85 + 0.15 * Math.sin(clock * 2.2);
      b.sheet.opacity = warn ? b.mat.opacity * 0.6 : 1;
    }
    for (const s of this.towers) { s.detailFor(eye.distanceTo(s.root.position) / 0.32); s.update(dt); }
  }
}

const MAX_CRATES = 32, MAX_MINES = 12, MAX_WEBS = 8, MAX_SMOKE = 24, MAX_SEEKERS = 8, MAX_RINGS = 6;

/** What the items put on the lane: crates (teal, turning), mines (dark with a red blink: a threat), webs (gold: caution),
 *  smoke (grey), seekers (red), shields (a teal ring round the hull) and tow lines (a teal line). */
class ItemMarks {
  readonly root = new Group();
  private readonly crates: InstancedMesh;
  private readonly crateCore: InstancedMesh;
  private readonly mines: InstancedMesh;
  private readonly mineLights: Points;
  private readonly webs: InstancedMesh;
  private readonly smoke: Points;
  private readonly seekers: Points;
  private readonly shields: InstancedMesh;
  private readonly lines: LineSegments;
  private readonly o = new Object3D();
  private readonly m = new Matrix4();
  private t = 0;

  constructor(glow: Texture, private readonly track: Track) {
    const add = <T extends Object3D>(x: T): T => { x.frustumCulled = false; this.root.add(x); return x; };
    this.crates = add(new InstancedMesh(new OctahedronGeometry(1.25), new MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(0.7), wireframe: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), MAX_CRATES));
    this.crateCore = add(new InstancedMesh(new OctahedronGeometry(0.62), new MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(0.55), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), MAX_CRATES));
    this.mines = add(new InstancedMesh(new IcosahedronGeometry(0.75, 0), new MeshStandardMaterial({ color: col('void', 2.2), roughness: 0.45, metalness: 0.6, flatShading: true }), MAX_MINES));
    const pts = (n: number, color: Color, size: number): Points => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage));
      g.setDrawRange(0, 0);
      return add(new Points(g, new PointsMaterial({ map: glow, color, size, sizeAttenuation: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })));
    };
    this.mineLights = pts(MAX_MINES, col('alert', 2.2), 1.6);
    const webGeo = new PlaneGeometry(ITEM.web.r * 2.2, ITEM.web.r * 2.2);
    webGeo.rotateX(-Math.PI / 2);
    this.webs = add(new InstancedMesh(webGeo, new MeshBasicMaterial({ map: webTexture(), color: GOLD.clone().multiplyScalar(0.55), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide }), MAX_WEBS));
    this.smoke = pts(MAX_SMOKE, col('ink-3', 0.5), ITEM.smoke.r * 2.6);
    (this.smoke.material as PointsMaterial).map = cloudTexture();
    (this.smoke.material as PointsMaterial).blending = NormalBlending; // smoke hides, it doesn't glow
    (this.smoke.material as PointsMaterial).opacity = 0.55;
    this.seekers = pts(MAX_SEEKERS, col('alert', 3), 2.4);
    const ringGeo = new TorusGeometry(1, 0.035, 4, 48);
    ringGeo.rotateX(Math.PI / 2);
    this.shields = add(new InstancedMesh(ringGeo, new MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(0.8), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), MAX_RINGS));
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(new Float32Array(MAX_RINGS * 6), 3).setUsage(DynamicDrawUsage));
    lg.setDrawRange(0, 0);
    this.lines = add(new LineSegments(lg, new LineBasicMaterial({ color: TEAL.clone().multiplyScalar(1.2), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })));
  }

  private setPoints(p: Points, list: ReadonlyArray<{ x: number; y: number; z: number }>): void {
    const a = p.geometry.getAttribute('position') as BufferAttribute, n = Math.min(list.length, a.count);
    for (let k = 0; k < n; k++) a.setXYZ(k, list[k]!.x, list[k]!.y, list[k]!.z);
    a.needsUpdate = true;
    p.geometry.setDrawRange(0, n);
  }

  /** `pos(i)`: where seat i's ship is drawn this frame. */
  update(st: RaceWorld['state'], pos: (i: number) => { x: number; z: number } | null, dt: number): void {
    this.t += dt;
    const it = st.items, o = this.o, t = this.track;
    // crates: turning, bobbing; a taken one shrinks away and grows back
    t.crates.forEach((c, k) => {
      const back = it.crates[k]!, sc = back > 0 ? Math.max(0, 1 - (ITEM.crate.back - back) / 0.25) + Math.max(0, 1 - back / 0.4) : 1;
      o.position.set(c.x, 0.5 + 0.25 * Math.sin(this.t * 2 + k), c.z);
      o.rotation.set(0.4, this.t * 1.6 + k, 0);
      o.scale.setScalar(Math.max(0.001, Math.min(1, sc)));
      o.updateMatrix();
      this.crates.setMatrixAt(k, o.matrix);
      this.crateCore.setMatrixAt(k, o.matrix);
    });
    this.crates.count = this.crateCore.count = Math.min(MAX_CRATES, t.crates.length);
    this.crates.instanceMatrix.needsUpdate = this.crateCore.instanceMatrix.needsUpdate = true;
    // mines: a slow turn and a red blink, quicker the fresher
    const lights: Array<{ x: number; y: number; z: number }> = [];
    it.mines.slice(-MAX_MINES).forEach((mn, k) => {
      o.position.set(mn.x, 0, mn.z); o.rotation.set(0, this.t * 0.8 + k, 0.3); o.scale.setScalar(1); o.updateMatrix();
      this.mines.setMatrixAt(k, o.matrix);
      if (Math.sin(this.t * 6 + k * 1.3) > -0.2) lights.push({ x: mn.x, y: 0.9, z: mn.z });
    });
    this.mines.count = Math.min(MAX_MINES, it.mines.length);
    this.mines.instanceMatrix.needsUpdate = true;
    this.setPoints(this.mineLights, lights);
    it.webs.slice(-MAX_WEBS).forEach((w, k) => {
      const grow = Math.min(1, w.t / 0.25);
      o.position.set(w.x, -0.4, w.z); o.rotation.set(0, w.t * 0.2 + k, 0); o.scale.setScalar(0.3 + 0.7 * grow); o.updateMatrix();
      this.webs.setMatrixAt(k, o.matrix);
    });
    this.webs.count = Math.min(MAX_WEBS, it.webs.length);
    this.webs.instanceMatrix.needsUpdate = true;
    const puffs: Array<{ x: number; y: number; z: number }> = [];
    for (const sm of it.smokes) for (let k = 0; k < 3; k++) {
      if (sm.t < 0) continue;
      const a = k * 2.1 + sm.x, r = 1.6 + sm.t * 0.3;
      puffs.push({ x: sm.x + Math.cos(a) * r, y: 0.6 + k * 0.4, z: sm.z + Math.sin(a) * r });
    }
    this.setPoints(this.smoke, puffs.slice(0, MAX_SMOKE));
    (this.smoke.material as PointsMaterial).opacity = 0.5;
    this.setPoints(this.seekers, it.seekers.slice(0, MAX_SEEKERS).map((k) => ({ x: k.x, y: 0.6, z: k.z })));
    // shields and tow lines, on the ships as drawn
    let ns = 0, nl = 0;
    const la = this.lines.geometry.getAttribute('position') as BufferAttribute;
    st.racers.forEach((r, i) => {
      if (!r) return;
      const p = pos(i);
      if (!p) return;
      if (r.shield > 0 && ns < MAX_RINGS) {
        const fade = Math.min(1, r.shield / 1.2), flick = r.shield < 1.5 ? 0.6 + 0.4 * Math.sin(this.t * 30) : 1;
        o.position.set(p.x, 0, p.z); o.rotation.set(0, 0, 0); o.scale.setScalar(duelShip(r.ship).r * (1.7 + 0.06 * Math.sin(this.t * 5)) * Math.max(0.2, fade * flick)); o.updateMatrix();
        this.shields.setMatrixAt(ns++, o.matrix);
      }
      if (r.tether > 0 && nl < MAX_RINGS) {
        const q = pos(r.tetherTo);
        if (q) { la.setXYZ(nl * 2, p.x, 0.3, p.z); la.setXYZ(nl * 2 + 1, q.x, 0.3, q.z); nl++; }
      }
    });
    this.shields.count = ns;
    this.shields.instanceMatrix.needsUpdate = true;
    la.needsUpdate = true;
    this.lines.geometry.setDrawRange(0, nl * 2);
  }
}

export interface ViewRect { x: number; y: number; w: number; h: number; }

export class RaceView {
  readonly scene = new Scene();
  private readonly env: Environment;
  private readonly rocks: RockView;
  private readonly fx: Effects;
  private readonly streaks: Streaks;
  private readonly enemies: EnemyView;
  private readonly marks: TrackMarks;
  private readonly items: ItemMarks;
  private readonly gates: GateMarks;
  private readonly fences: FenceMarks;
  /** Where each seat's ship was drawn this frame (the items' rings and lines follow it). */
  private readonly drawn: Array<{ x: number; z: number } | null> = [];
  private readonly props: Group[] = [];
  private readonly pilots: Array<Pilot | null> = [];
  private readonly bulwarks: Bulwark[];
  private readonly glow = glowTexture();
  private readonly rig = new CameraRig();
  private readonly post: Post;
  private readonly subject: CameraSubject = { x: 0, z: 0, heading: 0, yawRate: 0, speedFrac: 0 };
  private readonly eye = new Vector3();
  private time = 0;
  private w = 1;
  private h = 1;
  /** A spark every few frames while drifting, a puff while boosting. */
  private sparkT = 0;

  constructor(private readonly renderer: WebGLRenderer, private readonly tier: QualityTier, public world: RaceWorld, private readonly reduceMotion: boolean, public me: number) {
    const t = world.track;
    this.env = new Environment(this.scene, renderer);
    this.env.setShadow(tier.shadow);
    this.env.setSky(skyFor(t.def.seed, null));
    this.rocks = new RockView(this.scene);
    this.fx = new Effects(this.scene, this.glow, renderer, tier.name === 'low' || tier.name === 'phone' ? 512 : 1024);
    this.fx.setLights(tier.name !== 'low');
    this.streaks = new Streaks(this.scene);
    this.enemies = new EnemyView(this.scene, this.glow, this.streaks);
    this.enemies.fx = this.fx;
    this.marks = new TrackMarks(t, this.glow);
    this.items = new ItemMarks(this.glow, t);
    this.gates = new GateMarks(t, this.glow);
    this.fences = new FenceMarks(t);
    this.scene.add(this.marks.root, this.items.root, this.gates.root, this.fences.root);
    for (const p of t.def.props ?? []) {
      const g = buildStation(p.style, p.name);
      g.position.set(p.x, p.y ?? 0, p.z);
      g.rotation.y = p.rot;
      g.scale.setScalar(p.scale);
      this.props.push(g);
      this.scene.add(g);
    }
    const rng = new Rng(t.def.seed);
    this.bulwarks = t.rocks.map((r, k) => ({
      id: 60_000 + k, x: r.x, z: r.z, vx: 0, vz: 0, r: r.r, variant: k % 3,
      ax: rng.next() - 0.5, ay: rng.next() - 0.5, az: rng.next() - 0.5, spin: 0.02 + rng.next() * 0.05, age: 99, hp: 1, maxHp: 1, pinned: true,
    }));
    this.post = new Post(renderer, this.scene, this.rig.camera, tier);
    // a little further back than the open game's chase: a racer wants to see the bend coming
    this.rig.reach = 1.85;
    this.sync();
    const p = world.state.racers[me];
    if (p) { this.subject.x = p.s.x; this.subject.z = p.s.z; this.subject.heading = p.s.heading; }
  }

  private sync(): void {
    const rs = this.world.state.racers;
    const rng = new Rng(this.world.track.def.seed + 7);
    rs.forEach((r, i) => {
      const v = this.pilots[i];
      if (v && (!r || r.ship !== v.ship)) this.pilots[i] = null;
      if (r && !this.pilots[i]) this.pilots[i] = { ship: r.ship, alien: makeAlien(r.ship, i, rng), px: r.s.x, pz: r.s.z, ph: r.s.heading, hitT: 0 };
    });
  }

  /** Before each step: where every ship is now, so a frame can be drawn between this step and the next. */
  remember(): void {
    this.sync();
    this.world.state.racers.forEach((r, i) => { const v = this.pilots[i]; if (r && v) { v.px = r.s.x; v.pz = r.s.z; v.ph = r.s.heading; } });
  }

  resize(w: number, h: number): void {
    this.w = w; this.h = h;
    this.rig.resize(w, h, 0);
    this.post.setSize(w, h);
    this.rig.snap(this.subject);
    fitRenderer(this.renderer, this.tier);
  }

  rect(): ViewRect { return { x: 0, y: 0, w: this.w, h: this.h }; }

  /** Where a world point lands on screen (CSS pixels), and whether it is in front of the camera. */
  project(x: number, z: number, y = 0): { x: number; y: number; ahead: boolean } {
    const p = new Vector3(x, y, z).project(this.rig.camera);
    return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, ahead: p.z < 1 };
  }

  /** Puts the camera straight behind this device's ship as it is now (a restart, a jump in the dev tools). */
  snap(): void {
    const p = this.world.state.racers[this.me];
    if (p) { this.subject.x = p.s.x; this.subject.z = p.s.z; this.subject.heading = p.s.heading; }
    this.rig.snap(this.subject);
  }

  hear(events: readonly RaceEvent[]): void {
    const st = this.world.state;
    for (const e of events) {
      if (e.type === 'bump') this.fx.flash(e.x, 0.3, e.z, Math.min(1.6, 0.4 + e.hard / 20), [2.6, 2.2, 1.8], 0.1);
      else if (e.type === 'rock') { this.fx.flash(e.x, 0.3, e.z, 0.8, [2.4, 1.8, 1.2], 0.1); this.fx.grit(e.x, 0.2, e.z, 6, 6, [0.6, 0.55, 0.5]); }
      else if (e.type === 'strip' || e.type === 'startBoost') {
        const r = st.racers[e.p];
        if (r) this.fx.ring(r.s.x, 0, r.s.z, 4, [0.9, 2.4, 2.6], 0.35);
      } else if (e.type === 'mini') {
        const r = st.racers[e.p];
        if (r) this.fx.burst(r.s.x, 0.2, r.s.z, 8 + e.stage * 6, DRIFT_RGB[e.stage - 1]!, 10);
      } else if (e.type === 'tow') this.fx.ring(e.x, 0, e.z, 6, [0.9, 2.4, 2.6], 0.6);
      else if (e.type === 'crate') { this.fx.burst(e.x, 0.5, e.z, 10, [0.9, 2.4, 2.6], 8, 0.3, 0.5); this.fx.flash(e.x, 0.5, e.z, 1.4, [1.2, 2.6, 2.8], 0.12); }
      else if (e.type === 'hit') {
        this.fx.flash(e.x, 0.5, e.z, e.item === 'web' ? 1.4 : 2.4, e.item === 'web' ? [2.6, 2.1, 1] : [3, 1.2, 0.8], 0.16);
        if (e.item !== 'web') { this.fx.burst(e.x, 0.4, e.z, 16, [3, 1.4, 0.8], 12); this.fx.ring(e.x, 0, e.z, 5, [3, 1.3, 0.8], 0.4); }
      } else if (e.type === 'blocked') { this.fx.ring(e.x, 0, e.z, 5, [0.9, 2.4, 2.6], 0.35); this.fx.flash(e.x, 0.5, e.z, 1.6, [1.2, 2.6, 2.8], 0.14); }
      else if (e.type === 'fizzle') this.fx.flash(e.x, 0.5, e.z, 1, [2.4, 1.2, 0.8], 0.12);
      else if (e.type === 'warp') {
        this.gates.hit();
        this.fx.flash(e.x0, 0.5, e.z0, 3, [0.9, 2.4, 2.6], 0.2); this.fx.flash(e.x1, 0.5, e.z1, 3.4, [0.9, 2.4, 2.6], 0.25);
        this.fx.ring(e.x1, 0, e.z1, 8, [0.9, 2.4, 2.6], 0.5);
        this.jumped(e.p);
      }
      else if (e.type === 'skip') {
        this.fx.ring(e.x0, 0, e.z0, 5, [1.2, 2.2, 3], 0.4); this.fx.flash(e.x0, 0.5, e.z0, 2.2, [1.2, 2.2, 3], 0.18);
        this.fx.ring(e.x1, 0, e.z1, 7, [1.2, 2.2, 3], 0.5); this.fx.flash(e.x1, 0.5, e.z1, 2.6, [1.2, 2.2, 3], 0.2);
        this.jumped(e.p);
      } else if (e.type === 'use' && (e.item === 'cell' || e.item === 'shield')) this.fx.ring(e.x, 0, e.z, 4, [0.9, 2.4, 2.6], 0.3);
      else if (e.type === 'lap' || e.type === 'finish') {
        const r = st.racers[e.p];
        if (r && e.p === this.me) this.fx.ring(r.s.x, 0, r.s.z, 10, [1.2, 2.2, 3], 0.6);
      }
    }
  }

  /** A ship that jumped (a gate, a lane skip) is drawn where it is now, not slid there; the camera cuts with this one's. */
  private jumped(p: number): void {
    const r = this.world.state.racers[p], v = this.pilots[p];
    if (r && v) { v.px = r.s.x; v.pz = r.s.z; v.ph = r.s.heading; }
    if (p === this.me) this.snap();
  }

  dispose(): void {
    disposeScene(this.scene);
    this.post.composer?.dispose();
  }

  render(alpha: number, dt: number): void {
    this.time += dt;
    this.sync();
    const st = this.world.state;
    const aliens: Alien[] = [];
    let n = 0;
    this.eye.set(0, 0, 0);
    this.sparkT -= dt;
    const spark = this.sparkT <= 0;
    if (spark) this.sparkT = 1 / 20;
    st.racers.forEach((r, i) => {
      const v = this.pilots[i];
      if (!r || !v) return;
      const d = duelShip(r.ship);
      const x = v.px + (r.s.x - v.px) * alpha, z = v.pz + (r.s.z - v.pz) * alpha, hd = v.ph + (r.s.heading - v.ph) * alpha;
      const speed = Math.min(1.4, Math.hypot(r.s.vx, r.s.vz) / RACE_SHIPS[r.ship].top);
      if (i === this.me) {
        const s = this.subject;
        s.x = x; s.z = z; s.heading = hd; s.yawRate = r.s.yawRate; s.speedFrac = Math.min(1, speed);
      }
      this.drawn[i] = { x, z };
      const a = v.alien;
      a.x = x; a.z = z; a.y = 0; a.face = hd; a.vx = r.s.vx; a.vz = r.s.vz;
      a.roll = -1; a.rollDir = 1;
      a.hp = 1; a.maxHp = 1; a.hitT = 0;
      // towed: the marshal drone holds it, untouchable, faint
      a.cloak = r.tow > 0 ? 0.45 : 0;
      aliens.push(a);
      this.eye.x += r.s.x; this.eye.z += r.s.z; n++;
      if (spark && !this.reduceMotion) {
        const hx = Math.cos(hd), hz = -Math.sin(hd), back = d.r * 1.1;
        // a drift throws sparks off the tail in the charge's colour; a boost a short teal plume
        if (r.drift !== 0) {
          const k = stage(r.charge), rgb: RGB = k === 0 ? [1.6, 1.4, 1.1] : DRIFT_RGB[k - 1]!;
          const sx = x - hx * back - hz * r.drift * d.r * 0.6, sz = z - hz * back + hx * r.drift * d.r * 0.6;
          this.fx.spray(sx, 0, sz, -hx, -hz, k === 0 ? 2 : 4, rgb, 9, 0.18, 0.28, 0.8);
        }
        if (r.boosting || r.push > 0) this.fx.spray(x - hx * back, 0, z - hz * back, -hx, -hz, 3, [0.9, 2.2, 2.6], 14, 0.24, 0.3, 0.25);
        if (r.tow > 0) this.fx.light(x, 4, z, [0.9, 2.4, 2.6], 3, 0.12);
        if (r.spin > 0) this.fx.spray(x, 0.2, z, Math.cos(hd + 1.6), -Math.sin(hd + 1.6), 2, [2.4, 1.6, 1], 7, 0.18, 0.3, 1.2);
        if (r.slow > 0) this.fx.spray(x, 0.2, z, -hx, -hz, 1, [2.4, 2, 1], 3, 0.16, 0.3, 1.4);
      }
    });
    if (n) this.eye.multiplyScalar(1 / n);
    this.streaks.begin();
    this.fx.drawStreaks(this.streaks);
    this.enemies.eye.copy(this.eye);
    this.enemies.update(aliens, [], [], [], 1, dt);
    this.streaks.end();
    this.fx.update(dt);
    this.rig.update(this.subject, dt, this.reduceMotion);
    const cam = this.rig.camera;
    this.rocks.update([], this.bulwarks, 1, dt, this.subject.x, this.subject.z);
    this.marks.update(this.reduceMotion ? 0 : dt);
    this.items.update(st, (i) => this.drawn[i] ?? null, dt);
    this.gates.update(dt);
    this.fences.update(st.clock, dt, cam.position);
    for (const k of st.items.seekers) if (spark) this.fx.spray(k.x, 0.6, k.z, 0, 0, 2, [3, 1.2, 0.7], 2, 0.2, 0.35, 3);
    for (const g of this.props) animateStation(g, this.time, dt);
    this.env.update(cam, this.subject.x, this.subject.z, 0, 0, dt);
    this.env.belt.group.visible = false;
    if (!this.post.render(dt)) this.renderer.render(this.scene, cam);
  }
}

function disposeScene(scene: Scene): void {
  scene.traverse((o) => {
    const m = o as { geometry?: { dispose(): void }; material?: { dispose(): void } | Array<{ dispose(): void }> };
    m.geometry?.dispose();
    if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose()); else m.material?.dispose();
  });
  scene.clear();
}
