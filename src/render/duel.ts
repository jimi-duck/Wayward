import {
  AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, Scene, Vector3, type WebGLRenderer,
} from 'three';
import { ARENA, BATTLE, DUEL_SHIPS, duelShip, SHIP_SLOTS, type DuelShip, type DuelShipId } from '../content/duel';
import { spawnAlien, type Alien, type Faction, type Shot } from '../sim/enemies';
import { Rng } from '../sim/rng';
import { newShip, topSpeed, type ShipState } from '../sim/ship';
import type { Systems } from '../sim/arsenal';
import type { Bulwark } from '../sim/field';
import { duelBuild, type DuelEvent, type DuelWorld } from '../sim/duel/world';
import type { Bolt, Torpedo } from '../sim/weapons';
import { ArsenalView } from './arsenal';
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
const FENCE = new Color('#FFAB2E').multiplyScalar(2.2);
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

/** The fence: Sentinels round the edge and three amber beams between each pair. */
class Fence {
  readonly root = new Group();
  readonly towers: Sentinel[] = [];
  private readonly mat: MeshBasicMaterial;
  private t = 0;

  constructor(radius: number, count: number) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const s = sentinelAt('locked');
      s.root.scale.setScalar(SENTINEL_SCALE);
      // its scanner (where the beams leave from) at the ships' height, its face to the middle
      s.root.position.set(Math.cos(a) * radius, -SENTINEL_LINK_Y * SENTINEL_SCALE, -Math.sin(a) * radius);
      s.root.rotation.y = a - Math.PI / 2;
      this.towers.push(s);
      this.root.add(s.root);
    }
    this.mat = new MeshBasicMaterial({ color: FENCE.clone(), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false });
    const beams = new InstancedMesh(new CylinderGeometry(0.09, 0.09, 1, 5, 1, true), this.mat, count * BEAMS.length);
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), dir = new Vector3(), mid = new Vector3(), sc = new Vector3();
    let k = 0;
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * Math.PI * 2, a1 = ((i + 1) / count) * Math.PI * 2;
      const x0 = Math.cos(a0) * radius, z0 = -Math.sin(a0) * radius, x1 = Math.cos(a1) * radius, z1 = -Math.sin(a1) * radius;
      dir.set(x1 - x0, 0, z1 - z0);
      const len = dir.length();
      dir.normalize();
      q.setFromUnitVectors(up, dir);
      for (const y of BEAMS) {
        mid.set((x0 + x1) / 2, y, (z0 + z1) / 2);
        sc.set(1, len, 1);
        m.compose(mid, q, sc);
        beams.setMatrixAt(k++, m);
      }
    }
    beams.frustumCulled = false;
    this.root.add(beams);
  }

  update(dt: number, cam: Vector3): void {
    this.t += dt;
    // a slow hum in the beams, never a flicker
    this.mat.color.copy(FENCE).multiplyScalar(0.85 + 0.15 * Math.sin(this.t * 2.2));
    for (const s of this.towers) {
      s.detailFor(cam.distanceTo(s.root.position) / SENTINEL_SCALE);
      s.update(dt);
    }
  }
}

/** The relay in the middle: a ring on the plane at its reach, a column of light over it, and an arc that fills as a
 *  side takes it. Your side's colour is steel blue (your hand), the enemy's red (threat), nobody's teal (information),
 *  contested dull gold (caution). */
const RELAY_COLOUR = { mine: new Color('#86A9D1'), theirs: new Color('#C94A3F'), none: new Color('#39AEB7'), both: new Color('#C9AB66') };
class Relay {
  readonly root = new Group();
  private readonly ringMat = new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide });
  private readonly arcMat = new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide });
  private readonly beamMat = new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, opacity: 0.35 });
  private readonly arc: Mesh;
  private shown = -2;
  private t = 0;

  constructor() {
    const r = BATTLE.relayR;
    const ring = new Mesh(new RingGeometry(r - 0.22, r + 0.22, 128), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.6;
    this.arc = new Mesh(new RingGeometry(r + 0.7, r + 1.5, 128, 1, 0, 0.001), this.arcMat);
    this.arc.rotation.x = -Math.PI / 2;
    this.arc.position.y = -0.6;
    // the column: tall and thin, brightest at the foot
    const beam = new Mesh(new CylinderGeometry(0.5, 1.4, 90, 12, 1, true), this.beamMat);
    beam.position.y = 44;
    const core = new Mesh(new CylinderGeometry(0.18, 0.4, 90, 8, 1, true), this.arcMat);
    core.position.y = 44;
    this.root.add(ring, this.arc, beam, core);
  }

  update(dt: number, relay: { bal: number; owner: number; in: number }, team: number): void {
    this.t += dt;
    const owner = relay.owner, toMine = team === 0 ? -relay.bal : relay.bal;
    const c = relay.in === 2 ? RELAY_COLOUR.both : owner < 0 ? RELAY_COLOUR.none : owner === team ? RELAY_COLOUR.mine : RELAY_COLOUR.theirs;
    const pulse = relay.in === 2 ? 0.75 + 0.25 * Math.sin(this.t * 6) : 0.9 + 0.1 * Math.sin(this.t * 1.6);
    this.ringMat.color.copy(c).multiplyScalar(2.2 * pulse);
    this.beamMat.color.copy(c).multiplyScalar(1.4 * pulse);
    // the arc: how far it leans each way, in that side's colour
    const lean = Math.round(Math.abs(toMine) * 100) / 100;
    this.arcMat.color.copy(toMine >= 0 ? RELAY_COLOUR.mine : RELAY_COLOUR.theirs).multiplyScalar(2.6);
    if (lean !== this.shown) {
      this.shown = lean;
      const r = BATTLE.relayR;
      this.arc.geometry.dispose();
      this.arc.geometry = new RingGeometry(r + 0.7, r + 1.5, 128, 1, Math.PI / 2, Math.max(0.001, lean * Math.PI * 2));
    }
  }
}

export class DuelView {
  readonly scene = new Scene();
  private readonly env: Environment;
  private readonly rocks: RockView;
  private readonly fx: Effects;
  private readonly streaks: Streaks;
  private readonly weapons: WeaponView;
  private readonly enemies: EnemyView;
  private readonly arsenal: ArsenalView;
  private readonly fence: Fence;
  private readonly relay = new Relay();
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
    this.env.setSky(skyFor(world.arena.seed, null));
    this.rocks = new RockView(this.scene);
    this.fx = new Effects(this.scene, this.glow, renderer, tier.name === 'low' || tier.name === 'phone' ? 512 : 1024);
    this.fx.setLights(tier.name !== 'low');
    this.streaks = new Streaks(this.scene);
    this.weapons = new WeaponView(this.streaks);
    this.enemies = new EnemyView(this.scene, this.glow, this.streaks);
    this.enemies.fx = this.fx;
    this.arsenal = new ArsenalView(this.scene);
    this.fence = new Fence(world.arena.radius, ARENA.sentinels);
    this.scene.add(this.fence.root, this.relay.root);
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
      else if (e.type === 'fenceHit') this.fx.flash(e.x, 0, e.z, 2.4, [FENCE.r, FENCE.g, FENCE.b], 0.22);
    }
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
      if (v.view) {
        v.view.root.visible = p.alive;
        Object.assign(v.pose, p.s, { x, z, heading: hd });
        v.view.speedFrac = speed;
        v.view.update(v.pose, dt, this.reduceMotion);
      } else if (v.alien && p.alive) {
        const a = v.alien;
        a.x = x; a.z = z; a.y = 0; a.face = hd; a.vx = p.s.vx; a.vz = p.s.vz;
        a.roll = p.s.rollT >= 0 ? p.s.rollT : -1; a.rollDir = p.s.rollDir;
        // your own hull doesn't flash white when hit: that close, it fills the screen (the shield flare and the HUD say it)
        a.hp = p.hull; a.maxHp = d.hull; a.hitT = i === this.me ? 0 : v.hitT;
        // a ghost roll: the enemy's ship all but gone, a friend's (and your own) only faint
        const mine = st.players[this.me];
        a.cloak = p.ghost > 0 ? (mine && p.team !== mine.team ? 0.46 : 0.22) : 0;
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
    this.fence.update(dt, cam.position);
    this.relay.update(dt, st.relay, st.players[this.me]?.team ?? 0);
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
  private readonly post: Post;
  private readonly glow = glowTexture();
  private readonly rng = new Rng(7);
  private wayward: ShipView | null = null;
  private alien: Alien | null = null;
  private readonly pose = newShip();
  private readonly across = new Vector3();
  private id: DuelShipId = 'c_patrol';
  private turn = 0.6;
  private w = 1;
  private h = 1;
  offset = 0.2;

  constructor(private readonly renderer: WebGLRenderer, private readonly tier: QualityTier, seed: number) {
    this.env = new Environment(this.scene, renderer);
    this.env.setShadow(tier.shadow);
    this.env.setSky(skyFor(seed, null));
    this.streaks = new Streaks(this.scene);
    this.enemies = new EnemyView(this.scene, this.glow, this.streaks);
    this.post = new Post(renderer, this.scene, this.rig.camera, tier);
    this.show('c_patrol');
  }

  show(id: DuelShipId): void {
    if (!DUEL_SHIPS.some((s) => s.id === id) || (id === this.id && (this.wayward || this.alien))) return;
    this.id = id;
    if (this.wayward) { this.scene.remove(this.wayward.root); this.wayward = null; }
    this.alien = null;
    if (duelShip(id).kind === 'wayward') { this.wayward = new ShipView(this.glow); this.scene.add(this.wayward.root); }
    else this.alien = makeAlien(id, 0, this.rng);
  }

  resize(w: number, h: number): void {
    this.w = w; this.h = h;
    this.rig.resize(w, h, 0);
    this.post.setSize(w, h);
    fitRenderer(this.renderer, this.tier);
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
