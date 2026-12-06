// ── the Gate Sentinel: the interrogation column ───────────────────────────
// The owner's design (6 December 2026, spec v3 "Interrogation Column", art in /mnt/project-files/gate-sentinel/v3/): an old
// Warden traffic mind beside every Jump Gate. A vertical stack of flat round collars on one mast, 50 tall, the same family as the
// gate ring: soot-black riveted plate, worn edges, teal running lights, faded bone hazard stripes. No eye, no face, no guns, no red.
// Locked, it is dim and an amber scanner band sweeps its collar; Ada's key overrides it, its rings speed up, its shutters open and
// its teal bands light from the bottom up; open, it breathes teal. While it speaks the scanner band pulses teal.
// Y up, origin at the tip of the base spike. The sim's mast (sim/solids.ts SOLID_R.mast) is the core's radius.
import {
  BufferGeometry, CanvasTexture, Color, CylinderGeometry, Group, LatheGeometry, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  RepeatWrapping, SRGBColorSpace, Vector2,
} from 'three';
import { Kit, metal, seeded } from './kit';

export type SentinelState = 'locked' | 'overriding' | 'open';

/** Teal (information, its voice) and amber (refusing only), as the gate's own lights. Never red. */
const TEAL = new Color(0.36, 1.9, 1.75);
const AMBER = new Color(3.0, 1.55, 0.3);
/** Its faint warm down-lights under the collars, always on. */
const DOWN = new Color(1.0, 0.82, 0.55).multiplyScalar(0.55);
/** The antenna tips: tiny warm white, never red. */
const TIP = new Color(1.6, 1.4, 1.1);

/** How the parts stand (spec section 2): [y from, y to, radius]. */
export const SENTINEL_PARTS = {
  spike: [0, 7, 3.0], drumLower: [7, 11, 5.0], ring1: [12.5, 13.7, 6.5], coreMid: [13.7, 18, 3.2], drumMain: [18, 24, 4.8],
  ring2: [25, 26.2, 6.8], coreUpper: [26.2, 30, 3.0], ring3: [30, 31, 6.0], scannerCollar: [31.5, 33.5, 5.2], ring4: [34.5, 35.5, 6.0],
  crown: [35.5, 40, 2.6], antennas: [40, 50, 1.8],
} as const;
/** Where an uplink's line meets it (the scanner collar), and its height. */
export const SENTINEL_LINK_Y = 32.5;
export const SENTINEL_HEIGHT = 50;
/** Ring turns (radians a second) when locked: R1 +3°/s, R2 -2°/s; R3 and R4 drift. */
const SPIN = [3, -2, 1.4, -1].map((d) => (d * Math.PI) / 180);
/** The teal bands light one by one this far apart (s), at most. */
const BAND_STEP = 0.6;
/** Shutters slide this long (s), eased. */
const SHUTTER_T = 0.8;
/**
 * Detail levels (spec section 5, the HUD's 10 m a unit): full within 60 (600 m, at most 12k triangles), plain within 200
 * (2 km, at most 3k: no pipes, rivets, straps, rails or down-lights), and past that a silhouette of discs on a needle with
 * its lit bands kept (at most 600). A little slack each way so it does not flick at the edge.
 */
export const SENTINEL_LOD = [60, 200] as const;
const LOD_SLACK = 6;
/** The lit bands' sides at each level. */
const BAND_SEG = [48, 24, 10] as const;

let shared: { hull: Material; core: Material; stripe: Material; down: MeshBasicMaterial; tip: MeshBasicMaterial; dash: CanvasTexture; sweep: CanvasTexture } | null = null;

/** The column's materials, made once: Warden hull, the darker core and pipes, worn bone stripes, and the lamp textures. */
function sentinelMaterials(): NonNullable<typeof shared> {
  if (shared) return shared;
  const hull = metal({ tint: 0x3b3f47, roughness: 0.6, metalness: 0.6, scale: 1.2, bump: 0.007, worn: 0.55 });
  const core = metal({ tint: 0x202328, roughness: 0.48, metalness: 0.75, scale: 1.6, bump: 0.004 });
  // hazard stripes: faded bone on the hull, 45 degrees, worn through in places (not yellow and black, not red)
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#26282e'; g.fillRect(0, 0, 128, 128);
  g.save(); g.translate(64, 64); g.rotate(Math.PI / 4); g.fillStyle = '#9a8f78';
  for (let x = -128; x < 128; x += 32) g.fillRect(x, -128, 15, 256);
  g.restore();
  const rnd = seeded(17);
  for (let i = 0; i < 380; i++) { g.fillStyle = `rgba(30,32,38,${0.25 + rnd() * 0.6})`; g.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 5, 1 + rnd() * 3); }
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  const stripe = new MeshStandardMaterial({ map, roughness: 0.8, metalness: 0.3 });
  // a rim band's dashes (lit segments with gaps) and the scanner's sweep (one bright segment over a dim band)
  const d = document.createElement('canvas');
  d.width = 64; d.height = 1;
  const dg = d.getContext('2d')!;
  for (let x = 0; x < 64; x++) { dg.fillStyle = x % 8 < 6 ? '#ffffff' : 'rgba(0,0,0,0)'; dg.fillRect(x, 0, 1, 1); }
  const dash = new CanvasTexture(d);
  dash.wrapS = RepeatWrapping; dash.repeat.set(6, 1);
  const s = document.createElement('canvas');
  s.width = 128; s.height = 1;
  const sg = s.getContext('2d')!;
  for (let x = 0; x < 128; x++) { const t = Math.exp(-(((x - 20) / 9) ** 2)); const v = Math.round(255 * (0.16 + 0.84 * t)); sg.fillStyle = `rgb(${v},${v},${v})`; sg.fillRect(x, 0, 1, 1); }
  const sweep = new CanvasTexture(s);
  sweep.wrapS = RepeatWrapping;
  shared = {
    hull, core, stripe, dash, sweep,
    down: new MeshBasicMaterial({ color: DOWN, toneMapped: false, fog: false }),
    tip: new MeshBasicMaterial({ color: TIP, toneMapped: false, fog: false }),
  };
  return shared;
}

/** An octagonal drum face: its centre angle (round +y from +z, as three.js lays an 8-sided cylinder) and its apothem. */
const face = (i: number): number => (Math.PI / 8) + (i * Math.PI) / 4;

/** A flat collar: an annulus with a rim (a lathe of its cross-section), inner radius `ri`. */
function collar(k: Kit, key: string, ri: number, ro: number, y0: number, y1: number, seg = 32): void {
  k.add(key, new LatheGeometry([new Vector2(ri, y0), new Vector2(ro - 0.15, y0), new Vector2(ro, y0 + 0.2), new Vector2(ro, y1 - 0.2), new Vector2(ro - 0.15, y1), new Vector2(ri, y1), new Vector2(ri, y0)], seg));
}

/** A thin lit band round a radius (an open drum just proud of the rim), its own material so it can be lit on its own. */
function band(r: number, y: number, h: number, mat: MeshBasicMaterial, seg = 48): Mesh {
  const m = new Mesh(new CylinderGeometry(r, r, h, seg, 1, true), mat);
  m.position.y = y;
  return m;
}

type Mats = Record<string, Material>;

/**
 * The column's body at a lower level: 1 is plain (the same stack without pipes, straps, rails or down-lights), 2 the
 * silhouette (a needle through drums, a few sides each). The rings and lit bands are their own.
 */
function plainBody(mats: Mats, level: 1 | 2): Group {
  const P = SENTINEL_PARTS, k = new Kit(), far = level === 2, n = far ? 6 : 12;
  if (far) k.cyl('hull', 3.0, 0.3, 7, [0, 3.5, 0], 'y', n);
  else for (const [y0, y1, rt, rb] of [[5.5, 7, 3.0, 2.5], [4.0, 5.5, 2.3, 1.85], [2.7, 4.0, 1.6, 1.15], [0.6, 2.7, 0.9, 0.2]] as const) k.cyl('hull', rt, rb, y1 - y0, [0, (y0 + y1) / 2, 0], 'y', n);
  k.cyl('core', 2.5, 2.5, 28.5, [0, 7 + 28.5 / 2, 0], 'y', far ? 6 : 10, true);
  // the two octagonal drums (always eight sides: their faces are the look), stripes on the near level only
  for (const key of ['drumLower', 'drumMain'] as const) {
    const [y0, y1, r] = P[key];
    k.cyl('hull', r, r, y1 - y0, [0, (y0 + y1) / 2, 0], 'y', 8);
    if (far) continue;
    const ap = r * Math.cos(Math.PI / 8), w = 2 * r * Math.sin(Math.PI / 8);
    for (const i of key === 'drumLower' ? [0, 2, 4, 6] : [1, 5]) { const a = face(i); k.box('stripe', [w * 0.75, (y1 - y0) * 0.6, 0.1], [Math.sin(a) * (ap + 0.06), (y0 + y1) / 2, Math.cos(a) * (ap + 0.06)], [0, a, 0]); }
  }
  for (const key of ['coreMid', 'coreUpper'] as const) { const [y0, y1, r] = P[key]; k.cyl('core', r, r, y1 - y0, [0, (y0 + y1) / 2, 0], 'y', far ? 6 : 12, far); }
  const [s0, s1, sr] = P.scannerCollar;
  k.cyl('hull', sr, sr, s1 - s0, [0, (s0 + s1) / 2, 0], 'y', far ? 10 : 16);
  const [c0, c1, cr] = P.crown;
  k.cyl('hull', cr, cr + 0.3, c1 - c0, [0, (c0 + c1) / 2, 0], 'y', far ? 6 : 12);
  // the needle, and on the plain level the eight round it with their warm tips
  k.cyl('core', 0.05, 0.14, 10, [0, c1 + 5, 0], 'y', far ? 3 : 4, true);
  k.add('tip', new CylinderGeometry(0.2, 0.2, 0.35, far ? 3 : 4), [0, c1 + 10, 0]);
  if (!far) for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2, h = 4 + ((i * 5) % 7) * 0.5, r = P.antennas[2];
    k.cyl('core', 0.03, 0.09, h, [Math.sin(a) * r, c1 + h / 2, Math.cos(a) * r], 'y', 3, true);
    if (i % 2 === 0) k.add('tip', new CylinderGeometry(0.12, 0.12, 0.22, 3), [Math.sin(a) * r, c1 + h, Math.cos(a) * r]);
  }
  return k.build(mats, 0);
}

/** A ring at a lower level: 1 is the collar and its skirt with fewer sides, 2 a flat disc (ring 4 stays open, sky through it). */
function plainRing(row: { y0: number; y1: number; r: number; ri: number; open?: boolean }, mats: Mats, level: 1 | 2): Group {
  const k = new Kit(), far = level === 2;
  if (far && !row.open) k.cyl('hull', row.r, row.r, row.y1 - row.y0, [0, (row.y0 + row.y1) / 2, 0], 'y', 10);
  else if (far) k.add('hull', new LatheGeometry([new Vector2(row.ri, row.y0), new Vector2(row.r, row.y0), new Vector2(row.r, row.y1), new Vector2(row.ri, row.y1), new Vector2(row.ri, row.y0)], 10));
  else {
    collar(k, 'hull', row.ri, row.r, row.y0, row.y1, 20);
    if (!row.open) collar(k, 'core', row.ri, row.r - 1.1, row.y0 - 0.55, row.y0, 12);
  }
  if (row.open && !far) for (let j = 0; j < 4; j++) { const a = (j * Math.PI) / 2; k.box('hull', [0.6, 0.5, row.ri - 2.6], [Math.sin(a) * (2.6 + row.ri) / 2, (row.y0 + row.y1) / 2, Math.cos(a) * (2.6 + row.ri) / 2], [0, a, 0]); }
  return k.build(mats, 0);
}

/**
 * The Gate Sentinel. `root` goes in the scene; `update(dt)` each frame; the state code drives it with `setState`,
 * `setOverrideProgress` and `setSpeaking`. Rings are their own groups (`ring1`..`ring4`) so they turn; each teal band is its own
 * mesh, bottom to top (ring 1, the main drum's slots behind its shutters, ring 2, ring 3, ring 4, the crown).
 */
export class Sentinel {
  readonly root = new Group();
  /** The scanner collar's band: where the uplink's line meets it and the gate's bolt leaves from. */
  readonly scanner: Mesh;
  /** The antenna crown's tip (for anything that wants the top). */
  readonly top = new Group();
  private readonly rings: Group[] = [];
  private readonly bands: Mesh[] = [];
  private readonly bandMats: MeshBasicMaterial[] = [];
  private readonly shutters: Group[] = [];
  private readonly scanMat: MeshBasicMaterial;
  private state: SentinelState = 'locked';
  private progress = 0;
  private speaking = 0;
  private time = 0;
  /** How far each band is lit (0 to 1, eased), how open the shutters are, how fast the rings turn, how strong the amber is. */
  private lit: number[] = [];
  private shut = 0;
  private spin = 1;
  private amber = 1;
  /** The next band may light after this (s): one every BAND_STEP. */
  private bandWait = 0;
  /** What each detail level shows (only one level is visible), the bands' geometry at each level, and the level shown. */
  private readonly levels: Group[][] = [[], [], []];
  private readonly bandGeos: Array<{ m: Mesh; g: BufferGeometry[] }> = [];
  private level = 0;

  constructor() {
    const M = sentinelMaterials(), P = SENTINEL_PARTS;
    const mats = { hull: M.hull, core: M.core, stripe: M.stripe, down: M.down, tip: M.tip } as Record<string, Material>;
    const k = new Kit(), rnd = seeded(53);
    // 1. the base spike: four stepped tiers and a tip needle, small fins on the upper two tiers
    const tiers: Array<[number, number, number, number]> = [[5.5, 7, 3.0, 2.5], [4.0, 5.5, 2.3, 1.85], [2.7, 4.0, 1.6, 1.15], [1.9, 2.7, 0.9, 0.55]];
    for (const [y0, y1, rt, rb] of tiers) k.cyl('hull', rt, rb, y1 - y0, [0, (y0 + y1) / 2, 0], 'y', 16);
    k.cyl('core', 0.15, 0.04, 1.9, [0, 0.95, 0], 'y', 6);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      for (const [y, r, h] of [[6.2, 2.75, 1.2], [4.7, 2.05, 1.1]] as const) k.box('core', [0.12, h, 0.8], [Math.sin(a) * r, y, Math.cos(a) * r], [0, a, 0]);
    }
    // the mast through the middle, end to end
    k.cyl('core', 2.5, 2.5, 28.5, [0, 7 + 28.5 / 2, 0], 'y', 10);
    // 2. the lower drum: eight sides, Keep Clear stripes on four faces, down-lights under it
    const [l0, l1, lr] = P.drumLower;
    k.cyl('hull', lr, lr, l1 - l0, [0, (l0 + l1) / 2, 0], 'y', 8);
    k.cyl('hull', lr + 0.25, lr + 0.25, 0.35, [0, l0 + 0.18, 0], 'y', 8);
    k.cyl('hull', lr + 0.25, lr + 0.25, 0.35, [0, l1 - 0.18, 0], 'y', 8);
    const lap = lr * Math.cos(Math.PI / 8), lw = 2 * lr * Math.sin(Math.PI / 8);
    // vertical straps down the drums' corners
    const straps = (r: number, y0: number, y1: number): void => { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; k.box('hull', [0.36, y1 - y0, 0.36], [Math.sin(a) * r, (y0 + y1) / 2, Math.cos(a) * r], [0, a, 0]); } };
    straps(lr, l0, l1);
    for (let i = 0; i < 8; i += 2) { const a = face(i); k.box('stripe', [lw * 0.72, (l1 - l0) * 0.6, 0.1], [Math.sin(a) * (lap + 0.06), (l0 + l1) / 2, Math.cos(a) * (lap + 0.06)], [0, a, 0]); }
    for (let i = 0; i < 8; i++) { const a = face(i); k.box('down', [0.7, 0.08, 0.3], [Math.sin(a) * lr * 0.75, l0 - 0.05, Math.cos(a) * lr * 0.75], [0, a, 0]); }
    // 4 and 7. the piped core segments: thin pipes wrapped round the mast
    for (const [y0, y1, r] of [P.coreMid, P.coreUpper]) {
      k.cyl('core', r, r, y1 - y0, [0, (y0 + y1) / 2, 0], 'y', 16);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + rnd() * 0.15, pr = 0.16 + rnd() * 0.12;
        k.cyl('core', pr, pr, y1 - y0 + 0.6, [Math.sin(a) * (r + pr), (y0 + y1) / 2, Math.cos(a) * (r + pr)], 'y', 5);
      }
      k.cyl('hull', r + 0.45, r + 0.45, 0.3, [0, y0 + 0.2, 0], 'y', 16);
      k.cyl('hull', r + 0.45, r + 0.45, 0.3, [0, y1 - 0.2, 0], 'y', 16);
    }
    // 5. the main collar drum: eight sides, two stripe panels; the four shutters are their own groups below
    const [m0, m1, mr] = P.drumMain;
    k.cyl('hull', mr, mr, m1 - m0, [0, (m0 + m1) / 2, 0], 'y', 8);
    for (const y of [m0 + 0.2, m1 - 0.2]) k.cyl('hull', mr + 0.3, mr + 0.3, 0.4, [0, y, 0], 'y', 8);
    const map = mr * Math.cos(Math.PI / 8), mw = 2 * mr * Math.sin(Math.PI / 8);
    straps(mr, m0, m1);
    for (const i of [1, 5]) { const a = face(i); k.box('stripe', [mw * 0.78, (m1 - m0) * 0.62, 0.1], [Math.sin(a) * (map + 0.06), (m0 + m1) / 2, Math.cos(a) * (map + 0.06)], [0, a, 0]); }
    for (let i = 0; i < 8; i++) { const a = face(i); k.box('down', [0.6, 0.08, 0.3], [Math.sin(a) * mr * 0.8, m0 - 0.05, Math.cos(a) * mr * 0.8], [0, a, 0]); }
    // 9. the scanner collar (its amber band is its own mesh)
    const [s0, s1, sr] = P.scannerCollar;
    k.cyl('hull', sr, sr, s1 - s0, [0, (s0 + s1) / 2, 0], 'y', 24);
    k.cyl('hull', sr + 0.25, sr + 0.25, 0.3, [0, s0 + 0.15, 0], 'y', 24);
    k.cyl('hull', sr + 0.25, sr + 0.25, 0.3, [0, s1 - 0.15, 0], 'y', 24);
    // 11. the crown housing, with a railing lip
    const [c0, c1, cr] = P.crown;
    k.cyl('hull', cr, cr + 0.3, c1 - c0, [0, (c0 + c1) / 2, 0], 'y', 16);
    k.ring('hull', cr + 0.55, 0.07, [0, c1 + 0.5, 0], 'y', 24);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.cyl('hull', 0.05, 0.05, 0.6, [Math.sin(a) * (cr + 0.55), c1 + 0.2, Math.cos(a) * (cr + 0.55)], 'y', 4); }
    // 12. the antenna crown: one long needle and eight shorter ones on a circle, warm white tips
    k.cyl('core', 0.03, 0.12, 10, [0, c1 + 5, 0], 'y', 6);
    k.add('tip', new CylinderGeometry(0.16, 0.16, 0.3, 6), [0, c1 + 10, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2, h = 4 + ((i * 5) % 7) * 0.5, r = P.antennas[2];
      k.cyl('core', 0.025, 0.08, h, [Math.sin(a) * r, c1 + h / 2, Math.cos(a) * r], 'y', 5);
      if (i % 2 === 0) k.add('tip', new CylinderGeometry(0.1, 0.1, 0.2, 5), [Math.sin(a) * r, c1 + h, Math.cos(a) * r]);
    }
    const body = k.build(mats, 0.4);
    body.name = 'body';
    const plain = plainBody(mats, 1), sil = plainBody(mats, 2);
    plain.name = 'body_lod1'; sil.name = 'body_lod2';
    this.root.add(body, plain, sil);
    this.levels[0]!.push(body); this.levels[1]!.push(plain); this.levels[2]!.push(sil);
    this.top.position.set(0, P.antennas[1], 0);
    this.root.add(this.top);

    // 3, 6, 8 and 10: the rings, each its own group so it turns. R4 is open, on four spokes.
    const ringRows: Array<{ name: string; y0: number; y1: number; r: number; ri: number; open?: boolean }> = [
      { name: 'ring1', y0: P.ring1[0], y1: P.ring1[1], r: P.ring1[2], ri: 3.3 },
      { name: 'ring2', y0: P.ring2[0], y1: P.ring2[1], r: P.ring2[2], ri: 3.1 },
      { name: 'ring3', y0: P.ring3[0], y1: P.ring3[1], r: P.ring3[2], ri: 3.1 },
      { name: 'ring4', y0: P.ring4[0], y1: P.ring4[1], r: P.ring4[2], ri: 5.3, open: true },
    ];
    const newBand = (): MeshBasicMaterial => new MeshBasicMaterial({ color: new Color(0, 0, 0), map: M.dash, alphaTest: 0.5, toneMapped: false, fog: false });
    const ringMats: MeshBasicMaterial[] = [];
    ringRows.forEach((row, i) => {
      const rk = new Kit();
      collar(rk, 'hull', row.ri, row.r, row.y0, row.y1);
      // a skirt stepped in under the rim, so the collar reads as a heavy plate, not a sheet
      if (!row.open) collar(rk, 'core', row.ri, row.r - 1.1, row.y0 - 0.55, row.y0, 20);
      // riveted straps over the rim, every forty-five degrees
      for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2; rk.box('hull', [0.32, row.y1 - row.y0 + 0.1, 0.12], [Math.sin(a) * (row.r + 0.04), (row.y0 + row.y1) / 2, Math.cos(a) * (row.r + 0.04)], [0, a, 0]); }
      // a railing round the top edge
      rk.ring('hull', row.r - 0.35, 0.05, [0, row.y1 + 0.55, 0], 'y', 24);
      for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2; rk.cyl('hull', 0.04, 0.04, 0.55, [Math.sin(a) * (row.r - 0.35), row.y1 + 0.28, Math.cos(a) * (row.r - 0.35)], 'y', 4); }
      if (row.open) for (let j = 0; j < 4; j++) { const a = (j * Math.PI) / 2; rk.box('hull', [0.6, 0.5, row.ri - 2.6], [Math.sin(a) * (2.6 + row.ri) / 2, (row.y0 + row.y1) / 2, Math.cos(a) * (2.6 + row.ri) / 2], [0, a, 0]); }
      // down-lights under the collar
      for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2 + Math.PI / 8; rk.box('down', [0.5, 0.06, 0.25], [Math.sin(a) * (row.r - 0.9), row.y0 - 0.04, Math.cos(a) * (row.r - 0.9)], [0, a, 0]); }
      const fine = rk.build(mats, 0.3);
      fine.name = `${row.name}_lod0`;
      const g = new Group();
      g.name = row.name;
      const plain = plainRing(row, mats, 1), sil = plainRing(row, mats, 2);
      g.add(fine, plain, sil);
      this.levels[0]!.push(fine); this.levels[1]!.push(plain); this.levels[2]!.push(sil);
      const bm = newBand();
      ringMats.push(bm);
      const bandMesh = band(row.r + 0.03, (row.y0 + row.y1) / 2, 0.3, bm);
      bandMesh.name = `band_${row.name}`;
      g.add(bandMesh);
      this.rings.push(g);
      this.root.add(g);
      // bottom to top: ring 1, then the drum's slots (added below), then rings 2 to 4
      this.bands.push(bandMesh);
      if (i === 0) this.bands.push(new Mesh()); // the drum slots' place in the order, filled below
    });
    // the main drum's teal slots, behind the shutters, and the four shutters on the even faces (they slide up)
    const slots = new Group();
    slots.name = 'band_drumMain';
    const slotMat = newBand();
    slotMat.map = null; slotMat.alphaTest = 0;
    for (let i = 0; i < 8; i += 2) {
      const a = face(i);
      for (const dx of [-0.6, 0.6]) {
        const s = new Mesh(new CylinderGeometry(0.12, 0.12, (m1 - m0) * 0.55, 4), slotMat);
        s.position.set(Math.sin(a) * (map + 0.02) + Math.cos(a) * dx, (m0 + m1) / 2, Math.cos(a) * (map + 0.02) - Math.sin(a) * dx);
        slots.add(s);
      }
      const sk = new Kit();
      sk.box('hull', [mw * 0.82, (m1 - m0) * 0.7, 0.18], [0, 0, 0]);
      sk.box('core', [mw * 0.82, 0.12, 0.22], [0, (m1 - m0) * 0.35 - 0.06, 0]);
      const sh = sk.build(mats, 0);
      const g = new Group();
      g.name = `shutters_${i / 2}`;
      g.add(sh);
      g.position.set(Math.sin(a) * (map + 0.14), (m0 + m1) / 2, Math.cos(a) * (map + 0.14));
      g.rotation.y = a;
      this.shutters.push(g);
      this.root.add(g);
    }
    this.root.add(slots);
    this.bands[1] = slots as unknown as Mesh;
    // past 2 km the shutters and their slots are a few pixels: the silhouette level leaves them out
    this.levels[0]!.push(...this.shutters); this.levels[1]!.push(...this.shutters);
    const crownMat = newBand();
    const crownBand = band(P.crown[2] + 0.32, P.crown[0] + 1.4, 0.26, crownMat, 32);
    crownBand.name = 'band_crown';
    this.root.add(crownBand);
    this.bands.push(crownBand);
    // the scanner: a dim amber band with one bright segment that sweeps round it (its map scrolls)
    this.scanMat = new MeshBasicMaterial({ color: AMBER.clone(), map: M.sweep.clone(), toneMapped: false, fog: false });
    (this.scanMat.map as CanvasTexture).wrapS = RepeatWrapping;
    this.scanner = band(sr + 0.04, SENTINEL_LINK_Y, 0.5, this.scanMat, 48);
    this.scanner.name = 'band_scanner';
    this.root.add(this.scanner);
    // the bands' materials in the bands' order, bottom to top
    this.bandMats.push(ringMats[0]!, slotMat, ringMats[1]!, ringMats[2]!, ringMats[3]!, crownMat);
    this.lit = this.bands.map(() => 0);
    // every round band keeps a lighter cylinder for the far levels
    for (const m of [...this.bands.filter((b) => b.geometry instanceof CylinderGeometry), this.scanner]) {
      const { radiusTop: r, height: h } = (m.geometry as CylinderGeometry).parameters;
      this.bandGeos.push({ m, g: BAND_SEG.map((n, i) => (i === 0 ? m.geometry : new CylinderGeometry(r, r, h, n, 1, true))) });
    }
    this.setLevel(0, true);
    this.apply();
  }

  /** The detail level for a view from `d` away (units), with slack so it holds at the edges. */
  detailFor(d: number): void {
    const [a, b] = SENTINEL_LOD, l = this.level;
    const next = d < a - (l === 0 ? -LOD_SLACK : LOD_SLACK) ? 0 : d < b - (l <= 1 ? -LOD_SLACK : LOD_SLACK) ? 1 : 2;
    this.setLevel(next);
  }

  /** Shows one detail level (0 full, 1 plain, 2 silhouette). */
  setLevel(n: number, force = false): void {
    n = Math.max(0, Math.min(2, Math.round(n)));
    if (n === this.level && !force) return;
    this.level = n;
    const shown = new Set(this.levels[n]);
    for (const list of this.levels) for (const o of list) o.visible = shown.has(o);
    this.slotsHidden = n === 2;
    for (const { m, g } of this.bandGeos) m.geometry = g[n]!;
  }
  get detail(): number { return this.level; }
  private slotsHidden = false;

  setState(s: SentinelState): void { this.state = s; }
  /** The override's progress, 0 to 1: lights the bands bottom to top, and the amber is gone by halfway. */
  setOverrideProgress(p: number): void { this.progress = Math.max(0, Math.min(1, p)); }
  /** While it speaks, its scanner band pulses teal. */
  setSpeaking(on: boolean): void { if (on) this.speaking = Math.max(this.speaking, 0.25); else this.speaking = 0; }
  /** A line on the radio: it speaks for this long (s). */
  speak(secs: number): void { this.speaking = Math.max(this.speaking, secs); }

  update(dt: number): void {
    this.time += dt;
    this.speaking = Math.max(0, this.speaking - dt);
    const s = this.state, p = s === 'open' ? 1 : s === 'overriding' ? this.progress : 0;
    // rings: slow when locked, faster as the override runs, a steady slow turn when open
    const spinGoal = s === 'overriding' ? 1 + 2.5 * p : 1;
    this.spin += (spinGoal - this.spin) * Math.min(1, dt * 1.5);
    this.rings.forEach((g, i) => { g.rotation.y += SPIN[i]! * this.spin * dt; });
    // shutters open with the override (fully by two thirds), over SHUTTER_T at most
    const shutGoal = s === 'open' ? 1 : s === 'overriding' ? Math.min(1, p * 1.5) : 0;
    const ds = dt / SHUTTER_T;
    this.shut = shutGoal > this.shut ? Math.min(shutGoal, this.shut + ds) : Math.max(shutGoal, this.shut - ds);
    // bands: as many lit as the progress says, one at a time, BAND_STEP apart
    const want = s === 'open' ? this.bands.length : s === 'overriding' ? Math.floor(p * this.bands.length + 1e-6) : 0;
    this.bandWait = Math.max(0, this.bandWait - dt);
    for (let i = 0; i < this.lit.length; i++) {
      if (i < want) {
        if (this.lit[i]! === 0 && this.bandWait > 0) continue;
        if (this.lit[i]! === 0) this.bandWait = BAND_STEP;
        this.lit[i] = Math.min(1, this.lit[i]! + dt * 3);
      } else this.lit[i] = Math.max(0, this.lit[i]! - dt * 2);
    }
    // amber: on while locked; flickers, then gone by halfway through the override
    const amberGoal = s === 'locked' ? 1 : s === 'overriding' ? Math.max(0, 1 - p * 2) : 0;
    this.amber += (amberGoal - this.amber) * Math.min(1, dt * 3);
    this.apply();
  }

  private apply(): void {
    const t = this.time;
    // the open column breathes at a quarter of a hertz
    const breath = this.state === 'open' ? 0.82 + 0.18 * Math.sin(t * Math.PI * 0.5) : 1;
    this.bandMats.forEach((m, i) => {
      const k = this.lit[i] ?? 0;
      m.color.copy(TEAL).multiplyScalar(k * breath);
      m.visible = k > 0.01;
    });
    // (the slot material is the drum's band: index 1)
    const slotK = this.lit[1] ?? 0;
    this.bands[1]!.visible = slotK > 0.01 && !this.slotsHidden;
    for (const g of this.shutters) {
      const e = this.shut < 0.5 ? 2 * this.shut * this.shut : 1 - (-2 * this.shut + 2) ** 2 / 2;
      g.children[0]!.position.y = e * 3.2;
    }
    // the scanner: amber sweeping (period 4 s) with a flicker as the override takes it; teal pulses while it speaks
    const map = this.scanMat.map!;
    map.offset.x = -(t / 4);
    const flicker = this.state === 'overriding' && this.amber > 0.05 ? 0.6 + 0.4 * Math.sin(t * 37) * Math.sin(t * 11) : 1;
    const talk = this.speaking > 0 ? 0.55 + 0.45 * Math.sin(t * 9) : 0;
    if (talk > 0) this.scanMat.color.copy(TEAL).multiplyScalar(0.4 + 0.9 * talk);
    else this.scanMat.color.copy(AMBER).multiplyScalar(Math.max(0, this.amber * flicker));
    this.scanner.visible = talk > 0 || this.amber > 0.02;
  }
}

/** For the bench and tests: a Sentinel already in a state. */
export function sentinelAt(state: SentinelState, progress = 0): Sentinel {
  const s = new Sentinel();
  s.setState(state);
  s.setOverrideProgress(progress);
  // run it on until the bands and shutters have caught up
  for (let i = 0; i < 400; i++) s.update(1 / 30);
  return s;
}

