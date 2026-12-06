// ── the Gate Sentinel: a Warden traffic mind on an open truss ─────────────
// The owner's brief (6 December 2026, "Refactor Gate Sentinel"): the Sentinel is forged in the same drydock as the Jump Gate, so
// it is built from the gate's own parts and materials (render/breakout.ts materials(): slate plate, dark steel, warm lamps) and
// reads as heavy, weathered civil infrastructure. A 50 tall open four-chord truss spine with the sky through it; armoured
// cowlings only round the power core, the louvered scanner and the crown; four tiers of three gantry arms clamped to the spine
// (each tier turned 60 degrees on the last); a quad-fin keel with an RCS cluster and probe prongs; a needle mast with offset
// dishes, a horn and guy lines. Port side a heavy armoured conduit trunk, starboard a radiator bank, so it never reads as a
// lathe-turned stack. Light is the gate's grammar: thin teal channels recessed in troughs on the arms, hooded utility floods
// raking the plate, and the voice/scanner core behind heavy louvers. Amber is refusal only; red is never used.
// Owner, 6 December 2026 (later): more organic, more solid, less spindly. The open truss became a grown hull (BODY, bodyR):
// a swelling, segmented spine with the scanner in its waist between two curved shields; arms, keel roots and the trunk thickened.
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

/** The hull's radius at height y (owner, 6 December 2026: "more organic, more solid, less spindly"): a grown, swelling spine,
 * full round the power core and the scanner, pinched between, tapering to a seed tip under the keel and a dome at the crown. */
const BODY: ReadonlyArray<[number, number]> = [
  [1.9, 0.3], [3.2, 1.3], [5, 2.1], [7, 2.6], [9.6, 3.2], [12, 2.7], [14.4, 2.55], [16.4, 3.0],
  [23.6, 3.0], [25.4, 2.6], [28, 2.3], [31, 2.55], [34.4, 3.0], [37.4, 2.7], [39.6, 1.9], [41.2, 0.8], [41.8, 0.3],
];
export function bodyR(y: number): number {
  if (y <= BODY[0]![0]) return BODY[0]![1];
  for (let i = 1; i < BODY.length; i++) {
    const [y1, r1] = BODY[i]!, [y0, r0] = BODY[i - 1]!;
    if (y <= y1) { const t = (y - y0) / (y1 - y0), s = t * t * (3 - 2 * t); return r0 + (r1 - r0) * s; }
  }
  return BODY[BODY.length - 1]![1];
}
/** The vertebrae: a shallow groove every VERT of height, so the hull reads as grown in segments, not turned on a lathe. */
const VERT = 2.3, GROOVE = 0.17;
const groove = (y: number): number => { const f = ((y - 2) / VERT) % 1; return GROOVE * Math.exp(-(((f < 0.5 ? f : f - 1) / 0.07) ** 2)); };
/** The hull's surface at y, grooves included. */
const skin = (y: number): number => bodyR(y) - groove(y);
/** The scanner's open waist: the hull stops here and the shields wrap it. */
const WAIST0 = 16.6, WAIST1 = 23.4;

/** Builds one level: 0 full, 1 plain, 2 silhouette. */
function buildLevel(lv: 0 | 1 | 2, mats: Record<string, Material>): Level {
  const k = new Kit(), full = lv === 0, far = lv === 2;
  const root = new Group(), arms: Group[] = [], slats: Group[] = [];
  const seg = full ? 20 : far ? 8 : 12, dy = full ? 0.2 : far ? 1.2 : 0.5;

  // ── the hull: two grown halves of one spine, the scanner's waist between them ──
  const profile = (y0: number, y1: number, lip0: boolean, lip1: boolean): Vector2[] => {
    const p: Vector2[] = [];
    if (lip0) p.push(new Vector2(1.6, y0 - 0.1));
    for (let y = y0; y < y1 - 1e-6; y += dy) p.push(new Vector2(far ? bodyR(y) : skin(y), y));
    p.push(new Vector2(bodyR(y1), y1));
    if (lip1) p.push(new Vector2(1.6, y1 + 0.1));
    return p;
  };
  k.add('slate', new LatheGeometry(profile(BODY[0]![0], WAIST0, false, true), seg));
  k.add('slate', new LatheGeometry(profile(WAIST1, BODY[BODY.length - 1]![0], true, false), seg));
  // the waist's rims: heavy collars above and below the scanner
  if (!far) for (const y of [WAIST0 + 0.05, WAIST1 - 0.05]) k.cyl('dark', 3.25, 3.25, 0.5, [0, y, 0], 'y', seg);

  // the front channel: the lit runs in a trough down the approach face, piece by piece so they follow the hull
  for (let r = 0; r < RUNS; r++) {
    const y0 = SPINE_Y0 + (r / RUNS) * (SPINE_Y1 - SPINE_Y0) + 0.15, y1 = SPINE_Y0 + ((r + 1) / RUNS) * (SPINE_Y1 - SPINE_Y0) - 0.15;
    const n = far ? 1 : 3, h = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      const a = y0 + i * h, b = a + h, m = (a + b) / 2;
      if (b > WAIST0 && a < WAIST1) continue;
      const z = Math.min(skin(a), skin(m), skin(b));
      k.box(`run${r}`, [0.16, h - 0.08, 0.08], [0, m, z + 0.01]);
      if (full) for (const sx of [-1, 1]) k.box('dark', [0.1, h, 0.14], [sx * 0.15, m, z + 0.03]);
    }
  }

  // hooded floods on the hull's shoulders, raking the plate beside them
  if (full) for (let j = 0; j < 7; j++) {
    const y = 8.5 + j * 4.6;
    if (y > WAIST0 - 0.8 && y < WAIST1 + 0.8) continue;
    const a = Math.PI / 4 + (j % 4) * (Math.PI / 2), r = bodyR(y) + 0.15, sx = Math.sin(a), sz = Math.cos(a);
    k.box('dark', [0.6, 0.34, 0.5], [sx * r, y, sz * r], [0, a, 0]);
    k.box('dark', [0.74, 0.08, 0.66], [sx * (r + 0.05), y + 0.2, sz * (r + 0.05)], [0, a, 0]);
    k.box('flood', [0.44, 0.05, 0.36], [sx * (r + 0.05), y - 0.17, sz * (r + 0.05)], [0, a, 0]);
  }

  // the power core's vents: a slot grille on the approach face, warm behind
  if (!far) {
    const z = bodyR(9.9);
    for (let i = 0; i < 4; i++) k.box('dark', [1.5, 0.12, 0.2], [0, 9.2 + i * 0.5, z + 0.02]);
    k.box('run0', [1.4, 1.8, 0.06], [0, 9.95, z - 0.06]);
  }

  // ── the keel: four thick swept roots from the hull's base, an RCS cluster on each, probes from the seed tip ──
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, sx = Math.sin(a), cz = Math.cos(a);
    const P = (r: number, y: number): V3 => [sx * r, y, cz * r];
    pipe(k, 'slate', P(bodyR(6) - 0.6, 6.4), P(5.4, 3.0), far ? 0.85 : 0.85, far ? 5 : 9, 0.55);
    if (far) continue;
    pipe(k, 'slate', P(5.4, 3.0), P(3.8, 0.4), 0.55, full ? 9 : 5, 0.28);
    k.add('dark', new LatheGeometry([0, 0.7, 0.9, 0.7, 0].map((r, j) => new Vector2(r, j * 0.36)), full ? 8 : 5), P(5.4, 2.28));
    if (!full) continue;
    // the RCS quad on the knuckle: four nozzles out, up, down and sideways
    for (const [dx, dy2, dz] of [[0, 0, 1], [0, 1, 0], [0, -1, 0], [1, 0, 0]] as const) {
      const o: V3 = [sx * 5.4 + (dx * cz + dz * sx) * 0.6, 3.0 + dy2 * 0.6, cz * 5.4 + (-dx * sx + dz * cz) * 0.6];
      const e: V3 = [o[0] + (dx * cz + dz * sx) * 0.45, o[1] + dy2 * 0.45, o[2] + (-dx * sx + dz * cz) * 0.45];
      pipe(k, 'dark', o, e, 0.12, 5, 0.24);
    }
    // a web of tendon between the root and the hull
    pipe(k, 'dark', P(bodyR(3.5) - 0.1, 3.5), P(4.2, 3.9), 0.14, 5, 0.1);
  }
  if (full) for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3, x = Math.sin(a) * 0.25, z = Math.cos(a) * 0.25, h = 2.2 + i * 0.8, y = BODY[0]![0] + 0.2;
    pipe(k, 'dark', [x, y, z], [x * 3, y - h, z * 3], 0.07, 4, 0.12);
    k.box('lamp', [0.12, 0.12, 0.12], [x * 3, y - h - 0.06, z * 3]);
  }

  // ── the scanner housing: a heavy box in the hull's waist, louvered apertures front and back, the lit core behind ──
  const W = SCAN_W, sy = (SCAN_Y0 + SCAN_Y1) / 2, sh = SCAN_Y1 - SCAN_Y0;
  const apW = W * 2 - 1.3, apH = sh - 1.6;
  if (far) k.box('slate', [W * 2, sh, W * 2 - 1.2], [0, sy, 0]);
  else {
    k.box('slate', [0.5, sh, W * 2], [W - 0.25, sy, 0]);
    k.box('slate', [0.5, sh, W * 2], [-W + 0.25, sy, 0]);
    k.box('slate', [W * 2 + 0.3, 0.6, W * 2 + 0.3], [0, SCAN_Y0 + 0.3, 0]);
    k.box('slate', [W * 2 + 0.3, 0.6, W * 2 + 0.3], [0, SCAN_Y1 - 0.3, 0]);
  }
  // the shields: two thick curved plates wrapping its flanks, the apertures left open between them
  {
    const r0 = 3.05, r1 = 3.5, ys = [WAIST0 + 0.2, WAIST1 - 0.2];
    const sec = [new Vector2(r0, ys[0]!), new Vector2(r1, ys[0]! + 0.4), new Vector2(r1 + 0.12, sy), new Vector2(r1, ys[1]! - 0.4), new Vector2(r0, ys[1]!), new Vector2(r0 - 0.02, sy), new Vector2(r0, ys[0]!)];
    for (const c of [Math.PI / 2, -Math.PI / 2]) k.add('slate', new LatheGeometry(sec, full ? 10 : 5, c - 0.72, 1.44));
  }
  if (!far) for (const s of [1, -1]) {
    const fz = s * W;
    k.box('dark', [0.45, apH + 0.3, 0.5], [apW / 2 + 0.22, sy, fz]);
    k.box('dark', [0.45, apH + 0.3, 0.5], [-apW / 2 - 0.22, sy, fz]);
    k.box('dark', [apW + 1.2, 0.35, 0.9], [0, sy + apH / 2 + 0.2, fz + s * 0.2]);
    k.box('dark', [apW + 0.9, 0.25, 0.6], [0, sy - apH / 2 - 0.15, fz]);
    k.box('dark', [apW, apH, 0.1], [0, sy, fz - s * 0.6]);
    if (full) for (const y of [sy - apH / 2 - 0.15, sy + apH / 2 + 0.2]) for (let i = 0; i < 6; i++) k.box('slate', [0.1, 0.1, 0.06], [-apW / 2 + (i + 0.5) * (apW / 6), y, fz + s * (y > sy ? 0.67 : 0.33)]);
    {
      const n = full ? 7 : 5, sp = apH / n;
      for (let i = 0; i < n; i++) {
        const g = new Group();
        g.position.set(0, sy - apH / 2 + (i + 0.5) * sp, fz - s * 0.12);
        g.userData.side = s;
        g.add(new Mesh(new BoxGeometry(apW, sp * 0.94, 0.09), mats.dark));
        slats.push(g);
      }
    }
  }
  // the radiator bank on the starboard shield (+x): rows of fin plates on pipe headers, sky between
  {
    const x0 = 3.5, x1 = 6.9, rows = full ? 3 : 1, rowH = full ? 2.0 : 6.4;
    for (let r = 0; r < rows; r++) {
      const ry = !full ? sy : SCAN_Y0 + 0.4 + r * 2.1 + rowH / 2 - 0.3;
      const ry0 = ry - rowH / 2, ry1 = ry + rowH / 2;
      for (const fz of far ? [0] : full ? [-0.55, 0, 0.55] : [-0.4, 0.4]) k.box('hull', [x1 - x0, rowH - 0.25, 0.05], [(x0 + x1) / 2 + 0.2, ry, fz]);
      if (far) continue;
      for (const y of [ry0, ry1]) pipe(k, 'dark', [x0, y, 0], [x1 + 0.3, y, 0], 0.11, full ? 6 : 3);
      if (full) for (let i = 1; i < 6; i++) beam(k, 'dark', [x0 + i * ((x1 - x0) / 6), ry0, 0], [x0 + i * ((x1 - x0) / 6), ry1, 0], 0.05, 1.2);
    }
  }
  // the conduit trunk on the port side (-x): one heavy insulated run, held off the hull on short clamps
  {
    const tx = -4.3, tz = 0;
    pipe(k, 'slate', [tx, SPINE_Y0 + 0.8, tz], [tx, SPINE_Y1 - 2.4, tz], 0.72, far ? 5 : full ? 12 : 7);
    if (!far) for (let y = SPINE_Y0 + 1.6; y < SPINE_Y1 - 3; y += full ? 2.3 : 4.6) {
      k.box('dark', [1.7, 0.36, 1.7], [tx, y, tz]);
      if (y < WAIST0 - 0.3 || y > WAIST1 + 0.3) beam(k, 'dark', [tx + 0.5, y, tz], [-bodyR(y) + 0.2, y, tz], 0.3);
    }
    if (!far) { pipe(k, 'dark', [tx, SPINE_Y0 + 0.8, tz], [-bodyR(SPINE_Y0 + 2.2) + 0.2, SPINE_Y0 + 2.2, tz], 0.42, 6); pipe(k, 'dark', [tx, SPINE_Y1 - 2.4, tz], [-bodyR(SPINE_Y1 - 3.8) + 0.2, SPINE_Y1 - 3.8, tz], 0.42, 6); }
    for (let r = 0; r < RUNS; r++) {
      const y0 = SPINE_Y0 + (r / RUNS) * (SPINE_Y1 - SPINE_Y0) + 0.15, y1 = SPINE_Y0 + ((r + 1) / RUNS) * (SPINE_Y1 - SPINE_Y0) - 0.15;
      const a = Math.max(y0, SPINE_Y0 + 0.9), b = Math.min(y1, SPINE_Y1 - 2.5);
      if (b > a) k.box(`run${r}`, [0.08, b - a, 0.18], [tx - 0.73, (a + b) / 2, tz]);
    }
  }

  // ── the mast: a tapered needle out of the crown's dome, offset dishes, a high-gain horn, guy lines to the top arms ──
  const M0 = 41.4;
  pipe(k, 'dark', [0, M0, 0], [0, SENTINEL_HEIGHT, 0], far ? 0.34 : 0.4, far ? 4 : 8, 0.05);
  k.box('lamp', [0.2, 0.2, 0.2], [0, SENTINEL_HEIGHT, 0]);
  if (!far) {
    for (const [y, a, r] of [[42.8, 0.5, 1.2], [45.4, 2.6, 0.85]] as const) {
      const dx = Math.sin(a), dz = Math.cos(a);
      beam(k, 'dark', [0, y, 0], [dx * 1.3, y, dz * 1.3], 0.16);
      const dish = new LatheGeometry((full ? [0, 0.3, 0.6, 0.85, 1] : [0, 0.6, 1]).map((t) => new Vector2(t * r, t * t * r * 0.45)), full ? 12 : 6);
      dish.rotateX(Math.PI / 2);
      k.add('slate', dish, [dx * 1.5, y, dz * 1.5], [0, a, 0]);
      pipe(k, 'dark', [dx * 1.5, y, dz * 1.5], [dx * (1.5 + r * 0.7), y, dz * (1.5 + r * 0.7)], 0.03, 3);
    }
    const ha = 4.2, hx = Math.sin(ha), hz = Math.cos(ha);
    pipe(k, 'dark', [hx * 0.4, 41.9, hz * 0.4], [hx * 1.9, 42.2, hz * 1.9], 0.12, full ? 8 : 4, 0.48);
    if (full) for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.8, y = 39.4, rr = bodyR(y) - 0.1, x = Math.sin(a) * rr, z = Math.cos(a) * rr, h = 2.6 + i * 0.7;
      pipe(k, 'dark', [x, y, z], [x * 1.1, y + h, z * 1.1], 0.07, 3, 0.02);
      if (i % 2 === 0) k.box('lamp', [0.1, 0.1, 0.1], [x * 1.1, y + h, z * 1.1]);
    }
  }

  // ── the gantry tiers: three arms each, every tier turned 60 degrees on the last; grown, tapering, solid ──
  TIERS.forEach((t, ti) => {
    for (let j = 0; j < 3; j++) {
      const a = (j * Math.PI * 2) / 3 + ti * (Math.PI / 3) + Math.PI / 6;
      const g = new Group();
      g.position.set(0, t.y, 0);
      g.rotation.y = a;
      const ak = new Kit(), R = bodyR(t.y) - 0.35, L = t.len + 1.2;
      const key = `run${runAt(t.y)}`;
      const RB = 1.05, RT = 0.46, SX = 1.3, SY = 0.85;
      // the root: a collar sunk in the hull
      if (!far) ak.add('dark', new CylinderGeometry(1.25, 1.35, 0.7, full ? 12 : 6), [0, 0, R + 0.1], [Math.PI / 2, 0, 0], [SX * 0.9, 1, SY * 1.1]);
      // the arm: one tapering, flattened limb from the collar to the tip
      ak.add('slate', new CylinderGeometry(RT, RB, L - R, far ? 5 : full ? 12 : 7), [0, 0, (R + L) / 2], [Math.PI / 2, 0, 0], [SX, 1, SY]);
      if (full) for (const f of [0.38, 0.7]) {
        const rr = RB + (RT - RB) * f + 0.05;
        ak.add('dark', new CylinderGeometry(rr, rr, 0.16, 12), [0, 0, R + f * (L - R)], [Math.PI / 2, 0, 0], [SX, 1, SY]);
      }
      // the lit channel down each flank, following the taper
      for (const sx of [-1, 1]) beam(ak, key, [sx * (RB * SX + 0.0), -0.02, R + 0.6], [sx * (RT * SX + 0.0), -0.02, L - 0.2], 0.07, 0.11);
      if (full) for (const sx of [-1, 1]) for (const dy2 of [-0.13, 0.11]) beam(ak, 'dark', [sx * (RB * SX - 0.02), dy2, R + 0.6], [sx * (RT * SX - 0.02), dy2 * 0.6, L - 0.2], 0.08, 0.05);
      // under the arm: a tendon back to the hull
      if (!far) pipe(ak, 'slate', [0, -RB * SY * 0.5, R + (L - R) * 0.55], [0, -2.6, R - 0.2], full ? 0.24 : 0.28, full ? 7 : 4, 0.17);
      // the tip: a blunt rounded cap with the alignment cross in its face, a warm beacon on top
      if (!far) {
        ak.add('dark', new CylinderGeometry(RT * 0.8, RT + 0.06, 0.4, full ? 12 : 6), [0, 0, L + 0.15], [Math.PI / 2, 0, 0], [SX, 1, SY]);
        ak.box(key, [0.5, 0.08, 0.04], [0, 0, L + 0.36]);
        ak.box(key, [0.08, 0.5, 0.04], [0, 0, L + 0.36]);
        ak.box('lamp', [0.12, 0.12, 0.12], [0, RT * SY + 0.1, L]);
      }
      g.add(ak.build(mats, 0));
      arms.push(g);
      root.add(g);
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
