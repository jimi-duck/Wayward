import { Scene, Vector3, type WebGLRenderer } from 'three';
import { duelShip, type DuelShip } from '../content/duel';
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
import { ShipView } from './ships';
import { skyFor } from './sky';
import { Streaks } from './streaks';
import { glowTexture } from './textures';
import { WeaponView } from './weapons';

// ── the Duel, drawn ────────────────────────────────────────────────────────
// One scene, two chase cameras, the screen split down the middle: player 1 on
// the left, player 2 on the right (docs/DUEL.md). The parts are the game's own:
// the sky and its sun (Environment), the big rocks (RockView), the Wayward
// (ShipView) and the faction hulls (EnemyView), lances and torpedoes
// (WeaponView), mines (ArsenalView), blasts (Effects), each view through its
// own post chain.

/** The faction whose metal and fire colour a roster ship wears. */
const FACTION: Record<DuelShip['kind'], Faction> = { wayward: 'custody', scout: 'gutter', raptor: 'gutter', stalker: 'gutter', lancer: 'custody', warbird: 'office' };
const TINT: Record<Faction, RGB> = { gutter: [3, 1.6, 0.5], custody: [1.4, 2, 3], office: [3, 2.4, 0.8], voice: [0.8, 2.6, 1.4], thren: [2.6, 1, 2.6] };

interface Pilot {
  /** The Wayward's model, or a faction hull drawn as an enemy is. */
  ship: ShipView | null;
  alien: Alien | null;
  rig: CameraRig;
  post: Post;
  subject: CameraSubject;
  /** Where it was a step ago, for drawing between steps. */
  px: number; pz: number; ph: number;
  pose: ShipState;
  hitT: number;
  dead: boolean;
}

export interface ViewRect { x: number; y: number; w: number; h: number; }

export class DuelView {
  readonly scene = new Scene();
  private readonly env: Environment;
  private readonly rocks: RockView;
  private readonly fx: Effects;
  private readonly streaks: Streaks;
  private readonly weapons: WeaponView;
  private readonly enemies: EnemyView;
  private readonly arsenal: ArsenalView;
  private readonly pilots: [Pilot, Pilot];
  private readonly bulwarks: Bulwark[];
  private readonly sys: Systems = { mines: [], burns: [], mineT: 0, ventT: 0, arcT: 0 };
  private readonly eye = new Vector3();
  private time = 0;
  private w = 1;
  private h = 1;

  constructor(private readonly renderer: WebGLRenderer, private readonly tier: QualityTier, private readonly world: DuelWorld, private readonly reduceMotion: boolean) {
    const glow = glowTexture();
    this.env = new Environment(this.scene, renderer);
    this.env.setShadow(tier.shadow);
    this.env.setSky(skyFor(world.arena.seed, null));
    this.rocks = new RockView(this.scene);
    this.fx = new Effects(this.scene, glow, renderer, tier.name === 'low' || tier.name === 'phone' ? 512 : 1024);
    this.fx.setLights(tier.name !== 'low');
    this.streaks = new Streaks(this.scene);
    this.weapons = new WeaponView(this.streaks);
    this.enemies = new EnemyView(this.scene, glow, this.streaks);
    this.enemies.fx = this.fx;
    this.arsenal = new ArsenalView(this.scene);
    const rng = new Rng(world.arena.seed);
    this.bulwarks = world.arena.rocks.map((r) => ({
      id: 50_000 + r.id, x: r.x, z: r.z, vx: 0, vz: 0, r: r.r, variant: r.id % 3,
      ax: rng.next() - 0.5, ay: rng.next() - 0.5, az: rng.next() - 0.5, spin: 0.02 + rng.next() * 0.05, age: 99, hp: 1, maxHp: 1, pinned: true,
    }));
    this.pilots = [0, 1].map((i) => this.pilot(i as 0 | 1, glow, rng)) as [Pilot, Pilot];
  }

  private pilot(i: 0 | 1, glow: ReturnType<typeof glowTexture>, rng: Rng): Pilot {
    const p = this.world.state.players[i], d = duelShip(p.ship);
    let ship: ShipView | null = null, alien: Alien | null = null;
    if (d.kind === 'wayward') {
      ship = new ShipView(glow);
      this.scene.add(ship.root);
    } else {
      alien = spawnAlien(d.kind, newShip(), 0, rng, { x: p.s.x, y: 0, z: p.s.z }, { variant: d.kind });
      alien.faction = FACTION[d.kind];
      alien.id = 90_000 + i;
      alien.cloak = 0; alien.y = alien.cruiseY = 0; alien.r = d.r;
    }
    const rig = new CameraRig();
    rig.reach = Math.max(1, d.r / duelShip('wayward').r);
    const post = new Post(this.renderer, this.scene, rig.camera, this.tier);
    const subject = { x: p.s.x, z: p.s.z, heading: p.s.heading, yawRate: 0, speedFrac: 0 };
    return { ship, alien, rig, post, subject, px: p.s.x, pz: p.s.z, ph: p.s.heading, pose: newShip(), hitT: 0, dead: false };
  }

  /** Before each step: where every ship is now, so a frame can be drawn between this and the next. */
  remember(): void {
    this.world.state.players.forEach((p, i) => { const v = this.pilots[i]!; v.px = p.s.x; v.pz = p.s.z; v.ph = p.s.heading; });
  }

  /** The screen's size in CSS pixels: each player gets half the width. */
  resize(w: number, h: number): void {
    this.w = w; this.h = h;
    for (const v of this.pilots) {
      v.rig.resize(w / 2, h, 0);
      // the composer sizes the renderer to its own size; put the canvas back after
      v.post.setSize(w / 2, h);
      v.rig.snap(v.subject);
    }
    fitRenderer(this.renderer, this.tier);
  }

  /** Each half of the screen, in CSS pixels, for the HUD. */
  rect(i: 0 | 1): ViewRect { return { x: i === 0 ? 0 : this.w / 2, y: 0, w: this.w / 2, h: this.h }; }

  /** Where a world point lands in player i's half (CSS pixels within that half), and whether it is in front of the camera. */
  project(i: 0 | 1, x: number, z: number): { x: number; y: number; ahead: boolean } {
    const p = new Vector3(x, 0, z).project(this.pilots[i].rig.camera);
    return { x: (p.x + 1) / 2 * (this.w / 2), y: (1 - p.y) / 2 * this.h, ahead: p.z < 1 };
  }

  /** The sim's events: blasts, hits, kills. */
  hear(events: readonly DuelEvent[]): void {
    const st = this.world.state;
    for (const e of events) {
      if (e.type === 'boom') this.fx.explode(e.x, 0, e.z, e.kind === 'mine' ? 2.2 : 1.8, [3, 1.8, 0.7], 'metal');
      else if (e.type === 'hit') {
        const v = this.pilots[e.p];
        v.hitT = 0.14;
        if (e.shield) v.ship?.flareShield(true, e.x, e.z);
        this.fx.flash(e.x, 0.3, e.z, 0.9, e.shield ? [0.8, 2.2, 2.6] : [3, 1.8, 0.8], 0.12);
      } else if (e.type === 'kill') {
        const d = duelShip(st.players[e.p].ship);
        this.fx.explode(e.x, 0, e.z, d.r * 1.3, TINT[FACTION[d.kind]], 'metal');
      } else if (e.type === 'rockHit') this.fx.flash(e.x, 0.3, e.z, 0.5, [2.4, 1.8, 1.2], 0.08);
    }
  }

  /** Let go of the GPU's copies: a rematch builds a new view. */
  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as { geometry?: { dispose(): void }; material?: { dispose(): void } | Array<{ dispose(): void }> };
      m.geometry?.dispose();
      if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose()); else m.material?.dispose();
    });
    for (const v of this.pilots) v.post.composer?.dispose();
    this.scene.clear();
  }

  /** Draw one frame: `alpha` is how far between the last step and the next. */
  render(alpha: number, dt: number): void {
    this.time += dt;
    const st = this.world.state;
    const aliens: Alien[] = [];
    const lances: Bolt[] = [], torps: Torpedo[] = [], shots: Shot[] = [];
    this.sys.mines.length = 0;
    st.players.forEach((p, i) => {
      const v = this.pilots[i]!, d = duelShip(p.ship);
      v.hitT = Math.max(0, v.hitT - dt);
      const x = v.px + (p.s.x - v.px) * alpha, z = v.pz + (p.s.z - v.pz) * alpha, hd = v.ph + (p.s.heading - v.ph) * alpha;
      const top = topSpeed(duelBuild(p.ship).hull);
      if (p.alive) {
        v.subject.x = x; v.subject.z = z; v.subject.heading = hd; v.subject.yawRate = p.s.yawRate;
        v.subject.speedFrac = Math.min(1, Math.hypot(p.s.vx, p.s.vz) / top);
      }
      if (v.ship) {
        v.ship.root.visible = p.alive;
        Object.assign(v.pose, p.s, { x, z, heading: hd });
        v.ship.speedFrac = v.subject.speedFrac;
        v.ship.update(v.pose, dt, this.reduceMotion);
      } else if (v.alien && p.alive) {
        const a = v.alien;
        a.x = x; a.z = z; a.y = 0; a.face = hd; a.vx = p.s.vx; a.vz = p.s.vz;
        a.roll = p.s.rollT >= 0 ? p.s.rollT : -1; a.rollDir = p.s.rollDir;
        a.hp = p.hull; a.maxHp = d.hull; a.hitT = v.hitT;
        aliens.push(a);
      }
      // the Wayward fires her own lances; a faction hull fires its faction's bolts
      if (d.kind === 'wayward' && i === 0) lances.push(...p.bolts);
      else for (const b of p.bolts) shots.push({ id: 0, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, life: b.life, r: 0.32, faction: d.kind === 'wayward' ? 'custody' : FACTION[d.kind], hp: 0, seek: 0, split: 0 });
      torps.push(...p.torps);
      this.sys.mines.push(...p.sys.mines);
    });

    this.eye.set((st.players[0].s.x + st.players[1].s.x) / 2, 0, (st.players[0].s.z + st.players[1].s.z) / 2);
    this.streaks.begin();
    this.weapons.update(lances, torps, 1, this.fx, dt, this.time);
    this.fx.drawStreaks(this.streaks);
    this.enemies.eye.copy(this.eye);
    this.enemies.update(aliens, [], shots, [], 1, dt);
    this.streaks.end();
    this.fx.update(dt);

    const r = this.renderer;
    r.setScissorTest(true);
    this.pilots.forEach((v, i) => {
      v.rig.update(v.subject, dt, this.reduceMotion);
      const cam = v.rig.camera;
      this.rocks.update([], this.bulwarks, 1, i === 0 ? dt : 0, v.subject.x, v.subject.z);
      this.arsenal.update(this.sys, i === 0 ? dt : 0, cam.position);
      this.env.update(cam, v.subject.x, v.subject.z, 0, 0, i === 0 ? dt : 0);
      const half = this.w / 2;
      r.setViewport(i * half, 0, half, this.h);
      r.setScissor(i * half, 0, half, this.h);
      if (!v.post.render(dt)) r.render(this.scene, cam);
    });
    r.setScissorTest(false);
    r.setViewport(0, 0, this.w, this.h);
  }
}
