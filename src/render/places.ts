import { AdditiveBlending, BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, DoubleSide, Sprite, SpriteMaterial, type Material, type Scene } from 'three';
import type { World } from '../sim/world';
import type { PlaceLook } from '../sim/places';
import type { SightLook } from '../content/hubs';
import { STORY_PLACES } from '../content/script/places';
import { windowMaterial, windowRow } from './breakout';
import { block, bracket, frameRing, hatch, lamp, oct, octFaces, panel, pipeRun, vent, type Face } from './parts';
import type { Effects } from './fx';
import { Kit, metal, seeded } from './kit';
import { lavaRock, rockGeometry } from './rocks';
import { glowTexture } from './textures';

// ── the story's places ────────────────────────────────────────────────────
// What she can see where a beat happens (sim/places.ts): a small hull to hold
// alongside, a broken one to read, a canister to take aboard, a buoy. Each
// stands in a teal ring on the plane (teal is information, brand v1.1) that
// fills as she holds; a pickup has a slow beacon instead and comes aboard with
// a flash. One place shows at a time; each look is built once, on first use.

const TEAL = new Color(0.25, 1.1, 1.25);
/** The rings' width (units), and their radius round each look. */
const RING_W = 0.14;
const SNUG: Record<PlaceLook, number> = { skiff: 6.5, ferry: 11, wreck: 9, canister: 2.4, buoy: 3.6, relay: 13, picket: 10, lamp: 6 };
const BEACON = new Color(0.4, 1.6, 1.8);

let placeMats: Record<string, Material> | null = null;
function mats(): Record<string, Material> {
  if (placeMats) return placeMats;
  // private hulls, not a faction's: a worn off-white coat over dark worked steel, a muted slate band, warm cabin light
  const used = { worn: 0.75 };
  placeMats = {
    paint: metal({ tint: 0xa9a496, roughness: 0.62, metalness: 0.18, scale: 1.1, painted: true, ...used }),
    band: metal({ tint: 0x46565c, roughness: 0.6, metalness: 0.25, scale: 1.1, painted: true, ...used }),
    primer: metal({ tint: 0x7c7f74, roughness: 0.7, metalness: 0.2, scale: 1.2, painted: true, ...used }),
    hull: metal({ tint: 0x5c6169, roughness: 0.55, metalness: 0.5, scale: 1.6, ...used }),
    dark: metal({ tint: 0x3a3d43, roughness: 0.58, metalness: 0.4, scale: 1.8, ...used }),
    pipe: metal({ tint: 0x484b52, roughness: 0.45, metalness: 0.55, scale: 2.2 }),
    burnt: metal({ tint: 0x3b3632, roughness: 0.85, metalness: 0.3, scale: 1.4, worn: 1 }),
    rubber: new MeshStandardMaterial({ color: 0x141414, roughness: 0.95, metalness: 0 }),
    window: new MeshStandardMaterial({ color: 0x0b1416, roughness: 0.12, metalness: 0.9, emissive: new Color(0.03, 0.1, 0.12) }),
    win: windowMaterial(),
    lamp: new MeshBasicMaterial({ color: new Color(3.2, 2.4, 1.5), toneMapped: false }),
    nav: new MeshBasicMaterial({ color: new Color(1.7, 1.8, 1.9), toneMapped: false }),
    orange: new MeshBasicMaterial({ color: new Color(1.5, 0.55, 0.08), toneMapped: false }),
    drive: new MeshBasicMaterial({ color: new Color(0.35, 0.8, 1.4), toneMapped: false }),
  };
  return placeMats;
}

/** Plates down a body's faces with a hairline gap between them, one of them in the band colour, and bolts along their edges. */
function plating(k: Kit, rnd: () => number, faces: Face[], which: number[], x0: number, x1: number, n: number, band = -1): void {
  const step = (x1 - x0) / n;
  for (const fi of which) {
    const f = faces[fi]!;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * step, key = i === band ? 'band' : rnd() < 0.12 ? 'primer' : 'paint';
      panel(k, key, f, 0, 0, x, 0, step * 0.94, f.wid * 0.9, 0.025, 0.004, 0.012);
    }
  }
}

/** A drive: housing, flared bell, a dim idle glow in the throat. `x` is the mouth. */
function drive(k: Kit, x: number, y: number, z: number, r: number): void {
  k.cyl('hull', r * 1.05, r * 0.9, r * 1.6, [x + r * 1.3, y, z], 'x', 16);
  k.cyl('dark', r * 0.9, r * 1.25, r * 0.9, [x + r * 0.2, y, z], 'x', 16, true);
  k.ring('pipe', r * 1.08, r * 0.08, [x + r * 0.75, y, z], 'x', 18);
  k.cyl('drive', r * 0.72, r * 0.72, 0.01, [x + r * 0.55, y, z], 'x', 14);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.box('dark', [r * 1.1, r * 0.1, r * 0.06], [x + r * 1.4, y + Math.sin(a) * r * 1.02, z + Math.cos(a) * r * 1.02], [a, 0, 0]);
  }
}

/** A docking collar on the port side (-Z), where she comes alongside. */
function collar(k: Kit, x: number, y: number, z: number, r: number): void {
  k.cyl('dark', r, r, 0.08, [x, y, z - 0.04], 'z', 18);
  k.ring('pipe', r, r * 0.14, [x, y, z - 0.09], 'z', 20);
  k.cyl('rubber', r * 0.72, r * 0.72, 0.02, [x, y, z - 0.1], 'z', 16);
  for (const sy of [-1, 1]) lamp(k, 'orange', [x, y + sy * r * 1.25, z - 0.02], 0.025);
}

/** A small private hull: a plated cabin on an octagonal body, a glazed nose, one drive, side tanks, a dish. About the ship's size. */
function skiff(): Group {
  const k = new Kit(), rnd = seeded(7);
  const W = 0.9, H = 0.74, f = octFaces(W, H);
  oct(k, 'dark', -1.1, 0.9, W - 0.04, H - 0.04, 0, 0);
  plating(k, rnd, f, [0, 1, 2, 6, 7], -1.05, 0.85, 5, 2);
  oct(k, 'paint', 0.9, 1.55, W - 0.04, H - 0.04, 0, 0, 0.42);
  // the glazed nose: a canopy on the slope and two cheek windows
  k.box('window', [0.42, 0.03, 0.3], [1.16, 0.29, 0], [0, 0, -0.33]);
  for (const sd of [-1, 1]) k.box('window', [0.28, 0.12, 0.02], [1.12, 0.1, sd * 0.37], [0, -sd * 0.42, 0]);
  frameRing(k, 0.9, 0.08, W, H, 0, 0);
  frameRing(k, -1.08, 0.1, W, H, 0, 0);
  // the cabin's ports, both sides, some dark
  windowRow(k, rnd, [-0.75, 0.08, 0.47], [0.55, 0.08, 0.47], 7, [0.07, 0.055, 0.02], [0, 0, 0], 0.25);
  windowRow(k, rnd, [-0.75, 0.08, -0.47], [0.55, 0.08, -0.47], 7, [0.07, 0.055, 0.02], [0, 0, 0], 0.25);
  collar(k, 0.15, -0.02, -0.46, 0.16);
  hatch(k, 'paint', f[0]!, 0, 0, 0.45, 0, 0.26, 0.22, 0.03);
  vent(k, f[1]!, 0, 0, -0.75, 0, 0.3, f[1]!.wid * 0.6, 0.03);
  vent(k, f[7]!, 0, 0, -0.75, 0, 0.3, f[7]!.wid * 0.6, 0.03);
  pipeRun(k, -1.0, 0.7, 0.4, 0.17, 0.018, 0.3);
  // the drive section: a dark block, the bell, a fin with a beacon, RCS quads at the corners
  oct(k, 'hull', -1.55, -1.1, 0.78, 0.64, 0, 0);
  drive(k, -1.95, 0, 0, 0.24);
  block(k, 'band', [0.55, 0.32, 0.035], [-0.95, 0.52, 0], [0, 0, 0.18]);
  lamp(k, 'orange', [-0.82, 0.69, 0], 0.03);
  for (const sz of [-1, 1]) for (const x of [-1.3, 0.75]) {
    k.box('dark', [0.08, 0.08, 0.08], [x, 0.24, sz * 0.47]);
    k.box('pipe', [0.03, 0.03, 0.06], [x, 0.24, sz * 0.53]);
  }
  // tanks slung under each flank, banded
  for (const sz of [-1, 1]) {
    k.cyl('pipe', 0.11, 0.11, 0.85, [-0.4, -0.3, sz * 0.4], 'x', 14);
    for (const x of [-0.7, -0.1]) k.ring('dark', 0.115, 0.018, [x, -0.3, sz * 0.4], 'x', 14);
    bracket(k, 'hull', [-0.4, -0.22, sz * 0.32], [0.18, 0.05, 0.06]);
  }
  // skids under the belly, a mast and dish on the back
  for (const sz of [-1, 1]) k.box('dark', [1.3, 0.04, 0.05], [-0.2, -0.4, sz * 0.18]);
  k.cyl('pipe', 0.014, 0.014, 0.36, [-0.35, 0.55, -0.16], 'y', 6);
  k.cyl('hull', 0.13, 0.02, 0.05, [-0.35, 0.74, -0.16], 'y', 16);
  lamp(k, 'nav', [1.5, 0.08, 0], 0.025);
  for (const sz of [-1, 1]) lamp(k, 'nav', [0.85, 0.2, sz * 0.47], 0.02);
  return scaled(k.build(mats(), 0.06), 2.1);
}

/** A slow passenger hull: a long plated body, a raised deck, two rows of lit ports, two collars, a pair of drives. Twice the skiff. */
function ferry(): Group {
  const k = new Kit(), rnd = seeded(23);
  const W = 1.1, H = 1.0, f = octFaces(W, H);
  oct(k, 'dark', -2.2, 2.0, W - 0.04, H - 0.04, 0, 0);
  plating(k, rnd, f, [0, 1, 2, 3, 5, 6, 7], -2.15, 1.95, 9, 4);
  oct(k, 'paint', 2.0, 2.6, W - 0.04, H - 0.04, 0, 0, 0.55);
  k.box('window', [0.36, 0.03, 0.36], [2.22, 0.38, 0], [0, 0, -0.35]);
  // the upper deck: its own body, plated, glazed all round
  oct(k, 'dark', -1.5, 1.3, 0.78, 0.36, 0.56, 0);
  for (const x of [-1.2, -0.5, 0.2, 0.9]) block(k, 'paint', [0.62, 0.05, 0.6], [x, 0.76, 0], [0, 0, 0], 0.015);
  for (const sd of [-1, 1]) {
    windowRow(k, rnd, [-1.35, 0.58, sd * 0.4], [1.15, 0.58, sd * 0.4], 14, [0.08, 0.06, 0.02], [0, 0, 0], 0.18);
    windowRow(k, rnd, [-1.8, 0.1, sd * 0.57], [1.7, 0.1, sd * 0.57], 18, [0.09, 0.065, 0.02], [0, 0, 0], 0.22);
  }
  for (const x of [-1.9, -0.9, 0.1, 1.1, 1.98]) frameRing(k, x, 0.08, W, H, 0, 0, 1.06);
  collar(k, -0.4, -0.05, -0.56, 0.2);
  collar(k, 0.9, -0.05, -0.56, 0.2);
  for (const fi of [1, 7]) { vent(k, f[fi]!, 0, 0, -1.6, 0, 0.4, f[fi]!.wid * 0.5, 0.03); vent(k, f[fi]!, 0, 0, 0.6, 0, 0.3, f[fi]!.wid * 0.5, 0.03); }
  pipeRun(k, -2.0, 1.6, -0.36, 0.42, 0.022, 0.35);
  pipeRun(k, -2.0, 1.6, -0.36, -0.42, 0.022, 0.35);
  // the engine block and two drives
  oct(k, 'hull', -2.7, -2.2, 1.0, 0.86, 0, 0);
  for (const sz of [-1, 1]) drive(k, -3.15, 0, sz * 0.27, 0.22);
  // a mast with a lamp, an aerial farm, nav lights
  k.cyl('pipe', 0.02, 0.02, 0.7, [1.0, 1.1, 0], 'y', 6);
  lamp(k, 'orange', [1.0, 1.47, 0], 0.035);
  for (const x of [-0.9, -0.6]) k.cyl('pipe', 0.008, 0.008, 0.35, [x, 0.95, 0.15], 'y', 5);
  k.cyl('hull', 0.16, 0.025, 0.05, [-1.2, 0.92, -0.15], 'y', 16);
  lamp(k, 'nav', [2.58, 0.05, 0], 0.03);
  for (const sz of [-1, 1]) lamp(k, 'nav', [1.95, 0.35, sz * 0.56], 0.025);
  return scaled(k.build(mats(), 0.07), 2.3);
}

/** A broken hull, cold: the bow section whole, the stern knocked askew, ribs and stringers bare in the gap between, a dying lamp. */
function wreck(): Group {
  const k = new Kit(), rnd = seeded(19);
  const W = 1.0, H = 0.86, f = octFaces(W, H);
  // the bow, still in one piece but scorched
  oct(k, 'dark', 0.1, 1.7, W - 0.04, H - 0.04, 0, 0);
  for (const fi of [0, 1, 2, 6, 7]) {
    const fc = f[fi]!;
    for (let i = 0; i < 4; i++) if (rnd() < 0.8) panel(k, rnd() < 0.5 ? 'burnt' : 'paint', fc, 0, 0, 0.3 + i * 0.4, 0, 0.37, fc.wid * 0.9, 0.025, 0.004, 0.012);
  }
  oct(k, 'burnt', 1.7, 2.2, W - 0.04, H - 0.04, 0, 0, 0.45);
  frameRing(k, 0.12, 0.1, W, H, 0, 0);
  // the gap: ribs standing, some broken short, stringers along the top and the keel
  for (let i = 0; i < 6; i++) {
    const x = -0.15 - i * 0.2, faces = [0, 1, 2, 3, 4, 5, 6, 7].filter(() => rnd() < 0.7);
    for (const fi of faces) panel(k, 'hull', f[fi]!, 0, 0, x, 0, 0.045, f[fi]!.wid * (0.6 + rnd() * 0.4), 0.05, -0.05, 0.008);
  }
  k.box('dark', [1.3, 0.08, 0.14], [-0.7, -0.42, 0]);
  for (const sz of [-0.3, 0.3]) k.box('hull', [1.2 * (0.6 + rnd() * 0.4), 0.04, 0.04], [-0.65, 0.4, sz]);
  // the stern, knocked down and askew, its drive pod torn half away
  const g = new Kit();
  oct(g, 'dark', -2.6, -1.35, W - 0.04, H - 0.04, 0, 0);
  for (const fi of [0, 2, 6, 7, 1]) { const fc = f[fi]!; for (let i = 0; i < 3; i++) if (rnd() < 0.7) panel(g, rnd() < 0.6 ? 'burnt' : 'paint', fc, 0, 0, -2.4 + i * 0.4, 0, 0.36, fc.wid * 0.9, 0.025, 0.004, 0.012); }
  frameRing(g, -1.38, 0.1, W, H, 0, 0);
  drive(g, -3.0, 0.05, 0.22, 0.2);
  g.box('dark', [0.5, 0.18, 0.06], [-2.85, -0.1, -0.25], [0.5, 0.3, 0.6]);
  // plates peeled back off the bow's torn end, cable hanging
  for (let i = 0; i < 4; i++) k.box(i % 2 ? 'burnt' : 'paint', [0.28, 0.02, 0.22], [0.0 - rnd() * 0.15, 0.3 - i * 0.2, (i % 2 ? 1 : -1) * 0.5], [rnd() * 0.6, rnd(), 0.4 + rnd() * 0.6]);
  for (let i = 0; i < 5; i++) k.cyl('pipe', 0.008, 0.008, 0.25 + rnd() * 0.3, [-0.1 - rnd() * 0.9, -0.1 - rnd() * 0.2, (rnd() - 0.5) * 0.7], 'y', 4);
  windowRow(k, rnd, [0.4, 0.1, 0.52], [1.5, 0.1, 0.52], 6, [0.08, 0.06, 0.02], [0, 0, 0], 0.85);
  lamp(k, 'orange', [1.2, 0.47, -0.2], 0.03);
  const root = k.build(mats(), 0.07), stern = g.build(mats(), 0.07);
  stern.position.set(-0.25, -0.12, 0.18);
  stern.rotation.set(0.35, 0.22, -0.12);
  root.add(stern);
  return scaled(root, 2.3);
}

/** A sealed paper canister: a banded drum with bumpers and grab bars, a lamp, small enough to come aboard. */
function canister(): Group {
  const k = new Kit();
  k.cyl('paint', 0.3, 0.3, 0.8, [0, 0, 0], 'x', 20);
  k.cyl('band', 0.305, 0.305, 0.16, [0, 0, 0], 'x', 20);
  for (const x of [-0.42, 0.42]) { k.cyl('dark', 0.24, 0.3, 0.06, [x, 0, 0], 'x', 20); k.ring('rubber', 0.3, 0.035, [x * 0.93, 0, 0], 'x', 20); }
  for (const x of [-0.25, 0.25]) k.ring('dark', 0.305, 0.016, [x, 0, 0], 'x', 20);
  k.cyl('pipe', 0.09, 0.09, 0.06, [0.47, 0, 0], 'x', 12);
  for (const sz of [-1, 1]) k.box('pipe', [0.34, 0.03, 0.03], [0, 0.33, sz * 0.08]);
  lamp(k, 'orange', [0, 0.32, 0], 0.03);
  return scaled(k.build(mats(), 0.03), 1.6);
}

/** A marker buoy: a turned float with a band, a lattice mast, solar wings, a lamp at the top. */
function buoy(): Group {
  const k = new Kit();
  k.lathe('paint', [[0, -0.6], [0.22, -0.56], [0.4, -0.35], [0.44, -0.05], [0.44, 0.12], [0.3, 0.3], [0.12, 0.36], [0, 0.36]], [0, 0, 0], 24);
  k.ring('band', 0.445, 0.05, [0, 0.04, 0], 'y', 24);
  k.ring('rubber', 0.44, 0.03, [0, -0.2, 0], 'y', 24);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.pipeTo('pipe', [Math.cos(a) * 0.1, 0.34, Math.sin(a) * 0.1], [Math.cos(a) * 0.03, 1.5, Math.sin(a) * 0.03], 0.015); }
  for (const y of [0.7, 1.05]) k.ring('pipe', 0.075 - (y - 0.7) * 0.1, 0.01, [0, y, 0], 'y', 10);
  for (const sz of [-1, 1]) { k.box('dark', [0.04, 0.03, 0.3], [0, 0.85, sz * 0.2]); k.box('window', [0.26, 0.012, 0.3], [0, 0.86, sz * 0.36], [0, 0, 0.25]); }
  k.cyl('dark', 0.06, 0.07, 0.06, [0, 1.53, 0], 'y', 10);
  k.box('lamp', [0.08, 0.08, 0.08], [0, 1.6, 0]);
  k.cyl('pipe', 0.005, 0.005, 0.5, [0.05, 1.8, 0.02], 'y', 4);
  k.cyl('hull', 0.1, 0.1, 0.05, [0, -0.62, 0], 'y', 12);
  return scaled(k.build(mats(), 0.04), 2.6);
}

// ── set pieces: one of each, never repeated ───────────────────────────────
// The stops whose story had nowhere to stand (owner, 23 November 2026: "distinctive, unique and interesting to look at, rather
// than the same repeated elements"): each gets a thing of its own, built once, with something in it that moves.

/** A work tug, a little different each time: an octagonal plated body, a cab fore or aft, a push bumper, a drive. Built along +X. */
function tug(rnd: () => number, len: number): Group {
  const k = new Kit();
  const W = 0.5 + rnd() * 0.12, H = 0.42 + rnd() * 0.1, f = octFaces(W, H), x0 = -len / 2, x1 = len / 2;
  oct(k, 'dark', x0, x1 - 0.18, W - 0.03, H - 0.03, 0, 0);
  plating(k, rnd, f, [0, 1, 2, 6, 7], x0 + 0.03, x1 - 0.21, 3 + Math.floor(rnd() * 3), rnd() < 0.5 ? 1 : -1);
  oct(k, rnd() < 0.5 ? 'paint' : 'primer', x1 - 0.18, x1, W - 0.03, H - 0.03, 0, 0, 0.7);
  frameRing(k, x0 + 0.04, 0.06, W, H, 0, 0);
  frameRing(k, x1 - 0.18, 0.06, W, H, 0, 0);
  // the cab, fore or aft, glazed on three sides
  const cx = rnd() < 0.5 ? x1 - 0.42 : x0 + 0.38;
  oct(k, 'paint', cx - 0.16, cx + 0.16, W * 0.62, 0.22, H * 0.5 + 0.08, 0);
  k.box('window', [0.02, 0.06, W * 0.4], [cx + 0.165, H * 0.5 + 0.1, 0]);
  for (const sz of [-1, 1]) k.box('window', [0.2, 0.05, 0.015], [cx, H * 0.5 + 0.1, sz * W * 0.31]);
  lamp(k, 'lamp', [cx, H * 0.5 + 0.21, 0], 0.025);
  // a push bumper at the bow, a drive at the stern, a hose reel or a crane on the back
  k.box('rubber', [0.1, H * 0.75, W * 1.02], [x1 + 0.04, 0, 0]);
  drive(k, x0 - 0.06, 0, 0, 0.13);
  if (rnd() < 0.5) k.cyl('pipe', 0.09, 0.09, W * 0.6, [(x0 + cx) / 2, H * 0.5 + 0.06, 0], 'z', 12);
  else { k.cyl('pipe', 0.02, 0.02, 0.3, [(x0 + cx) / 2, H * 0.5 + 0.15, 0], 'y', 6); k.pipeTo('pipe', [(x0 + cx) / 2, H * 0.5 + 0.3, 0], [(x0 + cx) / 2 + 0.35, H * 0.5 + 0.18, 0.1], 0.012); }
  for (const sz of [-1, 1]) lamp(k, 'nav', [x1 - 0.1, 0.05, sz * W * 0.5], 0.018);
  return k.build(mats(), 0.05);
}

/** Puts a part built along +X at (x, z), facing `yaw` (0 is +X), into a group. */
function moor(into: Group, g: Group, x: number, z: number, yaw: number): void { g.position.set(x, 0, z); g.rotation.y = -yaw; into.add(g); }

/** Kessel Hold's council: the meeting hall on its spindle, the rigs of every holding moored nose-in round it, lamps strung between. */
function moot(): Group {
  const k = new Kit(), rnd = seeded(41);
  // the hall: a squat turned drum, a gallery of lit ports all round, a crown of aerials
  k.lathe('dark', [[0, -0.7], [1.0, -0.62], [1.25, -0.2], [1.3, 0.25], [1.05, 0.55], [0.5, 0.7], [0, 0.72]], [0, 0, 0], 40);
  k.ring('band', 1.31, 0.05, [0, 0.05, 0], 'y', 40);
  // ribs down the hall's shoulders, and a docking deck round its waist
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; k.box('hull', [0.05, 0.9, 0.06], [Math.cos(a) * 1.18, 0.05, Math.sin(a) * 1.18], [0, -a, Math.cos(1) * 0.3]); }
  k.cyl('hull', 1.55, 1.55, 0.06, [0, -0.15, 0], 'y', 40);
  k.ring('pipe', 1.55, 0.03, [0, -0.11, 0], 'y', 40);
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; if (rnd() < 0.8) k.box(rnd() < 0.85 ? 'win' : 'window', [0.1, 0.07, 0.03], [Math.cos(a) * 1.3, 0.22, Math.sin(a) * 1.3], [0, -a + Math.PI / 2, 0]); }
  k.cyl('pipe', 0.06, 0.08, 1.6, [0, -1.3, 0], 'y', 10);
  for (let i = 0; i < 5; i++) { const a = rnd() * Math.PI * 2, r = 0.2 + rnd() * 0.4; k.cyl('pipe', 0.01, 0.01, 0.4 + rnd() * 0.5, [Math.cos(a) * r, 0.95, Math.sin(a) * r], 'y', 4); }
  lamp(k, 'orange', [0, 0.78, 0], 0.05);
  // the holdings' rigs, moored nose-in on booms, no two alike
  const n = 7, rigs: Array<[Group, number, number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.25, r = 3.0 + rnd() * 0.5, len = 1.0 + rnd() * 0.7;
    const cx = Math.cos(a), cz = Math.sin(a);
    rigs.push([tug(rnd, len), cx * (r + len / 2), cz * (r + len / 2), Math.atan2(cz, cx) + Math.PI]);
    k.pipeTo('pipe', [cx * 1.25, -0.05, cz * 1.25], [cx * r, -0.05, cz * r], 0.03);
    // a string of work lamps sagging along the boom
    for (let j = 1; j < 4; j++) { const u = 1.25 + (r - 1.25) * (j / 4); lamp(k, 'lamp', [cx * u, -0.22 - 0.06 * Math.sin((j / 4) * Math.PI), cz * u], 0.022); }
  }
  const root = k.build(mats(), 0.08);
  for (const [g, x, z, yaw] of rigs) moor(root, g, x, z, yaw);
  return scaled(root, 2.7);
}

/** Custody's relay at Tamsin Field: a long truss with three dishes and the conscripts' pod, the Saints' charges clamped along it. */
function relay(): Group {
  const k = new Kit(), rnd = seeded(53);
  const L = 4.2, h = 0.22;
  // the truss: four chords and a zigzag of braces down each face
  for (const [y, z] of [[h, h], [h, -h], [-h, h], [-h, -h]] as const) k.pipeTo('hull', [-L, y, z], [L, y, z], 0.03);
  for (let i = 0; i < 16; i++) {
    const x0 = -L + (i / 16) * 2 * L, x1 = x0 + (2 * L) / 16;
    k.pipeTo('pipe', [x0, h, h], [x1, -h, h], 0.013); k.pipeTo('pipe', [x0, h, -h], [x1, -h, -h], 0.013);
    k.pipeTo('pipe', [x0, h, h], [x1, h, -h], 0.013);
    if (i % 4 === 0) k.box('dark', [0.06, h * 2.3, h * 2.3], [x0, 0, 0]);
  }
  // three dishes on short masts, each turned its own way
  const dishes: Group[] = [];
  for (const [x, yaw] of [[-3.1, 0.4], [0.2, -0.3], [3.3, 0.9]] as const) {
    k.cyl('dark', 0.05, 0.06, 0.5, [x, h + 0.25, 0], 'y', 8);
    const g = new Kit();
    g.lathe('hull', [[0.02, 0], [0.35, 0.08], [0.62, 0.24], [0.66, 0.27]], [0, 0, 0], 32);
    g.cyl('pipe', 0.012, 0.012, 0.5, [0, 0.25, 0], 'y', 4);
    const dish = g.build(mats(), 0); dish.position.set(x, h + 0.55, 0); dish.rotation.set(0, yaw, 1.1);
    dishes.push(dish);
  }
  // the pod where the eleven conscripts live: plated in Custody grey, lit
  oct(k, 'primer', -0.9, 0.9, 0.9, 0.75, -0.62, 0);
  frameRing(k, -0.9, 0.08, 0.9, 0.75, -0.62, 0); frameRing(k, 0.9, 0.08, 0.9, 0.75, -0.62, 0);
  windowRow(k, rnd, [-0.7, -0.6, 0.47], [0.7, -0.6, 0.47], 8, [0.08, 0.06, 0.02], [0, 0, 0], 0.15);
  windowRow(k, rnd, [-0.7, -0.6, -0.47], [0.7, -0.6, -0.47], 8, [0.08, 0.06, 0.02], [0, 0, 0], 0.15);
  // solar wings at the far ends
  for (const x of [-L - 0.05, L + 0.05]) for (const sz of [-1, 1]) {
    k.box('dark', [0.9, 0.012, 0.7], [x, 0, sz * 0.75], [0.15 * sz, 0, 0]);
    for (let i = 0; i < 4; i++) k.box('pipe', [0.012, 0.02, 0.7], [x - 0.34 + i * 0.226, 0.005, sz * 0.75], [0.15 * sz, 0, 0]);
    k.box('pipe', [0.92, 0.02, 0.014], [x, 0.005 + sz * 0.05, sz * 0.75 + sz * 0.35], [0.15 * sz, 0, 0]);
    k.pipeTo('pipe', [x, 0, 0], [x, 0, sz * 0.42], 0.02);
  }
  lamp(k, 'nav', [L + 0.1, h + 0.1, 0], 0.03); lamp(k, 'nav', [-L - 0.1, h + 0.1, 0], 0.03);
  const root = k.build(mats(), 0.06);
  for (const d of dishes) root.add(d);
  // the Saints' charges: small packs clamped to the chords, their arming lights blinking out of step
  const charges = new Group();
  const armed = new MeshBasicMaterial({ color: new Color(2.4, 1.3, 0.25), toneMapped: false, transparent: true });
  const c = new Kit();
  for (const x of [-2.6, -1.4, 1.4, 2.6, 3.7, -3.7]) { c.box('pack', [0.16, 0.12, 0.1], [x, -h - 0.06, h + 0.02]); }
  const packs = c.build({ pack: mats().dark! }, 0); charges.add(packs);
  const lights: Mesh[] = [];
  for (const [i, x] of [-2.6, -1.4, 1.4, 2.6, 3.7, -3.7].entries()) {
    const m = new Mesh(new BoxGeometry(0.04, 0.04, 0.04), armed.clone()); m.position.set(x, -h - 0.06, h + 0.08); m.userData.phase = i * 0.37; lights.push(m); charges.add(m);
  }
  root.add(charges);
  root.userData.tick = (t: number) => { for (const m of lights) (m.material as MeshBasicMaterial).opacity = ((t + m.userData.phase) % 1.4) < 0.18 ? 1 : 0.12; };
  return scaled(root, 2.4);
}

/** Torchwall's picket: the yard's tugs nose to tail across the crossing, cables and work lamps slung between, the crews' boards hung on them. */
function picket(): Group {
  const k = new Kit(), rnd = seeded(67);
  const n = 6, gap = 1.55;
  const xs: Array<[number, number]> = [], rigs: Array<[Group, number, number, number]> = [];
  for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * gap, x = (rnd() - 0.5) * 0.5, len = 1.0 + rnd() * 0.5;
    // each tug faces the way she comes, a little out of line: a picket, not a parade
    rigs.push([tug(rnd, len), x, z, Math.PI + (rnd() - 0.5) * 0.5]);
    xs.push([x, z]);
  }
  for (let i = 0; i < n - 1; i++) {
    const [x0, z0] = xs[i]!, [x1, z1] = xs[i + 1]!;
    // two cables, sagging, a lamp at each low point; between them a board, ochre, with the yard's mark
    for (const y of [0.32, -0.05]) {
      const mid: [number, number, number] = [(x0 + x1) / 2, y - 0.18, (z0 + z1) / 2];
      k.pipeTo('pipe', [x0, y, z0 + 0.28], mid, 0.012); k.pipeTo('pipe', mid, [x1, y, z1 - 0.28], 0.012);
      lamp(k, 'lamp', [mid[0], mid[1] - 0.04, mid[2]], 0.02);
    }
    if (i % 2 === 0 || rnd() < 0.4) {
      const bx = (x0 + x1) / 2, bz = (z0 + z1) / 2;
      block(k, 'board', [0.02, 0.28, 0.62], [bx, 0.08, bz], [0, 0, (rnd() - 0.5) * 0.2], 0.01);
      k.box('dark', [0.025, 0.05, 0.42], [bx + 0.005, 0.12, bz]);
    }
  }
  const root = k.build({ ...mats(), board: BOARD }, 0.06);
  for (const [g, x, z, yaw] of rigs) moor(root, g, x, z, yaw);
  return scaled(root, 2.3);
}
const BOARD = metal({ tint: 0x9c7a34, roughness: 0.7, metalness: 0.15, scale: 1.2, painted: true, worn: 0.9 });

/** What is left of Doris, at Ninehaven: her ring, broken open, its aerials splayed; a light runs round what is left of it as she speaks. */
function chorus(): Group {
  const k = new Kit(), rnd = seeded(79);
  const R = 3.0, arc = Math.PI * 1.55;
  k.ring('hull', R, 0.2, [0, 0, 0], 'y', 64, arc);
  k.ring('dark', R, 0.24, [0, 0, 0], 'y', 64, arc * 0.98, [0, 0.02, 0]);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * arc, c = Math.cos(a), s = Math.sin(a);
    k.box('band', [0.18, 0.5, 0.5], [c * R, 0, s * R], [0, -a, 0]);
    // aerials, bent every way the years left them
    if (rnd() < 0.8) { const len = 0.5 + rnd() * 1.3, tilt = (rnd() - 0.5) * 1.2; k.pipeTo('pipe', [c * R, 0.2, s * R], [c * (R + len * Math.sin(0.6 + tilt)), 0.2 + len * Math.cos(0.6 + tilt), s * (R + len * Math.sin(0.6 + tilt))], 0.012, 4); }
  }
  // the break: two torn ends, plates peeled
  for (const a of [0, arc]) for (let j = 0; j < 3; j++) k.box('burnt', [0.3, 0.03, 0.25], [Math.cos(a) * (R + (rnd() - 0.5) * 0.3), (rnd() - 0.5) * 0.4, Math.sin(a) * (R + (rnd() - 0.5) * 0.3)], [rnd(), rnd() * 2, rnd()]);
  // the core it hung from, dark, on three spokes
  k.lathe('dark', [[0, -0.4], [0.5, -0.3], [0.6, 0], [0.5, 0.3], [0, 0.4]], [0, 0, 0], 24);
  for (const a of [0.4, 2.3, 4.0]) k.pipeTo('hull', [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55], [Math.cos(a) * R, 0, Math.sin(a) * R], 0.04);
  const root = k.build(mats(), 0.08);
  // the voice: a pale light running round the ring and back, and the core answering it
  const pulse = new Mesh(new BoxGeometry(0.22, 0.06, 0.42), new MeshBasicMaterial({ color: new Color(0.7, 1.05, 1.15), toneMapped: false, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  const core = new Mesh(new CylinderGeometry(0.12, 0.12, 0.84, 12), new MeshBasicMaterial({ color: new Color(1.2, 1.5, 1.7), toneMapped: false, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  root.add(pulse, core);
  // (tipped up on its edge: lying flat, from the height the camera flies at it was a dark line and not a ring)
  const stand = new Group();
  root.rotation.set(1.05, 0, 0.22);
  stand.add(root);
  stand.userData.tick = (t: number) => {
    const p = (Math.sin(t * 0.7) * 0.5 + 0.5) * arc;
    pulse.position.set(Math.cos(p) * R, 0.28, Math.sin(p) * R); pulse.rotation.y = -p;
    (pulse.material as MeshBasicMaterial).opacity = 0.35 + 0.4 * Math.abs(Math.sin(t * 3.1));
    (core.material as MeshBasicMaterial).opacity = 0.15 + 0.35 * Math.max(0, Math.sin(t * 1.9));
  };
  return scaled(stand, 3.1);
}

/**
 * One of Oren's lights, at the Last Toll: an old channel marker, a fat float and a lattice tower up to a lantern room, like the light at the end
 * of a harbour wall. Dark until she answers him; then it comes up warm, and breathes.
 */
function tollLight(): Group {
  const k = new Kit();
  // the float: a turned hull with a band and a fender, a weight under it
  k.lathe('paint', [[0, -0.9], [0.3, -0.84], [0.62, -0.5], [0.7, -0.1], [0.68, 0.1], [0.46, 0.34], [0.2, 0.42], [0, 0.42]], [0, 0, 0], 28);
  k.ring('band', 0.7, 0.07, [0, 0.02, 0], 'y', 28);
  k.ring('rubber', 0.68, 0.045, [0, -0.3, 0], 'y', 28);
  k.cyl('hull', 0.16, 0.2, 0.14, [0, -0.95, 0], 'y', 14);
  // the tower: four legs leaning in, a stay at each height, and the crossed braces between them
  const at = (i: number, y: number): [number, number, number] => { const a = (i / 4 + 0.125) * Math.PI * 2, r = 0.36 - (y - 0.36) * 0.11; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (let i = 0; i < 4; i++) {
    k.pipeTo('hull', at(i, 0.36), at(i, 1.72), 0.03, 6);
    for (const [y0, y1] of [[0.42, 1.04], [1.04, 1.66]] as const) { k.pipeTo('pipe', at(i, y0), at(i + 1, y1), 0.012, 4); k.pipeTo('pipe', at(i + 1, y0), at(i, y1), 0.012, 4); }
  }
  for (const y of [1.04, 1.66]) for (let i = 0; i < 4; i++) k.pipeTo('pipe', at(i, y), at(i + 1, y), 0.016, 5);
  // the gallery with its rail, and the lantern room's bars, cowl and vane
  k.cyl('dark', 0.44, 0.34, 0.07, [0, 1.75, 0], 'y', 20);
  k.ring('pipe', 0.43, 0.012, [0, 1.95, 0], 'y', 24);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); k.pipeTo('pipe', [c * 0.43, 1.78, s * 0.43], [c * 0.43, 1.95, s * 0.43], 0.008, 4); k.pipeTo('dark', [c * 0.27, 1.79, s * 0.27], [c * 0.27, 2.34, s * 0.27], 0.014, 4); }
  k.lathe('paint', [[0.34, 2.34], [0.33, 2.38], [0.2, 2.52], [0.05, 2.58], [0, 2.58]], [0, 0, 0], 20);
  k.ring('band', 0.335, 0.02, [0, 2.35, 0], 'y', 20);
  k.cyl('pipe', 0.008, 0.008, 0.34, [0, 2.74, 0], 'y', 5);
  const root = k.build(mats(), 0.05);
  // the light itself: the lens, a halo round it, and what it throws on the dark below
  const WARM = new Color(1, 0.8, 0.52), tex = glowTexture();
  const add = { transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false } as const;
  const lens = new Mesh(new CylinderGeometry(0.21, 0.21, 0.46, 16), new MeshBasicMaterial({ color: new Color(0.06, 0.07, 0.08), toneMapped: false }));
  lens.position.y = 2.06;
  const halo = new Sprite(new SpriteMaterial({ ...add, map: tex, color: WARM.clone(), opacity: 0, fog: false }));
  halo.position.y = 2.06; halo.scale.setScalar(4.6);
  const pool = new Mesh(new PlaneGeometry(9, 9), new MeshBasicMaterial({ ...add, map: tex, color: WARM.clone(), opacity: 0, side: DoubleSide }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = -0.2;
  root.add(lens, halo, pool);
  let level = 0;
  root.userData.light = (on: boolean, t: number, dt: number) => {
    level += ((on ? 1 : 0) - level) * Math.min(1, dt * 1.6);
    // a slow breath, never off
    const k = level * (0.78 + 0.22 * Math.max(0, Math.sin(t * 1.9)) ** 2);
    (lens.material as MeshBasicMaterial).color.setRGB(0.06 + 3.2 * k, 0.07 + 2.5 * k, 0.08 + 1.55 * k);
    (halo.material as SpriteMaterial).opacity = 0.85 * k;
    (pool.material as MeshBasicMaterial).opacity = 0.3 * k;
  };
  return scaled(root, 3);
}

/** A look at its size in the world: the skiff about her length, the ferry twice it, a canister she could fit in her hold. */
function scaled(g: Group, k: number): Group { g.scale.setScalar(k); return g; }

// ── sights: scenery with a story in it (content/hubs.ts sights) ──────────────
// The Reach has only signs of the Thren (docs/SENTINELS.md): a gutted barge, its hull cut open in long straight gouges with a faint
// violet still in them, and the rock round it scored the same way. Dim, never a beacon: it is a history, not a threat (brand v1.1).

/** The Thren's cut: a faint violet in the gouge, toned well down from their hulls' trim. */
const SCAR = new MeshBasicMaterial({ color: new Color(0.16, 0.04, 0.2), toneMapped: false });
/** The field's own stone (render/rocks.ts), its heat and embers off: these rocks are cold, only cut. */
let stone: MeshStandardMaterial | undefined;
const STONE_SHAPES: BufferGeometry[] = [];

/** A rock from the field's own shapes, with two or three straight gouges scored across one face. */
function scarredRock(rnd: () => number, r: number, k: number): Group {
  stone ??= lavaRock(1.35, 0, 0.15, undefined, false);
  STONE_SHAPES[k % 3] ??= rockGeometry(k % 3 * 4.1 + 61, 8, 2, 0.4, 6);
  const g = new Group(), body = new Mesh(STONE_SHAPES[k % 3]!, stone);
  body.scale.setScalar(r);
  g.add(body);
  const n = 2 + Math.floor(rnd() * 2), tilt = (rnd() - 0.5) * 0.5;
  for (let i = 0; i < n; i++) {
    const cut = new Mesh(new BoxGeometry(r * 1.1, r * 0.022, r * 0.3), SCAR);
    cut.position.set(0, (i - (n - 1) / 2) * r * 0.2, r * 0.72);
    cut.rotation.z = tilt;
    g.add(cut);
  }
  return g;
}

/** A gutted barge: the broken hull, cut along its flanks in long parallel gouges, rocks scored the same way drifting round it. */
function gutted(): Group {
  const g = new Group(), rnd = seeded(41);
  const hull = wreck();
  hull.scale.multiplyScalar(2.2);
  g.add(hull);
  // three gouges down each flank, straight and parallel, as no rock or gun leaves them (in the hull's own units, so they lie on it)
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const cut = new Mesh(new BoxGeometry(1.5 - i * 0.25, 0.018, 0.02), SCAR);
    cut.position.set(0.85 - i * 0.12, 0.28 - i * 0.2, side * 0.5);
    cut.rotation.z = -0.06 * side;
    hull.add(cut);
  }
  // the rock round it, scored the same way
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd() * 0.5, d = 24 + rnd() * 14, r = 1.4 + rnd() * 2.2;
    const rock = scarredRock(rnd, r, i);
    rock.position.set(Math.cos(a) * d, (rnd() - 0.5) * 3, Math.sin(a) * d);
    rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    g.add(rock);
  }
  return g;
}

/**
 * A hauler the raiders emptied (Cerro, on the way to the Work Bay): the broken hull, its cargo pods torn off and drifting behind it,
 * scorched and open, one still smouldering. No Thren cuts: this is people's work, and it is two days old.
 */
function raided(): Group {
  const g = new Group(), rnd = seeded(57);
  const hull = wreck();
  hull.scale.multiplyScalar(1.8);
  g.add(hull);
  const k = new Kit();
  // the emptied pods, burst at one end, strung out behind the hull where they tore away
  for (let i = 0; i < 7; i++) {
    const x = -1.2 - i * 0.55 - rnd() * 0.3, y = (rnd() - 0.5) * 0.5, z = (rnd() - 0.5) * 1.4;
    const rot: [number, number, number] = [rnd() * 3, rnd() * 3, rnd() * 3];
    k.box(i % 3 ? 'burnt' : 'primer', [0.26, 0.16, 0.16], [x, y, z], rot);
    k.box('dark', [0.03, 0.15, 0.15], [x + 0.12, y, z], rot);
  }
  // loose plate and a pod lid further out
  for (let i = 0; i < 6; i++) k.box(rnd() < 0.5 ? 'burnt' : 'paint', [0.13, 0.012, 0.1], [-1 - rnd() * 4, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 2], [rnd() * 3, rnd() * 3, rnd() * 3]);
  lamp(k, 'orange', [-1.5, 0.1, 0.2], 0.025);
  // in the hull's own units: the wreck is built at 2.3 and grown by 1.8 here
  const pods = k.build(mats(), 0.07);
  pods.scale.setScalar(2.3 * 1.8);
  g.add(pods);
  return g;
}

/**
 * The ore train Kestrel, after the Thren (Hollowforge): her tug at the head, cut open, and the hopper cars she was pulling torn off their
 * couplings and strung out behind her, each scored in the same long straight gouges, the ore spilled between them. The last car still has its
 * lamps: somebody is alive in there. No escort lies beside her, because there was no escort.
 */
function train(): Group {
  const root = new Group(), rnd = seeded(83), scale = 4.4;
  const head = wreck();
  head.scale.multiplyScalar(1.9);
  for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
    const cut = new Mesh(new BoxGeometry(1.3 - i * 0.2, 0.018, 0.02), SCAR);
    cut.position.set(0.9 - i * 0.1, 0.2 - i * 0.22, side * 0.5);
    cut.rotation.z = -0.07 * side;
    head.add(cut);
  }
  root.add(head);
  // the cars: an open hopper on a spine, ribbed and banded, no two lying the same way any more
  const L = 1.7, W = 0.72, H = 0.56, n = 6;
  for (let c = 0; c < n; c++) {
    const last = c === n - 1, k = new Kit(), skin = last ? 'paint' : c % 2 ? 'burnt' : 'primer';
    k.box('dark', [L + 0.3, 0.09, 0.16], [0, -H / 2 - 0.08, 0]);
    for (const sz of [-1, 1]) {
      // a side wall, one of them torn short where the cut went through
      const len = !last && sz > 0 ? L * (0.45 + rnd() * 0.25) : L;
      block(k, skin, [len, H, 0.05], [(L - len) / -2, 0, sz * W / 2], [sz * 0.12, 0, 0], 0.012);
      for (let i = 0; i < 6; i++) if (-L / 2 + 0.12 + i * 0.29 < -L / 2 + len) k.box('hull', [0.05, H + 0.05, 0.07], [-L / 2 + 0.12 + i * 0.29, 0, sz * (W / 2 + 0.03)], [sz * 0.12, 0, 0]);
      k.box('band', [len, 0.04, 0.06], [(L - len) / -2, H / 2 - 0.04, sz * (W / 2 + 0.03)], [sz * 0.12, 0, 0]);
    }
    for (const sx of [-1, 1]) block(k, skin, [0.05, H, W], [sx * L / 2, 0, 0], [0, 0, 0], 0.012);
    k.box('dark', [L - 0.1, 0.04, W - 0.08], [0, -H / 2 + 0.02, 0]);
    // its coupling, snapped
    k.cyl('pipe', 0.035, 0.035, 0.24 + rnd() * 0.2, [L / 2 + 0.2, -H / 2 - 0.08, 0], 'x', 8);
    if (last) {
      // the brakeman's cabin on its end, lit
      block(k, 'paint', [0.42, 0.42, 0.6], [-L / 2 - 0.24, 0.02, 0], [0, 0, 0], 0.02);
      windowRow(k, rnd, [-L / 2 - 0.4, 0.08, 0.305], [-L / 2 - 0.08, 0.08, 0.305], 3, [0.08, 0.07, 0.01], [0, 0, 0], 0);
      windowRow(k, rnd, [-L / 2 - 0.4, 0.08, -0.305], [-L / 2 - 0.08, 0.08, -0.305], 3, [0.08, 0.07, 0.01], [0, 0, 0], 0);
      lamp(k, 'orange', [-L / 2 - 0.24, 0.27, 0], 0.03);
    }
    const car = k.build(mats(), 0.05), x = -4.6 - c * 2.7;
    car.scale.setScalar(scale);
    car.position.set(x * scale, (rnd() - 0.5) * 5, (Math.sin(c * 1.4) * 1.1 + (rnd() - 0.5)) * scale);
    car.rotation.set(last ? 0.1 : (rnd() - 0.5) * 1.6, (rnd() - 0.5) * (last ? 0.4 : 1.5), last ? -0.05 : (rnd() - 0.5) * 0.9);
    if (!last) for (let i = 0; i < 2; i++) {
      const cut = new Mesh(new BoxGeometry(L * 0.8, 0.02, 0.02), SCAR);
      cut.position.set(-0.05, 0.1 - i * 0.2, -(W / 2 + 0.07));
      cut.rotation.z = 0.09;
      car.add(cut);
    }
    root.add(car);
    // what she carried, spilled down the line
    for (let i = 0; i < (last ? 0 : 3); i++) {
      const rock = scarredRock(rnd, 0.7 + rnd() * 1.3, c + i);
      rock.position.set((x + 1.2 + rnd() * 1.4) * scale, (rnd() - 0.5) * 4, (rnd() - 0.5) * 3.4 * scale);
      rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      root.add(rock);
    }
  }
  const bits = debris(rnd, 16, 5);
  bits.scale.setScalar(2.4);
  bits.position.set(-6 * scale, 0, 0);
  root.add(bits);
  return root;
}

/** Lights out on a built hull: every lit window, lamp and drive goes dark, as on a ship nobody has powered for years. */
function darken(g: Group): Group {
  const m = mats(), lit = new Set<Material>([m.win!, m.lamp!, m.nav!, m.orange!, m.drive!]);
  g.traverse((o) => { if (o instanceof Mesh && lit.has(o.material as Material)) o.material = m.window!; });
  return g;
}

/** Torn plating and a pod drifting off a hull: what broke away, in the hull's own units. */
function debris(rnd: () => number, n: number, spread: number): Group {
  const k = new Kit();
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = spread * (0.4 + rnd() * 0.8), sz = 0.15 + rnd() * 0.35;
    k.box(rnd() < 0.5 ? 'burnt' : 'paint', [sz, 0.02, sz * (0.5 + rnd())], [Math.cos(a) * d, (rnd() - 0.5) * spread * 0.3, Math.sin(a) * d], [rnd() * 3, rnd() * 3, rnd() * 3]);
  }
  // a lifeboat, still sealed: a stubby banded pod, cold
  k.cyl('primer', 0.16, 0.16, 0.5, [spread * 0.7, 0.1, spread * 0.35], 'x', 14);
  for (const x of [-0.15, 0.15]) k.ring('dark', 0.165, 0.02, [spread * 0.7 + x, 0.1, spread * 0.35], 'x', 14);
  k.cyl('dark', 0.1, 0.1, 0.04, [spread * 0.7 + 0.27, 0.1, spread * 0.35], 'x', 12);
  return k.build(mats(), 0);
}

/**
 * A passenger hull turned back at the gates on Severance night, and never home: the ferry's long body dark from end to end, rolled on
 * its side, one flank holed and scorched where the air went, plating and a sealed lifeboat drifting off it. One amber lamp still turns
 * over, slow, the way a distress beacon does when the cells are nearly gone. A history, not a threat: no red (brand v1.1).
 */
function severed(): Group {
  const rnd = seeded(53), root = new Group();
  const hull = darken(ferry());
  hull.rotation.set(0.55, 0, 0.12);
  root.add(hull);
  // the breach: scorched plates peeled open down one flank, ribs showing
  const k = new Kit();
  for (let i = 0; i < 6; i++) k.box(i % 2 ? 'burnt' : 'dark', [0.5 + rnd() * 0.4, 0.03, 0.4], [-1.2 + i * 0.35, 0.3 + (rnd() - 0.5) * 0.3, 0.62 + rnd() * 0.15], [rnd() * 0.6 - 0.3, rnd() * 0.4, 0.7 + rnd() * 0.5]);
  for (let i = 0; i < 5; i++) k.box('hull', [0.05, 0.9, 0.05], [-1.0 + i * 0.3, 0.1, 0.56]);
  const breach = k.build(mats(), 0.07);
  breach.scale.setScalar(2.3);
  hull.add(breach);
  breach.scale.setScalar(1);
  const bits = debris(rnd, 14, 4.2);
  bits.scale.setScalar(2.3);
  root.add(bits);
  // the beacon: one amber lamp, very slow, very dim
  const beacon = new Mesh(new BoxGeometry(0.22, 0.22, 0.22), new MeshBasicMaterial({ color: new Color(1.3, 0.75, 0.25), toneMapped: false, transparent: true, depthWrite: false }));
  beacon.position.set(2.4, 1.6, -0.3);
  hull.add(beacon);
  root.userData.tick = (t: number) => { (beacon.material as MeshBasicMaterial).opacity = (t % 5.5) < 0.35 ? 0.9 : 0.06; };
  return scaled(root, 2.6);
}

/**
 * The Drift: a loose line of old ships holding station together, nose to tail, patched with plates of every colour, their ports lit and
 * their drives turning over at idle. They have nowhere to land, so they never fully stop: a slow pulse runs through the drive glows.
 */
function convoy(): Group {
  const rnd = seeded(71), root = new Group(), drives: MeshBasicMaterial[] = [];
  const hulls: Array<[() => Group, number, number, number, number]> = [
    [ferry, 0, 0, 0, 1],
    [skiff, -9, 4.5, 0.6, 1.15],
    [ferry, -17, -2.5, -0.4, 0.85],
    [() => tug(rnd, 1.6), -24, 3.8, 0.3, 4.2],
    [skiff, 9.5, -3.6, -0.5, 1],
  ];
  for (const [make, x, z, y, k] of hulls) {
    const g = make();
    g.scale.multiplyScalar(k);
    g.position.set(x, y, z);
    g.rotation.set((rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.18, (rnd() - 0.5) * 0.08);
    // each its own drive glow, so the idle pulse runs down the line
    const own = (mats().drive as MeshBasicMaterial).clone();
    g.traverse((o) => { if (o instanceof Mesh && o.material === mats().drive) o.material = own; });
    drives.push(own);
    root.add(g);
  }
  // patches: primer and odd plates on the lead ferry's flank, where the years have been mended by hand
  const k = new Kit();
  for (let i = 0; i < 9; i++) k.box(rnd() < 0.5 ? 'primer' : 'band', [0.35 + rnd() * 0.3, 0.22 + rnd() * 0.2, 0.02], [-1.6 + rnd() * 3.2, (rnd() - 0.3) * 0.7, 0.6 + rnd() * 0.02]);
  const patches = k.build(mats(), 0);
  patches.scale.setScalar(2.3);
  root.add(patches);
  const base = (mats().drive as MeshBasicMaterial).color.clone();
  root.userData.tick = (t: number) => { drives.forEach((m, i) => m.color.copy(base).multiplyScalar(0.6 + 0.4 * Math.max(0, Math.sin(t * 0.8 - i * 0.9)))); };
  return scaled(root, 2.2);
}

/** Floodlights: a pale cone from a lamp down onto the rock, additive and faint, so the work face reads as lit from the rig. */
function flood(len: number, r: number): Mesh {
  const m = new Mesh(new CylinderGeometry(r * 0.08, r, len, 18, 1, true), new MeshBasicMaterial({ color: new Color(0.55, 0.5, 0.4), transparent: true, opacity: 0.07, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false, fog: false }));
  m.geometry.translate(0, -len / 2, 0);
  return m;
}

type RigState = 'lit' | 'burned' | 'eaten';

/**
 * A Kellern strip rig clamped to a moonlet, eating it down. The rock is big:
 * the cutters have taken its top flat; across it stands a lattice gantry with a habitation block, a crawler on the face, a conveyor down to a hopper barge. Lit (`lit`):
 * rows of windows like a city at night and floodlights on the face, and nobody to be seen. Burned: the same rig cold and scorched, its
 * gantry broken. Eaten: what is left after the moon is gone, a shell of rock round a frame that has nothing left to hold.
 */
function rig(state: RigState): Group {
  const rnd = seeded(state === 'lit' ? 113 : state === 'burned' ? 127 : 131), root = new Group();
  stone ??= lavaRock(1.35, 0, 0.15, undefined, false);
  const eaten = state === 'eaten', cold = state !== 'lit';
  // the moonlet: one big rock, flattened along the cut; eaten, it is a thin broken crust, split in pieces
  const R = eaten ? 18 : 32;
  const pieces = eaten ? 4 : 1;
  for (let i = 0; i < pieces; i++) {
    const body = new Mesh(rockGeometry(197 + i * 13 + (state === 'burned' ? 5 : 0), 10, 3, 0.45, 4, eaten ? [1, 0.4, 0.8] : [1.15, 0.7, 1]), stone);
    const a = (i / pieces) * Math.PI * 2;
    body.scale.setScalar(eaten ? R * (0.45 + rnd() * 0.25) : R);
    if (eaten) body.position.set(Math.cos(a) * R * 0.9, (rnd() - 0.5) * 6, Math.sin(a) * R * 0.9);
    // (whole, it keeps its flattened side up, so the cut face and the gantry sit on top of it)
    if (eaten) body.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); else body.rotation.set(0, rnd() * 3, 0);
    root.add(body);
  }
  // the frame is modelled at a tenth of its size and scaled up (FRAME), so its plating and wear read at the same grain as a hull's
  const FRAME = 10, r = R / FRAME;
  const k = new Kit(), hull = cold ? 'burnt' : 'hull', dark = cold ? 'burnt' : 'dark', pipe = cold ? 'burnt' : 'pipe';
  // the gantry: four lattice legs on the rock, a deck across them, braced; a habitation block on the deck, a smaller plant block
  const top = r * (eaten ? 0.9 : 0.95), half = r * 0.55, broken = new Set(state === 'burned' ? [1, 4, 6] : eaten ? [0, 3, 5, 7] : []);
  const legs: Array<[number, number]> = [[-half, -half * 0.6], [half, -half * 0.6], [-half, half * 0.6], [half, half * 0.6]];
  const deckY = top + 0.25, foot = top * 0.35;
  legs.forEach(([x, z], i) => {
    if (broken.has(i)) return;
    // a truss: four chords and zig-zag bracing between them, all the way down to the rock
    const w = 0.07;
    for (const [cx, cz] of [[-w, -w], [w, -w], [w, w], [-w, w]] as const) k.box(hull, [0.025, deckY - foot, 0.025], [x + cx, (deckY + foot) / 2, z + cz]);
    const n = 7, step = (deckY - foot) / n;
    for (let j = 0; j < n; j++) {
      const y0 = foot + j * step, y1 = y0 + step, s = j % 2 ? 1 : -1;
      k.pipeTo(pipe, [x - w, y0, z + s * w], [x + w, y1, z + s * w], 0.008, 4);
      k.pipeTo(pipe, [x + s * w, y0, z - w], [x + s * w, y1, z + w], 0.008, 4);
    }
    block(k, dark, [0.26, 0.06, 0.26], [x, foot, z], [0, 0, 0], 0.01);
  });
  for (let i = 0; i < 8; i++) {
    if (broken.has(i)) continue;
    const [ax, az] = legs[i % 4]!, [bx, bz] = legs[(i + 1) % 4]!, y = i < 4 ? deckY - 0.05 : foot + (deckY - foot) * 0.5;
    k.pipeTo(pipe, [ax, y, az], [bx, y, bz], 0.022, 6);
    if (i < 4) k.pipeTo(pipe, [ax, foot + 0.1, az], [bx, deckY - 0.1, bz], 0.014, 5);
  }
  // the deck: plated, with a rail of lamps, greebles of plant along it
  block(k, dark, [half * 2.3, 0.08, half * 1.5], [0, deckY, 0], [0, 0, 0], 0.012);
  for (let i = 0; i < 6; i++) block(k, hull, [half * 0.34, 0.012, half * 1.4], [-half * 0.95 + i * half * 0.38, deckY + 0.045, 0], [0, 0, 0], 0.004);
  if (!eaten) k.greebles(hull, rnd, -half * 1.05, -half * 0.1, -half * 0.65, half * 0.65, deckY + 0.05, 16, 0.09);
  const hab = eaten ? null : [half * 0.4, deckY + 0.33, -half * 0.25] as [number, number, number];
  if (hab) {
    block(k, cold ? 'burnt' : 'paint', [half * 1.0, 0.58, half * 0.62], hab, [0, 0, 0], 0.02);
    block(k, cold ? 'burnt' : 'band', [half * 1.04, 0.05, half * 0.66], [hab[0], hab[1] + 0.12, hab[2]], [0, 0, 0], 0.008);
    block(k, cold ? 'burnt' : 'primer', [half * 0.36, 0.3, half * 0.4], [-half * 0.45, deckY + 0.2, half * 0.42], [0, 0, 0], 0.015);
    // a mast and dish, the rig's lamp on top
    k.cyl(pipe, 0.012, 0.012, 0.6, [hab[0] + half * 0.3, hab[1] + 0.58, hab[2]], 'y', 6);
    k.cyl(hull, 0.12, 0.02, 0.04, [hab[0] - half * 0.25, hab[1] + 0.33, hab[2]], 'y', 14);
  }
  // the conveyor: a boxed run from the deck down to a hopper barge standing off the rock, braced as it goes
  const hx = r * 1.55, hz = r * 0.4, hy = top * 0.2;
  if (!eaten) {
    k.pipeTo(hull, [half, deckY, 0], [hx, hy + 0.12, hz], 0.045, 4);
    for (let j = 1; j < 5; j++) { const u = j / 5; k.ring(pipe, 0.06, 0.01, [half + (hx - half) * u, deckY + (hy + 0.12 - deckY) * u, hz * u], 'x', 8); }
    block(k, cold ? 'burnt' : 'primer', [0.62, 0.34, 0.4], [hx + 0.2, hy - 0.08, hz], [0, 0.3, 0], 0.02);
    block(k, 'dark', [0.54, 0.04, 0.34], [hx + 0.2, hy + 0.1, hz], [0, 0.3, 0], 0.006);
    // a crawler on the face, its cutter head down in the rock
    block(k, hull, [0.42, 0.18, 0.26], [-r * 0.25, r * 0.62 + 0.12, r * 0.15], [0, 0.4, 0], 0.015);
    k.cyl('dark', 0.11, 0.11, 0.28, [-r * 0.25 + 0.24, r * 0.62 + 0.08, r * 0.15], 'z', 12);
  }
  // burned: scorched plates hanging off the deck and the block
  if (state === 'burned') for (let i = 0; i < 10; i++) k.box('burnt', [0.14 + rnd() * 0.12, 0.008, 0.1 + rnd() * 0.1], [(rnd() - 0.5) * half * 2, deckY - rnd() * 0.6, half * 0.75 + rnd() * 0.1], [rnd() * 1.2, rnd(), rnd() * 1.2]);
  const frame = k.build(mats(), 0.04);
  frame.scale.setScalar(FRAME);
  root.add(frame);
  if (state === 'lit' && hab) {
    // the windows: four rows on the block, most lit, a few dark, like a city where no one is awake
    const w = new Kit(), wx = half * 0.46, wz = half * 0.315;
    for (const [y, dk] of [[0.16, 0.15], [0.04, 0.2], [-0.08, 0.3], [-0.2, 0.25]] as const) for (const sz of [-1, 1]) windowRow(w, rnd, [hab[0] - wx, hab[1] + y, hab[2] + sz * wz], [hab[0] + wx, hab[1] + y, hab[2] + sz * wz], 22, [0.022, 0.03, 0.006], [0, 0, 0], dk);
    for (let i = 0; i < 12; i++) lamp(w, 'lamp', [-half * 1.1 + (i / 11) * half * 2.2, deckY + 0.06, half * 0.74], 0.012);
    lamp(w, 'orange', [hx + 0.2, hy + 0.14, hz], 0.02);
    lamp(w, 'orange', [hab[0] + half * 0.3, hab[1] + 0.9, hab[2]], 0.02);
    const lit = w.build(mats(), 0);
    lit.scale.setScalar(FRAME);
    root.add(lit);
    // floods from the deck onto the cut face
    for (const [x, z] of [[-half * 0.6, 0], [half * 0.3, half * 0.3], [0, -half * 0.5]] as const) {
      const f = flood((deckY - r * 0.62) * FRAME, 7);
      f.position.set(x * FRAME, deckY * FRAME, z * FRAME);
      f.rotation.z = (rnd() - 0.5) * 0.4;
      root.add(f);
    }
  }
  // the hulk turns very slowly where it hangs
  root.userData.tick = (t: number) => { root.rotation.y = t * 0.003; };
  return root;
}

/**
 * Custody's net: a line of buoys strung across a lane, a cable sagging between each, their cold lamps blinking in sequence down the
 * line, and from the middle buoy a faint scan that sweeps round. Pale steel white, never red: it is watching, not shooting.
 */
function net(): Group {
  const k = new Kit(), rnd = seeded(89), n = 9, gap = 26;
  const lamps: Mesh[] = [];
  const lampMat = new MeshBasicMaterial({ color: new Color(1.5, 1.7, 1.9), toneMapped: false, transparent: true, depthWrite: false });
  const root = new Group();
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * gap, y = Math.sin(i * 1.3) * 0.8;
    // the buoy: a banded drum on a spar, a dish, fins
    k.cyl('dark', 0.9, 0.9, 2.2, [x, y, 0], 'y', 16);
    k.ring('pipe', 0.92, 0.12, [x, y + 0.6, 0], 'y', 18);
    k.ring('pipe', 0.92, 0.12, [x, y - 0.6, 0], 'y', 18);
    k.cyl('paint', 0.95, 0.95, 0.35, [x, y, 0], 'y', 16);
    k.cyl('pipe', 0.08, 0.08, 2.6, [x, y + 2.3, 0], 'y', 6);
    k.cyl('hull', 0.7, 0.1, 0.25, [x, y + 1.5, 0], 'y', 14);
    for (let f = 0; f < 3; f++) { const a = (f / 3) * Math.PI * 2 + rnd(); k.box('hull', [0.08, 1.2, 0.7], [x + Math.cos(a) * 0.95, y - 0.9, Math.sin(a) * 0.95], [0, -a, 0]); }
    const l = new Mesh(new BoxGeometry(0.35, 0.35, 0.35), lampMat.clone());
    l.position.set(x, y + 3.7, 0);
    lamps.push(l); root.add(l);
    // the cable to the next one, sagging
    if (i < n - 1) {
      const x1 = x + gap, y1 = Math.sin((i + 1) * 1.3) * 0.8, mid: [number, number, number] = [x + gap / 2, (y + y1) / 2 - 2.2, 0];
      k.pipeTo('pipe', [x + 0.9, y + 0.6, 0], mid, 0.07, 4); k.pipeTo('pipe', mid, [x1 - 0.9, y1 + 0.6, 0], 0.07, 4);
    }
  }
  root.add(k.build(mats(), 0.08));
  // the scan: a long thin blade of pale light turning round the middle buoy, just above the plane
  const scan = new Mesh(new BoxGeometry(140, 0.05, 1.6), new MeshBasicMaterial({ color: new Color(0.5, 0.75, 0.85), transparent: true, opacity: 0.12, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  scan.geometry.translate(70, 0, 0);
  scan.position.set(0, 1.2, 0);
  root.add(scan);
  root.userData.tick = (t: number) => {
    scan.rotation.y = t * 0.35;
    // a light runs down the line and back, one buoy at a time
    const at = Math.abs(((t * 2.2) % (2 * (n - 1))) - (n - 1));
    lamps.forEach((m, i) => { (m.material as MeshBasicMaterial).opacity = Math.abs(i - at) < 0.6 ? 1 : 0.18; });
  };
  return root;
}

const SIGHTS: Record<SightLook, () => Group> = { gutted, raided, severed, convoy, rig: () => rig('lit'), burned: () => rig('burned'), moot, eaten: () => rig('eaten'), net, train, chorus, lamp: tollLight };
/** How far below the flight plane each sight hangs: hulls on it, the rigs well under it so she flies over their gantries. */
const SIGHT_Y: Record<SightLook, number> = { gutted: -1.5, raided: -1.5, severed: -4, convoy: -2, rig: -46, burned: -46, moot: 0, eaten: -30, net: -2.5, train: -3, chorus: -1, lamp: -0.5 };

/** A hub system's sights, built once each and placed where the breakout says (render/sector.ts updates it). */
export class SightView {
  private readonly built = new Map<string, Group>();
  private time = 0;

  constructor(private readonly scene: Scene) {}

  update(world: World, dt: number): void {
    this.time += dt;
    const list = world.bk?.sights ?? [];
    for (const [id, g] of this.built) g.visible = list.some((s) => s.id === id);
    for (const s of list) {
      let g = this.built.get(s.id);
      if (!g) { g = SIGHTS[s.look](); this.built.set(s.id, g); this.scene.add(g); }
      g.position.set(s.x, SIGHT_Y[s.look] + 0.2 * Math.sin(this.time * 0.3), s.z);
      g.rotation.y = s.rot + this.time * 0.004;
      (g.userData.tick as ((t: number) => void) | undefined)?.(this.time);
      // a light: on once its flag is, and each in a row of them a beat behind the one before, so they run toward the gate
      if (s.lit) (g.userData.light as ((on: boolean, t: number, dt: number) => void) | undefined)?.(world.flags.has(s.lit), this.time - list.filter((x) => x.lit).indexOf(s) * 0.55, dt);
    }
  }
}

// (Oren's lights are the hub's own sights, SightView: the place she is sent to is only the ring round one)
const BUILD: Record<PlaceLook, () => Group> = { skiff, ferry, wreck, canister, buoy, relay, picket, lamp: () => new Group() };

export class PlaceView {
  private readonly root = new Group();
  private readonly looks = new Map<PlaceLook, Group>();
  /** The hull that came alongside, after the meeting (World.escort): its own copy, so the next place can show beside it. */
  private readonly escorts = new Map<PlaceLook, Group>();
  /** Set pieces she has reached (World.spentPlaces): each its own copy, left where it stood. */
  private readonly spent = new Map<string, Group>();
  /** A hull working at a set piece (StoryPlaceDef.crew: Dov's tug at the Aster), with its cutting torch. */
  private crewG: Group | null = null;
  private crewLook: PlaceLook | null = null;
  private readonly torch = new Mesh(new CylinderGeometry(0.07, 0.07, 0.07, 8), new MeshBasicMaterial({ color: new Color(1.6, 2.1, 2.6), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  private readonly ring: Mesh;
  private readonly fill: Mesh;
  private readonly beacon: Mesh;
  private time = 0;
  private shown = '';
  private ringR = 0;
  private fillAt = -1;

  constructor(private readonly scene: Scene) {
    this.root.visible = false;
    const flat = (opacity: number) => {
      const m = new Mesh(new RingGeometry(0.9, 1, 64), new MeshBasicMaterial({ color: TEAL.clone(), transparent: true, opacity, side: DoubleSide, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.35;
      return m;
    };
    // the ring and, inside it, the part of the hold already done (a thin arc that grows round)
    this.ring = flat(0.14);
    this.fill = flat(0.4);
    this.beacon = new Mesh(new CylinderGeometry(0.08, 0.08, 0.14, 8), new MeshBasicMaterial({ color: BEACON.clone(), transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    this.root.add(this.ring, this.fill, this.beacon);
    scene.add(this.root);
  }

  private look(l: PlaceLook): Group {
    let g = this.looks.get(l);
    if (!g) { g = BUILD[l](); this.looks.set(l, g); this.root.add(g); }
    return g;
  }

  /** The hull alongside after its meeting: it flies with her, then peels away nose first. */
  private escort(world: World, dt: number): void {
    const e = world.escort;
    for (const [l, g] of this.escorts) g.visible = !!e && l === e.look;
    if (!e) return;
    let g = this.escorts.get(e.look);
    if (!g) { g = BUILD[e.look](); this.escorts.set(e.look, g); this.scene.add(g); }
    g.visible = true;
    g.position.set(e.x, 0.15 * Math.sin(this.time * 0.6), e.z);
    if (Math.hypot(e.vx, e.vz) > 0.5) {
      const h = Math.atan2(-e.vz, e.vx), d = Math.atan2(Math.sin(h - g.rotation.y), Math.cos(h - g.rotation.y));
      g.rotation.y += d * Math.min(1, dt * 3);
    }
  }

  /**
   * The set pieces she has reached stay in the sky (owner, 17 December 2026): the same hull or rig, adrift as before, with no ring and no
   * beacon; a wreck whose recorder has been taken loses its one lit lamp. One that stands where the live place stands gives way to it.
   */
  private spentOnes(world: World): void {
    const list = world.spentPlaces, sp = world.storyPlace;
    for (const [id, g] of this.spent) if (!list.some((p) => p.id === id)) { this.scene.remove(g); this.spent.delete(id); }
    for (const p of list) {
      let g = this.spent.get(p.id);
      if (!g) {
        g = BUILD[p.look]();
        if (p.look === 'wreck') { const lit = mats().orange; g.traverse((o) => { if (o instanceof Mesh && o.material === lit) o.visible = false; }); }
        g.rotation.y = (p.id.length * 1.7) % (Math.PI * 2);
        this.spent.set(p.id, g);
        this.scene.add(g);
      }
      g.visible = !(sp && sp.def.look === p.look && Math.hypot(sp.x - p.x, sp.z - p.z) < 4);
      g.position.set(p.x, 0.15 * Math.sin(this.time * 0.6), p.z);
      g.rotation.z = 0.04 * Math.sin(this.time * 0.4);
      (g.userData.tick as ((t: number) => void) | undefined)?.(this.time);
    }
  }

  /**
   * The hull that works a set piece (owner, 17 December 2026: Dov's card says "a salvage tug · one cutting arm"): from the moment its step is
   * shown it stands off the wreck, nose in; while she holds there its torch flickers at the hull; after, it stays, torch out.
   */
  private crew(world: World): void {
    const sp = world.storyPlace;
    const def = STORY_PLACES.find((p) => p.crew && world.flags.has(p.show ?? p.done) && (sp?.def.id === p.id || world.spentPlaces.some((s) => s.id === (p.as ?? p.id))));
    const at = !def ? null : sp && (sp.def.as ?? sp.def.id) === (def.as ?? def.id) ? sp : world.spentPlaces.find((s) => s.id === (def.as ?? def.id));
    if (!def || !at) { if (this.crewG) this.crewG.visible = false; return; }
    if (this.crewLook !== def.crew) {
      if (this.crewG) this.scene.remove(this.crewG);
      this.crewLook = def.crew!;
      this.crewG = BUILD[def.crew!]();
      // the cutting arm off the nose, and its torch at the tip
      const arm = new Mesh(new BoxGeometry(1.1, 0.05, 0.05), mats().dark);
      arm.position.set(1.7, 0.15, 0);
      this.torch.position.set(2.3, 0.15, 0);
      this.crewG.add(arm, this.torch);
      this.scene.add(this.crewG);
    }
    const g = this.crewG!;
    g.visible = true;
    // off the wreck's starboard quarter, nose toward it
    const ox = 4.6, oz = 3.2;
    g.position.set(at.x + ox, 0.2 + 0.1 * Math.sin(this.time * 0.7), at.z + oz);
    g.rotation.y = Math.atan2(oz, -ox);
    const cutting = sp?.def.id === def.id;
    this.torch.visible = cutting && Math.sin(this.time * 37) + Math.sin(this.time * 23) > -0.6;
  }

  update(world: World, dt: number): void {
    this.escort(world, dt);
    this.spentOnes(world);
    this.crew(world);
    const sp = world.storyPlace;
    if (!sp) { this.root.visible = false; this.shown = ''; this.time += dt; return; }
    this.time += dt;
    this.root.visible = true;
    this.root.position.set(sp.x, 0, sp.z);
    const g = this.look(sp.def.look);
    for (const [l, m] of this.looks) m.visible = l === sp.def.look;
    if (this.shown !== sp.def.id) {
      this.shown = sp.def.id;
      // each place sits at its own angle, so two of the same look never read as one; a hull coming to her starts nose toward her
      g.rotation.y = sp.heading !== undefined ? Math.atan2(sp.z - world.ship.z, world.ship.x - sp.x) : ((sp.def.as ?? sp.def.id).length * 1.7) % (Math.PI * 2);
    }
    // a set piece's own motion: charges blinking, a light running round a ring, shards turning
    (g.userData.tick as ((t: number) => void) | undefined)?.(this.time);
    // a hull coming alongside flies nose first (sim/places.ts stepMeet): it turns toward where it is going
    if (sp.heading !== undefined) {
      const d = Math.atan2(Math.sin(sp.heading - g.rotation.y), Math.cos(sp.heading - g.rotation.y));
      g.rotation.y += d * Math.min(1, dt * 4);
    }
    // a slow drift, so a dead hull still reads as adrift
    g.position.y = 0.15 * Math.sin(this.time * 0.6);
    g.rotation.z = 0.04 * Math.sin(this.time * 0.4);
    const pickup = 'pickup' in sp.def.act;
    // a hairline ring close round the thing itself (not the hold's full reach, which would cut under the camera): it says "here",
    // and fills as she holds; the HUD counts the seconds
    const r = SNUG[sp.def.look];
    if (this.ringR !== r) {
      this.ringR = r;
      this.ring.geometry.dispose();
      this.ring.geometry = new RingGeometry(r - RING_W, r, 96);
      this.fillAt = -1;
    }
    (this.ring.material as MeshBasicMaterial).opacity = 0.1 + 0.05 * Math.sin(this.time * 1.6);
    // the hold fills a second hairline just inside it: an arc that grows round as she holds
    const held = sp.held;
    this.fill.visible = !pickup && held > 0.01;
    if (this.fill.visible && Math.abs(this.fillAt - held) > 0.01) {
      this.fillAt = held;
      this.fill.geometry.dispose();
      this.fill.geometry = new RingGeometry(r - RING_W * 3, r - RING_W * 1.6, 96, 1, Math.PI / 2, held * Math.PI * 2);
    }
    // a hull carries its own lamps now; only a pickup gets the slow beacon over it
    this.beacon.visible = pickup;
    this.beacon.position.set(0, 1.3, 0);
    (this.beacon.material as MeshBasicMaterial).opacity = Math.sin(this.time * 3.1) > 0.4 ? 1 : 0.18;
  }

  /** A place is done: a pickup comes aboard with a small teal flash; a hold ends with a soft pulse. */
  done(x: number, z: number, pickup: boolean, fx: Effects): void {
    fx.flash(x, 0.4, z, pickup ? 1.4 : 2.4, [0.6, 2.2, 2.4], 0.14);
    if (pickup) fx.burst(x, 0.4, z, 10, [0.5, 1.8, 2], 5, 0.12, 0.35);
  }

  dispose(): void { this.scene.remove(this.root); for (const g of this.escorts.values()) this.scene.remove(g); for (const g of this.spent.values()) this.scene.remove(g); if (this.crewG) this.scene.remove(this.crewG); }
}
