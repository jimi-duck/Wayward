import {
  AdditiveBlending, BufferAttribute, type Object3D, type BufferGeometry, CircleGeometry, Color, CylinderGeometry, type Material, MeshStandardMaterial, PlaneGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, Scene, Sprite, SpriteMaterial, type Texture, Vector3, type WebGLRenderer,
} from 'three';
import { leanGeometry } from './lean';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA, DUEL_FIELD, DUEL_SHIPS, GATE, duelMap, duelShip, SHIP_SLOTS, WARP, type DuelShip, type DuelShipId } from '../content/duel';
import { spawnAlien, type Alien, type Faction, type Shot } from '../sim/enemies';
import { Rng } from '../sim/rng';
import { newShip, topSpeed, type ShipState } from '../sim/ship';
import type { Systems } from '../sim/arsenal';
import type { Bulwark } from '../sim/field';
import { bladeAngle, duelBuild, gateFace, gateMineAt, gateX, pylonAt, SMOKE_R, turretAt, type DuelEvent, type DuelGate, type DuelArena, type DuelCell, type DuelCloud, type DuelSmoke, type DuelWarp, type DuelWorld } from '../sim/duel/world';
import type { Bolt, Torpedo } from '../sim/weapons';
import { ArsenalView } from './arsenal';
import { buildLane, materials } from './breakout';
import { CameraRig, type CameraSubject } from './camera';
import { EnemyView } from './enemies';
import { Environment } from './environment';
import { Effects, type RGB } from './fx';
import { Post } from './post';
import type { QualityTier } from './quality';
import { fitRenderer } from './renderer';
import { RockView } from './rocks';
import { Sentinel, sentinelAt, SENTINEL_LINK_Y } from './sentinel';
import { ShipView } from './ships';
import { skyFor } from './sky';
import { Streaks } from './streaks';
import { glowTexture } from './textures';
import { WeaponView } from './weapons';

// ── the Duel, drawn ────────────────────────────────────────────────────────
// One scene, seen from behind this device's own ship (docs/DUEL.md). The parts are the game's own: the sky and its sun
// (Environment), the big rocks (RockView), the Wayward (ShipView) and the faction hulls (EnemyView), lances and
// torpedoes (WeaponView), mines (ArsenalView), blasts (Effects), through the game's post chain. The arena's edge is a
// ring of Gate Sentinels (render/sentinel.ts) with a laser fence between each pair: amber, which is refusal.
// `ShipShowcase` is the picker's: one ship turning slowly under the same sky.

/** The faction whose metal and fire colour a ship wears: its army's. */
const factionOf = (d: DuelShip): Faction => d.army;
const TINT: Record<Faction, RGB> = { gutter: [3, 1.6, 0.5], custody: [1.4, 2, 3], office: [3, 2.4, 0.8], voice: [0.8, 2.6, 1.4], thren: [2.6, 1, 2.6] };
/** The fence's laser: the Sentinel's amber (refusal), past 1 for the bloom. */
/** The fence's beams: a calm cool blue, dim and kept under the bloom, so the edge reads as a solid barrier and not a neon sign
 *  (owner 2026-12-25: no fluorescent barriers, blue if anything). */
const FENCE = new Color('#6F93C4').multiplyScalar(0.7);
/** The towers' scanner, the same blue a little brighter: the old amber sweep read as a row of warning lamps. */
const FENCE_EYE = new Color('#7FA3D4').multiplyScalar(0.9);
/** The Sentinels stand this big against the ships (the Story's are 50 tall), sunk so the fence runs at the ships' height. */
const SENTINEL_SCALE = 0.42;
/** The fence's beams: heights above and below the plane the ships fly in. */
const BEAMS = [-1.6, 0, 1.6];

interface Pilot {
  ship: DuelShipId;
  /** The Wayward's model, or a faction hull drawn as an enemy is. */
  view: ShipView | null;
  alien: Alien | null;
  /** Where it was a step ago, for drawing between steps. */
  px: number; pz: number; ph: number;
  pose: ShipState;
  hitT: number;
}

export interface ViewRect { x: number; y: number; w: number; h: number; }

function makeAlien(id: DuelShipId, seat: number, rng: Rng): Alien {
  const d = duelShip(id);
  const a = spawnAlien(d.kind as Exclude<DuelShip['kind'], 'wayward'>, newShip(), 0, rng, { x: 0, y: 0, z: 0 }, { variant: d.kind });
  a.faction = factionOf(d);
  a.id = 90_000 + seat;
  a.cloak = 0; a.y = a.cruiseY = 0; a.r = d.r;
  return a;
}

/** The fence: Sentinels round the oval's edge and three amber beams between each pair. A Duel's closes in (`shrink`):
 *  the Sentinels walk in towards the middle and the beams shorten between them. */
class Fence {
  readonly root = new Group();
  /** One tower, never in the scene: its materials animate every copy. */
  private readonly proto: Sentinel;
  /** The towers, one batch a material (its plain detail level baked into one geometry each), so 64 towers cost a dozen draws, not 600. */
  private readonly batches: InstancedMesh[] = [];
  private readonly mat: MeshBasicMaterial;
  private readonly beams: InstancedMesh;
  private t = 0;
  private size = 1;

  constructor(private readonly rx: number, private readonly rz: number, private readonly count: number) {
    this.proto = sentinelAt('locked');
    // a phone takes the towers' far level (lean geometry, render/lean.ts): they stand at the field's edge, seldom close
    this.proto.setLevel(leanGeometry() ? 2 : 1, true);
    this.proto.root.updateMatrixWorld(true);
    const parts = new Map<Material, BufferGeometry[]>();
    this.proto.root.traverseVisible((o) => {
      const m = o as Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new BufferAttribute(new Float32Array((g.attributes.position as BufferAttribute).count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(m.matrixWorld);
      const list = parts.get(m.material) ?? [];
      list.push(g);
      parts.set(m.material, list);
    });
    const eye = new MeshBasicMaterial({ color: FENCE_EYE, toneMapped: false, fog: false });
    for (const [material, list] of parts) {
      const geo = mergeGeometries(list);
      if (!geo) continue;
      const batch = new InstancedMesh(geo, material === this.proto.scanner.material ? eye : material, count);
      batch.frustumCulled = false;
      this.batches.push(batch);
      this.root.add(batch);
    }
    this.mat = new MeshBasicMaterial({ color: FENCE.clone(), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false });
    this.beams = new InstancedMesh(new CylinderGeometry(0.13, 0.13, 1, 6, 1, true), this.mat, count * BEAMS.length);
    this.beams.frustumCulled = false;
    this.root.add(this.beams);
    this.place(1);
  }

  /** The fence at this share of its full size. */
  shrink(k: number): void {
    if (Math.abs(k - this.size) < 1e-4) return;
    this.place(k);
  }

  private place(k: number): void {
    this.size = k;
    const rx = this.rx * k, rz = this.rz * k, count = this.count;
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), dir = new Vector3(), mid = new Vector3(), sc = new Vector3();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      // its scanner (where the beams leave from) at the ships' height, its face to the middle (the oval's normal)
      mid.set(Math.cos(a) * rx, -SENTINEL_LINK_Y * SENTINEL_SCALE, -Math.sin(a) * rz);
      q.setFromAxisAngle(up, Math.atan2(Math.sin(a) / rz, Math.cos(a) / rx) - Math.PI / 2);
      sc.setScalar(SENTINEL_SCALE);
      m.compose(mid, q, sc);
      for (const b of this.batches) b.setMatrixAt(i, m);
    }
    for (const b of this.batches) b.instanceMatrix.needsUpdate = true;
    let n = 0;
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * Math.PI * 2, a1 = ((i + 1) / count) * Math.PI * 2;
      const x0 = Math.cos(a0) * rx, z0 = -Math.sin(a0) * rz, x1 = Math.cos(a1) * rx, z1 = -Math.sin(a1) * rz;
      dir.set(x1 - x0, 0, z1 - z0);
      const len = dir.length();
      dir.normalize();
      q.setFromUnitVectors(up, dir);
      for (const y of BEAMS) {
        mid.set((x0 + x1) / 2, y, (z0 + z1) / 2);
        sc.set(1, len, 1);
        m.compose(mid, q, sc);
        this.beams.setMatrixAt(n++, m);
      }
    }
    this.beams.instanceMatrix.needsUpdate = true;
  }

  update(dt: number): void {
    this.t += dt;
    // a slow hum in the beams, never a flicker
    this.mat.color.copy(FENCE).multiplyScalar(0.9 + 0.1 * Math.sin(this.t * 1.6));
    this.proto.update(dt);
  }
}

/** A side's colours: yours steel blue (your hand), theirs red (threat). Past 1 for the bloom. */
const SIDE_COLOUR = { mine: new Color('#86A9D1'), theirs: new Color('#C94A3F') };
/** The ring as built once (render/breakout.ts): each gate is a copy sharing its geometry. */
let laneModel: Group | null = null;

/**
 * A side's jump gate (docs/DUEL.md, Gate War): the game's own ring standing upright across the x axis at `gateX`, its
 * throat a faint skin in the side's colour, three blades turning in it (`bladeAngle`, the same sweep the sim checks), and
 * two turrets on the ring. When the throat is shut after a breach the skin fills bright and the blades stand still.
 */
class GateView {
  readonly root = new Group();
  private readonly skinMat = new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide, opacity: 0.12 });
  private readonly edgeMat = new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide, opacity: 0.85 });
  private readonly bladeMat: Material;
  private readonly blades: Group[] = [];
  readonly turrets: Group[] = [];
  private readonly lamps: MeshBasicMaterial[] = [];
  /** The shield pylons out in front: each a mast, its emitter, and the beam it throws to the ring. */
  private readonly pylons: Array<{ root: Group; mast: Group; lamp: MeshBasicMaterial; beam: Mesh; beamMat: MeshBasicMaterial }> = [];
  private t = 0;
  private hitT = 0;

  constructor(readonly side: number) {
    laneModel ??= buildLane();
    const ring = laneModel.clone();
    ring.scale.setScalar(GATE.scale);
    ring.rotation.z = -Math.PI / 2;
    this.root.add(ring);
    this.root.position.set(gateX(side), 0, 0);
    // the skin across the throat: a disc facing along x
    const skin = new Mesh(new CircleGeometry(GATE.throat, 48).rotateY(Math.PI / 2), this.skinMat);
    skin.renderOrder = 2;
    this.root.add(skin);
    // the blades: each a wedge from the open middle to the throat's rim, as wide as the sweep the sim checks, with a lit edge
    const base = materials().dark as MeshStandardMaterial;
    this.bladeMat = base.clone();
    (this.bladeMat as MeshStandardMaterial).side = DoubleSide;
    const r0 = GATE.throat * GATE.bladeOpen, r1 = GATE.throat;
    const wedge = new RingGeometry(r0, r1, 1, 1, -GATE.bladeArc, GATE.bladeArc * 2).rotateY(-Math.PI / 2);
    const edge = new RingGeometry(r1 - 0.35, r1 + 0.05, 1, 1, -GATE.bladeArc, GATE.bladeArc * 2).rotateY(-Math.PI / 2);
    const tip = new RingGeometry(r0 - 0.05, r0 + 0.3, 1, 1, -GATE.bladeArc, GATE.bladeArc * 2).rotateY(-Math.PI / 2);
    for (let k = 0; k < GATE.blades; k++) {
      const g = new Group();
      g.add(new Mesh(wedge, this.bladeMat), new Mesh(edge, this.edgeMat), new Mesh(tip, this.edgeMat));
      this.blades.push(g);
      this.root.add(g);
    }
    // the turrets: a squat housing on the ring with a lamp and a barrel to the field
    const face = gateFace(side);
    for (let k = 0; k < GATE.turrets.length; k++) {
      const at = turretAt(side, k), g = new Group();
      g.position.set(at.x - gateX(side), 0, at.z);
      const lamp = new MeshBasicMaterial({ toneMapped: false, fog: false });
      this.lamps.push(lamp);
      const body = new Mesh(new CylinderGeometry(1.1, 1.4, 1.2, 10), materials().slate);
      const barrel = new Mesh(new CylinderGeometry(0.22, 0.28, 2.4, 8), materials().dark);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(face * 1.4, 0.2, 0);
      const eye = new Mesh(new CylinderGeometry(0.5, 0.5, 0.15, 10), lamp);
      eye.position.y = 0.7;
      g.add(body, barrel, eye);
      this.turrets.push(g);
      this.root.add(g);
    }
    for (let k = 0; k < 2; k++) {
      const at = pylonAt(side, k), root = new Group(), mast = new Group();
      root.position.set(at.x - gateX(side), 0, at.z);
      const lamp = new MeshBasicMaterial({ toneMapped: false, fog: false });
      const r = GATE.pylonR;
      const foot = new Mesh(new CylinderGeometry(r * 1.2, r * 1.5, 2.2, 8), materials().slate);
      foot.position.y = -6;
      const column = new Mesh(new CylinderGeometry(r * 0.55, r * 0.9, 14, 8), materials().hull);
      const band = new Mesh(new CylinderGeometry(r * 0.95, r * 0.95, 0.5, 12), lamp);
      const cap = new Mesh(new CylinderGeometry(r * 0.9, r * 0.4, 1.6, 8), materials().dark);
      cap.position.y = 7.6;
      const eye = new Mesh(new CylinderGeometry(r * 0.5, r * 0.5, 0.9, 10), lamp);
      eye.position.y = 8.7;
      mast.add(foot, column, band, cap, eye);
      root.add(mast);
      // the beam: from the emitter to the ring's rim over the throat, in the side's colour
      const beamMat = new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, opacity: 0.7 });
      const from = new Vector3(at.x - gateX(side), 8.7, at.z), to = new Vector3(0, 9.5, Math.sign(at.z) * 3);
      const len = from.distanceTo(to);
      const beam = new Mesh(new CylinderGeometry(0.16, 0.16, len, 6, 1, true), beamMat);
      beam.position.copy(from).add(to).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
      this.root.add(root, beam);
      this.pylons.push({ root, mast, lamp, beam, beamMat });
    }
    // the damping field in front of the throat: a faint sheet on the plane with lit edges, so you can see where it
    // slows you
    const sheet = new Mesh(new PlaneGeometry(GATE.dampX, GATE.dampZ * 2).rotateX(-Math.PI / 2), this.dampMat);
    sheet.position.set(face * GATE.dampX / 2, -0.8, 0);
    for (const z of [-GATE.dampZ, GATE.dampZ]) {
      const line = new Mesh(new PlaneGeometry(GATE.dampX, 0.35).rotateX(-Math.PI / 2), this.dampEdge);
      line.position.set(face * GATE.dampX / 2, -0.75, z);
      this.root.add(line);
    }
    this.root.add(sheet);
  }
  private readonly dampMat = new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide, opacity: 0.05 });
  private readonly dampEdge = new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide, opacity: 0.5 });

  update(dt: number, gate: DuelGate, tick: number, alpha: number, mine: boolean): void {
    this.t += dt;
    this.hitT = Math.max(0, this.hitT - dt);
    const c = mine ? SIDE_COLOUR.mine : SIDE_COLOUR.theirs;
    // sealed while both pylons stand (their beams feed the skin), shut for a while after a run: either way the skin
    // fills bright and the blades stand across the throat
    const up = gate.pylons.filter((p) => p.hp > 0).length;
    const shut = gate.shut > 0 || up === 2;
    const pulse = shut ? 0.8 + 0.2 * Math.sin(this.t * 5) : 0.9 + 0.1 * Math.sin(this.t * 1.4);
    this.skinMat.color.copy(c).multiplyScalar((shut ? 2.6 : 1.2) * pulse + this.hitT * 6);
    this.skinMat.opacity = shut ? 0.42 : 0.12;
    this.edgeMat.color.copy(c).multiplyScalar(2.4 * pulse);
    this.dampMat.color.copy(c);
    this.dampEdge.color.copy(c).multiplyScalar(1.4);
    // shut: the blades fan out to cover the throat and stand still
    const at = tick + alpha;
    this.blades.forEach((g, k) => {
      g.rotation.x = shut ? [0, Math.PI, Math.PI / 2][k % 3]! : bladeAngle(this.side, k, at);
    });
    gate.turrets.forEach((tu, k) => {
      const g = this.turrets[k]!;
      g.visible = tu.down <= 0;
      this.lamps[k]!.color.copy(c).multiplyScalar(tu.cd > GATE.turretEvery - 0.12 ? 3.4 : 1.6);
    });
    gate.pylons.forEach((py, k) => {
      const v = this.pylons[k]!, standing = py.hp > 0;
      // shot out: the mast slumps, dark, and rises again as it is rebuilt
      const rise = standing ? 1 : Math.max(0.25, 1 - py.down / GATE.pylonRebuild);
      v.mast.scale.y = standing ? 1 : rise * 0.6;
      v.mast.rotation.z = standing ? 0 : 0.35 * (1 - rise);
      v.lamp.color.copy(c).multiplyScalar(standing ? 2.2 * pulse : 0.15);
      v.beam.visible = standing;
      v.beamMat.opacity = 0.45 + 0.25 * Math.sin(this.t * 3 + k);
      v.beamMat.color.copy(c).multiplyScalar(1.8);
    });
  }

  /** A hit on the ring: the skin flares a moment. */
  flare(): void { this.hitT = 0.15; }
}

/** A Duel's smoke clouds (the Shade's special): a few soft grey puffs each, slowly turning, thinning as the cloud
 *  runs out. Normal blending, so the cloud hides what is behind it as it does in the rules. */
class SmokeView {
  readonly root = new Group();
  private readonly puffs: Sprite[] = [];
  private readonly mats: SpriteMaterial[] = [];
  private static readonly PER = 7;
  constructor(tex: Texture) {
    for (let i = 0; i < 6 * SmokeView.PER; i++) {
      const m = new SpriteMaterial({ map: tex, color: 0x5a646a, transparent: true, depthWrite: false, opacity: 0, fog: false });
      const s = new Sprite(m);
      s.visible = false;
      s.renderOrder = 1001; // after the sky dome, which would paint over a cloud that writes no depth
      this.mats.push(m); this.puffs.push(s); this.root.add(s);
    }
  }
  update(smokes: readonly DuelSmoke[], time: number): void {
    let n = 0;
    smokes.forEach((k, c) => {
      const fade = Math.min(1, k.life / 1.5) * Math.min(1, (10 - k.life) / 0.6 + 0.2);
      for (let j = 0; j < SmokeView.PER && n < this.puffs.length; j++, n++) {
        const a = (j / SmokeView.PER) * Math.PI * 2 + time * 0.08 + c, r = j === 0 ? 0 : SMOKE_R * 0.55;
        const s = this.puffs[n]!;
        s.visible = true;
        s.position.set(k.x + Math.cos(a) * r, 1.5 + (j % 3) * 1.2, k.z + Math.sin(a) * r);
        s.scale.setScalar(SMOKE_R * (j === 0 ? 2.6 : 1.9));
        this.mats[n]!.opacity = 0.62 * fade;
      }
    });
    for (; n < this.puffs.length; n++) this.puffs[n]!.visible = false;
  }
}

/** A Duel's dust clouds: slow grey-blue puffs that hang where the field says, thick enough to hide a ship in. Same
 *  normal blending as the smoke, so the cloud covers what is inside it. */
class DustView {
  readonly root = new Group();
  private readonly puffs: Array<{ s: Sprite; a: number; r: number; c: DuelCloud }> = [];
  constructor(tex: Texture, clouds: readonly DuelCloud[]) {
    // few, wide puffs sharing one material: stacked see-through sprites are what a phone's fill rate pays for
    const m = new SpriteMaterial({ map: tex, color: 0x5c6674, transparent: true, depthWrite: false, opacity: 0.5, fog: false });
    clouds.forEach((c, ci) => {
      const n = Math.round(3 + c.r / 12);
      for (let j = 0; j < n; j++) {
        const s = new Sprite(m);
        s.renderOrder = 1001; // after the sky dome
        const a = (j / n) * Math.PI * 2 + ci, r = j === 0 ? 0 : c.r * (0.35 + ((j * 37) % 10) / 20);
        s.scale.setScalar(c.r * (j === 0 ? 2.2 : 1.5 + ((j * 13) % 5) / 10));
        this.puffs.push({ s, a, r, c });
        this.root.add(s);
      }
    });
  }
  update(time: number): void {
    for (const p of this.puffs) {
      const a = p.a + time * 0.03;
      p.s.position.set(p.c.x + Math.cos(a) * p.r, 1 + (p.r % 3), p.c.z + Math.sin(a) * p.r);
    }
  }
}

/** A Duel's supply drop: a small teal crate turning over a beam of light, so it can be found from across the field. */
class DropView {
  readonly root = new Group();
  private readonly crate: Mesh;
  private readonly beam: Mesh;
  private readonly glow: Sprite;
  constructor(tex: Texture) {
    this.crate = new Mesh(new CylinderGeometry(0, 1.4, 1.8, 4), new MeshStandardMaterial({ color: 0x3aa6a0, emissive: 0x1f8f8a, emissiveIntensity: 1.4, metalness: 0.4, roughness: 0.4 }));
    const low = new Mesh(new CylinderGeometry(1.4, 0, 1.8, 4), this.crate.material);
    low.position.y = -1.8;
    this.crate.add(low);
    this.beam = new Mesh(new CylinderGeometry(0.5, 0.5, 60, 8, 1, true), new MeshBasicMaterial({ color: 0x6fe0d8, transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    this.beam.position.y = 30;
    this.glow = new Sprite(new SpriteMaterial({ map: tex, color: 0x6fe0d8, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.8, fog: false }));
    this.glow.scale.setScalar(9);
    this.root.add(this.crate, this.beam, this.glow);
    this.root.visible = false;
  }
  update(drop: DuelCell | null, time: number): void {
    this.root.visible = !!drop;
    if (!drop) return;
    this.root.position.set(drop.x, 1.5, drop.z);
    this.crate.rotation.y = time * 1.4;
    this.crate.position.y = Math.sin(time * 2) * 0.3;
    // blinks as it runs out
    this.glow.material.opacity = drop.life < 5 ? (Math.sin(time * 12) > 0 ? 0.8 : 0.2) : 0.8;
  }
}

/** One end of a Duel's jump gate pair: the game's ring, small, standing across its face, a turning skin in its throat
 *  and a soft glow, so it reads from across the field. Flares when a ship goes through. */
class WarpView {
  readonly root = new Group();
  private readonly skin: Mesh;
  private readonly skinMat = new MeshBasicMaterial({ color: 0x6c9cc8, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide, opacity: 0.1 });
  private flareT = 0;
  constructor(private readonly w: DuelWarp) {
    laneModel ??= buildLane();
    const ring = laneModel.clone();
    ring.scale.setScalar((WARP.throat * 1.12) / 17.2);
    ring.rotation.z = -Math.PI / 2;
    this.skin = new Mesh(new RingGeometry(0.4, WARP.throat * 1.02, 48, 2).rotateY(Math.PI / 2), this.skinMat);
    this.skin.renderOrder = 2;
    const glow = new Sprite(new SpriteMaterial({ map: glowTexture(), color: 0x6c9cc8, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.14, fog: false }));
    glow.scale.setScalar(WARP.throat * 2.6);
    this.root.add(ring, this.skin, glow);
    this.root.position.set(w.x, 0, w.z);
    this.root.rotation.y = w.face;
  }
  at(x: number, z: number): boolean { return Math.abs(x - this.w.x) < 0.5 && Math.abs(z - this.w.z) < 0.5; }
  flare(): void { this.flareT = 0.6; }
  update(time: number, dt = 1 / 60): void {
    this.flareT = Math.max(0, this.flareT - dt);
    this.skin.rotation.x = time * 0.8;
    // a faint shimmer across the throat, enough to show where it is: it flares when a ship goes through
    this.skinMat.opacity = 0.09 + Math.sin(time * 1.6) * 0.025 + this.flareT * 1.0;
  }
}

export class DuelView {
  private readonly smoke = new SmokeView(glowTexture());
  private readonly drop = new DropView(glowTexture());
  private dust!: DustView;
  private warps: WarpView[] = [];
  /** The field this view was built for: a Duel's next match on another map needs a new view. */
  readonly arena: DuelArena;
  readonly scene = new Scene();
  private readonly env: Environment;
  private readonly rocks: RockView;
  private readonly fx: Effects;
  private readonly streaks: Streaks;
  private readonly weapons: WeaponView;
  private readonly enemies: EnemyView;
  private readonly arsenal: ArsenalView;
  private readonly fence: Fence;
  /** Gate War's two gates (a Duel has none). */
  private readonly gates: GateView[];
  private readonly pilots: Array<Pilot | null> = Array.from({ length: SHIP_SLOTS }, () => null);
  private readonly bulwarks: Bulwark[];
  /** The rock as drawn: a rock between the camera and your ship shrinks away (`cut` 1 drawn, 0 gone) and grows back. */
  private readonly drawn: Bulwark[] = [];
  private cut: number[] = [];
  private readonly sys: Systems = { mines: [], burns: [], mineT: 0, ventT: 0, arcT: 0 };
  private readonly eye = new Vector3();
  private readonly glow = glowTexture();
  private readonly rng: Rng;
  private readonly rig = new CameraRig();
  private readonly post: Post;
  private readonly subject: CameraSubject = { x: 0, z: 0, heading: 0, yawRate: 0, speedFrac: 0 };
  private time = 0;
  private w = 1;
  private h = 1;

  constructor(private readonly renderer: WebGLRenderer, private readonly tier: QualityTier, private readonly world: DuelWorld, private readonly reduceMotion: boolean, readonly me: number) {
    this.env = new Environment(this.scene, renderer);
    this.env.setShadow(tier.shadow);
    // a Duel's map has its own sky: its palette, its own clouds
    const map = world.duel ? duelMap(world.arena.map ?? 0) : null;
    this.env.setSky(map ? skyFor(world.arena.seed + (world.arena.map ?? 0) * 7919, map.palette) : skyFor(world.arena.seed, null));
    this.arena = world.arena;
    this.rocks = new RockView(this.scene);
    this.fx = new Effects(this.scene, this.glow, renderer, tier.name === 'low' || tier.name === 'phone' ? 512 : 1024);
    this.fx.setLights(tier.name !== 'low');
    this.streaks = new Streaks(this.scene);
    this.weapons = new WeaponView(this.streaks);
    this.enemies = new EnemyView(this.scene, this.glow, this.streaks);
    this.enemies.fx = this.fx;
    this.arsenal = new ArsenalView(this.scene);
    this.fence = new Fence(world.arena.long, world.arena.wide, world.duel ? DUEL_FIELD.sentinels : ARENA.sentinels);
    this.gates = world.duel ? [] : [new GateView(0), new GateView(1)];
    this.dust = new DustView(glowTexture(), world.arena.clouds ?? []);
    this.warps = (world.arena.warps ?? []).map((w) => new WarpView(w));
    this.scene.add(this.fence.root, ...this.gates.map((g) => g.root), this.smoke.root, this.dust.root, this.drop.root, ...this.warps.map((w) => w.root));
    this.rng = new Rng(world.arena.seed);
    this.bulwarks = world.arena.rocks.map((r) => ({
      id: 50_000 + r.id, x: r.x, z: r.z, vx: 0, vz: 0, r: r.r, variant: r.id % 3,
      ax: this.rng.next() - 0.5, ay: this.rng.next() - 0.5, az: this.rng.next() - 0.5, spin: 0.02 + this.rng.next() * 0.05, age: 99, hp: 1, maxHp: 1, pinned: true,
    }));
    this.drawn = this.bulwarks.map((b) => ({ ...b }));
    this.cut = this.bulwarks.map(() => 1);
    this.post = new Post(renderer, this.scene, this.rig.camera, tier);
    this.sync();
    const p = world.state.players[me];
    if (p) { this.subject.x = p.s.x; this.subject.z = p.s.z; this.subject.heading = p.s.heading; }
  }

  /** Rock that would stand between the camera and your ship (or right at the lens) shrinks out of the way. */
  private clearView(cx: number, cz: number, dt: number): void {
    const sx = this.subject.x - cx, sz = this.subject.z - cz, len2 = Math.max(1, sx * sx + sz * sz);
    this.bulwarks.forEach((b, i) => {
      const bx = b.x - cx, bz = b.z - cz;
      const t = (bx * sx + bz * sz) / len2;
      const off = t < 0 ? Math.hypot(bx, bz) : Math.hypot(bx - sx * Math.min(1, t), bz - sz * Math.min(1, t));
      const block = Math.hypot(bx, bz) < b.r + 12 || (t > -0.15 && t < 1.05 && off < b.r * 1.15 + 2);
      const k = this.reduceMotion ? 1 : Math.min(1, dt * 7);
      this.cut[i] = this.cut[i]! + ((block ? 0 : 1) - this.cut[i]!) * k;
      this.drawn[i]!.r = b.r * this.cut[i]!;
    });
  }

  /** Builds or drops ship models to match who is in which seat (a pilot joins, leaves, or a seat changes hands). */
  private sync(): void {
    const ps = this.world.state.players;
    for (let i = 0; i < SHIP_SLOTS; i++) {
      const p = ps[i] ?? null, v = this.pilots[i];
      if (v && (!p || p.ship !== v.ship)) {
        if (v.view) this.scene.remove(v.view.root);
        this.pilots[i] = null;
      }
      if (p && !this.pilots[i]) {
        const d = duelShip(p.ship);
        let view: ShipView | null = null, alien: Alien | null = null;
        if (d.kind === 'wayward') { view = new ShipView(this.glow); this.scene.add(view.root); }
        else alien = makeAlien(p.ship, i, this.rng);
        // a bigger ship's camera stands further back
        if (i === this.me) this.rig.reach = Math.max(1, d.r / 1.5);
        this.pilots[i] = { ship: p.ship, view, alien, px: p.s.x, pz: p.s.z, ph: p.s.heading, pose: newShip(), hitT: 0 };
      }
    }
  }

  /** Before each step: where every ship is now, so a frame can be drawn between this and the next. */
  remember(): void {
    this.sync();
    this.world.state.players.forEach((p, i) => { const v = this.pilots[i]; if (p && v) { v.px = p.s.x; v.pz = p.s.z; v.ph = p.s.heading; } });
  }

  /** The screen's size in CSS pixels. */
  resize(w: number, h: number): void {
    this.w = w; this.h = h;
    this.rig.resize(w, h, 0);
    // the composer sizes the renderer to its own size; put the canvas back after
    this.post.setSize(w, h);
    this.rig.snap(this.subject);
    fitRenderer(this.renderer, this.tier);
  }

  rect(): ViewRect { return { x: 0, y: 0, w: this.w, h: this.h }; }

  /** Where a world point lands on screen (CSS pixels), and whether it is in front of the camera. */
  project(x: number, z: number): { x: number; y: number; ahead: boolean } {
    const p = new Vector3(x, 0, z).project(this.rig.camera);
    return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, ahead: p.z < 1 };
  }

  /** Snaps the camera behind the ship (after a long wait, or a rewind that moved it far). */
  snap(): void { this.rig.snap(this.subject); }

  /** The sim's events: blasts, hits, kills, the fence. */
  hear(events: readonly DuelEvent[]): void {
    const st = this.world.state;
    for (const e of events) {
      if (e.type === 'boom') this.fx.explode(e.x, 0, e.z, e.kind === 'mine' ? 2.2 : 1.8, [3, 1.8, 0.7], 'metal');
      else if (e.type === 'hit') {
        const v = this.pilots[e.p];
        if (v) v.hitT = 0.14;
        if (e.shield) v?.view?.flareShield(true, e.x, e.z);
        this.fx.flash(e.x, 0.3, e.z, 0.9, e.shield ? [0.8, 2.2, 2.6] : [3, 1.8, 0.8], 0.12);
      } else if (e.type === 'kill') {
        const d = duelShip(st.players[e.p]?.ship ?? this.pilots[e.p]?.ship ?? 'c_patrol');
        this.fx.explode(e.x, 0, e.z, d.r * 1.3, TINT[factionOf(d)], 'metal');
      } else if (e.type === 'rockHit') this.fx.flash(e.x, 0.3, e.z, 0.5, [2.4, 1.8, 1.2], 0.08);
      else if (e.type === 'gateHit') {
        this.gates[e.side]?.flare();
        this.fx.flash(e.x, 0.3, e.z, e.dmg > 4 ? 2.2 : 1.1, [2.6, 2.2, 1.6], 0.14);
        if (e.dmg > 4) this.fx.burst(e.x, 0.3, e.z, 10, [3, 2, 1], 14);
      } else if (e.type === 'turretShot') {
        const at = turretAt(e.side, e.k);
        this.fx.flash(at.x + gateFace(e.side) * 2.6, 0.2, at.z, 0.9, [2.6, 1.6, 1.4], 0.1);
      } else if (e.type === 'blade') {
        this.fx.flash(e.x, 0.3, e.z, 2, [3, 2.2, 1.2], 0.16);
        this.fx.burst(e.x, 0.3, e.z, 16, [3, 2.2, 1.2], 18);
      } else if (e.type === 'run') {
        const gx = gateX(e.side);
        this.fx.ring(gx, 0, 0, GATE.throat * 1.4, [1.2, 2.4, 3], 0.6);
        this.fx.light(gx, 2, 0, [1.2, 2.2, 3], 8, 0.5);
      } else if (e.type === 'fenceHit') this.fx.flash(e.x, 0, e.z, 2.4, [0.9, 1.25, 1.9], 0.22);
      // a Duel's specials: a flash in the ship's colours, and a sign of what it did
      else if (e.type === 'warp') {
        this.fx.ring(e.x, 0, e.z, WARP.throat * 1.4, [0.8, 2.2, 2.6], 0.5);
        this.fx.flash(e.tx, 0.3, e.tz, 3, [0.8, 2.2, 2.6], 0.25);
        this.warps.forEach((v) => { if (v.at(e.x, e.z) || v.at(e.tx, e.tz)) v.flare(); });
      } else if (e.type === 'special') {
        const d = duelShip(st.players[e.p]?.ship ?? 'c_patrol'), tint = TINT[factionOf(d)];
        if (e.kind === 'dash') this.fx.burst(e.x, 0.3, e.z, 14, tint, 16);
        else if (e.kind === 'wall' || e.kind === 'mend') this.fx.ring(e.x, 0, e.z, d.r * 2.6, [0.8, 2.2, 2.6], 0.5);
        else if (e.kind === 'scan') this.fx.ring(e.x, 0, e.z, 30, [0.8, 2.2, 2.6], 0.8);
        else if (e.kind !== 'cloak') this.fx.flash(e.x, 0.4, e.z, d.r * 1.6, tint, 0.2);
      } else if (e.type === 'webbed') this.fx.ring(e.x, 0, e.z, 4, [1.2, 2.6, 1.4], 0.6);
    }
  }

  /**
   * Compile every program this field will use before it is seen, behind the loading cover: hidden things too (a drop,
   * smoke, a flare), into the buffer the post chain really draws to. Without it the first frames of a round each stall
   * on a phone while a shader links, which reads as a glitch at the start. Resolves once every link is done.
   */
  warm(): Promise<unknown> {
    const hidden: Object3D[] = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    const r = this.renderer, was = r.getRenderTarget();
    let compiling: Promise<unknown>;
    try {
      r.setRenderTarget(this.post.composer?.inputBuffer ?? null);
      compiling = r.compileAsync(this.scene, this.rig.camera);
    } catch (e) {
      compiling = Promise.reject(e);
    } finally {
      r.setRenderTarget(was);
      for (const o of hidden) o.visible = false;
    }
    return compiling;
  }

  /** Let go of the GPU's copies: a new duel builds a new view. */
  dispose(): void {
    disposeScene(this.scene);
    this.post.composer?.dispose();
  }

  /** Draw one frame: `alpha` is how far between the last step and the next. */
  render(alpha: number, dt: number): void {
    this.time += dt;
    this.sync();
    const st = this.world.state;
    const aliens: Alien[] = [];
    const lances: Bolt[] = [], torps: Torpedo[] = [], shots: Shot[] = [];
    this.sys.mines.length = 0;
    let n = 0;
    this.eye.set(0, 0, 0);
    st.players.forEach((p, i) => {
      const v = this.pilots[i];
      if (!p || !v) return;
      const d = duelShip(p.ship);
      v.hitT = Math.max(0, v.hitT - dt);
      const x = v.px + (p.s.x - v.px) * alpha, z = v.pz + (p.s.z - v.pz) * alpha, hd = v.ph + (p.s.heading - v.ph) * alpha;
      const speed = Math.min(1, Math.hypot(p.s.vx, p.s.vz) / topSpeed(duelBuild(p.ship).hull));
      if (i === this.me && p.alive) {
        const s = this.subject;
        s.x = x; s.z = z; s.heading = hd; s.yawRate = p.s.yawRate; s.speedFrac = speed;
      }
      // a Duel's sight: the other ship out of your sight isn't drawn (the HUD keeps where it was last seen)
      const me0 = st.players[this.me];
      const unseen = p.hidden > 0 && !!me0 && me0.alive && p.team !== me0.team;
      if (v.view) {
        v.view.root.visible = p.alive && !unseen;
        Object.assign(v.pose, p.s, { x, z, heading: hd });
        v.view.speedFrac = speed;
        v.view.update(v.pose, dt, this.reduceMotion);
      } else if (v.alien && p.alive && !unseen) {
        const a = v.alien;
        a.x = x; a.z = z; a.y = 0; a.face = hd; a.vx = p.s.vx; a.vz = p.s.vz;
        a.roll = p.s.rollT >= 0 ? p.s.rollT : -1; a.rollDir = p.s.rollDir;
        // your own hull doesn't flash white when hit: that close, it fills the screen (the shield flare and the HUD say it)
        a.hp = p.hull; a.maxHp = d.hull; a.hitT = i === this.me ? 0 : v.hitT;
        // a ghost roll: the enemy's ship all but gone, a friend's (and your own) only faint
        const mine = st.players[this.me];
        a.cloak = p.ghost > 0 ? (mine && p.team !== mine.team ? 0.46 : 0.22) : 0;
        // your own cloak (a Duel's special): faint, so you know it holds
        if (d.special === 'cloak' && p.specT > 0) a.cloak = 0.3;
        aliens.push(a);
      }
      if (p.alive) { this.eye.x += p.s.x; this.eye.z += p.s.z; n++; }
      // this player's own Wayward fires her own lances; every other hull fires its faction's bolts
      if (d.kind === 'wayward' && i === this.me) lances.push(...p.bolts);
      else for (const b of p.bolts) shots.push({ id: 0, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, life: b.life, r: 0.32, faction: factionOf(d), hp: 0, seek: 0, split: 0 });
      torps.push(...p.torps);
      this.sys.mines.push(...p.sys.mines);
    });
    if (n) this.eye.multiplyScalar(1 / n);
    // a Duel's webs in flight, in the Thren's colours; its smoke
    for (const w of st.match?.webs ?? []) shots.push({ id: 0, x: w.x, y: 0, z: w.z, vx: w.vx, vy: 0, vz: w.vz, life: w.life, r: 0.7, faction: 'thren', hp: 0, seek: 0, split: 0 });
    this.smoke.update(st.match?.smokes ?? [], this.time);
    this.dust.update(this.time);
    for (const w of this.warps) w.update(this.time);
    this.drop.update(this.world.duel ? st.cell : null, this.time);
    // the gates' mines, armed ones only, drawn as any mine is (Gate War's: a Duel has no gates)
    if (!this.world.duel) st.gates.forEach((g, side) => g.mines.forEach((m, k) => {
      if (m > 0) return;
      const at = gateMineAt(side, k);
      this.sys.mines.push({ id: 900_000 + side * 32 + k, x: at.x, z: at.z, vx: 0, vz: 0, life: 99, arm: 0, fuse: -1, boost: 1 });
    }));
    // the gates' turret bolts, in their army's fire
    st.gates.forEach((g, side) => {
      for (const b of g.bolts) shots.push({ id: 0, x: b.x, y: 0, z: b.z, vx: b.vx, vy: 0, vz: b.vz, life: b.life, r: 0.36, faction: st.armies[side]!, hp: 0, seek: 0, split: 0 });
    });

    this.streaks.begin();
    this.weapons.update(lances, torps, 1, this.fx, dt, this.time);
    this.fx.drawStreaks(this.streaks);
    this.enemies.eye.copy(this.eye);
    this.enemies.update(aliens, [], shots, [], 1, dt);
    this.streaks.end();
    this.fx.update(dt);

    // waiting to respawn: the camera stays where you went down and turns, unhurried, to the ship that did it
    const mine = st.players[this.me];
    const by = mine && !mine.alive && mine.lastBy >= 0 ? st.players[mine.lastBy] : null;
    if (by?.alive && !this.reduceMotion) {
      const s = this.subject, want = Math.atan2(-(by.s.z - s.z), by.s.x - s.x);
      let d = want - s.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      s.heading += d * Math.min(1, dt * 1.8);
      s.yawRate = 0; s.speedFrac = Math.max(0, s.speedFrac - dt);
    }
    this.rig.update(this.subject, dt, this.reduceMotion);
    const cam = this.rig.camera;
    this.clearView(cam.position.x, cam.position.z, dt);
    this.rocks.update([], this.drawn, 1, dt, this.subject.x, this.subject.z);
    this.arsenal.update(this.sys, dt, cam.position);
    this.fence.shrink(st.match?.fence ?? 1);
    this.fence.update(dt);
    const team = st.players[this.me]?.team ?? 0;
    this.gates.forEach((g, side) => g.update(dt, st.gates[side as 0 | 1], st.tick, alpha, side === team));
    this.env.update(cam, this.subject.x, this.subject.z, 0, 0, dt);
    this.env.belt.group.visible = false; // the far belt would line up with the fence and read as rock on it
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

/**
 * The picker's stage: one roster ship turning slowly under an Arcade sky, seen three-quarters from a little above.
 * `show` swaps the ship; `render` draws a frame on the shared canvas. `offset` sets the ship right of the middle, clear of
 * the picker's card on the left.
 */
export class ShipShowcase {
  readonly scene = new Scene();
  private readonly env: Environment;
  private readonly enemies: EnemyView;
  private readonly streaks: Streaks;
  private readonly rig = new CameraRig();
  private post: Post;
  private readonly glow = glowTexture();
  private readonly rng = new Rng(7);
  private wayward: ShipView | null = null;
  private alien: Alien | null = null;
  private readonly pose = newShip();
  private readonly across = new Vector3();
  private id: DuelShipId = 'c_patrol';
  private paintKey = '';
  private shown = 0;
  private turn = 0.6;
  private w = 1;
  private h = 1;
  offset = 0.2;

  constructor(private readonly renderer: WebGLRenderer, private tier: QualityTier, seed: number) {
    this.env = new Environment(this.scene, renderer);
    this.env.setShadow(tier.shadow);
    this.env.setSky(skyFor(seed, null));
    this.streaks = new Streaks(this.scene);
    this.enemies = new EnemyView(this.scene, this.glow, this.streaks);
    this.post = new Post(renderer, this.scene, this.rig.camera, tier);
    this.show('c_patrol');
  }

  /** The ship on show, in a race paint (content/race.ts PAINTS) or its own colours. */
  show(id: DuelShipId, paint: readonly [number, number, number] | null = null): void {
    const key = paint?.join(',') ?? '';
    if (!DUEL_SHIPS.some((s) => s.id === id) || (id === this.id && key === this.paintKey && (this.wayward || this.alien))) return;
    this.id = id;
    this.paintKey = key;
    if (this.wayward) { this.scene.remove(this.wayward.root); this.wayward = null; }
    this.alien = null;
    if (duelShip(id).kind === 'wayward') { this.wayward = new ShipView(this.glow); this.scene.add(this.wayward.root); }
    else {
      // a fresh id for each ship shown, so the hull drawn is this one and in this paint
      this.alien = makeAlien(id, this.shown++, this.rng);
      if (paint) this.alien.paint = paint;
    }
  }

  /** The screen's size in CSS pixels, drawn at `ratio` pixels per CSS pixel (Race's governor; the tier's cap without one). */
  resize(w: number, h: number, ratio?: number): void {
    this.w = w; this.h = h;
    this.rig.resize(w, h, 0);
    this.post.setSize(w, h);
    fitRenderer(this.renderer, this.tier, 1, ratio);
  }

  /** Race's governor moved to another tier: a new post chain and the shadow's size. */
  setTier(tier: QualityTier): void {
    if (tier === this.tier) return;
    this.tier = tier;
    this.post.composer?.dispose();
    this.post = new Post(this.renderer, this.scene, this.rig.camera, tier);
    this.post.setSize(this.w, this.h);
    this.env.setShadow(tier.shadow);
  }

  render(dt: number): void {
    this.turn += dt * 0.3;
    const heading = this.turn;
    Object.assign(this.pose, { x: 0, z: 0, heading, vx: 0, vz: 0 });
    this.streaks.begin();
    if (this.wayward) { this.wayward.speedFrac = 0.35; this.wayward.update(this.pose, dt, false); }
    const aliens: Alien[] = [];
    if (this.alien) { const a = this.alien; a.x = 0; a.z = 0; a.y = 0; a.face = heading; a.vx = 0; a.vz = 0; a.roll = -1; aliens.push(a); }
    this.enemies.update(aliens, [], [], [], 1, dt);
    this.streaks.end();
    // framed by the ship's size; the camera slides left so the ship sits right of the middle
    const d = duelShip(this.id), cam = this.rig.camera;
    const dist = 3.5 + d.r * 3.3, aspect = this.w / Math.max(1, this.h);
    cam.position.set(dist * 0.55, dist * 0.38, dist * 0.74);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const side = this.offset * 2 * dist * Math.tan((cam.fov * Math.PI) / 360) * aspect;
    this.across.setFromMatrixColumn(cam.matrixWorld, 0);
    cam.position.addScaledVector(this.across, -side);
    cam.updateMatrixWorld();
    this.env.update(cam, 0, 0, 0, 0, dt);
    this.env.belt.group.visible = false; // no passing rocks in front of the ship on show
    if (!this.post.render(dt)) this.renderer.render(this.scene, cam);
  }

  dispose(): void {
    disposeScene(this.scene);
    this.post.composer?.dispose();
  }
}
