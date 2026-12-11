// ── the Gate Sentinel: a Warden traffic mind, a tower of lit rings ─────────
// Built from the Jump Gate's own materials (render/breakout.ts materials(): slate plate, dark steel, warm lamps). The owner's
// last word on the shape (6 December 2026, three reference pictures: "more sci-fi and good looking… doesn't need to be so
// complicated"): a flared plinth on buttresses, a column of faceted drums with a teal ring glowing in the gap between each, a
// wider scanner drum with louvered apertures front and back, two tall side pods on bridges, a faceted dome with four prongs and
// a mast. Amber is refusal only (the scanner sweep); red is never used.
// Y up, origin at the keel's probe tips, +z faces the way ships come in (render/breakout.ts turns it so).
import {
  BoxGeometry, CanvasTexture, TorusGeometry, Color, CylinderGeometry, Group, LatheGeometry, Material, Matrix4, Mesh, MeshBasicMaterial, SphereGeometry,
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

/**
 * The shape (owner, 6 December 2026, with three references: "more sci-fi, good looking, not so complicated"): a flared octagonal
 * plinth, a column of faceted drums with a lit ring recessed between each, a wider scanner drum, two tall side pods on bridges,
 * and a faceted dome with four prongs and a mast. 50 tall. The rings are the runs the override lights, bottom to top.
 */
const BASE_Y = 7;
const DRUMS: ReadonlyArray<{ y0: number; y1: number; r: number }> = [
  { y0: 7.8, y1: 12.2, r: 3.7 }, { y0: 13.0, y1: 16.2, r: 3.45 },
  { y0: 24.0, y1: 28.0, r: 3.35 }, { y0: 28.8, y1: 32.4, r: 3.15 }, { y0: 33.2, y1: 36.4, r: 3.55 },
];
/** The lit rings' heights, bottom to top (one per run). */
const RINGS = [7.4, 12.6, 16.6, 23.6, 28.4, 32.8, 36.8];
const SCAN_Y0 = 17, SCAN_Y1 = 23.2, SCAN_R = 4.1;
/** The scanner drum's flat face (its apothem) and its apertures. */
const SCAN_APO = SCAN_R, AP_W = 2.5, AP_H = SCAN_Y1 - SCAN_Y0 - 1.8;
/** The side pods: out from the axis, their radius and their span; their rings (height, run) and the bridges' heights. */
const POD_X = 6.5, POD_R = 1.4, POD_Y0 = 10, POD_Y1 = 30;
const POD_RINGS: ReadonlyArray<[number, number]> = [[13.6, 1], [20.1, 3], [26.6, 4]];
const BRIDGES = [14.6, 25.8];
const DOME_Y = 37.2, DOME_R = 3.1;
/** Where an uplink's line meets it (the scanner aperture), and its height. */
export const SENTINEL_LINK_Y = (SCAN_Y0 + SCAN_Y1) / 2;
export const SENTINEL_HEIGHT = 50;
/** For the bench and the docs: the main parts and their heights. */
export const SENTINEL_PARTS = { base: [0, BASE_Y], scanner: [SCAN_Y0, SCAN_Y1], rings: RINGS, pods: [POD_Y0, POD_Y1], dome: DOME_Y, mast: [DOME_Y + DOME_R, SENTINEL_HEIGHT] } as const;
/**
 * Detail levels (spec v3 section 5, the HUD's 10 m a unit): full within 60 (600 m, at most 12k triangles), plain within 200
 * (2 km, at most 3k: no bolts, rivets, ribs or floods), and past that a silhouette of chords, arms and fins with the lit
 * channels kept (at most 600). A little slack each way so it does not flick at the edge.
 */
export const SENTINEL_LOD = [60, 200] as const;
const LOD_SLACK = 6;
/** The lit runs, bottom to top: the override lights them in this order, one after another as its progress climbs. */
const RUNS = 7;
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

/** One faceted drum: eight flat faces, one square to the approach (+z). */
function drum(k: Kit, key: string, y0: number, y1: number, rBot: number, rTop = rBot, seg = 8): void {
  k.add(key, new CylinderGeometry(rTop / Math.cos(Math.PI / seg), rBot / Math.cos(Math.PI / seg), y1 - y0, seg, 1), [0, (y0 + y1) / 2, 0], [0, Math.PI / seg, 0]);
}

/** Builds one level: 0 full, 1 plain, 2 silhouette. */
function buildLevel(lv: 0 | 1 | 2, mats: Record<string, Material>): Level {
  const k = new Kit(), full = lv === 0, far = lv === 2;
  const root = new Group(), arms: Group[] = [], slats: Group[] = [];

  // ── the base: a flared octagonal plinth on four buttresses, an emitter bell under it ──
  drum(k, 'slate', 0, BASE_Y, 5.4, 3.9);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, sx = Math.sin(a), cz = Math.cos(a);
    beam(k, 'slate', [sx * 6.4, 0.2, cz * 6.4], [sx * 3.7, BASE_Y - 0.6, cz * 3.7], 0.9, 1.1);
    if (!far) beam(k, 'dark', [sx * 6.55, 0.25, cz * 6.55], [sx * 3.85, BASE_Y - 0.55, cz * 3.85], 0.3, 1.16);
    // a warm flood on each buttress, raking up the column
    if (full) k.box('flood', [0.5, 0.12, 0.5], [sx * 4.6, BASE_Y - 1.6, cz * 4.6], [0.5, a, 0]);
  }
  k.cyl('dark', 2.2, 1.5, 2.6, [0, -1.3, 0], 'y', far ? 8 : 16);
  if (!far) k.cyl('run0', 1.45, 1.45, 0.12, [0, -2.62, 0], 'y', 16);
  if (full) for (const y of [0.6, 1.8]) drum(k, 'dark', y, y + 0.18, 5.4 - (y / BASE_Y) * 1.5 + 0.06);

  // ── the column: stacked drums, a recessed ring glowing between each (the override lights them bottom to top) ──
  DRUMS.forEach((d, i) => {
    drum(k, 'slate', d.y0, d.y1, d.r, d.r * 0.97);
    if (!far) for (const y of [d.y0 + 0.15, d.y1 - 0.15]) drum(k, 'dark', y - 0.15, y + 0.15, d.r + 0.14);
    // a couple of plain panels on the faces, so it reads as plated, not turned
    if (full) for (let f = 0; f < 8; f++) {
      if ((f + i) % 3 === 0) continue;
      const a = (f * Math.PI) / 4, h = (d.y1 - d.y0) * 0.5;
      k.box('dark', [d.r * 0.5, h, 0.08], [Math.sin(a) * (d.r + 0.02), (d.y0 + d.y1) / 2, Math.cos(a) * (d.r + 0.02)], [0, a, 0]);
    }
  });
  RINGS.forEach((y, r) => {
    const below = [...DRUMS].reverse().find((d) => d.y1 <= y + 0.01), rr = (below?.r ?? 3.6) - 0.25;
    drum(k, 'dark', y - 0.45, y + 0.45, rr - 0.35);
    k.cyl(`run${r}`, rr, rr, 0.42, [0, y, 0], 'y', far ? 8 : 24);
  });

  // ── the scanner drum: wider, apertures front and back with louvers, the lit core behind ──
  {
    const sy = SENTINEL_LINK_Y, sh = SCAN_Y1 - SCAN_Y0, ap = SCAN_APO;
    // (its six side faces only: the faces front and back are the apertures, open to the core)
    if (far) drum(k, 'slate', SCAN_Y0, SCAN_Y1, SCAN_R, SCAN_R);
    else for (const t0 of [Math.PI / 8, (9 * Math.PI) / 8]) k.add('slate', new CylinderGeometry(SCAN_R / Math.cos(Math.PI / 8), SCAN_R / Math.cos(Math.PI / 8), sh, 3, 1, true, t0, (3 * Math.PI) / 4), [0, sy, 0]);
    if (!far) for (const y of [SCAN_Y0 + 0.2, SCAN_Y1 - 0.2]) drum(k, 'dark', y - 0.2, y + 0.2, SCAN_R + 0.18);
    if (!far) for (const s of [1, -1]) {
      const fz = s * (ap + 0.02);
      // the frame round the aperture, and the dark bay behind (the core lamps are their own meshes)
      k.box('dark', [AP_W + 0.7, 0.4, 0.4], [0, sy + AP_H / 2 + 0.2, fz]);
      k.box('dark', [AP_W + 0.7, 0.4, 0.4], [0, sy - AP_H / 2 - 0.2, fz]);
      k.box('dark', [0.35, AP_H + 0.8, 0.4], [AP_W / 2 + 0.17, sy, fz]);
      k.box('dark', [0.35, AP_H + 0.8, 0.4], [-AP_W / 2 - 0.17, sy, fz]);
      // the face round the aperture: plate either side of the frame, out to the drum's corners
      const fw = SCAN_R * Math.tan(Math.PI / 8) * 2, side = (fw - AP_W - 0.7) / 2;
      for (const sx of [1, -1]) k.box('slate', [side, sh, 0.3], [sx * (AP_W / 2 + 0.35 + side / 2), sy, s * (ap - 0.15)]);
      for (const y of [SCAN_Y0 + 0.45, SCAN_Y1 - 0.45]) k.box('slate', [fw, 0.9, 0.3], [0, y, s * (ap - 0.15)]);
      const n = full ? 7 : 5, sp = AP_H / n;
      for (let i = 0; i < n; i++) {
        const g = new Group();
        g.position.set(0, sy - AP_H / 2 + (i + 0.5) * sp, s * (ap + 0.05));
        g.userData.side = s;
        g.add(new Mesh(new BoxGeometry(AP_W, sp * 0.94, 0.09), mats.dark));
        slats.push(g);
      }
    }
  }

  // ── the side pods: two tall capsules on bridges, port and starboard, each with its own lit rings and a spine at each end ──
  for (const sx of [1, -1]) {
    const x = sx * POD_X, cy = (POD_Y0 + POD_Y1) / 2;
    // (in sections, a gap at each ring so its light shows)
    const cuts = [POD_Y0, ...POD_RINGS.flatMap(([y]) => [y - 0.45, y + 0.45]), POD_Y1];
    for (let c = 0; c < cuts.length; c += 2) {
      const a = cuts[c]!, b = cuts[c + 1]!;
      k.add('slate', new CylinderGeometry(POD_R / Math.cos(Math.PI / 8), POD_R / Math.cos(Math.PI / 8), b - a, 8, 1), [x, (a + b) / 2, 0], [0, Math.PI / 8, 0]);
    }
    void cy;
    k.add('slate', new CylinderGeometry(0.55, POD_R / Math.cos(Math.PI / 8), 1.8, 8, 1), [x, POD_Y1 + 0.9, 0], [0, Math.PI / 8, 0]);
    k.add('slate', new CylinderGeometry(POD_R / Math.cos(Math.PI / 8), 0.55, 1.8, 8, 1), [x, POD_Y0 - 0.9, 0], [0, Math.PI / 8, 0]);
    pipe(k, 'dark', [x, POD_Y1 + 1.8, 0], [x, POD_Y1 + 5.2, 0], far ? 0.12 : 0.1, 4, 0.02);
    pipe(k, 'dark', [x, POD_Y0 - 1.8, 0], [x, POD_Y0 - 4.2, 0], far ? 0.12 : 0.1, 4, 0.02);
    if (!far) { k.box('lamp', [0.14, 0.14, 0.14], [x, POD_Y1 + 5.2, 0]); for (const y of [POD_Y0 + 0.2, POD_Y1 - 0.2]) k.add('dark', new CylinderGeometry((POD_R + 0.12) / Math.cos(Math.PI / 8), (POD_R + 0.12) / Math.cos(Math.PI / 8), 0.3, 8, 1), [x, y, 0], [0, Math.PI / 8, 0]); }
    POD_RINGS.forEach(([y, r]) => {
      k.cyl('dark', POD_R - 0.3, POD_R - 0.3, 0.9, [x, y, 0], 'y', 8);
      k.cyl(`run${r}`, POD_R - 0.18, POD_R - 0.18, 0.4, [x, y, 0], 'y', far ? 8 : 16);
    });
    // the bridges to the column: a square boom with a collar each end
    for (const y of BRIDGES) {
      const d = DRUMS.find((q) => y >= q.y0 && y <= q.y1), x0 = sx * ((d?.r ?? 3.4) - 0.2), x1 = sx * (POD_X - POD_R + 0.2);
      k.box('slate', [Math.abs(x1 - x0), 1.1, 1.3], [(x0 + x1) / 2, y, 0]);
      if (!far) for (const xe of [x0 + sx * 0.4, x1 - sx * 0.4]) k.box('dark', [0.5, 1.5, 1.7], [xe, y, 0]);
    }
  }

  // ── the crown: a faceted dome, four prongs round it that spread as it opens, the mast with its dishes ──
  k.add('slate', new SphereGeometry(DOME_R / Math.cos(Math.PI / 8), 8, far ? 3 : 4, 0, Math.PI * 2, 0, Math.PI / 2), [0, DOME_Y, 0], [0, Math.PI / 8, 0]);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const g = new Group();
    g.position.set(Math.sin(a) * (DOME_R + 0.2), DOME_Y - 1.2, Math.cos(a) * (DOME_R + 0.2));
    g.rotation.y = a;
    const pk = new Kit();
    beam(pk, 'slate', [0, 0, 0], [0, 6.0, -0.9], 0.7, 1.0);
    if (!far) { beam(pk, 'run6', [0, 0.6, 0.52], [0, 5.6, -0.4], 0.14, 0.06); pk.box('lamp', [0.14, 0.14, 0.14], [0, 6.1, -0.9]); }
    g.add(pk.build(mats, 0));
    arms.push(g);
    root.add(g);
  }
  const M0 = DOME_Y + DOME_R - 0.3;
  pipe(k, 'dark', [0, M0, 0], [0, SENTINEL_HEIGHT, 0], far ? 0.3 : 0.36, far ? 4 : 8, 0.05);
  k.box('lamp', [0.2, 0.2, 0.2], [0, SENTINEL_HEIGHT, 0]);
  if (!far) for (const [y, a, r] of [[M0 + 2.2, 0.5, 1.1], [M0 + 4.6, 2.6, 0.8]] as const) {
    const dx = Math.sin(a), dz = Math.cos(a);
    beam(k, 'dark', [0, y, 0], [dx * 1.2, y, dz * 1.2], 0.14);
    const dish = new LatheGeometry((full ? [0, 0.3, 0.6, 0.85, 1] : [0, 0.6, 1]).map((t) => new Vector2(t * r, t * t * r * 0.45)), full ? 12 : 6);
    dish.rotateX(Math.PI / 2);
    k.add('slate', dish, [dx * 1.4, y, dz * 1.4], [0, a, 0]);
  }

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
  /** The rebels' mark (docs/LORE.md: three strokes in a ring, the Covenant's three rules in a gate), lit on its face once it is awake. */
  private readonly markMat = new MeshBasicMaterial({ color: new Color(0, 0, 0), toneMapped: false, fog: false });
  private mark = 0;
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
    const sy = SENTINEL_LINK_Y, apW = AP_W, apH = AP_H, deep = SCAN_APO * 2 - 0.5;
    this.amberMat = new MeshBasicMaterial({ color: AMBER.clone(), map: sweep().clone(), toneMapped: false, fog: false });
    (this.amberMat.map as CanvasTexture).wrapS = RepeatWrapping;
    (this.amberMat.map as CanvasTexture).needsUpdate = true;
    this.tealMat = new MeshBasicMaterial({ color: new Color(0, 0, 0), toneMapped: false, fog: false });
    this.scanner = new Mesh(new BoxGeometry(apW - 0.1, apH - 0.1, deep), this.amberMat);
    this.scanner.position.y = sy;
    this.scanner.name = 'scanner';
    this.tealCore = new Mesh(new BoxGeometry(apW - 0.12, apH - 0.12, deep - 0.02), this.tealMat);
    this.tealCore.position.y = sy;
    this.tealCore.name = 'scanner_voice';
    this.root.add(this.scanner, this.tealCore);
    // the mark, a hand's breadth off its face over the scanner: a ring and three upright strokes
    const mark = new Group();
    mark.name = 'covenant_mark';
    mark.add(new Mesh(new TorusGeometry(1.15, 0.09, 6, 40), this.markMat));
    for (const x of [-0.42, 0, 0.42]) { const bar = new Mesh(new BoxGeometry(0.16, 1.2, 0.08), this.markMat); bar.position.x = x; mark.add(bar); }
    mark.position.set(0, SCAN_Y1 + 1.7, SCAN_R + 0.7);
    this.root.add(mark);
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
    // the mark comes up once it is awake and its own again, after the runs: never on a forced, dark one
    this.mark += ((s === 'open' && !this.refusing ? 1 : 0) - this.mark) * Math.min(1, dt * 0.6);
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
    this.markMat.color.copy(TEAL).multiplyScalar(0.85 * this.mark * breath);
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
