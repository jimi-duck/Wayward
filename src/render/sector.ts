import { Scene, Vector3, type Camera, type Group, type InstancedMesh, type Line, type Material, type Mesh, type Object3D, type Points, type Sprite, type WebGLRenderer } from 'three';
import { rendererTone } from './tone';
import { rebakeGas } from './gas';
import { rebakeAtlas } from './puffs';
import { COSMETICS } from '../content/unlocks';
import { clamp, lerp } from '../core/math';
import { HOLD_MAX, JUMP_T, relayKey, relayOf, type SortieDef } from '../sim/breakout';
import type { GameEvent } from '../sim/events';
import { setLightLevel, setLiveryBlend, setMark } from './wayward';
import { handshakeLight } from './handshake';
import { RenameReveal } from './reveal';
import { WitnessShot } from './witness';
import { painted, YARD_ZAP } from '../sim/postjump';
import { SceneArc } from './scenes';
import type { AlienKind, Faction } from '../sim/enemies';
import { inFight } from '../sim/guide';
import { newShip, topSpeed, type ShipState } from '../sim/ship';
import type { World } from '../sim/world';
import { ArsenalView } from './arsenal';
import { BreakoutView } from './breakout';
import { SiteView } from './site';
import { YardView } from './yard';
import { PlaceView, SightView } from './places';
import { FeatView } from './feats';
import { LeadBeacon } from './lead';
import { ScarView } from './scars';
import { CameraRig, type CameraSubject } from './camera';
import { DebrisField } from './debris';
import { Environment } from './environment';
import { Effects, type RGB } from './fx';
import { HazardView } from './hazards';
import { prepareSpace, SpaceView } from './space';
import { krailRGB, PickupView } from './pickups';
import { Post } from './post';
import type { QualityTier } from './quality';
import { ROCK_FINE, RockView } from './rocks';
import { kitAnisotropy } from './kit';
import { RockFx } from './rockfx';
import { EnemyView, NEON, wreck } from './enemies';
import { EchoView } from './echo';
import { ShipView } from './ships';
import { hashSeed, industrial, systemSky, type Sky } from './sky';
import { SETTINGS, settingOf, type Setting } from '../content/skies';
import { cloudTexture, glowTexture } from './textures';
import { Streaks } from './streaks';
import { BREACH, EXIT_T, exitBack, exitLens, exitRush, exitStretch, flare, launchFrom, lens, pose, RiftView, rush, stretch, TUNNEL_SHUT, whiteout, WarpView, type Launch } from './warp';
import { WeaponView } from './weapons';

// The scene root: reads the simulation and its events, never writes them.

/** Our lances are red (the player's guns); enemy fire keeps its faction colours, none of them this red. */
/** How long one slice of the sliced shader warm-up may run before the page gets a frame (Sector.warmSliced). */
const WARM_SLICE_MS = 12;
/** Seconds a newly open gate counts as news for its shot (the shot holds at least WITNESS_IN + WITNESS_HOLD). */
const GATE_SHOT_WAKE = 1.6;
const OURS: RGB = [4, 0.35, 0.3];
const LANCE_SPARK: RGB = [4.2, 1.1, 0.7];
const HOT: RGB = [4, 3.4, 2.8];
const FIRE: RGB = [3.4, 1.4, 0.35];
const LAVA: RGB = [3.4, 0.7, 0.12];
const ALERT: RGB = [3.6, 0.5, 0.4];
const DUST: RGB = [1.1, 0.95, 0.85];
const VIOLET: RGB = [2.2, 0.9, 3.6];
const AMBER: RGB = [3.8, 2.2, 0.5];
const SHIELD: RGB = [0.8, 1.6, 3.6];
/** The player's own colour (brand v1.1): a muted steel blue, brightened for the bloom. */
const STEEL: RGB = [1.1, 1.5, 2.3];
const BOLT: RGB = [2.6, 3.2, 4.6];

const rgb = (faction: string): RGB => {
  const c = NEON[faction as keyof typeof NEON];
  return c ? [c.r, c.g, c.b] : FIRE;
};

const BLAST_TINT: Record<string, RGB> = {
  torpedo: FIRE, bomblet: FIRE, mine: AMBER, volatile: [4.2, 2.6, 1.2], elite: [3.6, 1.2, 0.3], reactive: SHIELD, strike: FIRE,
};

/** How far the bay's ease must have run before it covers the view completely. */
const COVERED = 0.985;
/** Docking from flight: how long the view holds on the ship in the station's floodlights before the port's screen opens. */
export const DOCK_SETTLE_MS = 1300;
/** The station's floodlight: low-pressure sodium, a warm orange-amber, and its strength at full. */
const SODIUM: RGB = [1, 0.58, 0.2];
const SODIUM_PEAK = 700;
/** Vented steam, pale and warmed by the sodium. */
const STEAM: RGB = [0.78, 0.7, 0.6];
/** The arrival sweep: seconds held on the wide shot, then seconds to swing in behind the ship. */
const ARRIVE_HOLD = 0.75;
const ARRIVE_SWING = 3.25;
/** Seconds the arrival holds on a story place before it swings back behind her. */
const ARRIVE_AIM_HOLD = 2;
/** Coming out of the wormhole: the shot stands this far round from behind her (ahead, a little to one side), looking back at the rift, and holds a beat longer. */
const EXIT_ARCS = [152, -152, 125, -125, 0].map((d) => (d * Math.PI) / 180);
const EXIT_HOLD = 1.1;
/** How much further back than the chase that shot stands; and the rift's radius (metres). */
const EXIT_PULL = 0.05;
const RIFT_R = 19;
/** The still world's drift: photo mode's circle (radians a second), and the pause's slow sway (radians, and its pace). */
const ORBIT_RATE = 0.12;
const SWAY = 0.32;
const SWAY_RATE = 0.16;

const DEATH_HOLD = 1.45;

/** What the phone readout (`?perf`, ui/perf.ts) can take out of the frame, one at a time, to see what it costs. */
/** `scene` off draws nothing but a clear: what the browser costs a frame with a canvas and no picture. The last four are Race's (render/race.ts). */
export type PerfLayer = 'post' | 'shadow' | 'sky' | 'far' | 'rocks' | 'debris' | 'hud' | 'half' | 'scene' | 'track' | 'items' | 'ships' | 'fx';

export class Sector {
  readonly scene = new Scene();
  readonly rig = new CameraRig();
  /** The ship as the camera rig reads it, filled each frame (no allocation). */
  private readonly subject: CameraSubject = { x: 0, z: 0, heading: 0, yawRate: 0, speedFrac: 0 };
  private readonly env: Environment;
  private readonly rocks: RockView;
  private readonly rockfx: RockFx;
  private readonly fx: Effects;
  private readonly debris: DebrisField;
  private readonly streaks: Streaks;
  private readonly weapons: WeaponView;
  private readonly ship: ShipView;
  private readonly enemies: EnemyView;
  /** A hub relay's echo of the night the gates closed (render/echo.ts). */
  private readonly echo: EchoView;
  private readonly pickups: PickupView;
  private readonly arsenal: ArsenalView;
  private readonly hazards: HazardView;
  private readonly space: SpaceView;
  private readonly mood = { fog: 0, dim: 0, tint: [0, 0, 0] as [number, number, number] };
  private readonly breakout: BreakoutView;
  private readonly site: SiteView;
  private readonly yard: YardView;
  private readonly place: PlaceView;
  /** A hub's sights: scenery with a story in it (content/hubs.ts). */
  private readonly sights: SightView;
  /** A hub's optional set pieces: Warden posts and their cache, a dead gate's ring (sim/feats.ts). */
  private readonly feats: FeatView;
  private readonly lead: LeadBeacon;
  private readonly scars: ScarView;
  private readonly warp: WarpView;
  /** The jump's path, latched when the drive lets go, and the run it belongs to. */
  private launch: Launch | null = null;
  private launchRun: unknown = null;
  private seenRun: unknown = null;
  /** The last run ended in a jump; the next one opens on the arrival sweep. Seconds into that sweep, or -1. */
  private jumpSeen = false;
  private arriveT = -1;
  /** Seconds into the way out of the wormhole (render/warp.ts exitBack), or -1; the way she leaves it, and where the rift stands. */
  private exitT = -1;
  private readonly exit = { dx: 1, dz: 0, x: 0, z: 0 };
  private readonly rift: RiftView;
  /** Photo mode (main.ts): the camera circles the ship slowly. */
  photo = false;
  private orbitA = 0;
  private swayT = 0;
  private swayK = 0;
  private photoK = 0;
  /** Seconds into the jump on the last frame, to catch the moment the ship crosses the ring. */
  private warpWas = -1;
  /** Seconds into the jump (negative: not jumping). */
  private warpT = -1;
  private post: Post | null = null;
  private readonly lerped = newShip();
  private readonly v = new Vector3();
  private snapped = false;
  private time = 0;
  private nebula = 0;
  private flash = 0;
  private fightK = 0;
  private fightFaction: Faction | null = null;
  /** Seconds to the next self-repair spark. */
  private weld = 0;
  /** The run or system the sky was painted for. */
  private skyFor: unknown = null;
  private lastSetting: Setting | null = null;
  /** The warm-up's throwaway hulls, kept to draw once behind the title. */
  private warmSet: Group | null = null;
  /** The review world pins a sky of its own; the run's is left alone while it holds. */
  private pinned = false;
  reduceMotion = false;
  private readonly reveal = new RenameReveal();
  /** The Sentinel wake shot (render/witness.ts), and its relay's flag as last seen. */
  private readonly witness = new WitnessShot();
  /** The gate opening shot: the wake shot's timing, turned to the ring (watchSentinel). */
  private readonly gateShot = new WitnessShot();
  /** Seconds since a held gate opened (-1: none), the hold as last seen, and its run. */
  private gateOpenT = -1;
  private beamWas = false;
  private aimPt: { x: number; z: number } | null = null;
  private gateNoted = '';
  private gateRun: unknown = null;
  private relayLit = false;
  private relayLitT = -1;
  private witnessRun: unknown = null;
  /** A story scene that holds the camera on her flank while it plays ('ending': the Threshold panel; render/scenes.ts). */
  storyScene: 'ending' | null = null;
  private readonly sceneArc = new SceneArc();
  private seenWorld: World | null = null;
  /** An opaque panel (the refit bay) is over the whole view. */
  covered = false;
  /** 0 to 1: how far into the station's floodlights a docking ship is (render only; the port's screen follows). */
  private dockK = 0;
  private wispT = 0;
  /** An opaque panel (the port) fills the view: nothing behind it needs drawing. */
  blind = false;
  /** False while a panel hides the whole view and the scene is not drawn: such a frame says nothing about the machine. */
  get drawing(): boolean {
    return !(this.blind || (this.covered && this.bayK > COVERED));
  }
  /** Layers the phone readout has switched off. Empty unless `?perf` is open. */
  readonly off = new Set<PerfLayer>();

  constructor(private readonly renderer: WebGLRenderer, private tier: QualityTier) {
    const glow = glowTexture();
    this.env = new Environment(this.scene, renderer);
    this.rocks = new RockView(this.scene);
    this.debris = new DebrisField(this.scene);
    this.fx = new Effects(this.scene, glow, renderer, tier.name === 'low' || tier.name === 'phone' ? 512 : 1024);
    this.rockfx = new RockFx(this.fx, this.rocks);
    this.streaks = new Streaks(this.scene);
    this.weapons = new WeaponView(this.streaks);
    this.ship = new ShipView(glow);
    this.enemies = new EnemyView(this.scene, glow, this.streaks);
    this.echo = new EchoView(this.scene);
    this.enemies.fx = this.fx;
    this.pickups = new PickupView(this.scene, glow);
    this.arsenal = new ArsenalView(this.scene);
    this.hazards = new HazardView(this.scene, glow, wreck);
    this.breakout = new BreakoutView(this.scene, glow);
    this.site = new SiteView(this.scene);
    this.yard = new YardView(this.scene);
    this.place = new PlaceView(this.scene);
    this.sights = new SightView(this.scene);
    this.feats = new FeatView(this.scene);
    this.lead = new LeadBeacon(this.scene);
    this.scars = new ScarView(this.scene);
    this.space = new SpaceView(this.scene, glow, renderer, tier.name === 'low' || tier.name === 'phone');
    this.warp = new WarpView(this.scene, glow, tier.name === 'low' ? 56 : tier.name === 'high' ? 170 : 110);
    this.rift = new RiftView(this.scene, glow);
    this.scene.add(this.ship.root);
  }

  get camera() {
    return this.rig.camera;
  }

  /** Paint this sky and keep it (the review world's switch). */
  setBackdrop(sky: Sky): void {
    this.pinned = true;
    this.env.setSky(sky);
    this.post?.setMood(this.env.mood);
  }

  /** The next frame puts the camera straight behind the ship, with no swoop: after a jump across the gallery. */
  snapCamera(): void {
    this.snapped = false;
  }

  /** How far the screen has gone to pale teal at the end of a jump (0 to 1). The page puts a veil over the canvas for it. */
  get warpVeil(): number {
    return this.warpT < 0 ? 0 : whiteout(this.warpT);
  }

  /** The ship is going through the ring, or still coming out of the wormhole at the far end: the HUD steps back. */
  get jumping(): boolean {
    return this.warpT >= 0 || (this.exitT >= 0 && this.exitT < BREACH + 0.4);
  }

  /** She is coming out of the wormhole: the jump's veil lifts quickly, onto the throat. */
  get exiting(): boolean {
    return this.exitT >= 0;
  }

  /**
   * A camera cut scene is playing: the way out of a jump and the arrival's shot, the rename's arc. The world's autopilot flies
   * her under one (owner, 19 December 2026; main.ts sets World.cinematic from this). Not the short turn to a Sentinel or a gate
   * waking: the helm stays hers through that (owner, the same day).
   */
  get cutScene(): boolean {
    return this.exitT >= 0 || this.rig.arrive > 0.02 || this.rig.reveal > 0.02;
  }

  /** Engine colours: a cosmetic id from content/unlocks.ts. */
  setCosmetic(id: string): void {
    const c = COSMETICS[id] ?? COSMETICS['engine-stock']!;
    this.ship.setEngine(c.core, c.bell);
  }

  /** A new quality tier: rebuild the post chain to match. */
  setTier(tier: QualityTier): void {
    this.tier = tier;
    this.post?.composer?.dispose();
    this.post = new Post(this.renderer, this.scene, this.rig.camera, tier);
    this.post.setMood(this.env.mood);
    this.fx.setLights(tier.name !== 'low');
    this.lowFx = tier.name === 'low';
    this.env.setShadow(tier.shadow);
    this.env.setDetail(tier.name === 'low', tier.skyDetail);
    this.warp.setDetail(tier.name === 'low');
    this.debris.setCount(tier.debris);
    ROCK_FINE.value = tier.name === 'low' ? 0 : 1;
    // four-times filtering on the hulls, not eight: a quarter of the hull's cost, the difference only at the most grazing plates (PERF.md pass 41)
    kitAnisotropy(tier.name === 'low' ? 2 : 4);
  }

  resize(width: number, height: number, dpr: number, offsetY: number): void {
    this.cssW = width;
    this.cssH = height;
    this.rig.resize(width, height, offsetY);
    this.env.setPixelRatio(dpr);
    this.fx.setViewportHeight(height * dpr);
    if (!this.post) this.setTier(this.tier);
    this.post!.setSize(width, height);
  }

  /**
   * Compile every shader the run will need, now, while the start card is
   * up. Pooled effects sit hidden until their first explosion, and three only
   * compiles what is visible, so without this the first rock broken, the
   * first hit and each new kind of hull would each stall a frame on a phone
   * while its program compiles.
   */
  warm(): Promise<unknown> {
    cloudTexture(); // painted now, on the title, not on the first dust cloud in a run
    prepareSpace(); // and the places' own textures and shapes, not the first sight of one
    const gallery = this.warmSet = this.enemies.gallery();
    gallery.add(wreck());
    // the traders' hulls are built in the page's idle time from here, not on their first sight
    const traders = () => this.enemies.buildTradersWhenIdle();
    // Where links run beside the page (KHR_parallel_shader_compile), every one is started at once and
    // waited for without blocking. Where they do not (Firefox, and some Safari builds), that wait is one
    // long freeze on the title: there they link a few at a time, between frames (docs/PERF.md pass 43).
    if (!this.renderer.extensions.has('KHR_parallel_shader_compile')) return this.warmSliced(gallery).finally(traders);
    let compiling: Promise<unknown>;
    const undo = this.warmOpen(gallery);
    try {
      // compileAsync starts every link now, so the objects can go back to hidden before it finishes.
      compiling = this.renderer.compileAsync(this.scene, this.rig.camera);
    } finally {
      undo();
    }
    traders();
    return compiling;
  }

  /**
   * Make the scene as the warm-up compiles it: every hidden pool shown (so its lights count too), the
   * gallery of hulls added, and the post chain's buffer bound. On Medium and High the scene is drawn into
   * the post chain's linear buffer, which is a different program for every material than drawing to the
   * canvas; compile for the buffer the frames will really use. Returns the undo.
   */
  private warmOpen(gallery: Group): () => void {
    const hidden: Object3D[] = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    this.scene.add(gallery);
    const { renderer, post } = this, was = renderer.getRenderTarget();
    renderer.setRenderTarget(post?.composer?.inputBuffer ?? null);
    return () => {
      renderer.setRenderTarget(was);
      gallery.removeFromParent();
      for (const o of hidden) o.visible = false;
    };
  }

  /**
   * The warm-up for a GPU that links in the page's own time: one object for each program it can need,
   * compiled and linked (its uniforms read, which waits for the link) until a slice of time is spent,
   * then the page gets a frame before the next slice. The title answers a tap between slices.
   */
  private async warmSliced(gallery: Group): Promise<void> {
    const { renderer } = this, camera = this.rig.camera;
    const undo0 = this.warmOpen(gallery);
    const todo: Object3D[] = [], seen = new Set<string>();
    this.scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.material || !(m.isMesh || (o as Points).isPoints || (o as Line).isLine || (o as Sprite).isSprite)) return;
      const g = m.geometry, mats = Array.isArray(m.material) ? m.material : [m.material];
      // what three keys a program on besides the material: the kind of object and the geometry's extras
      const key = `${mats.map((x) => x.uuid).join(',')}|${o.type}|${m.receiveShadow ? 1 : 0}|${g ? Object.keys(g.attributes).length + ':' + Object.keys(g.morphAttributes).length : ''}`;
      if (!seen.has(key)) { seen.add(key); todo.push(o); }
    });
    undo0();
    // and the post chain's own passes, the effects merged into one long shader among them, nested passes too
    const screens: { screen: Object3D; camera: Camera }[] = [];
    const walk = (pass: unknown, depth: number): void => {
      if (!pass || typeof pass !== 'object' || depth > 2) return;
      const q = pass as { screen?: Object3D | null; camera?: Camera | null };
      if (q.screen && q.camera && !screens.some((x) => x.screen === q.screen)) screens.push({ screen: q.screen, camera: q.camera });
      for (const v of Object.values(pass)) {
        // an effect pass's effects hold passes of their own (the bloom's blur, the shafts' march)
        if (Array.isArray(v)) { for (const e of v) if (e && typeof e === 'object') walk(e, depth + 1); }
        else if (v && typeof v === 'object' && 'screen' in v) walk(v, depth + 1);
      }
    };
    for (const pass of this.post?.composer?.passes ?? []) walk(pass, 0);
    const props = renderer.properties as unknown as { get(m: Material): { currentProgram?: { getUniforms(): unknown } } };
    for (let i = 0; i < todo.length;) {
      const undo = this.warmOpen(gallery), t0 = performance.now();
      try {
        do {
          for (const m of renderer.compile(todo[i]!, camera, this.scene)) props.get(m).currentProgram?.getUniforms();
          i++;
        } while (i < todo.length && performance.now() - t0 < WARM_SLICE_MS);
      } finally {
        undo();
      }
      await new Promise<void>((next) => setTimeout(next, 0));
    }
    for (let i = 0; i < screens.length;) {
      const t0 = performance.now();
      do {
        const { screen, camera: cam } = screens[i]!;
        for (const m of renderer.compile(screen, cam)) props.get(m).currentProgram?.getUniforms();
        i++;
      } while (i < screens.length && performance.now() - t0 < WARM_SLICE_MS);
      await new Promise<void>((next) => setTimeout(next, 0));
    }
  }

  /**
   * One frame through the post chain, which compiles its passes (bloom, SMAA)
   * and uploads the textures, instead of leaving them to the first frame after
   * Start. Behind the title only: the canvas is blanked again.
   */
  /** After a lost GPU context: three.js uploads meshes and textures again by itself, but not what was baked once into a target. */
  restoreContext(): void {
    this.env.restoreContext();
    rebakeGas(this.renderer);
    rebakeAtlas(this.renderer);
  }

  warmFrame(): void {
    // Draw everything once, hidden pools and the gallery included (and casting, so the sun's depth
    // programs link too): compiling is not enough, a buffer or texture is uploaded by the first draw.
    const hidden: Object3D[] = [], empty: InstancedMesh[] = [], gallery = this.warmSet;
    this.scene.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      // a pool with no instances yet is skipped, depth pass and all, so give each one for this frame
      const im = o as InstancedMesh;
      if (im.isInstancedMesh && im.count === 0) { empty.push(im); im.count = 1; }
    });
    if (gallery) { gallery.traverse((o) => { o.castShadow = true; }); this.scene.add(gallery); }
    // the sun sits at the origin until the first frame places it, and a shadow camera with no direction culls everything
    this.env.update(this.rig.camera, 0, 0, 0, 0, 0);
    try {
      if (!this.post?.render(0, true)) this.renderer.render(this.scene, this.rig.camera);
    } finally {
      gallery?.removeFromParent();
      for (const o of hidden) o.visible = false;
      for (const im of empty) im.count = 0;
    }
    this.renderer.clear();
  }

  /** What a hull is made of (triangles, metal), for the review world's labels. */
  hullInfo(kind: AlienKind, faction: Faction): { tris: number; capitalTris: number; feel: string } { return this.enemies.hullInfo(kind, faction); }

  /** The canvas's size in CSS pixels, as `resize` last had it. */
  private cssW = 1;
  private cssH = 1;

  /**
   * Where a world point lands on screen, in CSS pixels; null when behind the camera. The size is the one `resize` was
   * given, never read from the canvas: the HUD calls this dozens of times a frame between its style writes, and each
   * `clientWidth` read forced the page's layout again (docs/PERF.md, pass 17).
   */
  project(x: number, y: number, z: number): { x: number; y: number } | null {
    this.v.set(x, y, z).project(this.rig.camera);
    if (this.v.z > 1) return null;
    return { x: (this.v.x + 1) / 2 * this.cssW, y: (1 - this.v.y) / 2 * this.cssH };
  }

  /** Seconds the dying hull is still shown after the last plate (render/sector.ts hides her at the last blast). */
  private dyingT = 0;
  /** The hull is gone: set by the final blast itself, so the two happen on one beat. */
  private hullGone = false;
  /** Seconds since the breach, a safety so a dropped blast cannot leave a hull hanging. */
  private deathAge = 0;
  /** The low tier or a phone that cannot spare it: the calm effects. */
  lowFx = false;
  /** A big kill asks the loop for a beat of slow motion (main.ts reads and clears it); never with reduced motion. */
  slow: { scale: number; secs: number } | null = null;

  private slowFor(scale: number, secs: number): void {
    if (!this.reduceMotion) this.slow = { scale, secs };
  }

  /** The hull coming apart: three blasts stern to bow, then the break-up. Reduced motion gets one fade. */
  private dyingBlasts(x: number, z: number): void {
    const stern = this.ship.exhaust().points, n = stern.length || 1;
    let sx = 0, sy = 0, sz = 0;
    for (const p of stern) { sx += p[0] / n; sy += p[1] / n; sz += p[2] / n; }
    if (!stern.length) { sx = x; sy = 0.2; sz = z; }
    const cx = this.lerped.x, cz = this.lerped.z;
    const at = (f: number): [number, number, number] => [cx + (sx - cx) * f, sy, cz + (sz - cz) * f];
    if (this.reduceMotion) {
      this.fx.after(DEATH_HOLD * 0.5, () => { this.hullGone = true; this.fx.explode(cx, 0.3, cz, 3.2, ALERT, 'metal'); });
      return;
    }
    // the stern goes first (the engines), then the middle, then the bow; the lamps stutter as it does
    const beats: Array<[number, number, number]> = [[0.3, 1, 1.6], [0.62, 0.15, 2], [0.95, -1, 1.8]];
    for (const [t, f, size] of beats) {
      const [px, py, pz] = at(f);
      this.fx.after(t, () => { this.fx.pop(px, py, pz, size, ALERT); this.rig.shake(0.35); });
    }
    this.fx.after(DEATH_HOLD - 0.05, () => {
      this.hullGone = true; // the hull vanishes on the same frame the blast begins
      this.fx.explode(cx, 0.3, cz, 4, ALERT, 'metal');
      this.fx.ring(cx, 0.1, cz, 18, ALERT, 0.9);
      this.fx.light(cx, 1, cz, [1, 0.6, 0.3], 900, 0.8);
      this.rig.shake(0.8);
    });
  }

  /** The decoy drone: a steel-blue beacon that blinks where the roll began, so the eye sees what the guns are chasing. */
  private decoyT = 0;
  private decoyBlink(world: World, dt: number): void {
    const d = world.decoy;
    if (!d) { this.decoyT = 0; return; }
    if ((this.decoyT -= dt) > 0) return;
    this.decoyT = 0.4;
    this.fx.flash(d.x, 0.3, d.z, 2.2, STEEL, 0.18);
    this.fx.ring(d.x, 0.15, d.z, 3, STEEL, 0.35);
  }

  /** The opening's torpedo in flight: a hot tail of sparks and a thin smoke line behind it, and a glow at the head. */
  private missileTrail(world: World): void {
    for (const m of world.shots) {
      if (m.from !== 'tutor-missile') continue;
      const sp = Math.hypot(m.vx, m.vz) || 1;
      this.fx.flash(m.x, 0.2, m.z, 2.4, [3.4, 1.8, 0.8], 0.06);
      if (this.lowFx && Math.random() < 0.5) continue;
      this.fx.mote(m.x - (m.vx / sp) * 0.8, 0.2, m.z - (m.vz / sp) * 0.8, (Math.random() - 0.5) * 2, 0.4, (Math.random() - 0.5) * 2, [3.4, 1.4, 0.4], 0.32, 0.5);
      this.fx.dust(m.x - (m.vx / sp) * 1.2, 0.2, m.z - (m.vz / sp) * 1.2, 0.5, [0.2, 0.19, 0.18], 1, 0.4, 1.4, 0.3);
    }
  }

  /**
   * The raiders' torpedo lands on the cargo deck (the opening, once): a blast on the deck, the boxes tearing away burning,
   * Cyrite spilling into the dark, and the ship rocked. Reduced motion keeps the blast and drops the slow-down and most shake.
   */
  private holdBlast(e: Extract<GameEvent, { type: 'cargoLost' }>): number {
    const rm = this.reduceMotion;
    const s = this.lerped, hx = Math.cos(s.heading), hz = -Math.sin(s.heading);
    // the deck lies astern of the middle, along her axis: three runs, stern first
    const at = (f: number, side = 0): [number, number, number] => [s.x + hx * f - hz * side, 0.5, s.z + hz * f + hx * side];
    const [px, py, pz] = at(-0.6);
    this.fx.flash(px, py, pz, 8, [3.6, 3, 2.3], 0.08);
    this.fx.flash(px, py, pz, 11, [3, 1.2, 0.4], 0.4);
    this.fx.light(px, py, pz, [1, 0.6, 0.3], 600, 0.7);
    this.fx.ring(px, 0.1, pz, 12, [2.6, 1.3, 0.5], 0.7);
    this.fx.explode(px, py, pz, 1.9, FIRE, 'metal');
    this.fx.streakBurst(px, py, pz, 40, 26, 0.9, 2.2);
    // the load itself: boxes torn off in three runs, tumbling away burning
    for (const f of [-1.6, -0.2, 1.2]) {
      const [x, y, z] = at(f);
      this.fx.rubble('metal', x, y, z, 5, 0.42, 9, true);
      this.fx.after(0.08 + Math.random() * 0.18, () => this.fx.pop(x, y, z, 1.4, FIRE));
    }
    // the hold cooks off: more blasts walking down the deck, and smoke that stays
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = at(-2 + i * 1.3, (Math.random() - 0.5) * 1.2);
      this.fx.after(0.3 + i * 0.28, () => { this.fx.pop(x, y, z, 1.1, FIRE); if (!rm) this.rig.shake(0.3); });
    }
    for (let i = 0; i < 6; i++) {
      const [x, y, z] = at(-2.4 + i * 0.9, (Math.random() - 0.5) * 1.4);
      this.fx.after(0.2 + i * 0.35, () => this.fx.dust(x, y, z, 1.2, [0.1, 0.095, 0.09], 2, 0.9, 3, 0.35));
    }
    for (let k = 0; k < 14; k++) this.fx.after(0.2 + k * 0.22, () => { const [x, y, z] = at(-2 + Math.random() * 3.4); this.fx.burning(x, y, z, 0.7); });
    // the Cyrite: violet motes thrown out and drifting on, in waves for a couple of seconds
    for (let w = 0; w < 7; w++) {
      this.fx.after(w * 0.3, () => {
        for (let i = 0; i < 14; i++) {
          const [x, y, z] = at(-2 + Math.random() * 3.4, (Math.random() - 0.5) * 1.2);
          const a = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 5;
          this.fx.mote(x, y, z, Math.cos(a) * v - s.vx * 0.2, 0.5 + Math.random() * 1.5, Math.sin(a) * v - s.vz * 0.2, VIOLET, 0.5 + Math.random() * 0.5, 2.5 + Math.random() * 2);
        }
      });
    }
    // the ship takes it: shaken, rocked back, the light dies down over a second
    this.rig.shake(rm ? 0.2 : 1);
    this.rig.kick(rm ? 0 : 0.5);
    this.flash = Math.max(this.flash, rm ? 0 : 0.5);
    this.slowFor(0.25, 0.7);
    return rm ? 0 : 0.12;
  }

  /**
   * Turn simulation events into light and motion. Returns how long the
   * simulation should hold still (a hit-stop), in seconds: kills land harder
   * for a beat of stillness.
   */
  react(events: GameEvent[]): number {
    let hold = 0;
    for (const e of events) {
      switch (e.type) {
        case 'bolt': {
          const hx = Math.cos(e.heading), hz = -Math.sin(e.heading);
          // a pinpoint and a tongue of flame at the barrel, a short hot flare down it, and a breath of light on the hull
          this.fx.flash(e.x, 0.15, e.z, 1.1, OURS, 0.06);
          this.fx.muzzle(e.x + hx * 0.4, 0.15, e.z + hz * 0.4, hx, hz, [3.6, 1.1, 0.5]);
          this.fx.streakSpray(e.x + hx * 0.6, 0.15, e.z + hz * 0.6, hx, hz, 2, 26, 0.18, 0.12);
          this.fx.light(e.x, 0.4, e.z, [1, 0.2, 0.15], 24, 0.07);
          this.rig.kick(0.05);
          break;
        }
        case 'cargoLost':
          hold = Math.max(hold, this.holdBlast(e));
          break;
        case 'placeDone':
          this.place.done(e.x, e.z, e.pickup, this.fx);
          break;
        case 'break':
          this.fx.ring(e.x, 0.2, e.z, 5, OURS, 0.4);
          this.rig.shake(0.18);
          break;
        case 'torpedo':
          this.fx.flash(e.x, 0.15, e.z, 3, FIRE, 0.16);
          this.fx.light(e.x, 0.3, e.z, [1, 0.5, 0.3], 60, 0.2);
          this.rig.kick(0.22);
          this.rig.shake(0.08);
          break;
        case 'rockHit':
        case 'rockDestroyed':
        case 'rockMined': {
          const i = this.rockfx.react(e);
          if (i?.shake) this.rig.shake(i.shake);
          break;
        }
        case 'bulwarkHit':
          this.fx.flash(e.x, e.y, e.z, 1.3, HOT, 0.08);
          this.fx.burst(e.x, e.y, e.z, 7, DUST, 6, 0.22, 0.35);
          break;
        case 'bulwarkBroken':
          this.fx.explode(e.x, -0.2, e.z, e.r * 0.5, LAVA, 'rock');
          this.fx.flash(e.x, 0, e.z, e.r * 0.9, HOT, 0.2);
          this.fx.burst(e.x, 0.3, e.z, 40, FIRE, 14, 0.5, 1);
          this.rig.shake(0.6);
          hold = Math.max(hold, 0.08);
          break;
        case 'blast': {
          const tint = BLAST_TINT[e.kind] ?? FIRE;
          const small = e.kind === 'bomblet';
          this.fx.explode(e.x, e.y, e.z, e.radius * (small ? 0.3 : 0.45), tint, 'metal');
          this.fx.ring(e.x, e.y, e.z, e.radius * 1.1, tint, 0.5);
          this.rig.shake(small ? 0.1 : e.kind === 'volatile' ? 0.5 : 0.35);
          break;
        }
        case 'shipHit':
          this.ship.flareShield(false, e.fx, e.fz);
          this.fx.flash(e.x, 0.3, e.z, 4, ALERT, 0.2);
          this.fx.burst(e.x, 0.3, e.z, 34, FIRE, 14, 0.35, 0.6);
          // through to the plating: torn metal and hot streaks off the hull, which a shield hit never throws
          this.fx.rubble('metal', e.x, 0.4, e.z, 3, 0.14, 6);
          this.fx.streakBurst(e.x, 0.4, e.z, 6, 12, 0.5, 1.2);
          this.fx.light(e.x, 0.5, e.z, [1, 0.35, 0.2], 140, 0.3);
          this.rig.shake(0.65);
          break;
        case 'shieldHit':
          this.ship.flareShield(true, e.fx, e.fz);
          if (e.source === 'solid') { this.fx.flash(e.x, 0.3, e.z, 2.5, SHIELD, 0.15); break; }
          this.fx.flash(e.x, 0.3, e.z, 4, SHIELD, 0.2);
          this.fx.burst(e.x, 0.3, e.z, 26, SHIELD, 12, 0.3, 0.5);
          this.rig.shake(0.35);
          break;
        case 'decoy':
          this.fx.flash(e.x, 0.3, e.z, 4, STEEL, 0.25);
          this.fx.ring(e.x, 0.15, e.z, 7, STEEL, 0.5);
          break;
        case 'damageControl':
          this.fx.ring(e.x, 0.2, e.z, 10, AMBER, 0.6);
          this.fx.flash(e.x, 0.3, e.z, 6, AMBER, 0.3);
          break;
        case 'enemyFire':
          this.fx.flash(e.x, e.y, e.z, 1.4, rgb(e.faction), 0.08);
          break;
        case 'alienHit': {
          // the plate burns where the shot lands and throws its sparks back the way it came (toward the eye: our lances)
          const cam = this.rig.camera.position, bx = cam.x - e.x, bz = cam.z - e.z, bl = Math.hypot(bx, bz) || 1;
          this.fx.scorch(e.x, e.y, e.z, bx / bl, bz / bl);
          this.fx.burst(e.x, e.y, e.z, 6, FIRE, 10, 0.24, 0.4);
          this.fx.burst(e.x, e.y, e.z, 5, LANCE_SPARK, 16, 0.14, 0.25);
          this.fx.rubble('metal', e.x, e.y, e.z, 1, 0.12, 6);
          this.rig.shake(0.1);
          break;
        }
        case 'alienDestroyed':
          this.fx.explode(e.x, e.y, e.z, e.r * (e.elite ? 1.4 : 1), rgb(e.faction), 'metal');
          // and the hull itself parts in two and drifts on, burning, before each half goes (render/breakup.ts)
          if (e.id !== undefined) this.enemies.breakHull(e.id, e.kind);
          this.rig.shake(0.22 + e.r * 0.06);
          // only a hull worth watching holds the frame: a beat on every kill left the helm dead for a frame each time
          if (e.elite || e.r >= 2.4) hold = Math.max(hold, e.elite ? 0.07 : 0.05);
          // a cruiser or an elite going up is worth watching: the clock drops for a moment
          if (e.elite || e.r >= 2.4) this.slowFor(e.r >= 3 ? 0.3 : 0.4, e.r >= 3 ? 0.35 : 0.25);
          break;
        case 'plasmaDown':
          this.fx.flash(e.x, e.y, e.z, 3, [0.5, 3, 1.4], 0.2);
          this.fx.burst(e.x, e.y, e.z, 18, [0.5, 3, 1.4], 10, 0.3, 0.5);
          break;
        case 'pickup':
          this.fx.flash(e.x, 0.3, e.z, 4, [3, 2.4, 1.2], 0.3);
          this.fx.burst(e.x, 0.3, e.z, 20, [3, 2.4, 1.2], 8, 0.3, 0.6);
          break;
        case 'crystal':
        case 'cyrite': {
          const c = e.type === 'crystal' ? krailRGB(e.value) : VIOLET;
          this.fx.flash(e.x, 0.3, e.z, 0.9 + e.value * 0.2, c, 0.12);
          this.fx.burst(e.x, 0.3, e.z, 3 + e.value, c, 5, 0.18, 0.3);
          break;
        }
        case 'power':
          this.fx.flash(e.x, 0.3, e.z, 6, AMBER, 0.35);
          this.fx.ring(e.x, 0.3, e.z, 7, AMBER, 0.5);
          this.fx.burst(e.x, 0.3, e.z, 30, AMBER, 9, 0.3, 0.7);
          break;
        case 'ping':
          // the gate's Sentinel speaking: its scanner band pulses teal while the line is up
          if (e.caller === 'sentinel') this.breakout.speak(3.5 + 0.35 * e.text.split(' ').length);
          break;
        case 'mineLaid':
          this.fx.flash(e.x, 0.2, e.z, 0.8, AMBER, 0.08);
          break;
        case 'arc':
          this.arsenal.arc(e.points);
          for (let i = 3; i + 2 < e.points.length; i += 6) this.fx.flash(e.points[i]!, e.points[i + 1]!, e.points[i + 2]!, 1.4, BOLT, 0.1);
          break;
        case 'flush':
          this.fx.ring(e.x, 0.2, e.z, 5, SHIELD, 0.4);
          this.fx.burst(e.x, 0.3, e.z, 14, SHIELD, 8, 0.2, 0.4);
          break;
        case 'surge':
          this.fx.flash(e.x, 0.4, e.z, 2 + e.n * 0.5, AMBER, 0.12);
          break;
        case 'well':
          this.fx.ring(e.x, 0.2, e.z, e.r * 1.6, [0.9, 0.7, 2.2], 0.9);
          this.fx.ring(e.x, 0.2, e.z, e.r * 0.8, [0.9, 0.7, 2.2], 1.5);
          break;
        case 'relayPulse':
          this.fx.flash(e.x, 0.4, e.z, 6, [0.6, 2.6, 2.4], 0.3);
          this.fx.ring(e.x, 0.2, e.z, e.r, [0.6, 2.6, 2.4], 0.7);
          this.fx.ring(e.x, 0.2, e.z, e.r * 0.6, [0.6, 2.6, 2.4], 1.1);
          this.rig.shake(0.2);
          break;
        case 'flak':
          this.fx.flash(e.x, e.y, e.z, 1.6, BOLT, 0.08);
          this.fx.burst(e.x, e.y, e.z, 8, LANCE_SPARK, 10, 0.18, 0.3);
          break;
        case 'strike':
          if (e.kind === 'lightning') {
            this.arsenal.arc([e.x, 30, e.z, e.x, 0, e.z, e.x, 18, e.z, e.x + 3, 0, e.z - 2]);
            this.fx.flash(e.x, 0.5, e.z, e.r * 2.5, BOLT, 0.25);
            this.fx.ring(e.x, 0.1, e.z, e.r * 1.2, BOLT, 0.35);
            this.fx.light(e.x, 3, e.z, [0.6, 0.8, 1], 500, 0.25);
            this.flash = 1;
            this.rig.shake(0.3);
          } else if (e.kind === 'blast') {
            this.fx.explode(e.x, 0.2, e.z, e.r * 0.45, FIRE, 'rock');
            this.rig.shake(0.25);
          } else this.fx.ring(e.x, 0.1, e.z, e.r, [1.8, 0.8, 2.8], 0.4);
          break;
        case 'bossHit':
          this.fx.flash(e.x, e.y, e.z, 1.6, FIRE, 0.07);
          this.fx.burst(e.x, e.y, e.z, 8, FIRE, 12, 0.3, 0.4);
          this.fx.burst(e.x, e.y, e.z, 5, LANCE_SPARK, 16, 0.14, 0.25);
          this.fx.rubble('metal', e.x, e.y, e.z, 1, 0.2, 7);
          this.rig.shake(0.14);
          break;
        case 'bossPhase':
          this.fx.explode(e.x + 2, e.y + 1, e.z - 1, 3, rgb(e.faction), 'metal');
          this.fx.ring(e.x, e.y, e.z, 20, rgb(e.faction), 0.6);
          this.rig.shake(0.6);
          hold = Math.max(hold, 0.08);
          break;
        case 'bossCharge':
          this.rig.shake(0.25);
          break;
        case 'bossFlank':
          this.fx.flash(e.x, 1, e.z, 9, [0.5, 3.4, 1.2], 0.3);
          break;
        case 'bossDestroyed': {
          const col = rgb(e.faction);
          this.fx.explode(e.x, e.y, e.z, 6, col, 'metal');
          this.fx.explode(e.x + 3, e.y + 1, e.z - 2, 3.5, FIRE, 'metal');
          this.fx.explode(e.x - 3, e.y - 1, e.z + 2, 3.5, FIRE, 'metal');
          this.fx.ring(e.x, e.y, e.z, 34, col, 1);
          this.fx.light(e.x, e.y, e.z, [1, 0.6, 0.3], 3000, 1.2);
          this.rig.shake(1);
          hold = Math.max(hold, 0.11);
          this.slowFor(0.25, 0.6);
          break;
        }
        case 'ore':
          this.fx.burst(e.x, 0.3, e.z, 2 + e.value, DUST, 4, 0.16, 0.25);
          break;
        case 'parts':
          this.fx.burst(e.x, 0.3, e.z, 2 + e.value, SHIELD, 4, 0.16, 0.25);
          break;
        case 'mended':
        case 'patched': {
          const s = this.lerped;
          this.fx.burst(s.x, 0.4, s.z, 26, SHIELD, 6, 0.25, 0.5);
          break;
        }
        case 'docked': {
          const s = this.lerped;
          this.fx.ring(s.x, 0, s.z, 9, [0.4, 2.4, 3.2], 0.6);
          break;
        }
        case 'jumped':
          // the drive lets go at the ring; the ship's fly-through (frame) does the rest
          this.fx.ring(e.x, 0.2, e.z, 30, [0.4, 2.4, 3.2], 1);
          this.rig.shake(0.25);
          break;
        case 'hullJumped':
          // another hull through the gate: a smaller flash and ring than her own
          this.fx.flash(e.x, 0.4, e.z, 8, [0.4, 2.4, 3.2], 0.35);
          this.fx.ring(e.x, 0.2, e.z, 22, [0.4, 2.4, 3.2], 0.8);
          break;
        case 'breach':
          this.dyingT = DEATH_HOLD;
          this.hullGone = false; this.deathAge = 0;
          this.fx.ring(e.x, 0, e.z, 9, ALERT, 0.6);
          this.rig.shake(this.reduceMotion ? 0 : 0.7);
          hold = Math.max(hold, this.reduceMotion ? 0 : 0.11);
          this.dyingBlasts(e.x, e.z);
          break;
      }
    }
    return hold;
  }

  /** Place everything for this frame and draw it. `alpha` is how far past the previous step we are. */
  /** What the screen over the ship is about: a bay tab, 'brief' for the pause card, or none. Lights the ship (ShipView.light). */
  console: string | null = null;
  private bayK = 0;

  /** Where a zone's lights are on the screen, as fractions of it (0,0 top left), for the bay's lines to the ship. */
  zoneScreen(zone: string): Array<[number, number]> {
    return this.ship.zonePoints(zone).map((v) => { v.project(this.rig.camera); return [(v.x + 1) / 2, (1 - v.y) / 2] as [number, number]; });
  }

  flashZone(zone: string): void {
    this.ship.flashZone(zone);
  }

  /**
   * The arrival's wide shot is taken from round to the side of her, high and well back, so in a thick field a rock between
   * the lens and the ship could fill the picture (owner, 12 December 2026: Halden's Reach). Of the arcs the rig can take, the
   * one with the least rock across the line from the lens down to her; the first, as before, when nothing is in the way.
   */
  private openArc(world: World, s: { x: number; z: number; heading: number }, arcs: readonly number[]): number {
    let best = arcs[0]!, least = Infinity;
    for (const arc of arcs) {
      const [dx, dz, up] = this.rig.arriveShot(s.heading, arc);
      const len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, slope = up / len;
      let cover = 0;
      for (const r of world.field.rocks) {
        const rx = r.x - s.x, rz = r.z - s.z;
        // how far out along the line toward the lens, and how far off it
        const u = rx * ux + rz * uz;
        if (u < -r.r || u > len * 1.2) continue;
        const off = Math.abs(rx * uz - rz * ux);
        // in the way when it is across the line and its top stands above the sight line there
        if (off < r.r * 1.15 && r.r > Math.max(0, u) * slope * 0.8) cover += r.r * r.r;
      }
      if (cover < least - 1e-6) { least = cover; best = arc; }
      if (least === 0) break;
    }
    return best;
  }

  /**
   * A Sentinel she has convinced, waking: the camera turns to its mast for a few seconds (render/witness.ts). Waking is the hearing's
   * trust phase, or the relay's flag lighting without a forced override (a relay woken by the uplink alone), for three seconds.
   */
  private watchSentinel(world: World, uiDt: number): void {
    const b = world.bk, relay = b ? relayOf(b) : null;
    const lit = !!b && !!relay && world.flags.has(relayKey(b.def));
    // a new system: a relay already lit there is not news
    if (this.witnessRun !== world.run) { this.witnessRun = world.run; this.relayLit = lit; this.relayLitT = -1; this.witness.reset(); this.gateShot.reset(); this.gateOpenT = -1; }
    if (lit && !this.relayLit && !world.sentinelForced) this.relayLitT = 0;
    this.relayLit = lit;
    if (this.relayLitT >= 0 && (this.relayLitT += uiDt) > 3) this.relayLitT = -1;
    const waking = !!relay && (world.sentinelPhase === 'trust' || this.relayLitT >= 0);
    const calm = !inFight(world), paused = world.phase !== 'play' || this.console !== null;
    const sentinel = this.witness.update({ waking, calm, paused, reduced: this.reduceMotion }, uiDt);
    // A gate that held her and now lets her go (World.holdNoted turns 'open'): the same shot turns to the ring for its
    // first seconds open, unless the Sentinel's own shot is playing, which already looks that way.
    const opened = world.holdNoted === 'open' && this.gateNoted !== 'open' && this.gateRun === world.run;
    this.gateNoted = world.holdNoted;
    this.gateRun = world.run;
    if (opened && !this.witness.active) this.gateOpenT = 0;
    // the Sentinel's beam is in the air: the shot turns to the ring it is opening, from the mast's shot or on its own
    const beam = this.breakout.waking;
    if (beam && !this.beamWas && this.gateOpenT < 0) this.gateOpenT = 0;
    this.beamWas = beam;
    if (this.gateOpenT >= 0 && (this.gateOpenT += uiDt) > GATE_SHOT_WAKE) this.gateOpenT = -1;
    const lane = b?.lane;
    const gate = this.gateShot.update({ waking: this.gateOpenT >= 0 && !!lane, calm, paused, reduced: this.reduceMotion }, uiDt);
    const toGate = (gate > sentinel || (beam && gate > 0)) && !!lane;
    // the shot's aim eases from the mast to the ring as the beam flies, instead of cutting
    const want = toGate ? lane! : relay;
    if (want) {
      if (!this.aimPt || this.rig.witness < 0.01) this.aimPt = { x: want.x, z: want.z };
      const k = Math.min(1, uiDt * 3.5);
      this.aimPt.x += (want.x - this.aimPt.x) * k; this.aimPt.z += (want.z - this.aimPt.z) * k;
    }
    this.rig.witnessAim = want && this.aimPt ? { x: this.aimPt.x, z: this.aimPt.z } : null;
    this.rig.witness = Math.max(sentinel, toGate ? gate : 0);
    if (toGate) this.rig.witness = Math.max(this.rig.witness, sentinel);
  }

  /** The arrival sweep's share of the shot, 1 to 0: a beat held wide, then an easy swing in behind the ship. A fight or a pop-up cuts it short. */
  private arriveSweep(world: World, dt: number): number {
    if (this.arriveT < 0) return 0;
    this.arriveT += dt * (inFight(world) || this.console !== null || this.reduceMotion ? 4 : 1);
    // a stop with a story place holds on it a little longer, so it is seen before anything is said (owner, 22 November 2026)
    const k = clamp((this.arriveT - ((this.rig.aim ? ARRIVE_AIM_HOLD : 0) + (this.exitArc ? EXIT_HOLD : this.rig.aim ? 0 : ARRIVE_HOLD))) / ARRIVE_SWING, 0, 1);
    if (k >= 1) { this.arriveT = -1; this.exitArc = false; this.rig.arrivePull = CameraRig.ARRIVE_PULL; return 0; }
    const e = k * k * k * (k * (k * 6 - 15) + 10);
    return 1 - e;
  }

  /**
   * A still world is a chance to look: paused or docked, the shot sways slowly to and fro round the ship; in photo mode
   * it circles her all the way, a little further off. Back in flight it settles behind her again. None of it with reduced motion.
   */
  private drift(world: World, uiDt: number): void {
    const still = !this.reduceMotion && (this.photo || this.console === 'brief' || world.phase === 'dock');
    const orbit = this.photo && !this.reduceMotion;
    const ease = Math.min(1, 2.5 * uiDt);
    if (orbit) this.orbitA = (this.orbitA + ORBIT_RATE * uiDt) % (Math.PI * 2);
    else this.orbitA += (Math.round(this.orbitA / (Math.PI * 2)) * Math.PI * 2 - this.orbitA) * ease;
    if (still) this.swayT += uiDt;
    this.swayK += ((still && !orbit ? 1 : 0) - this.swayK) * Math.min(1, 1.2 * uiDt);
    this.photoK += ((this.photo ? 1 : 0) - this.photoK) * ease;
    this.rig.drift = this.orbitA + SWAY * Math.sin(this.swayT * SWAY_RATE) * this.swayK;
    this.rig.photo = this.photoK;
  }

  frame(world: World, alpha: number, dt: number, uiDt = dt): void {
    this.time += dt;
    const inBay = this.console !== null && this.console !== 'brief';
    this.bayK += ((inBay ? 1 : 0) - this.bayK) * Math.min(1, 4 * uiDt);
    const dockWant = world.phase === 'dock' && world.alive ? 1 : 0;
    this.dockK += (dockWant - this.dockK) * Math.min(1, (dockWant ? 2.2 : 3) * uiDt);
    // docking, the camera comes in on her a little as the bay's lights take her
    this.rig.bay = Math.max(this.bayK * this.bayK * (3 - 2 * this.bayK), this.reduceMotion ? 0 : 0.7 * this.dockK * this.dockK);
    // the pause card's light on the ship is for the card; a photo shows her as she is
    this.ship.light(this.photo ? null : this.console, uiDt);
    this.paintSky(world);
    const a = world.prev, b = world.ship, s = this.lerped;
    Object.assign(s, b);
    s.x = lerp(a.x, b.x, alpha);
    s.z = lerp(a.z, b.z, alpha);
    s.vx = lerp(a.vx, b.vx, alpha);
    s.vz = lerp(a.vz, b.vz, alpha);
    s.heading = lerp(a.heading, b.heading, alpha);
    s.yawRate = lerp(a.yawRate, b.yawRate, alpha);

    // a new run (or the next system): the camera is where the ship is, with no swoop from the last one's gate
    if (this.seenRun !== world.run) {
      this.seenRun = world.run; this.snapped = false;
      // through a Jump Gate into a new system: out of the wormhole first, then the sweep over it (never with reduced motion)
      this.exitT = this.jumpSeen && world.bk && !this.reduceMotion ? 0 : -1;
      this.arriveT = -1;
      this.exitArc = false;
      this.rig.arrivePull = CameraRig.ARRIVE_PULL;
      this.jumpSeen = false;
      this.exiting0 = true;
    }
    if (this.seenWorld !== world) { this.seenWorld = world; this.reveal.reset(); this.witness.reset(); this.gateShot.reset(); this.gateOpenT = -1; this.relayLit = true; }
    const wt = this.jumpClock(world, s);
    const et = this.exitClock(world, s, dt);
    const subject = this.subject;
    subject.x = s.x; subject.z = s.z; subject.heading = s.heading; subject.yawRate = s.yawRate;
    subject.speedFrac = Math.min(1, Math.hypot(s.vx, s.vz) / topSpeed(world.hull));
    if (!this.snapped) { this.rig.snap(subject); this.snapped = true; }
    if (wt >= 0) this.jumpSeen = true;
    // the arrival looks at the stop's story place, if it has one in sight now
    const sp = this.arriveT >= 0 ? world.storyPlace : null;
    this.rig.aim = sp ? { x: sp.x, z: sp.z } : null;
    // out of a wormhole the shot looks back at the rift first, then turns to the place
    this.rig.aimK = this.exitArc ? clamp((this.arriveT - EXIT_HOLD) / 1.4, 0, 1) : 1;
    if (this.arriveT === 0 && (!sp || this.exitArc)) this.rig.arriveArc = this.openArc(world, s, this.exitArc ? EXIT_ARCS : CameraRig.ARRIVE_ARCS);
    this.rig.arrive = this.arriveSweep(world, dt);
    this.drift(world, uiDt);
    this.rig.warp.lens = wt >= 0 ? lens(wt) : et >= 0 ? exitLens(et) : 0;
    this.rig.warp.lock = wt >= 0 ? Math.min(1, wt / 0.35) : et >= 0 ? 1 - clamp((et - BREACH - 0.5) / 1.2, 0, 1) : 0;
    if (wt >= 0 && !this.reduceMotion && wt < 2.4) this.rig.hum(0.28 * Math.min(1, wt / 0.6));
    // a throttle snap from low speed or a jink opens the lens for a moment (a tap at cruise barely moves it); a hard burn at speed hums through the rig (camera.ts drops both for reduced motion)
    if (wt < 0 && world.alive && world.phase === 'play') {
      this.rig.punch(this.ship.spool * (1 - subject.speedFrac));
      if (s.rollT >= 0 && s.rollT < 0.06) this.rig.punch(0.6);
      this.rig.engine = this.ship.burn * subject.speedFrac;
    } else this.rig.engine = 0;
    this.rig.update(subject, dt, this.reduceMotion);
    // Ned's yard, built into its rock (render/yard.ts)
    this.yard.update(world, dt, this.fx);
    this.place.update(world, dt);
    this.sights.update(world, dt);
    this.feats.update(world, dt);
    this.lead.update(world, dt, this.reduceMotion);
    this.scars.update(world, dt);
    if (this.dyingT > 0) this.dyingT = Math.max(0, this.dyingT - dt);
    if (!world.alive) this.deathAge += dt; else this.hullGone = false;
    this.ship.root.visible = (world.alive || (!this.hullGone && this.deathAge < DEATH_HOLD + 0.3)) && (wt < 0 || whiteout(wt) < 0.97) && !this.rig.inCockpit;
    this.fx.calm = this.reduceMotion || this.lowFx;
    this.enemies.breakUp = !this.fx.calm;
    this.ship.stretch(wt >= 0 && !this.reduceMotion ? stretch(wt) : et >= 0 ? exitStretch(et) : 1);
    this.ship.rush = wt >= 0 ? rush(wt) : et >= 0 ? exitRush(et) : 0;
    this.rocks.hidden = wt >= TUNNEL_SHUT || (et >= 0 && et < BREACH - 0.1);
    // the shield's charge: only its coming back is drawn (one band up the field), never a standing rim
    this.ship.status.charged = world.powers.shield > 0 ? 1 : Math.min(1, world.shields);
    this.ship.status.cloaked = world.cloakT > 0;
    this.ship.status.rapid = world.powers.rapid > 0;
    this.ship.speedFrac = subject.speedFrac;
    this.ship.setCargo(Math.min(1, world.cyrite / HOLD_MAX));
    this.ship.setDamage(world.plates, world.stats.maxPlates);
    this.ship.setFit(world.levels, world.use);
    // the paint follows the flag; the rename's one sweep and camera arc only decide how it is shown (render/reveal.ts)
    // the Arcade flies her in her own paint from the start (the grey company livery is the Story's before-state)
    const stolen = painted(world.flags) || world.mode === 'arcade';
    const rv = this.reveal.update({
      stolen, time: world.runTime, paused: world.phase !== 'play' || this.console !== null,
      calm: !inFight(world), reduced: this.reduceMotion,
    }, uiDt);
    // Ned's yard: under the sparks her lights stutter and fail, dark through the reboot; the paint and the name are done in the dark
    setMark(stolen ? 1 : 0, stolen && world.flags.has('covenant_heard'));
    const tt = this.time, zap = world.yardPhase === 2 ? Math.min(1, world.yardT / YARD_ZAP) : 0;
    // ADA-1 talking to a Sentinel (the relay's handshake): her lights stutter in its rhythm while the link runs (render/handshake.ts)
    const talking = world.phase === 'play' && (world.uplinking || world.sentinelPhase === 'connect');
    setLightLevel(world.yardPhase === 3 ? 0 : zap > 0 && Math.sin(tt * 37) * Math.sin(tt * 13) < zap * 0.8 - 0.3 ? 0.15 : talking ? handshakeLight(tt, this.reduceMotion) : 1);
    setLiveryBlend(rv.livery);
    this.rig.reveal = Math.max(rv.arc, this.sceneArc.update(this.storyScene !== null, uiDt, this.reduceMotion));
    this.watchSentinel(world, uiDt);
    this.ship.update(s, dt, this.reduceMotion);
    this.rocks.update(world.field.rocks, world.field.bulwarks, alpha, dt, this.rig.target.x, this.rig.target.z);
    this.env.belt.update(this.rig.camera, this.rig.target.x, this.rig.target.z, dt, !this.reduceMotion, world.field.rocks.length);
    this.streaks.begin();
    this.weapons.update(world.bolts, world.torps, alpha, this.fx, dt, this.time);
    this.enemies.eye.copy(this.rig.camera.position);
    this.echo.update(world.echoNow(), dt);
    this.enemies.watcher = world.patience;
    this.enemies.update(world.aliens, world.review ? world.review.bosses : world.command.boss ? [world.command.boss] : [], world.shots, world.webs, alpha, dt);
    this.missileTrail(world);
    this.decoyBlink(world, dt);
    this.fx.drawStreaks(this.streaks);
    this.streaks.end();
    this.pickups.update(world.pickups, alpha, dt, this.fx);
    this.arsenal.update(world.sys, dt, this.rig.camera.position);
    this.hazards.update(world.tele, world.strikes, world.encounter, dt, world.command.boss);
    const go = wt >= 0 && this.launch ? this.launch : null;
    this.breakout.update(world, s, this.fx, dt, go ? { t: wt, cross: go.cross, flare: flare(go, wt) } : null);
    if (et >= 0) this.warp.updateExit(et, this.rig.camera, this.exit.dx, this.exit.dz, dt, this.reduceMotion);
    else this.warp.update(wt, this.rig.camera, go?.dx ?? 0, go?.dz ?? 0, dt, this.reduceMotion);
    this.rift.update(et, this.exit.x, this.exit.z, this.exit.dx, this.exit.dz, RIFT_R, dt, this.reduceMotion);
    this.site.update(world, dt);
    if (dt > 0) this.ambient(world, s.heading, dt);
    // self-repair: the odd welding spark off the plating while it works
    if (dt > 0 && !world.bk && world.alive && world.mend.state === 'repairing' && (this.weld -= dt) <= 0) {
      this.weld = 0.18 + Math.random() * 0.22;
      const a = Math.random() * Math.PI * 2;
      this.fx.burst(s.x + Math.cos(a) * 0.9, 0.5, s.z - Math.sin(a) * 0.9, 3, SHIELD, 3, 0.12, 0.35);
    }
    this.dockFloods(uiDt);
    // the world waits while she is docked: the steam still drifts
    this.fx.update(dt > 0 ? dt : this.dockK > 0.01 ? uiDt : 0);
    this.env.motion = !this.reduceMotion;
    this.env.update(this.rig.camera, this.rig.target.x, this.rig.target.z, s.vx, s.vz, dt);
    this.debris.update(this.rig.target.x, this.rig.target.z, dt);
    // the weather: a nebula thickens the fog; an ion storm flickers
    const e = world.encounter;
    // (a nebula or storm that rides a feature in the sky is weather of the feature: its murk and light come from the place the ship is in)
    const fog = e && !e.done && !e.dormant && !e.anchored && e.id === 'nebula' ? Math.min(1, e.t / 3, (e.dur - e.t) / 3) : 0;
    this.nebula += (fog - this.nebula) * Math.min(1, dt * 2);
    const storm = e && !e.done && !e.dormant && e.id === 'ion_storm' && (!e.anchored || Math.hypot(world.ship.x - e.x, world.ship.z - e.z) < e.r * 0.8);
    if (storm && dt > 0 && Math.random() < dt * 0.7) this.flash = Math.max(this.flash, 0.4 + Math.random() * 0.4);
    this.flash = Math.max(0, this.flash - dt * 5);
    // the place the ship is in: its murk and its light ease in over a couple of seconds
    const there = world.space ? world.space.sample(world.ship.x, world.ship.z) : null, m = this.mood, k = Math.min(1, dt * 1.2);
    m.fog += ((there?.fog ?? 0) - m.fog) * k; m.dim += ((there?.dim ?? 0) - m.dim) * k;
    for (let i = 0; i < 3; i++) m.tint[i] = m.tint[i]! + ((there?.tint[i] ?? 0) - m.tint[i]!) * k;
    this.space.update(world.space, this.rig.target.x, this.rig.target.z, dt, this.reduceMotion, this.rig.camera);
    this.env.weather(this.nebula, this.reduceMotion ? 0 : this.flash, m);
    // a fight lifts the rim off the black and cools it toward the faction you face; it eases back out after
    if (inFight(world)) {
      let near = 1e9;
      for (const a of world.aliens) {
        const d = Math.hypot(a.x - world.ship.x, a.z - world.ship.z);
        if (d < near && !a.fleeing) { near = d; this.fightFaction = a.faction; }
      }
    }
    this.fightK += ((inFight(world) ? 1 : 0) - this.fightK) * Math.min(1, dt * (inFight(world) ? 2.5 : 1));
    this.env.fight(this.fightFaction ? NEON[this.fightFaction] : null, this.fightK);

    // the refit bay is opaque and covers the whole view once the ship has settled under it: nothing to draw, and phones animate its cards more smoothly without a full frame behind them
    if (!this.drawing) return;
    if (this.off.size) { this.drawProbed(dt); return; }
    if (!this.post?.render(dt)) this.renderer.render(this.scene, this.rig.camera);
  }

  /** The frame with the readout's layers taken out: hidden for this draw only, the shadow map left as it was, or no post chain. */
  private drawProbed(dt: number): void {
    if (this.off.has('scene')) { this.renderer.setRenderTarget(null); this.renderer.clear(); return; }
    const hidden: Object3D[] = [];
    for (const l of this.off) for (const o of this.layerOf(l)) if (o.visible) { o.visible = false; hidden.push(o); }
    const r = this.renderer, auto = r.shadowMap.autoUpdate, tone = r.toneMapping;
    if (this.off.has('shadow')) r.shadowMap.autoUpdate = false;
    if (this.off.has('post') || !this.post?.render(dt)) {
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
      case 'debris': return [this.debris.mesh];
      default: return [];
    }
  }

  /** Make the sky of a run before it begins, behind the title; the first frame of the run then finds it done. */
  stageSky(world: World): void { this.paintSky(world); }

  /**
   * The sky of a Story system, painted behind the title before the sortie starts: the sky bake, its cube map and the far
   * works are the heaviest part of the first frame, and the Story's first system has a fixed sky. The system after a jump
   * is skipped: its sky turns with the ship's heading, which is not known yet.
   */
  stageSortieSky(def: SortieDef): void {
    if (this.pinned || def.first) return;
    // a resumed system starts a fresh ship, heading as newShip sets it (sim/ship.ts): the Jump Gate lies that way
    this.setBreakoutSky(def, Math.PI / 2 + (def.off ?? 0));
  }

  /**
   * Paint a Breakout system's sky unless it is the one already up (the same one each visit, in its region's colours).
   * `heading`: the way to the Jump Gate, which the setting's great things are set round (content/skies.ts).
   */
  private setBreakoutSky(def: SortieDef, heading = 0): void {
    const forward = Math.round(-(heading * 180) / Math.PI / 5) * 5;
    const key = `${def.system}:${def.region ?? 0}${def.first ? ':first' : `:${forward}`}`;
    if (key === this.skyFor) return;
    this.skyFor = key;
    // each system is its own kind of place (content/skies.ts), on its region's colours
    const sky = systemSky(hashSeed(def.system), def.sky ?? def.region ?? 0, settingOf(def), def.name, forward);
    this.env.setSky(def.first ? industrial(sky, heading) : sky);
    this.post?.setMood(this.env.mood);
  }

  /**
   * The Breakout's sky belongs to the system; the arcade's is new every run.
   */
  private paintSky(world: World): void {
    if (this.pinned) return;
    if (world.mode === 'breakout') {
      // the Jump Gate's bearing from the arrival (sim/breakout.ts course): the system's sky is laid round it
      const lane = world.bk?.lane;
      return this.setBreakoutSky(world.sortie, lane ? Math.atan2(-lane.z, lane.x) : world.ship.heading);
    }
    if (world.run === this.skyFor) return;
    this.skyFor = world.run;
    // the arcade's run is a new place each time: any setting but the last run's
    const seed = Math.floor(Math.random() * 1e9), pool = SETTINGS.filter((k) => k !== this.lastSetting);
    this.lastSetting = pool[seed % pool.length]!;
    this.env.setSky(systemSky(seed, null, this.lastSetting));
    this.post?.setMood(this.env.mood);
  }

  /**
   * Seconds into the way out of the wormhole, or -1 (render/warp.ts). Like the jump, the ship drawn is not quite the sim's:
   * she is held `exitBack` metres behind her real place, in the throat, then thrown clear and slowing onto it. At the breach
   * the rift opens where she comes out, with a flash; the camera cuts ahead of her for the arrival's shot (arriveSweep).
   */
  private exitClock(world: World, s: ShipState, dt: number): number {
    if (this.exitT < 0) return -1;
    if (!world.bk || !world.alive) { this.exitT = -1; return -1; }
    const was = this.exitT;
    if (this.exiting0) {
      // latched on the first frame: the way she is pointing, and the rift's place behind her
      this.exiting0 = false;
      const dx = Math.cos(s.heading), dz = -Math.sin(s.heading);
      Object.assign(this.exit, { dx, dz, x: s.x - dx * (exitBack(0) + 4), z: s.z - dz * (exitBack(0) + 4) });
    }
    this.exitT += dt;
    const t = this.exitT;
    if (t >= EXIT_T) { this.exitT = -1; return -1; }
    const back = exitBack(t);
    s.x -= this.exit.dx * back; s.z -= this.exit.dz * back;
    if (t < BREACH) { s.vx = this.exit.dx * 1500; s.vz = this.exit.dz * 1500; s.yawRate = 0; s.rollT = -1; s.breakT = -1; }
    // the breach: the flash, a jolt, sparks thrown out ahead of her, and the arrival's shot from ahead of her
    if (was < BREACH && t >= BREACH) {
      const { x, z, dx, dz } = this.exit;
      this.fx.flash(x, 1.5, z, 30, [0.9, 2.4, 3.0], 0.35);
      this.fx.light(x, 2, z, [0.4, 0.9, 1], 4200, 0.9);
      this.fx.burst(x + dx * 6, 1.5, z + dz * 6, 26, [0.8, 2.2, 2.8], 70, 0.3, 0.7);
      this.rig.shake(0.45);
      this.exitArc = true;
      this.rig.arrivePull = EXIT_PULL;
      this.arriveT = 0;
    }
    return t;
  }
  private exiting0 = false;
  /** The arrival shot under way came out of a wormhole: it stands ahead of her and holds a beat longer. */
  private exitArc = false;

  /**
   * Seconds into the jump, or -1. From the moment the drive lets go the sim
   * ship is no longer the one on screen: the ship is drawn on the jump's own
   * path (render/warp.ts), through the ring and away down its axis.
   */
  private jumpClock(world: World, s: ShipState): number {
    const bk = world.bk;
    const wt = !world.review && bk && (bk.jumpT >= 0 || world.run.escaped) ? clamp(JUMP_T - bk.jumpT, 0, JUMP_T) : -1;
    const was = this.warpWas;
    this.warpT = this.warpWas = wt;
    if (wt < 0 || !bk) { this.launch = null; return -1; }
    if (!this.launch || this.launchRun !== world.run) {
      this.launch = launchFrom(bk.lane, this.breakout.axis, s);
      this.launchRun = world.run;
    }
    const l = this.launch, p = pose(l, wt);
    s.x = p.x; s.z = p.z; s.heading = p.heading;
    s.vx = l.dx * 1500 * p.rush; s.vz = l.dz * 1500 * p.rush;
    s.thrust = 1 - 0.5 * p.rush; s.yawRate = 0; s.invuln = 0; s.rollT = -1; s.breakT = -1;
    // across the ring: it blazes and a ripple runs out of it
    if (was >= 0 && was < l.cross && wt >= l.cross) {
      this.fx.flash(l.gx, 7, l.gz, 34, [0.9, 2.6, 3.2], 0.5);
      this.fx.light(l.gx, 7, l.gz, [0.4, 0.9, 1], 3000, 0.8);
      this.rig.shake(0.3);
    }
    return wt;
  }

  /** Particles that come from state rather than events: exhaust, burning hulls, the anomaly's pull. */
  private ambient(world: World, heading: number, dt: number): void {
    // attitude jets: cold gas off her flanks as she turns, jinks or flips
    if (world.alive) this.ship.rcs(this.fx, world.ship.vx, world.ship.vz, dt);
    // exhaust: embers off the nozzles while the engines burn
    const ex = this.ship.exhaust();
    if (world.alive && ex.heat > 0.2) {
      for (const [x, y, z] of ex.points) {
        if (Math.random() < ex.heat * 0.7) {
          this.fx.mote(x, y, z, -Math.cos(heading) * 7 + (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 1.5, Math.sin(heading) * 7 + (Math.random() - 0.5) * 2.5,
            Math.random() < 0.6 ? [3.4, 0.4, 0.9] : [3.6, 1.6, 0.5], 0.2, 0.32);
        }
      }
    }
    // the dying hull vents fire from her wounds and nozzles until she goes
    if (!world.alive && this.dyingT > 0) {
      const k = 1 - this.dyingT / DEATH_HOLD;
      for (const [x, y, z] of [...this.ship.wound().points, ...this.ship.exhaust().points]) this.fx.burning(x, y, z, 0.6 + k * 0.4);
    }
    // a wounded hull smokes where it was hit, and at one plate left throws the odd spark
    if (world.alive && !this.reduceMotion) {
      const w = this.ship.wound();
      for (const [x, y, z] of w.points) {
        if (Math.random() < (w.hard ? 0.55 : 0.12)) this.fx.dust(x, y + 0.1, z, w.hard ? 0.6 : 0.4, [0.1, 0.1, 0.11], 1, 0.7, 1.1, w.hard ? 0.3 : 0.2);
        if (w.hard && Math.random() < 0.06) this.fx.mote(x, y + 0.1, z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, [3.4, 1.4, 0.4], 0.12, 0.35);
      }
    }
    // hulls burning from the plasma trail
    for (const al of world.aliens) {
      // a hull near its end smokes and sheds embers, worse the lower it gets
      const left = al.hp / al.maxHp;
      if (left < 0.34 && al.maxHp > 2) this.fx.burning(al.x, al.y, al.z, 1 - left / 0.34, al.vx, al.vz);
      if (al.burn > 0 && Math.random() < 0.5) this.fx.mote(al.x, al.y, al.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, [3.6, 1.4, 0.4], 0.35, 0.4);
    }
    // the anomaly drinks the light in
    const e = world.encounter;
    if (e && !e.done && !e.dormant && !e.anchored && e.id === 'anomaly') {
      for (let i = 0; i < 3; i++) {
        const ang = Math.random() * Math.PI * 2, r = 8 + Math.random() * 22;
        const x = e.x + Math.cos(ang) * r, z = e.z + Math.sin(ang) * r;
        this.fx.mote(x, 0.3 + Math.random() * 2, z, (e.x - x) * 0.9 - Math.sin(ang) * 6, 0, (e.z - z) * 0.9 + Math.cos(ang) * 6, [1.6, 0.7, 3], 0.3, 0.9);
      }
    }
  }

  /**
   * Docking: the station's sodium floodlights come up over her from above and ahead, and now and then a wisp of vented steam
   * drifts across the shot (none with reduced motion). One held thrown light (Effects.lamp) and the smoke pool: nothing new.
   */
  private dockFloods(uiDt: number): void {
    const k = this.dockK, s = this.lerped;
    if (k < 0.01) { if (this.wispOn) { this.fx.lamp(0, 0, 0, SODIUM, 0); this.wispOn = false; } return; }
    this.wispOn = true;
    const hx = Math.cos(s.heading), hz = -Math.sin(s.heading);
    // a slow sodium flicker as the lamps strike
    const strike = k < 0.6 ? 0.8 + 0.2 * Math.sin(this.time * 31) * Math.sin(this.time * 7.3) : 1;
    this.fx.lamp(s.x + hx * 1.2, 2.6, s.z + hz * 1.2, SODIUM, SODIUM_PEAK * k * strike);
    if (this.reduceMotion || (this.wispT -= uiDt) > 0) return;
    this.wispT = 0.25 + Math.random() * 0.35;
    // from one side of the shot to the other, across her, at deck height
    const side = Math.random() < 0.5 ? -1 : 1, along = (Math.random() - 0.3) * 3;
    const x = s.x + hx * along + hz * side * 3.2, z = s.z + hz * along - hx * side * 3.2;
    this.fx.wisp(x, 0.6 + Math.random() * 1.2, z, -hz * side * 1.6, hx * side * 1.6, 1.6 + Math.random() * 1, STEAM, 0.38);
  }
  private wispOn = false;

  /** The interpolated ship, for the HUD. */
  get shipNow() {
    return this.lerped;
  }
}
