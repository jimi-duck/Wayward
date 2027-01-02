import { Frustum, Group, Matrix4, Scene, Vector3, type InstancedMesh, type Object3D, type WebGLRenderer } from 'three';
import { duelShip, type DuelShip, type DuelShipId } from '../content/duel';
import { BLAST, DRIFT, kitOf, RACE, RACE_SHIPS, type KitId } from '../content/race';
import { spawnAlien, type Alien, type Faction } from '../sim/enemies';
import type { Bulwark } from '../sim/field';
import { stage } from '../sim/race/drive';
import type { RaceEvent, RaceWorld } from '../sim/race/world';
import { Rng } from '../sim/rng';
import { newShip } from '../sim/ship';
import { buildStation, animateStation } from './stations';
import { newShot, RaceCam } from './racecam';
import { EnemyView } from './enemies';
import { Environment } from './environment';
import { Effects, type RGB } from './fx';
import { Post } from './post';
import type { QualityTier } from './quality';
import { ItemMarks } from './raceitems';
import { bakeStations, FenceMarks, Gantry, GateMarks, Scenery, TrackMarks } from './racetrack';
import { CrossMarks, LanternMarks } from './racecross';
import { BlastMarks, IceMarks } from './racefrontier';
import { DoorMarks, HallMarks } from './racewreck';
import { GasMarks, MoonMarks } from './racedeep';
import { FlareMarks, PodMarks } from './racecrown';
import { ThresholdMarks, WellMarks } from './racethreshold';
import { CometMarks, ReefMarks } from './racereef';
import { kitParts } from './racekit';
import { fitRenderer } from './renderer';
import { Ribbon, Spot } from './ribbon';
import { rendererTone } from './tone';
import type { PerfLayer } from './sector';
import { RockView } from './rocks';
import { skyFor } from './sky';
import { Streaks } from './streaks';
import { glowTexture } from './textures';

// ── a race, drawn ──────────────────────────────────────────────────────────
// One scene from behind this device's own ship (docs/RACE.md). The ships are the factions' own hulls (EnemyView), under
// the game's sky, rock and post chain. The track and the place round it are render/racetrack.ts, the items on the lane
// render/raceitems.ts. Nothing on the track is red: red stays for a hit.

const factionOf = (d: DuelShip): Faction => d.army;
/** The hulls' economies (render/enemies.ts HullLod): shadows within 30 units of the camera, small parts within 60. */
const HULL_LOD = { shadow: 30, far: 60 } as const;
const VIEW_M = new Matrix4();
/** The rocks' (render/rocks.ts setLod): growth within 80 units of the ship, the coarse shape past 90. */
const ROCK_LOD = { growth: 80, far: 90 } as const;
/** A drift's three stages: teal, then steel blue, then white hot. */
const DRIFT_RGB: [RGB, RGB, RGB] = [[0.9, 2.4, 2.6], [1.3, 1.9, 3], [2, 2.1, 2.3]];
/** The finish's fireworks: teal, white and the caution gold (never red). */
const FIREWORK: RGB[] = [[0.9, 2.6, 2.8], [2.6, 2.6, 2.6], [2.8, 2.1, 0.8], [1.3, 1.9, 3]];

/** How faint a ghost is drawn (render/enemies.ts HullView.cloak: 0.3 is about 40% there). */
const GHOST_CLOAK = 0.3;

interface Pilot { ship: DuelShipId; alien: Alien; px: number; pz: number; ph: number; hitT: number; bank: number; }

function makeAlien(id: DuelShipId, seat: number, rng: Rng): Alien {
  const d = duelShip(id);
  const a = spawnAlien(d.kind as Exclude<DuelShip['kind'], 'wayward'>, newShip(), 0, rng, { x: 0, y: 0, z: 0 }, { variant: d.kind });
  a.faction = factionOf(d);
  a.id = 80_000 + seat;
  a.cloak = 0; a.y = a.cruiseY = 0; a.r = d.r;
  return a;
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
  private readonly crossings: CrossMarks;
  private readonly lanterns: LanternMarks;
  private readonly blasts: BlastMarks;
  private readonly ice: IceMarks;
  private readonly hall: HallMarks;
  private readonly doors: DoorMarks;
  private readonly moon: MoonMarks;
  private readonly gas: GasMarks;
  private readonly reef: ReefMarks;
  private readonly comet: CometMarks;
  private readonly pods: PodMarks;
  private readonly flares: FlareMarks;
  private readonly well: WellMarks;
  private readonly threshold: ThresholdMarks;
  /** Where the racers are drawn this frame (the moon's bore is lit by them), and how far into gas the camera is. */
  private readonly lit: Array<{ x: number; y: number; z: number }> = [];
  private gasK = 0;
  private flash = 0;
  private readonly gantry: Gantry;
  private readonly scenery: Scenery;
  /** Fireworks at my finish: seconds left, and to the next one. */
  private fireworks = 0;
  private fireT = 0;
  /** The ring this device's ship flies to next, last frame (a change lights the hoop it went through). */
  private lastRing = -1;
  /** Where each seat's ship was drawn this frame (the items' rings and lines follow it). */
  private readonly drawn: Array<{ x: number; z: number } | null> = [];
  private readonly props: Group[] = [];
  /** The track's stations, baked together (render/bake.ts). */
  private readonly stations = new Group();
  private readonly pilots: Array<Pilot | null> = [];
  /** A time trial's ghost: its own world (sim/race/ghost.ts), drawn faint and untouchable. */
  private ghostWorld: RaceWorld | null = null;
  private ghost: Pilot | null = null;
  private readonly bulwarks: Bulwark[];
  private readonly glow = glowTexture();
  private readonly rig = new RaceCam();
  /** Fireworks in the sky ahead, as at your finish (a cup's podium). */
  celebrate(): void { this.fireworks = this.reduceMotion ? 1.2 : 3.2; this.fireT = 0; }
    /** How far the camera stands (Settings), as a share of its own distance. */
  set camReach(k: number) { this.rig.reach = k; }
  private post: Post;
  /** What the `?perf` readout has taken out of the picture (ui/perf.ts); the app shares one set across races. */
  off = new Set<PerfLayer>();
  /** The scene's own objects once built: anything added later (a ship's hull on its first frame, a pooled light) is a ship's or an effect's. */
  private readonly known = new Set<Object3D>();
  /** The camera's view this frame, for culling the rocks one by one. */
  private readonly frustum = new Frustum();
  private readonly shipBits: Object3D[] = [];
  private readonly fxBits: Object3D[] = [];
  private readonly subject = newShot();
  /** Looking behind (Q, a pad's Y), held. */
  behind = false;
  private readonly eye = new Vector3();
  private time = 0;
  private w = 1;
  private h = 1;
  /** A spark every few frames while drifting, a puff while boosting. */
  private sparkT = 0;

  private readonly paints = new Map<number, readonly [number, number, number]>();
  /** The lane's climbs, banks and twists (render/ribbon.ts): everything placed by a flat spot is lifted through it. */
  private readonly ribbon: Ribbon;
  private readonly spot = new Spot();
  private readonly lifted = { x: 0, y: 0, z: 0 };

  /** `kit`: the lane's furniture, if not the track's own (the bench's `&kit=`). */
  constructor(private readonly renderer: WebGLRenderer, private tier: QualityTier, public world: RaceWorld, private readonly reduceMotion: boolean, public me: number, kit?: KitId) {
    const t = world.track;
    this.env = new Environment(this.scene, renderer);
    this.env.setShadow(tier.shadow);
    this.env.setSky(skyFor(t.def.seed, null));
    this.env.thinFar();
    this.rocks = new RockView(this.scene);
    // fungus and coral only on the rocks near the ship, and a coarser shape for the far ones
    this.rocks.setLod(ROCK_LOD.growth, ROCK_LOD.far);
    const added = (since: number): Object3D[] => this.scene.children.slice(since);
    let n = this.scene.children.length;
    this.fx = new Effects(this.scene, this.glow, renderer, tier.name === 'low' || tier.name === 'phone' ? 512 : 1024);
    this.fx.setLights(tier.name !== 'low');
    this.streaks = new Streaks(this.scene);
    this.fxBits.push(...added(n));
    n = this.scene.children.length;
    this.enemies = new EnemyView(this.scene, this.glow, this.streaks);
    this.enemies.fx = this.fx;
    // a hull behind the camera isn't drawn, only the near ones cast a shadow, and a far one drops its small parts
    this.enemies.lod = HULL_LOD;
    this.shipBits.push(...added(n));
    const rb = this.ribbon = new Ribbon(t);
    this.rig.ribbon = rb;
    this.marks = new TrackMarks(t, this.glow, rb, kit);
    this.items = new ItemMarks(this.glow, t, rb);
    this.gates = new GateMarks(t, this.glow, rb);
    this.fences = new FenceMarks(t, rb);
    this.crossings = new CrossMarks(t, this.glow, rb);
    const parts = kitParts(kit ?? kitOf(t.def));
    this.lanterns = new LanternMarks(t, this.glow, parts, rb);
    this.blasts = new BlastMarks(t, this.glow, parts.body, rb);
    this.ice = new IceMarks(t, this.glow, rb);
    this.hall = new HallMarks(t, this.glow, parts.body, rb);
    this.doors = new DoorMarks(t, this.glow, parts.body, rb);
    this.moon = new MoonMarks(t, this.glow, rb);
    const sky = skyFor(t.def.seed, null);
    this.gas = new GasMarks(t, rb, [sky.neb[0], sky.neb[1]]);
    this.reef = new ReefMarks(t, rb);
    this.comet = new CometMarks(t, this.glow, rb);
    this.pods = new PodMarks(t, rb);
    this.flares = new FlareMarks(t, this.glow, rb);
    this.well = new WellMarks(t, rb);
    this.threshold = new ThresholdMarks(t, this.glow, rb);
    this.gantry = new Gantry(t, this.glow, rb);
    this.scenery = new Scenery(t, this.glow);
    this.scene.add(this.marks.root, this.items.root, this.gates.root, this.fences.root, this.crossings.root, this.lanterns.root, this.blasts.root, this.ice.root, this.hall.root, this.doors.root, this.moon.root, this.gas.root, this.reef.root, this.comet.root, this.pods.root, this.flares.root, this.well.root, this.threshold.root, this.gantry.root, this.scenery.root);
    // the track's stations in one still group, baked like the dressing (all but their turning parts)
    const stations = this.stations;
    for (const p of t.def.props ?? []) {
      const g = buildStation(p.style, p.name);
      g.position.set(p.x, p.y ?? 0, p.z);
      g.rotation.y = p.rot;
      g.scale.setScalar(p.scale);
      rb.raise(g);
      this.props.push(g);
      stations.add(g);
    }
    bakeStations(stations, new Set());
    this.scene.add(stations);
    const rng = new Rng(t.def.seed);
    this.bulwarks = t.rocks.map((r, k) => {
      // a rock beside a lane that climbs or banks is lifted with it, so it stands where the race has it
      const at = rb.flat ? null : rb.point(new Vector3(r.x, -0.5, r.z));
      return {
        id: 60_000 + k, x: at ? at.x : r.x, z: at ? at.z : r.z, ...(at ? { y: at.y } : {}), vx: 0, vz: 0, r: r.r, variant: k % 3,
        ax: rng.next() - 0.5, ay: rng.next() - 0.5, az: rng.next() - 0.5, spin: 0.02 + rng.next() * 0.05, age: 99, hp: 1, maxHp: 1, pinned: true,
      };
    });
    this.post = new Post(renderer, this.scene, this.rig.camera, tier);
    // a little further back than the open game's chase: a racer wants to see the bend coming
    for (const o of this.scene.children) this.known.add(o);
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
      if (r && !this.pilots[i]) {
        const alien = makeAlien(r.ship, i, rng), tint = this.paints.get(i);
        if (tint) alien.paint = tint;
        this.pilots[i] = { ship: r.ship, alien, px: r.s.x, pz: r.s.z, ph: r.s.heading, hitT: 0, bank: 0 };
      }
    });
  }

  /** A seat's paint (content/race.ts PAINTS), or none: set before the race is first drawn. */
  paint(seat: number, tint: readonly [number, number, number] | null): void {
    if (tint) this.paints.set(seat, tint); else this.paints.delete(seat);
    const v = this.pilots[seat];
    if (v) v.alien.paint = tint ?? undefined;
  }

  /** Before each step: where every ship is now, so a frame can be drawn between this step and the next. */
  remember(): void {
    this.sync();
    this.world.state.racers.forEach((r, i) => { const v = this.pilots[i]; if (r && v) { v.px = r.s.x; v.pz = r.s.z; v.ph = r.s.heading; } });
    const g = this.ghostWorld?.state.racers[0], v = this.ghost;
    if (g && v) { v.px = g.s.x; v.pz = g.s.z; v.ph = g.s.heading; }
  }

  /** The ghost to fly beside you (null: none): a world of its own, stepped with the race. */
  setGhost(w: RaceWorld | null): void {
    this.ghostWorld = w;
    const r = w?.state.racers[0];
    if (!r) { this.ghost = null; return; }
    const alien = makeAlien(r.ship, 98, new Rng(this.world.track.def.seed + 11));
    // its own materials, so it can be drawn see-through without fading every hull of its kind
    alien.canCloak = true;
    this.ghost = { ship: r.ship, alien, px: r.s.x, pz: r.s.z, ph: r.s.heading, hitT: 0, bank: 0 };
  }

  /** The screen's size in CSS pixels, drawn at `ratio` pixels per CSS pixel (the governor's; the tier's cap without one). */
  resize(w: number, h: number, ratio?: number): void {
    this.w = w; this.h = h;
    this.rig.resize(w, h);
    this.post.setSize(w, h);
    this.rig.snap(this.subject);
    fitRenderer(this.renderer, this.tier, 1, ratio);
  }

  /** The governor moved to another tier: a new post chain, the shadow's size and the effects' lights (race/quality.ts). */
  setTier(tier: QualityTier): void {
    if (tier === this.tier) return;
    this.tier = tier;
    this.post.composer?.dispose();
    this.post = new Post(this.renderer, this.scene, this.rig.camera, tier);
    this.post.setSize(this.w, this.h);
    this.env.setShadow(tier.shadow);
    this.fx.setLights(tier.name !== 'low');
  }

  rect(): ViewRect { return { x: 0, y: 0, w: this.w, h: this.h }; }

  /** Where a flat spot `y` off the lane lands on screen (CSS pixels), and whether it is in front of the camera. */
  project(x: number, z: number, y = 0, hint = -1): { x: number; y: number; ahead: boolean } {
    const p = this.ribbon.point(new Vector3(x, y, z), hint).project(this.rig.camera);
    return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, ahead: p.z < 1 };
  }

  /**
   * Link every program the race can need while the start lights count down: hidden pools shown for it (a blast, a mine,
   * a dart, a tower's near detail), each racer's hull in the hit flash too. Compiled into the buffer the post chain draws
   * to, then drawn there once, casting, since the sun's depth programs only link at a shadow pass. Without it a rock
   * coming round a bend or the first item fired stalls a frame mid-race while its shader links.
   */
  warm(): Promise<unknown> {
    const hidden: Object3D[] = [], empty: InstancedMesh[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      // a pool with no instances yet is skipped, depth pass and all, so give each one for this draw
      const im = o as InstancedMesh;
      if (im.isInstancedMesh && im.count === 0) { empty.push(im); im.count = 1; }
    });
    const gallery = this.enemies.batchGallery();
    gallery.traverse((o) => { o.castShadow = true; });
    this.scene.add(gallery);
    const r = this.renderer, was = r.getRenderTarget(), buffer = this.post.composer?.inputBuffer ?? null;
    let compiling: Promise<unknown>;
    try {
      r.setRenderTarget(buffer);
      // where links can't run beside the page (Firefox, some Safari), they happen in the draw below all the same
      compiling = r.extensions.has('KHR_parallel_shader_compile') ? r.compileAsync(this.scene, this.rig.camera) : Promise.resolve(r.compile(this.scene, this.rig.camera));
      // off screen only: on Low (no post chain) this draw would show the pools for a frame
      if (buffer) r.render(this.scene, this.rig.camera);
    } catch (e) {
      compiling = Promise.reject(e);
    } finally {
      r.setRenderTarget(was);
      gallery.removeFromParent();
      for (const o of hidden) o.visible = false;
      for (const im of empty) im.count = 0;
    }
    // and one frame with the sun's shafts on whatever the sun does, so their small passes link now too
    this.post.render(0, true);
    return compiling;
  }

  /** A flat spot `y` off the lane, lifted (render/ribbon.ts), for an effect's arguments. */
  private up(x: number, y: number, z: number, hint = -1): [number, number, number] {
    if (this.ribbon.flat) return [x, y, z];
    const v = this.ribbon.point(new Vector3(x, y, z), hint);
    return [v.x, v.y, v.z];
  }

  /** Puts the camera straight behind this device's ship as it is now (a restart, a jump in the dev tools). */
  snap(): void {
    const p = this.world.state.racers[this.me];
    if (p) { this.subject.x = p.s.x; this.subject.z = p.s.z; this.subject.heading = p.s.heading; this.subject.i = p.i; }
    this.rig.snap(this.subject);
  }

  hear(events: readonly RaceEvent[]): void {
    const st = this.world.state, me = this.me, motion = !this.reduceMotion;
    for (const e of events) {
      const hint = 'p' in e ? st.racers[e.p]?.i ?? -1 : -1;
      // this ship's own moments come through the lens: a boost opens it, a knock shakes it
      if (motion && 'p' in e && e.p === me) {
        if (e.type === 'startBoost') this.rig.punch(0.75);
        else if (e.type === 'mini') this.rig.punch(0.3 + 0.25 * e.stage);
        else if (e.type === 'strip') this.rig.punch(0.5);
        else if (e.type === 'use' && e.item === 'cell') this.rig.punch(0.85);
        else if (e.type === 'skip' || e.type === 'warp') this.rig.punch(0.6);
        else if (e.type === 'hit') this.rig.shake(0.5);
        else if (e.type === 'rock') this.rig.shake(Math.min(0.45, 0.12 + e.hard / 40));
        else if (e.type === 'rail') this.rig.shake(Math.min(0.3, 0.06 + e.hard / 60));
      }
      if (motion && e.type === 'bump' && (e.p === me || e.q === me)) this.rig.shake(Math.min(0.35, 0.08 + e.hard / 50));
      if (e.type === 'lap' && e.p === me) this.gantry.hit();
      if (e.type === 'finish' && e.p === me) { this.gantry.hit(); this.fireworks = this.reduceMotion ? 1.2 : 3.2; this.fireT = 0; }
      if (e.type === 'bump') this.fx.flash(...this.up(e.x, 0.3, e.z, hint), Math.min(1.6, 0.4 + e.hard / 20), [2.6, 2.2, 1.8], 0.1);
      else if (e.type === 'rock') { this.fx.flash(...this.up(e.x, 0.3, e.z, hint), 0.8, [2.4, 1.8, 1.2], 0.1); this.fx.grit(...this.up(e.x, 0.2, e.z, hint), 6, 6, [0.6, 0.55, 0.5]); }
      else if (e.type === 'rail') {
        // the rail takes the touch: sparks along it, more for a harder knock
        const r = st.racers[e.p];
        const hx = r ? r.s.vx : 0, hz = r ? r.s.vz : 0, n = Math.hypot(hx, hz) || 1;
        this.fx.spray(...this.up(e.x, 0.3, e.z, hint), hx / n, hz / n, Math.round(4 + Math.min(10, e.hard / 2)), [2.6, 2.2, 1.6], 12, 0.14, 0.3, 0.9);
        this.fx.flash(...this.up(e.x, 0.4, e.z, hint), Math.min(1.4, 0.4 + e.hard / 25), [2.6, 2.3, 1.8], 0.08);
      }
      else if (e.type === 'strip' || e.type === 'startBoost') {
        const r = st.racers[e.p];
        if (r) this.fx.ring(...this.up(r.s.x, 0, r.s.z, hint), 4, [0.9, 2.4, 2.6], 0.35);
      } else if (e.type === 'mini') {
        const r = st.racers[e.p];
        if (r) this.fx.burst(...this.up(r.s.x, 0.2, r.s.z, hint), 8 + e.stage * 6, DRIFT_RGB[e.stage - 1]!, 10);
      } else if (e.type === 'tow') this.fx.ring(...this.up(e.x, 0, e.z, hint), 6, [0.9, 2.4, 2.6], 0.6);
      else if (e.type === 'crate') {
        // the pod breaks into light: a burst of shards, a flash, a ring on the lane, the column flaring up
        this.fx.burst(...this.up(e.x, 0.9, e.z, hint), 22, [0.9, 2.4, 2.6], 11, 0.32, 0.55);
        this.fx.burst(...this.up(e.x, 0.9, e.z, hint), 6, [2.4, 2.6, 2.6], 6, 0.5, 0.35);
        this.fx.flash(...this.up(e.x, 0.9, e.z, hint), 2.2, [1.2, 2.6, 2.8], 0.16);
        this.fx.ring(...this.up(e.x, -0.5, e.z, hint), 4.5, [0.9, 2.4, 2.6], 0.4);
        this.fx.light(...this.up(e.x, 2, e.z, hint), [0.9, 2.4, 2.6], 4, 0.3);
      }
      else if (e.type === 'blast') {
        // a charge goes: a gold-white flash with a white core, sparks and grit thrown up off the lane, a shock ring out
        // to its reach, and light over everything near
        this.fx.flash(...this.up(e.x, 1.2, e.z, hint), 8, [3, 2.2, 1.1], 0.3);
        this.fx.flash(...this.up(e.x, 1, e.z, hint), 3.6, [3, 3, 2.8], 0.14);
        this.fx.grit(...this.up(e.x, 0.3, e.z, hint), 26, 16, [0.62, 0.55, 0.46]);
        this.fx.burst(...this.up(e.x, 0.8, e.z, hint), 30, [3, 2, 0.9], 16, 0.34, 0.55);
        this.fx.ring(...this.up(e.x, 0.1, e.z, hint), BLAST.r, [3, 2.1, 1], 0.35);
        this.fx.light(...this.up(e.x, 2, e.z, hint), [3, 2.1, 1], 14, 0.4);
        const r = st.racers[me];
        if (motion && r) { const d = Math.hypot(r.s.x - e.x, r.s.z - e.z); if (d < 40) this.rig.shake(0.35 * (1 - d / 40)); }
      }
      else if (e.type === 'hit') {
        this.fx.flash(...this.up(e.x, 0.5, e.z, hint), e.item === 'web' ? 1.4 : 2.4, e.item === 'web' ? [2.6, 2.1, 1] : [3, 1.2, 0.8], 0.16);
        if (e.item !== 'web') { this.fx.burst(...this.up(e.x, 0.4, e.z, hint), 16, [3, 1.4, 0.8], 12); this.fx.ring(...this.up(e.x, 0, e.z, hint), 5, [3, 1.3, 0.8], 0.4); }
      } else if (e.type === 'blocked' || e.type === 'guard') { this.fx.ring(...this.up(e.x, 0, e.z, hint), 5, [0.9, 2.4, 2.6], 0.35); this.fx.flash(...this.up(e.x, 0.5, e.z, hint), 1.6, [1.2, 2.6, 2.8], 0.14); }
      else if (e.type === 'bounce') this.fx.flash(...this.up(e.x, 0.5, e.z, hint), 1.2, [2.6, 1.6, 1.3], 0.1);
      else if (e.type === 'fizzle') this.fx.flash(...this.up(e.x, 0.5, e.z, hint), 1, [2.4, 1.2, 0.8], 0.12);
      else if (e.type === 'warp') {
        this.gates.hit();
        this.fx.flash(...this.up(e.x0, 0.5, e.z0, hint), 3, [0.9, 2.4, 2.6], 0.2); this.fx.flash(...this.up(e.x1, 0.5, e.z1, hint), 3.4, [0.9, 2.4, 2.6], 0.25);
        this.fx.ring(...this.up(e.x1, 0, e.z1, hint), 8, [0.9, 2.4, 2.6], 0.5);
        this.jumped(e.p);
      }
      else if (e.type === 'skip') {
        this.fx.ring(...this.up(e.x0, 0, e.z0, hint), 5, [1.2, 2.2, 3], 0.4); this.fx.flash(...this.up(e.x0, 0.5, e.z0, hint), 2.2, [1.2, 2.2, 3], 0.18);
        this.fx.ring(...this.up(e.x1, 0, e.z1, hint), 7, [1.2, 2.2, 3], 0.5); this.fx.flash(...this.up(e.x1, 0.5, e.z1, hint), 2.6, [1.2, 2.2, 3], 0.2);
        this.jumped(e.p);
      } else if (e.type === 'use' && (e.item === 'cell' || e.item === 'shield')) this.fx.ring(...this.up(e.x, 0, e.z, hint), 4, [0.9, 2.4, 2.6], 0.3);
      else if (e.type === 'lap' || e.type === 'finish') {
        const r = st.racers[e.p];
        if (r && e.p === this.me) this.fx.ring(...this.up(r.s.x, 0, r.s.z, hint), 10, [1.2, 2.2, 3], 0.6);
      }
    }
  }

  /** A hull turned with the lane under it (Alien.onLane), or not at all on a flat lane. */
  private onLane(a: Alien, sp: Spot): void {
    if (sp.flat) { a.onLane = undefined; return; }
    const q = a.onLane ?? (a.onLane = { x: 0, y: 0, z: 0, w: 1 });
    q.x = sp.q.x; q.y = sp.q.y; q.z = sp.q.z; q.w = sp.q.w;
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
    let n = 0, myY = 0;
    this.lit.length = 0;
    this.eye.set(0, 0, 0);
    const sp = this.spot, L = this.lifted;
    this.sparkT -= dt;
    const spark = this.sparkT <= 0;
    if (spark) this.sparkT = 1 / 20;
    st.racers.forEach((r, i) => {
      const v = this.pilots[i];
      if (!r || !v) return;
      const d = duelShip(r.ship);
      const x = v.px + (r.s.x - v.px) * alpha, z = v.pz + (r.s.z - v.pz) * alpha, hd = v.ph + (r.s.heading - v.ph) * alpha;
      const speed = Math.min(1.4, Math.hypot(r.s.vx, r.s.vz) / (RACE_SHIPS[r.ship].top * st.speed));
      if (i === this.me) {
        const s = this.subject;
        s.x = x; s.z = z; s.heading = hd; s.yawRate = r.s.yawRate; s.speedFrac = Math.min(1, speed);
        s.drift = r.drift; s.boost = r.boosting || r.push > 0; s.size = d.r; s.behind = this.behind; s.i = r.i;
      }
      this.drawn[i] = { x, z };
      const a = v.alien;
      // a drift's hop lifts the hull a moment; it leans into the turn, harder in a drift
      const hop = r.hop > 0 ? Math.sin(Math.PI * (1 - r.hop / DRIFT.hop)) * d.r * 0.35 : 0;
      const lean = (r.drift !== 0 ? r.drift * 0.42 : r.s.helm * 0.2) * Math.min(1, speed);
      v.bank += (lean - v.bank) * Math.min(1, dt * 10);
      // on the lane as the ribbon has it there: lifted, and turned with the lane (render/ribbon.ts)
      this.ribbon.spot(x, z, r.i, sp);
      sp.lift(x, hop, z, L);
      const laneY = L.y - hop * sp.up.y;
      if (i === this.me) myY = laneY;
      this.onLane(a, sp);
      a.x = L.x; a.z = L.z; a.y = L.y; a.face = hd; a.vx = r.s.vx; a.vz = r.s.vz; a.vy = 0;
      a.bank = v.bank;
      a.roll = -1; a.rollDir = 1;
      a.hp = 1; a.maxHp = 1; a.hitT = 0;
      // towed: the marshal drone holds it, untouchable, faint
      a.cloak = r.tow > 0 ? 0.45 : 0;
      aliens.push(a);
      this.lit.push(a);
      this.eye.x += a.x; this.eye.y += laneY; this.eye.z += a.z; n++;
      if (spark && !this.reduceMotion) {
        const hx = Math.cos(hd), hz = -Math.sin(hd), back = d.r * 1.1;
        /** A flat spot by this ship, `y` off the lane, lifted with its frame. */
        const at = (px: number, py: number, pz: number): [number, number, number] => { sp.lift(px, py, pz, L); return [L.x, L.y, L.z]; };
        // a drift throws sparks off the tail in the charge's colour; a boost a short teal plume
        if (r.drift !== 0) {
          const k = stage(r.charge), rgb: RGB = k === 0 ? [1.6, 1.4, 1.1] : DRIFT_RGB[k - 1]!;
          const sx = x - hx * back - hz * r.drift * d.r * 0.6, sz = z - hz * back + hx * r.drift * d.r * 0.6;
          // smaller off your own ship: the race camera sits close behind it
          this.fx.spray(...at(sx, 0, sz), -hx, -hz, k === 0 ? 2 : 3, rgb, 8, i === this.me ? 0.12 : 0.18, 0.24, 0.8);
        }
        if (r.boosting || r.push > 0) this.fx.spray(...at(x - hx * back, 0, z - hz * back), -hx, -hz, 3, [0.9, 2.2, 2.6], 14, 0.24, 0.3, 0.25);
        if (r.tow > 0) this.fx.light(...at(x, 4, z), [0.9, 2.4, 2.6], 3, 0.12);
        // up from a spin and untouchable for a second: a soft teal glow round it says so
        if (r.safe > 0 && r.spin <= 0) this.fx.light(...at(x, 2, z), [0.9, 2.4, 2.6], 2.2, 0.1);
        if (r.spin > 0) this.fx.spray(...at(x, 0.2, z), Math.cos(hd + 1.6), -Math.sin(hd + 1.6), 2, [2.4, 1.6, 1], 7, 0.18, 0.3, 1.2);
        if (r.slow > 0) this.fx.spray(...at(x, 0.2, z), -hx, -hz, 1, [2.4, 2, 1], 3, 0.16, 0.3, 1.4);
      }
    });
    if (n) this.eye.multiplyScalar(1 / n);
    // the ghost: faint, with a slow shimmer, gone a moment after its finish
    const g = this.ghostWorld?.state, gr = g?.racers[0], gv = this.ghost;
    if (g && gr && gv && (gr.finish < 0 || g.clock - gr.finish < 1.5)) {
      const x = gv.px + (gr.s.x - gv.px) * alpha, z = gv.pz + (gr.s.z - gv.pz) * alpha, hd = gv.ph + (gr.s.heading - gv.ph) * alpha;
      const lean = (gr.drift !== 0 ? gr.drift * 0.42 : gr.s.helm * 0.2);
      gv.bank += (lean - gv.bank) * Math.min(1, dt * 10);
      const a = gv.alien;
      this.ribbon.spot(x, z, gr.i, sp);
      sp.lift(x, 0, z, L);
      this.onLane(a, sp);
      a.x = L.x; a.z = L.z; a.y = L.y; a.face = hd; a.vx = gr.s.vx; a.vz = gr.s.vz; a.vy = 0; a.bank = gv.bank;
      a.roll = -1; a.rollDir = 1; a.hp = 1; a.maxHp = 1; a.hitT = 0;
      a.cloak = GHOST_CLOAK;
      aliens.push(a);
    }
    this.streaks.begin();
    this.fx.drawStreaks(this.streaks);
    this.enemies.eye.copy(this.eye);
    this.enemies.lodEye.copy(this.rig.camera.position);
    this.enemies.update(aliens, [], [], [], 1, dt);
    this.streaks.end();
    this.fx.update(dt);
    this.rig.update(this.subject, dt, this.reduceMotion);
    const cam = this.rig.camera;
    // the rocks out of view aren't drawn (render/rocks.ts batchBulwarks)
    cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(VIEW_M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    this.rocks.view = this.frustum;
    this.rocks.update([], this.bulwarks, 1, dt, this.subject.x, this.subject.z);
    this.marks.update(this.reduceMotion ? 0 : dt);
    this.items.update(st, (i) => this.drawn[i] ?? null, dt);
    this.gates.update(dt);
    this.fences.update(st.clock, dt, cam.position);
    this.crossings.update(st.clock);
    this.lanterns.update(this.reduceMotion ? 0 : dt);
    this.blasts.update(st.clock);
    this.ice.update(this.reduceMotion ? 0 : dt);
    this.hall.update(this.reduceMotion ? 0 : dt);
    this.doors.update(st.clock, dt);
    this.moon.update(this.lit, this.reduceMotion ? 0 : dt);
    this.reef.update(st.clock);
    this.comet.update(st.clock, this.reduceMotion ? 0 : dt);
    this.pods.update(st.clock);
    this.flares.update(st.clock);
    this.well.update(st.clock, cam);
    this.threshold.update(st.clock);
    // in a bank of gas the haze closes in (the sky dims with it), now and then lit by a flash inside the cloud
    if (this.world.track.def.gas) {
      const t = this.world.track, i = this.subject.i, inGas = t.gas[((i % t.n) + t.n) % t.n] ? 1 : 0;
      this.gasK += (inGas - this.gasK) * Math.min(1, dt * 1.6);
      this.flash = Math.max(0, this.flash - dt * 3);
      if (!this.reduceMotion && this.gasK > 0.5 && Math.random() < dt * 0.35) this.flash = 0.35 + Math.random() * 0.4;
      this.env.weather(this.gasK * 0.75, this.flash * this.gasK);
    }
    const step = this.world.track.len / this.world.track.n;
    for (const k of st.items.seekers) if (spark) this.fx.spray(...this.up(k.x, 0.6, k.z, Math.round(k.along / step)), 0, 0, 2, [3, 1.2, 0.7], 2, 0.2, 0.35, 3);
    for (const g of this.props) animateStation(g, this.time, dt);
    // the lights over the line as the HUD has them: three gold, then all teal at the go for a few seconds
    const count = st.phase === 'count';
    this.gantry.setLights(count ? Math.min(3, Math.floor((RACE.count - st.t) / (RACE.count / 3.2))) : 0, !count && st.clock < 4);
    this.gantry.update(dt);
    this.scenery.update(dt);
    const mine = st.racers[this.me];
    if (mine) {
      // through a checkpoint: its hoop flashes
      if (this.lastRing >= 0 && mine.ring !== this.lastRing && this.lastRing > 0) this.marks.passed(this.lastRing);
      this.lastRing = mine.ring;
    }
    this.fireworks = Math.max(0, this.fireworks - dt);
    this.fireT -= dt;
    if (this.fireworks > 0 && this.fireT <= 0) {
      this.fireT = this.reduceMotion ? 0.4 : 0.16;
      // in the sky ahead, where the camera looks (the line is already behind her)
      const s = this.subject, a = this.time * 7.3, rgb = FIREWORK[Math.floor(this.time * 13) % FIREWORK.length]!;
      const fx = Math.cos(s.heading), fz = -Math.sin(s.heading), ahead = 46 + (a % 26), side = Math.sin(a * 1.7) * 26;
      const x = s.x + fx * ahead - fz * side, z = s.z + fz * ahead + fx * side, y = 5 + (a % 8) + myY;
      this.fx.burst(x, y, z, 36, rgb, 15, 0.5, 1.1);
      this.fx.flash(x, y, z, 4, rgb, 0.18);
    }
    // the dust streams past at speed, as in the open game
    this.env.update(cam, this.subject.x, this.subject.z, mine ? mine.s.vx : 0, mine ? mine.s.vz : 0, dt, myY);
    this.env.belt.group.visible = false;
    if (this.off.size) { this.drawProbed(dt); return; }
    if (!this.post.render(dt)) this.renderer.render(this.scene, cam);
  }

  /** The frame with the readout's layers taken out: hidden for this draw only, the shadow map left as it was, or no post chain. */
  private drawProbed(dt: number): void {
    const r = this.renderer;
    if (this.off.has('scene')) { r.setRenderTarget(null); r.clear(); return; }
    const hidden: Object3D[] = [];
    for (const l of this.off) for (const o of this.layerOf(l)) if (o.visible) { o.visible = false; hidden.push(o); }
    const auto = r.shadowMap.autoUpdate, tone = r.toneMapping;
    if (this.off.has('shadow')) r.shadowMap.autoUpdate = false;
    if (this.off.has('post') || !this.post.render(dt)) {
      r.toneMapping = rendererTone();
      r.render(this.scene, this.rig.camera);
    }
    r.shadowMap.autoUpdate = auto;
    r.toneMapping = tone;
    for (const o of hidden) o.visible = true;
  }

  private layerOf(l: PerfLayer): readonly Object3D[] {
    switch (l) {
      case 'sky': return this.env.probe.sky;
      case 'far': return this.env.probe.far;
      case 'rocks': return this.rocks.probe();
      case 'track': return [this.marks.root, this.gates.root, this.fences.root, this.crossings.root, this.lanterns.root, this.blasts.root, this.ice.root, this.hall.root, this.doors.root, this.moon.root, this.gas.root, this.reef.root, this.comet.root, this.pods.root, this.flares.root, this.well.root, this.threshold.root, this.gantry.root, this.scenery.root, this.stations];
      case 'items': return [this.items.root];
      case 'ships': {
        const rocks = new Set(this.rocks.probe());
        return [...this.shipBits, ...this.scene.children.filter((o) => !this.known.has(o) && !rocks.has(o))];
      }
      case 'fx': return this.fxBits;
      default: return [];
    }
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
