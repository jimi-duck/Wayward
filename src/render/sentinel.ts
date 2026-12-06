// ── the Gate Sentinel: a Warden traffic mind on an open truss ─────────────
// The owner's brief (6 December 2026, "Refactor Gate Sentinel"): the Sentinel is forged in the same drydock as the Jump Gate, so
// it is built from the gate's own parts and materials (render/breakout.ts materials(): slate plate, dark steel, warm lamps) and
// reads as heavy, weathered civil infrastructure. A 50 tall open four-chord truss spine with the sky through it; armoured
// cowlings only round the power core, the louvered scanner and the crown; four tiers of three gantry arms clamped to the spine
// (each tier turned 60 degrees on the last); a quad-fin keel with an RCS cluster and probe prongs; a needle mast with offset
// dishes, a horn and guy lines. Port side a heavy armoured conduit trunk, starboard a radiator bank, so it never reads as a
// lathe-turned stack. Light is the gate's grammar: thin teal channels recessed in troughs on the arms, hooded utility floods
// raking the plate, and the voice/scanner core behind heavy louvers. Amber is refusal only; red is never used.
// Y up, origin at the keel's probe tips, +z faces the way ships come in (render/breakout.ts turns it so).
import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, LatheGeometry, Material, Matrix4, Mesh, MeshBasicMaterial,
  Quaternion, RepeatWrapping, Vector2, Vector3,
} from 'three';
import { Kit, type V3 } from './kit';
import { materials } from './breakout';

/** Locked (government rule), overriding (the key's link and the gate opening), open (convinced), lockdown (forced: it lost the gate). */
export type SentinelState = 'locked' | 'overriding' | 'open' | 'lockdown';

/** Teal (#2FD6C9: information, its voice, transit allowed) and amber (#FFAB2E: refusal only), pushed past 1 for the bloom. Never red. */
const TEAL = new Color('#2FD6C9').multiplyScalar(2.1);
const AMBER = new Color('#FFAB2E').multiplyScalar(2.6);
/** The hooded floods: a warm utility white, dim while it refuses. */
const FLOOD = new Color(1.0, 0.86, 0.66);

/** Heights (spec v3 kept: 50 tall). The spine runs SPINE_Y0 to SPINE_Y1; tiers of arms at TIER_Y. */
const SPINE_Y0 = 7, SPINE_Y1 = 40, CHORD = 1.6;
const TIERS: ReadonlyArray<{ y: number; len: number }> = [{ y: 12.5, len: 6.4 }, { y: 25, len: 7.0 }, { y: 30.5, len: 6.0 }, { y: 34.6, len: 5.4 }];
/** The scanner housing (the voice aperture): its height span and half width. */
const SCAN_Y0 = 17, SCAN_Y1 = 23.2, SCAN_W = 2.4;
/** Where an uplink's line meets it (the scanner aperture), and its height. */
export const SENTINEL_LINK_Y = (SCAN_Y0 + SCAN_Y1) / 2;
export const SENTINEL_HEIGHT = 50;
/** For the bench and the docs: the main parts and their heights. */
export const SENTINEL_PARTS = { keel: [0, SPINE_Y0], spine: [SPINE_Y0, SPINE_Y1], scanner: [SCAN_Y0, SCAN_Y1], tiers: TIERS.map((t) => t.y), mast: [SPINE_Y1, SENTINEL_HEIGHT] } as const;
/**
 * Detail levels (spec v3 section 5, the HUD's 10 m a unit): full within 60 (600 m, at most 12k triangles), plain within 200
 * (2 km, at most 3k: no bolts, rivets, ribs or floods), and past that a silhouette of chords, arms and fins with the lit
 * channels kept (at most 600). A little slack each way so it does not flick at the edge.
 */
export const SENTINEL_LOD = [60, 200] as const;
const LOD_SLACK = 6;
/** The lit runs, bottom to top: the override lights them in this order, one after another as its progress climbs. */
const RUNS = 7;
/** Which run a height belongs to. */
const runAt = (y: number): number => Math.max(0, Math.min(RUNS - 1, Math.floor(((y - SPINE_Y0) / (SPINE_Y1 + 1 - SPINE_Y0)) * RUNS)));
/** Louvers: closed they sit a little open so the amber sweep leaks between the slats; open, they stand nearly flat. */
const LOUVER_SHUT = 0.45, LOUVER_OPEN = 1.25;
/** How far the arms lift as it opens (radians), and how long the louvers take (s). */
const ARM_LIFT = 0.07;
const LOUVER_T = 1.1;

let sweepTex: CanvasTexture | null = null;
/** The scanner's sweep: one bright beam across a dim field (its offset scrolls). */
function sweep(): CanvasTexture {
  if (sweepTex) return sweepTex;
  const s = document.createElement('canvas');
  s.width = 128; s.height = 1;
  const g = s.getContext('2d')!;
  for (let x = 0; x < 128; x++) { const t = Math.exp(-(((x - 20) / 7) ** 2)); const v = Math.round(255 * (0.12 + 0.88 * t)); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 1); }
  sweepTex = new CanvasTexture(s);
  sweepTex.wrapS = RepeatWrapping;
  return sweepTex;
}

const UP = new Vector3(0, 1, 0), tA = new Vector3(), tB = new Vector3(), tQ = new Quaternion(), tM = new Matrix4(), ONE = new Vector3(1, 1, 1);

/** A square steel section between two points (w across): a chord, a brace, a rib. */
function beam(k: Kit, key: string, a: V3, b: V3, w: number, d = w): void {
  tA.set(...a); tB.set(...b);
  const len = tA.distanceTo(tB);
  if (len < 1e-3) return;
  tQ.setFromUnitVectors(UP, tB.clone().sub(tA).normalize());
  tM.compose(tA.clone().add(tB).multiplyScalar(0.5), tQ, ONE);
  k.addMatrix(key, new BoxGeometry(w, len, d), tM);
}
/** A round run between two points: a pipe, a cable, a needle. */
function pipe(k: Kit, key: string, a: V3, b: V3, r: number, seg: number, rTop = r): void {
  tA.set(...a); tB.set(...b);
  const len = tA.distanceTo(tB);
  if (len < 1e-3) return;
  tQ.setFromUnitVectors(UP, tB.clone().sub(tA).normalize());
  tM.compose(tA.clone().add(tB).multiplyScalar(0.5), tQ, ONE);
  k.addMatrix(key, new CylinderGeometry(rTop, r, len, seg, 1, false), tM);
}

/** One detail level's build: its static body, and the parts that move (arms lift, louver slats turn). */
interface Level { root: Group; arms: Group[]; slats: Group[] }

/** Builds one level: 0 full, 1 plain, 2 silhouette. */
function buildLevel(lv: 0 | 1 | 2, mats: Record<string, Material>): Level {
  const k = new Kit(), full = lv === 0, far = lv === 2, C = CHORD;
  const root = new Group(), arms: Group[] = [], slats: Group[] = [];
  const corners: Array<[number, number]> = [[C, C], [-C, C], [-C, -C], [C, -C]];

  // ── the keel: four angled girder fins, an RCS cluster on each, probe prongs underneath ──
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, sx = Math.sin(a), cz = Math.cos(a);
    const P = (r: number, y: number): V3 => [sx * r, y, cz * r];
    const w = far ? 0.45 : 0.36;
    beam(k, 'slate', P(C * 1.3, SPINE_Y0 + 0.4), P(5.2, 3.2), w, w * 1.6);
    if (far) continue;
    beam(k, 'slate', P(5.2, 3.2), P(2.3, 1.0), w, w * 1.6);
    beam(k, 'dark', P(C * 1.2, SPINE_Y0), P(2.3, 1.0), 0.3);
    if (!full) { k.box('dark', [0.9, 0.9, 0.9], P(5.3, 3.2), [0, a, 0]); continue; }
    // braces across the fin, and a thin armour web in its upper half
    for (const t of [0.3, 0.6]) beam(k, 'dark', P(C * 1.2 + t * (5.2 - C * 1.2), SPINE_Y0 + 0.4 - t * (SPINE_Y0 - 2.8)), P(1.25 + t * 0.6, 1.4 + (1 - t) * 3.2), 0.16);
    k.box('slate', [0.08, 2.0, 2.0], P(3.1, 5.2), [0, a + Math.PI / 2, 0]);
    // the RCS quad at the fin's tip: four nozzles out, up, down and sideways, on a block
    k.box('dark', [0.9, 0.9, 0.9], P(5.3, 3.2), [0, a, 0]);
    for (const [dx, dy, dz] of [[0, 0, 1], [0, 1, 0], [0, -1, 0], [1, 0, 0]] as const) {
      const o: V3 = [sx * 5.3 + (dx * cz + dz * sx) * 0.55, 3.2 + dy * 0.55, cz * 5.3 + (-dx * sx + dz * cz) * 0.55];
      const e: V3 = [o[0] + (dx * cz + dz * sx) * 0.45, o[1] + dy * 0.45, o[2] + (-dx * sx + dz * cz) * 0.45];
      pipe(k, 'dark', o, e, 0.12, 5, 0.24);
    }
    // a mooring bracket on two of them
    if (i % 2 === 0) { k.box('dark', [0.2, 0.8, 0.9], P(4.2, 4.2), [0, a, 0]); k.box('dark', [0.6, 0.18, 0.9], P(4.45, 4.6), [0, a, 0]); }
  }
  // the base frame the fins hang from, and the probe prongs
  k.box('dark', [C * 2 + 0.8, 0.6, C * 2 + 0.8], [0, SPINE_Y0 - 0.3, 0]);
  if (full) for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3, x = Math.sin(a) * 0.7, z = Math.cos(a) * 0.7, h = 2.6 + i * 0.9;
    pipe(k, 'dark', [x, SPINE_Y0 - 0.6, z], [x * 1.4, SPINE_Y0 - 0.6 - h, z * 1.4], 0.07, 4, 0.12);
    k.box('lamp', [0.12, 0.12, 0.12], [x * 1.4, SPINE_Y0 - 0.66 - h, z * 1.4]);
  }

  // ── the spine: four chords, a tie frame every three, X braces on each face, conduits inside ──
  const H = SPINE_Y1 - SPINE_Y0, bay = full ? 3 : 6.6;
  for (const [x, z] of corners) beam(k, 'slate', [x, SPINE_Y0, z], [x, SPINE_Y1, z], far ? 0.5 : 0.44);
  if (!far) for (let y = SPINE_Y0; y <= SPINE_Y1 + 1e-6; y += bay) {
    for (let i = 0; i < 4; i++) { const [x0, z0] = corners[i]!, [x1, z1] = corners[(i + 1) % 4]!; beam(k, 'dark', [x0, y, z0], [x1, y, z1], 0.26); }
    if (y + bay > SPINE_Y1 + 1e-6) continue;
    // X bracing (one diagonal a bay on the plain level)
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = corners[i]!, [x1, z1] = corners[(i + 1) % 4]!;
      beam(k, 'dark', [x0, y, z0], [x1, y + bay, z1], 0.14);
      if (full) beam(k, 'dark', [x1, y, z1], [x0, y + bay, z0], 0.14);
    }
    // gusset plates where the ties meet the chords
    if (full && Math.round((y - SPINE_Y0) / bay) % 2 === 0) for (const [x, z] of corners) k.box('slate', [0.7, 0.5, 0.7], [x, y, z]);
  }
  // the conduits inside the truss (umbilicals and a cable tray), each with its lit run
  if (full) {
    for (const [x, z] of [[0.55, 0.3], [-0.45, -0.5]] as const) pipe(k, 'dark', [x, SPINE_Y0, z], [x, SPINE_Y1, z], 0.2, 6);
    k.box('dark', [0.9, H, 0.12], [0, (SPINE_Y0 + SPINE_Y1) / 2, 0.85]);
  }
  for (let r = 0; r < RUNS; r++) {
    const y0 = SPINE_Y0 + (r / RUNS) * H + 0.15, y1 = SPINE_Y0 + ((r + 1) / RUNS) * H - 0.15;
    if (!far) k.box(`run${r}`, [0.12, y1 - y0, 0.05], [0, (y0 + y1) / 2, 0.93]);
    // the port trunk's indicator, seen from outside
    k.box(`run${r}`, [0.06, y1 - y0, 0.14], [-C - 1.42, (y0 + y1) / 2, 0.6]);
  }
  // hooded floods along the chords, raking the plate beside them (a hood, a lit lens)
  if (full) for (let j = 0; j < 7; j++) {
    const [x, z] = corners[j % 4]!, y = 9.5 + j * 4.3, sx = Math.sign(x), sz = Math.sign(z);
    k.box('dark', [0.5, 0.32, 0.5], [x + sx * 0.38, y, z + sz * 0.38]);
    k.box('dark', [0.62, 0.08, 0.62], [x + sx * 0.42, y + 0.2, z + sz * 0.42]);
    k.box('flood', [0.36, 0.05, 0.36], [x + sx * 0.42, y - 0.17, z + sz * 0.42]);
  }

  // ── armoured cowlings: the power core low on the spine, the crown housing at the top ──
  const cowl = (y0: number, y1: number, w: number, d: number): void => {
    k.box('slate', [w, y1 - y0, d], [0, (y0 + y1) / 2, 0]);
    if (far) return;
    // panel seams and lips round the top and bottom
    for (const y of [y0 + 0.12, y1 - 0.12]) k.box('dark', [w + 0.18, 0.24, d + 0.18], [0, y, 0]);
    k.box('dark', [w + 0.04, 0.08, d + 0.04], [0, (y0 + y1) / 2, 0]);
    if (!full) return;
    // vertical straps at the corners, rivet rows along the lips
    for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) k.box('dark', [0.3, y1 - y0, 0.3], [sx * w / 2, (y0 + y1) / 2, sz * d / 2]);
    for (const y of [y0 + 0.38, y1 - 0.38]) for (let i = 0; i < 3; i++) {
      const t = -0.3 + i * 0.3;
      k.box('dark', [0.12, 0.12, 0.06], [t * w, y, d / 2 + 0.03]);
      k.box('dark', [0.12, 0.12, 0.06], [t * w, y, -d / 2 - 0.03]);
    }
  };
  cowl(8.2, 11.6, 4.4, 4.4);
  // the power core's vents: a slot grille on the approach face, warm behind
  if (!far) {
    for (let i = 0; i < 4; i++) k.box('dark', [2.6, 0.12, 0.14], [0, 9.2 + i * 0.5, 2.23]);
    k.box(`run0`, [2.4, 1.8, 0.04], [0, 9.95, 2.19]);
  }
  cowl(36.4, 38.6, 4.0, 4.0);
  if (!far) cowl(38.6, 40.4, 3.0, 3.0);

  // ── the scanner housing: a heavy box round the spine, louvered apertures front and back, the lit core behind ──
  const W = SCAN_W, sy = (SCAN_Y0 + SCAN_Y1) / 2, sh = SCAN_Y1 - SCAN_Y0;
  // side walls and top and bottom: the front and back are frames round the apertures
  const apW = W * 2 - 1.3, apH = sh - 1.6;
  if (far) k.box('slate', [W * 2, sh, W * 2 - 1.2], [0, sy, 0]);
  else {
    k.box('slate', [0.5, sh, W * 2], [W - 0.25, sy, 0]);
    k.box('slate', [0.5, sh, W * 2], [-W + 0.25, sy, 0]);
    k.box('slate', [W * 2 + 0.3, 0.6, W * 2 + 0.3], [0, SCAN_Y0 + 0.3, 0]);
    k.box('slate', [W * 2 + 0.3, 0.6, W * 2 + 0.3], [0, SCAN_Y1 - 0.3, 0]);
  }
  if (!far) for (const s of [1, -1]) {
    const fz = s * W;
    // the frame: thick jambs and a hood over the aperture
    k.box('dark', [0.45, apH + 0.3, 0.5], [apW / 2 + 0.22, sy, fz]);
    k.box('dark', [0.45, apH + 0.3, 0.5], [-apW / 2 - 0.22, sy, fz]);
    k.box('dark', [apW + 1.2, 0.35, 0.9], [0, sy + apH / 2 + 0.2, fz + s * 0.2]);
    k.box('dark', [apW + 0.9, 0.25, 0.6], [0, sy - apH / 2 - 0.15, fz]);
    // the back of the bay, dark, the core lamps are their own meshes
    k.box('dark', [apW, apH, 0.1], [0, sy, fz - s * 0.6]);
    if (full) for (const y of [sy - apH / 2 - 0.15, sy + apH / 2 + 0.2]) for (let i = 0; i < 6; i++) k.box('slate', [0.1, 0.1, 0.06], [-apW / 2 + (i + 0.5) * (apW / 6), y, fz + s * (y > sy ? 0.67 : 0.33)]);
    // the louver slats: their own groups, each turns on its long axis
    {
      const n = full ? 7 : 5, sp = apH / n;
      for (let i = 0; i < n; i++) {
        const g = new Group();
        g.position.set(0, sy - apH / 2 + (i + 0.5) * sp, fz - s * 0.12);
        g.userData.side = s;
        const m = new Mesh(new BoxGeometry(apW, sp * 0.94, 0.09), mats.dark);
        g.add(m);
        slats.push(g);
      }
    }
  }
  // the radiator bank on the starboard side (+x): three rows of thin fin plates on pipe headers, sky between
  {
    const x0 = W + 0.1, x1 = W + 4.4, rows = full ? 3 : 1, rowH = full ? 2.4 : 7.6;
    if (!far) k.box('dark', [0.5, sh + 0.6, 1.2], [x0 + 0.2, sy, 0]);
    for (let r = 0; r < rows; r++) {
      const ry = !full ? sy : SCAN_Y0 + 0.2 + r * 2.0 + rowH / 2 - 0.5;
      const ry0 = ry - rowH / 2, ry1 = ry + rowH / 2;
      for (const fz of far ? [0] : full ? [-0.55, 0, 0.55] : [-0.4, 0.4]) k.box('hull', [x1 - x0, rowH - 0.25, 0.05], [(x0 + x1) / 2 + 0.2, ry, fz]);
      if (far) continue;
      for (const y of [ry0, ry1]) pipe(k, 'dark', [x0 + 0.3, y, 0], [x1 + 0.3, y, 0], 0.11, full ? 6 : 3);
      if (full) for (let i = 1; i < 6; i++) beam(k, 'dark', [x0 + 0.3 + i * ((x1 - x0) / 6), ry0, 0], [x0 + 0.3 + i * ((x1 - x0) / 6), ry1, 0], 0.05, 1.2);
    }
    if (full) { beam(k, 'dark', [x0 + 0.2, SCAN_Y0 - 0.2, 0], [x1, SCAN_Y0 + 0.6, 0], 0.18); beam(k, 'dark', [x0 + 0.2, SCAN_Y1 + 0.2, 0], [x1, SCAN_Y1 - 0.6, 0], 0.18); }
  }
  // the conduit trunk on the port side (-x): one heavy insulated run, clamped to the chords every few metres
  {
    const tx = -C - 1.15, tz = 0.6;
    pipe(k, 'slate', [tx, SPINE_Y0 + 0.4, tz], [tx, SPINE_Y1 - 1.6, tz], far ? 0.5 : 0.48, far ? 5 : full ? 10 : 6);
    if (!far) for (let y = SPINE_Y0 + 1.6; y < SPINE_Y1 - 2; y += full ? 2.4 : 4.8) {
      k.box('dark', [1.2, 0.32, 1.2], [tx, y, tz]);
      if (full) beam(k, 'dark', [tx + 0.5, y, tz], [-C, y, tz], 0.24);
    }
    // where it dives into the power core and comes out at the crown
    if (full) { pipe(k, 'dark', [tx, SPINE_Y0 + 0.4, tz], [-C, SPINE_Y0 + 1.6, tz], 0.4, 6); pipe(k, 'dark', [tx, SPINE_Y1 - 1.6, tz], [-C, SPINE_Y1 - 3.0, tz], 0.4, 6); }
  }

  // ── the mast: a tapered needle, offset dishes, a high-gain horn, guy lines to the top arms ──
  const M0 = 40.4;
  pipe(k, 'dark', [0, M0, 0], [0, SENTINEL_HEIGHT, 0], far ? 0.32 : 0.36, far ? 4 : 8, 0.05);
  k.box('lamp', [0.2, 0.2, 0.2], [0, SENTINEL_HEIGHT, 0]);
  if (!far) {
    // two dishes on short booms, looking different ways; a horn below them
    for (const [y, a, r] of [[42.6, 0.5, 1.2], [45.2, 2.6, 0.85]] as const) {
      const dx = Math.sin(a), dz = Math.cos(a);
      beam(k, 'dark', [0, y, 0], [dx * 1.3, y, dz * 1.3], 0.14);
      const dish = new LatheGeometry((full ? [0, 0.3, 0.6, 0.85, 1] : [0, 0.6, 1]).map((t) => new Vector2(t * r, t * t * r * 0.45)), full ? 12 : 6);
      dish.rotateX(Math.PI / 2);
      k.add('slate', dish, [dx * 1.5, y, dz * 1.5], [0, a, 0]);
      pipe(k, 'dark', [dx * 1.5, y, dz * 1.5], [dx * (1.5 + r * 0.7), y, dz * (1.5 + r * 0.7)], 0.03, 3);
    }
    const ha = 4.2, hx = Math.sin(ha), hz = Math.cos(ha);
    pipe(k, 'dark', [hx * 0.4, 41.4, hz * 0.4], [hx * 1.9, 41.7, hz * 1.9], 0.12, full ? 8 : 4, 0.48);
    // a ring of short whips at the crown, warm tips on two
    if (full) for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.8, x = Math.sin(a) * 1.2, z = Math.cos(a) * 1.2, h = 2.6 + i * 0.7;
      pipe(k, 'dark', [x, M0, z], [x, M0 + h, z], 0.06, 3, 0.02);
      if (i % 2 === 0) k.box('lamp', [0.1, 0.1, 0.1], [x, M0 + h, z]);
    }
  }

  // ── the gantry tiers: three arms each, every tier turned 60 degrees on the last ──
  TIERS.forEach((t, ti) => {
    for (let j = 0; j < 3; j++) {
      const a = (j * Math.PI * 2) / 3 + ti * (Math.PI / 3) + Math.PI / 6;
      const g = new Group();
      g.position.set(0, t.y, 0);
      g.rotation.y = a;
      const ak = new Kit(), L = t.len, R = C + 0.3;
      const key = `run${runAt(t.y)}`;
      // the clamp: a flange plate on the chords, two cheek brackets, a pivot pin
      if (!far) ak.box('dark', [2.0, 1.9, 0.3], [0, 0, R]);
      if (full) {
        for (const x of [-0.62, 0.62]) ak.box('slate', [0.16, 1.4, 1.3], [x, 0, R + 0.6]);
        ak.cyl('dark', 0.3, 0.3, 1.6, [0, 0, R + 0.75], 'x', 6);
        for (const [bx, by] of [[-0.8, 0.75], [0.8, 0.75], [-0.8, -0.75], [0.8, -0.75]] as const) ak.box('dark', [0.18, 0.18, 0.14], [bx, by, R + 0.2]);
      }
      // the arm: segmented armour cowls with seams between, stepping down toward the tip
      const segs = far ? 1 : full ? 3 : 2, z0 = far ? R : R + 1.2, segL = (L - z0 + 0.4) / segs;
      for (let s = 0; s < segs; s++) {
        const sc = far ? 1 : 1 - s * 0.12, zc = z0 + (s + 0.5) * segL;
        ak.box('slate', [1.25 * sc, 1.0 * sc, segL - (far ? 0 : 0.14)], [0, 0, zc]);
        if (full) {
          // a raised panel on top, a hatch, rivets along the seam
          ak.box('slate', [0.9 * sc, 0.08, segL * 0.6], [0, 0.5 * sc + 0.04, zc]);
        }
      }
      // the lit channel: a thin slot recessed in a trough down each side, the trough's lips standing proud of it
      const cz0 = z0 + 0.1, cz1 = L - 0.2, sideX = 0.63;
      // (one slot box right through the arm, its ends showing on both sides; the trough lips only up close)
      ak.box(key, [sideX * 2 - 0.02, 0.1, cz1 - cz0], [0, -0.02, (cz0 + cz1) / 2]);
      if (full) for (const sx of [-1, 1]) for (const dy of [-0.14, 0.1]) ak.box('dark', [0.1, 0.05, cz1 - cz0], [sx * (sideX + 0.02), dy, (cz0 + cz1) / 2]);
      // under the arm: a brace back to the spine and ribs in a truss web
      if (!far) beam(ak, 'dark', [0, -0.4, L * 0.62], [0, -2.6, R + 0.2], 0.22);
      if (full) for (let r = 1; r < 3; r++) { const z = z0 + (r / 3) * (L * 0.62 - z0); beam(ak, 'dark', [0, -0.42, z], [0, -0.42 - (2.2 * (L * 0.62 - z)) / (L * 0.62 - R), z], 0.1, 0.06); }
      // the tip: an end block with the alignment cross recessed in its face
      if (!far) {
        ak.box('dark', [1.45, 1.2, 0.45], [0, 0, L]);
        ak.box(key, [0.7, 0.09, 0.04], [0, 0, L + 0.235]);
        ak.box(key, [0.09, 0.7, 0.04], [0, 0, L + 0.235]);
      }
      // a small warm beacon on top of the tip, as the gate's spires have
      if (!far) ak.box('lamp', [0.12, 0.12, 0.12], [0, 0.66, L]);
      g.add(ak.build(mats, 0));
      arms.push(g);
      root.add(g);
      // guy lines from the needle to the top tier's tips (they don't lift with the arms: they are slack cable)
      if (!far && ti === TIERS.length - 1) {
        const tx = Math.sin(a) * L, tz = Math.cos(a) * L;
        pipe(k, 'dark', [0, 47, 0], [tx, t.y + 0.5, tz], 0.025, 3);
      }
    }
  });

  root.add(k.build(mats, full ? 0.9 : 0));
  for (const s of slats) root.add(s);
  return { root, arms, slats };
}

/**
 * The Gate Sentinel. `root` goes in the scene; `update(dt)` each frame; the state code drives it with `setState`,
 * `setOverrideProgress` and `setSpeaking`. Its lit runs are its own materials, bottom to top, so the override lights them in turn.
 */
export class Sentinel {
  readonly root = new Group();
  /** The scanner core (where the uplink's line meets it and the gate's bolt leaves from). */
  readonly scanner: Mesh;
  /** The mast's tip (for anything that wants the top). */
  readonly top = new Group();
  private readonly runMats: MeshBasicMaterial[] = [];
  private readonly floodMat: MeshBasicMaterial;
  private readonly amberMat: MeshBasicMaterial;
  private readonly tealMat: MeshBasicMaterial;
  private readonly tealCore: Mesh;
  private readonly levels: Level[] = [];
  private state: SentinelState = 'locked';
  private progress = 0;
  private speaking = 0;
  private time = 0;
  /** How far each run is lit (0 to 1), how open the louvers are, how high the arms are, how strong the amber is, how bright the floods. */
  private lit: number[] = [];
  private louver = 0;
  private lift = 0;
  private amber = 1;
  private flood = 0.35;
  private level = 0;
  /** It refuses: the amber sweep stays on whatever the override has lit (a forced override). */
  private refusing = false;

  constructor() {
    const gate = materials();
    for (let r = 0; r < RUNS; r++) this.runMats.push(new MeshBasicMaterial({ color: new Color(0, 0, 0), toneMapped: false, fog: false }));
    this.floodMat = new MeshBasicMaterial({ color: FLOOD.clone(), toneMapped: false, fog: false });
    const mats: Record<string, Material> = { slate: gate.slate!, dark: gate.dark!, hull: gate.hull!, lamp: gate.lamp!, flood: this.floodMat };
    this.runMats.forEach((m, r) => { mats[`run${r}`] = m; });
    for (const lv of [0, 1, 2] as const) {
      const l = buildLevel(lv, mats);
      l.root.name = `lod${lv}`;
      this.levels.push(l);
      this.root.add(l.root);
    }
    // the scanner core behind the louvers, front and back: an amber sweep (refusal) and a steady teal (its voice, transit allowed)
    const sy = SENTINEL_LINK_Y, apW = SCAN_W * 2 - 1.3, apH = SCAN_Y1 - SCAN_Y0 - 1.6;
    this.amberMat = new MeshBasicMaterial({ color: AMBER.clone(), map: sweep().clone(), toneMapped: false, fog: false });
    (this.amberMat.map as CanvasTexture).wrapS = RepeatWrapping;
    (this.amberMat.map as CanvasTexture).needsUpdate = true;
    this.tealMat = new MeshBasicMaterial({ color: new Color(0, 0, 0), toneMapped: false, fog: false });
    this.scanner = new Mesh(new BoxGeometry(apW - 0.1, apH - 0.1, SCAN_W * 2 - 1.05), this.amberMat);
    this.scanner.position.y = sy;
    this.scanner.name = 'scanner';
    this.tealCore = new Mesh(new BoxGeometry(apW - 0.12, apH - 0.12, SCAN_W * 2 - 1.07), this.tealMat);
    this.tealCore.position.y = sy;
    this.tealCore.name = 'scanner_voice';
    this.root.add(this.scanner, this.tealCore);
    this.top.position.set(0, SENTINEL_HEIGHT, 0);
    this.root.add(this.top);
    this.lit = this.runMats.map(() => 0);
    this.setLevel(0, true);
    this.apply();
  }

  setState(s: SentinelState): void { this.state = s; }
  /** It refuses her (sim/relaywake.ts, a forced override): amber sweeps while the teal climbs. */
  setRefusing(on: boolean): void { this.refusing = on; }
  /** The override's progress, 0 to 1: lights the runs bottom to top, and the amber is gone by halfway. */
  setOverrideProgress(p: number): void { this.progress = Math.max(0, Math.min(1, p)); }
  /** While it speaks, its scanner core swells and falls with the words. */
  setSpeaking(on: boolean): void { if (on) this.speaking = Math.max(this.speaking, 0.25); else this.speaking = 0; }
  /** A line on the radio: it speaks for this long (s). */
  speak(secs: number): void { this.speaking = Math.max(this.speaking, secs); }

  /** The detail level for a view from `d` away (units), with slack so it holds at the edges. */
  detailFor(d: number): void {
    const [a, b] = SENTINEL_LOD, l = this.level;
    this.setLevel(d < a + (l === 0 ? LOD_SLACK : -LOD_SLACK) ? 0 : d < b + (l <= 1 ? LOD_SLACK : -LOD_SLACK) ? 1 : 2);
  }

  /** Shows one detail level (0 full, 1 plain, 2 silhouette). */
  setLevel(n: number, force = false): void {
    n = Math.max(0, Math.min(2, Math.round(n)));
    if (n === this.level && !force) return;
    this.level = n;
    this.levels.forEach((l, i) => { l.root.visible = i === n; });
  }
  get detail(): number { return this.level; }

  update(dt: number): void {
    this.time += dt;
    this.speaking = Math.max(0, this.speaking - dt);
    const s = this.state, p = s === 'open' ? 1 : s === 'overriding' ? this.progress : 0;
    const down = s === 'lockdown';
    // the runs follow the progress, bottom to top, each easing in rather than snapping
    for (let i = 0; i < RUNS; i++) {
      const goal = Math.max(0, Math.min(1, p * RUNS - i));
      const cur = this.lit[i]!;
      this.lit[i] = goal > cur ? Math.min(goal, cur + dt * 2.5) : Math.max(goal, cur - dt * 2);
    }
    // louvers open with the override (fully by 70%), arms lift as it opens, floods come up
    const louverGoal = s === 'open' ? 1 : s === 'overriding' ? Math.min(1, p / 0.7) : 0;
    const dl = dt / LOUVER_T;
    this.louver = louverGoal > this.louver ? Math.min(louverGoal, this.louver + dl) : Math.max(louverGoal, this.louver - dl);
    this.lift += ((s === 'open' ? 1 : s === 'overriding' ? p : 0) - this.lift) * Math.min(1, dt * 0.8);
    this.flood += ((down ? 0.2 : s === 'locked' ? 0.35 : 0.35 + 0.65 * p) - this.flood) * Math.min(1, dt * 2);
    // amber: on while locked; flickers, then gone by halfway through the override
    const amberGoal = this.refusing && !down ? 1 : s === 'locked' ? 1 : s === 'overriding' ? Math.max(0, 1 - p * 2) : 0;
    this.amber += (amberGoal - this.amber) * Math.min(1, dt * 3);
    this.apply();
  }

  private apply(): void {
    const t = this.time;
    // open, it breathes at a quarter of a hertz
    const breath = this.state === 'open' ? 0.8 + 0.2 * Math.sin(t * Math.PI * 0.5) : 1;
    this.runMats.forEach((m, i) => {
      const k = this.lit[i] ?? 0;
      m.color.copy(TEAL).multiplyScalar(k * breath);
    });
    this.floodMat.color.copy(FLOOD).multiplyScalar(this.flood);
    const e = this.louver < 0.5 ? 2 * this.louver * this.louver : 1 - (-2 * this.louver + 2) ** 2 / 2;
    const ang = LOUVER_SHUT + (LOUVER_OPEN - LOUVER_SHUT) * e;
    for (const l of this.levels) {
      for (const g of l.slats) g.rotation.x = ang * (g.userData.side as number);
      for (const g of l.arms) g.rotation.x = -ARM_LIFT * this.lift;
    }
    // the scanner: amber sweeping (period 4 s) with a flicker as the override takes it; teal swells while it speaks or once open
    const talk = this.speaking > 0 ? 0.5 + 0.5 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 3.1 + 0.6)) : 0;
    const map = this.amberMat.map!;
    map.offset.x = -(t / 4);
    const flicker = this.state === 'overriding' && !this.refusing && this.amber > 0.05 ? 0.55 + 0.45 * Math.sin(t * 37) * Math.sin(t * 11) : 1;
    const a = Math.max(0, this.amber * flicker) * (this.amber > 0.5 ? 1 + 0.8 * talk : 1);
    this.amberMat.color.copy(AMBER).multiplyScalar(a);
    this.scanner.visible = a > 0.02;
    const voice = (1 - this.amber) * (this.state === 'locked' || this.state === 'lockdown' ? 0 : 0.45 * breath) + (this.amber < 0.5 ? talk * 0.9 : 0);
    this.tealMat.color.copy(TEAL).multiplyScalar(voice);
    this.tealCore.visible = voice > 0.02;
  }
}

/** For the bench and tests: a Sentinel already in a state. */
export function sentinelAt(state: SentinelState, progress = 0): Sentinel {
  const s = new Sentinel();
  s.setState(state);
  s.setOverrideProgress(progress);
  // run it on until the runs, louvers and arms have caught up
  for (let i = 0; i < 400; i++) s.update(1 / 30);
  return s;
}
