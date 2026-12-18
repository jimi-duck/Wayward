import {
  AdditiveBlending, BufferAttribute, CanvasTexture, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Matrix4, PlaneGeometry, Quaternion, SphereGeometry, Vector3, Sprite, SpriteMaterial, SRGBColorSpace,
  type BufferGeometry, type Material, type Object3D, type Texture,
} from 'three';
import { Kit, metal, seeded, type V3 } from './kit';
import { scratchMark } from './covenant';
import { lavaRock, rockGeometry, ROCK_BIO } from './rocks';
import { coralGeometry, fungusGeometry, overgrowth, pod, vine } from './growth';
import { parkedHull } from './enemies';
import { cable, crate, lump, materials, stoneOf, stripes, strut, tank, truss, windowMaterial } from './breakout';
import { GUILD_SKIFFS, GUILD_TENTS, HOLDFAST_ROCK, KELLERN_ARCH, PORT_TANKS } from '../sim/solids';
import type { PortStyle } from '../sim/site';

// ── the depots, one per holder ─────────────────────────────────────────────
// A port is the place a holder lives, so each holder builds its own: Frontier
// Supply's yellow fuel depot, Kellern's white company tower and checkpoint
// arch, the Gutter's port in a gutted freighter under a salvage crane, a
// Holdfast hub dug into a rock with greenhouse domes and flak turrets, and the
// Dust Traders' raft of coloured tents strung with lanterns. Each carries its
// name on a lit board and its own paint, lamps and light pools, read from the
// chase camera above: roofs and decks carry most of the detail.
//
// Every depot shares one footprint the sim knows (sim/solids.ts): the hub at
// the middle, the berth 18 units off at local (-17, 6) between two docking
// arms, and the holder's own parts where the solids say. Units are metres.

const TAU = Math.PI * 2;
/** The berth in the depot's own frame: the arms reach out to straddle it. */
const BERTH = { x: -17, z: 6 } as const;

/** What a holder paints and lights its port with. Never red: red is the threat's colour. */
interface Livery {
  hull: number; trim: number; accent: number; deck: number;
  /** Window light, and the colour of edge and strip lights. */
  win: Color; strip: Color;
  /** The name board: its face and its letters, and whether it is neon on a dark board (lit letters) or a lit board. */
  board: string; ink: string; neon: boolean;
  /** A painted plate lit by the star and its own lamps, not a lit board; and the depot's lamps, windows and sodium held under the bloom line. */
  shaded?: boolean;
}

const LIVERY: Record<PortStyle, Livery> = {
  // dark gunmetal and oiled steel, a weathered amber-yellow kept for hazards and guides, every glow under the bloom line
  frontier: { hull: 0x24272c, trim: 0x16181b, accent: 0xd99818, deck: 0x1c1e22, win: new Color(0.45, 0.38, 0.22), strip: new Color(0.55, 0.42, 0.15), board: '#181a1d', ink: '#c9c2b0', neon: false, shaded: true },
  kellern: { hull: 0x4e5a68, trim: 0x1c2738, accent: 0x34557f, deck: 0x363e48, win: new Color(0.42, 0.52, 0.62), strip: new Color(0.12, 0.5, 0.6), board: '#a9b2bd', ink: '#1c2a3d', neon: false, shaded: true },
  gutter: { hull: 0x70492f, trim: 0x2c2724, accent: 0x4c7464, deck: 0x463d35, win: new Color(0.78, 0.42, 0.17), strip: new Color(0.75, 0.38, 0.12), board: '#101615', ink: '#5ee6d4', neon: true, shaded: true },
  holdfast: { hull: 0x6a5b42, trim: 0x2e2d27, accent: 0x6e7c48, deck: 0x4a4338, win: new Color(0.72, 0.5, 0.27), strip: new Color(0.25, 0.56, 0.25), board: '#1b1a16', ink: '#f2e3bf', neon: true, shaded: true },
  guild: { hull: 0x3e7174, trim: 0x2a2a31, accent: 0xd49a2e, deck: 0x5e4a38, win: new Color(0.75, 0.52, 0.25), strip: new Color(0.72, 0.47, 0.16), board: '#1a140c', ink: '#f0b24a', neon: true, shaded: true },
};

/** The guild's tent cloths, and the Gutter's patch plates: a few colours each, all muted. */
const CLOTH = [0xd49a2e, 0x3f8f8a, 0x6e4c78, 0xd6cdb4];
const PATCH = [0x4c7464, 0x4b5d74, 0x8a6a3e, 0x5c5048];

let cloths: Record<string, Material> | null = null;
/** The traders' cloths as materials c0..c3, for the Dust Market's awnings too. */
export function clothMats(): Record<string, Material> {
  return (cloths ??= Object.fromEntries(CLOTH.map((c, i) => [`c${i}`, metal({ tint: c, roughness: 0.85, metalness: 0.02, painted: true, worn: 0.25, scale: 0.6 })])));
}

const liveryMats = new Map<PortStyle, Record<string, Material>>();
function matsOf(st: PortStyle): Record<string, Material> {
  let m = liveryMats.get(st);
  if (m) return m;
  const L = LIVERY[st];
  m = {
    ...materials(),
    hull: metal({ tint: L.hull, roughness: 0.58, metalness: 0.3, painted: !L.shaded, worn: L.shaded ? 0.12 : 0.3, scale: L.shaded ? 1.6 : 0.8 }),
    trim: metal({ tint: L.trim, roughness: 0.5, metalness: 0.65, scale: 1.2 }),
    accent: metal({ tint: L.accent, roughness: 0.55, metalness: 0.1, painted: true, worn: 0.45 }),
    paint: metal({ tint: L.accent, roughness: 0.6, metalness: 0.08, painted: true, worn: L.shaded ? 0.5 : 0.35 }),
    deck: metal({ tint: L.deck, roughness: 0.82, metalness: 0.3, scale: 1.4, bump: 0.006 }),
    glass: new MeshStandardMaterial({ color: 0x0b1418, roughness: 0.1, metalness: 0.85, envMapIntensity: 1.8 }),
    cool: new MeshBasicMaterial({ color: L.win, toneMapped: false, fog: false }),
    edge: new MeshBasicMaterial({ color: L.strip, toneMapped: false, fog: false }),
    // greenhouse glass: dark, catching the sky like the bridge glass, with the plants under their lamps a dim green
    // behind it (was a flat lit mint that read as a toy)
    green: new MeshStandardMaterial({ color: 0x0a140d, roughness: 0.12, metalness: 0.7, envMapIntensity: 1.6, emissive: new Color(0.016, 0.042, 0.014) }),
    stone: stoneOf(),
    // oxidised bronze for the fuel spheres; docking pips, teal for the way in and amber for the joints, never HDR
    bronze: metal({ tint: 0x6e5532, roughness: 0.42, metalness: 0.65, worn: 0.5 }),
    pipT: new MeshBasicMaterial({ color: new Color(0.16, 0.42, 0.46), toneMapped: false, fog: false }),
    pipA: new MeshBasicMaterial({ color: new Color(0.45, 0.32, 0.1), toneMapped: false, fog: false }),
    ...(L.shaded ? {
      lamp: new MeshBasicMaterial({ color: new Color(0.78, 0.62, 0.4), toneMapped: false, fog: false }),
      amber: new MeshBasicMaterial({ color: new Color(0.6, 0.4, 0.12), toneMapped: false, fog: false }),
      win: new MeshBasicMaterial({ color: L.win, toneMapped: false, fog: false }),
      // the runway and ring markers: a quiet teal, information, never a glow
      edge: new MeshBasicMaterial({ color: new Color(0.16, 0.48, 0.52), toneMapped: false, fog: false }),
    } : {}),
    ...clothMats(),
    ...Object.fromEntries(PATCH.map((c, i) => [`p${i}`, metal({ tint: c, roughness: 0.62, metalness: 0.35, painted: true, worn: 0.6 })])),
  };
  liveryMats.set(st, m);
  return m;
}

/** What moves on a depot: parts that turn, strobes that blink, a neon that stutters. BreakoutView drives it. */
export interface StationAnim {
  spin: Array<{ o: Object3D; w: number }>;
  strobe: MeshBasicMaterial;
  neon: MeshBasicMaterial | null;
  neonBase: Color;
  /** Small craft working the depot: each flies a slow loop round it at its own height and pace. */
  craft: Array<{ o: Object3D; r: number; h: number; w: number; ph: number }>;
}

// ── shared parts ───────────────────────────────────────────────────────────

/** A soft pool of light on a deck, seen from above: the lamps' throw, so a lit station reads as worked. */
let poolTex: Texture | null = null;
function poolTexture(): Texture {
  if (poolTex) return poolTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  poolTex = new CanvasTexture(c);
  return poolTex;
}
const poolGeo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export function pools(g: Group, color: Color, at: Array<[number, number, number, number]>, strength = 0.22): void {
  if (typeof document === 'undefined') return;
  const m = new MeshBasicMaterial({ map: poolTexture(), color: color.clone().multiplyScalar(strength), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  for (const [x, y, z, r] of at) {
    const p = new Mesh(poolGeo, m);
    p.position.set(x, y, z);
    p.scale.set(r * 2, 1, r * 2);
    p.renderOrder = 1;
    g.add(p);
  }
}

/** White anti-collision strobes on the high points, sharing one material so they blink together. */
const strobeGeo = new SphereGeometry(0.22, 8, 6);
function strobes(g: Group, m: MeshBasicMaterial, at: V3[]): void {
  for (const p of at) { const s = new Mesh(strobeGeo, m); s.position.set(...p); g.add(s); }
}

/** The holder's name on a lit board: two faces back to back, so it reads from either side, leaning back to be read from above. */
function nameBoard(name: string, L: Livery, w: number, mark = false): { g: Group; mat: MeshBasicMaterial | MeshStandardMaterial } {
  const g = new Group();
  // a shaded board is a painted plate: the star and the lamps over it light it, with a faint self-light so it reads in shadow
  const mat = L.shaded
    ? new MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.2, emissive: new Color(0.1, 0.1, 0.1) })
    : new MeshBasicMaterial({ color: new Color(1, 1, 1).multiplyScalar(L.neon ? 1.25 : 0.95), toneMapped: false, fog: false });
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 192;
    const draw = (): void => {
      const x = c.getContext('2d')!;
      x.fillStyle = L.board; x.fillRect(0, 0, 1024, 192);
      x.strokeStyle = L.neon ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.35)'; x.lineWidth = 8; x.strokeRect(10, 10, 1004, 172);
      const text = name.toUpperCase();
      let size = 124;
      x.font = `600 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      try { (x as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '6px'; } catch { /* older canvas: no spacing */ }
      while (x.measureText(text).width > (mark ? 820 : 930) && size > 40) { size -= 6; x.font = `600 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`; }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      if (L.neon) { x.shadowColor = L.ink; x.shadowBlur = 22; }
      x.fillStyle = L.ink; x.fillText(text, mark ? 470 : 512, 100);
      x.shadowBlur = 0;
      // somebody has scratched the rebels' mark into the plate's corner (docs/LORE.md): not on the company's own docks
      if (mark) scratchMark(x, 950, 98, 36, L.neon ? 'rgba(244,236,218,0.55)' : 'rgba(20,18,16,0.6)', seeded(name.length * 31 + 7));
      if (mat.map) mat.map.needsUpdate = true;
    };
    draw();
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    mat.map = tex;
    if (mat instanceof MeshStandardMaterial) mat.emissiveMap = tex;
    void document.fonts?.ready.then(draw);
  }
  const h = w * (192 / 1024);
  const face = new PlaneGeometry(w, h);
  const front = new Mesh(face, mat), back = new Mesh(face, mat);
  front.position.z = 0.09; back.position.z = -0.09; back.rotation.y = Math.PI;
  g.add(front, back);
  const k = new Kit();
  k.box('trim', [w + 0.5, h + 0.5, 0.14], [0, 0, 0]);
  k.box('trim', [0.3, h + 3, 0.1], [-w * 0.35, -1.5, 0]);
  k.box('trim', [0.3, h + 3, 0.1], [w * 0.35, -1.5, 0]);
  g.add(k.build({ trim: materials().dark! }));
  return { g, mat };
}

/** The two docking arms reaching from the hub to the berth: clamps, fenders, edge lamps along them, hazard bands at the tips. */
function arms(k: Kit, x0: number): void {
  // the neck: a cross beam at the hub's edge carrying both arms, braced back to the hub
  k.box('trim', [1.4, 0.9, 9.4], [x0, -0.2, BERTH.z]);
  k.box('hull', [x0 < -6.5 ? 2.4 : 1.6, 1.2, 2.4], [x0 + 1.0, -0.2, 2.6]);
  strut(k, 'trim', [x0, -0.6, BERTH.z + 3.2], [x0 + 3.5, -0.6, 3.5], 0.14, 5);
  for (const s of [-1, 1]) {
    const z = BERTH.z + s * 3.2, len = x0 - (BERTH.x - 3.5), mid = (x0 + BERTH.x - 3.5) / 2;
    k.box('trim', [len, 0.7, 1.0], [mid, -0.2, z]);
    k.box('deck', [len - 0.6, 0.12, 0.8], [mid, 0.2, z]);
    k.box('hull', [1.6, 1.0, 1.6], [BERTH.x - 3, -0.2, z]);
    k.box('paint', [0.5, 1.8, 0.5], [BERTH.x - 2, 0.9, z]);
    for (const d of [-1, 1]) { strut(k, 'trim', [BERTH.x - 3.6, -0.2, z - s * 0.7 + d * 0.4], [BERTH.x - 4.6, 0.1, z - s * 1.1 + d * 0.4], 0.12, 5); }
    stripes(k, BERTH.x - 1, 0.28, z, 'x', 6, 0.7, 5);
    for (let j = 0; j < 6; j++) k.box('edge', [0.22, 0.1, 0.22], [x0 - 1.5 - j * ((len - 3) / 5), 0.32, z - s * 0.42]);
    truss(k, [BERTH.x - 2, -1.2, z], [x0, -1.2, z], 0.9, 8);
  }
  for (let i = 0; i < 4; i++) { const x = BERTH.x - 1 + i * ((x0 - BERTH.x) / 4); strut(k, 'trim', [x, -1.2, BERTH.z - 3.2], [x, -1.2, BERTH.z + 3.2], 0.08, 4); }
}

/** A band of window lights round a polygon face, `n` sided, at radius r (to the face) and height y. */
function polyWindows(k: Kit, rnd: () => number, key: string, sides: number, r: number, y: number, per: number, size: [number, number], skip = 0.2): void {
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) / sides) * TAU, ca = Math.cos(a), sa = Math.sin(a), half = r * Math.tan(Math.PI / sides) * 0.8;
    for (let j = 0; j < per; j++) {
      if (rnd() < skip) continue;
      const t = per > 1 ? -half + (2 * half * j) / (per - 1) : 0;
      k.box(key, [0.08, size[1], size[0]], [ca * (r + 0.03) - sa * t, y, sa * (r + 0.03) + ca * t], [0, -a, 0]);
    }
  }
}

// ── Frontier Supply: the yellow fuel depot ────────────────────────────────

/** A square box girder from a to b, `w` across: four chords and a zigzag brace down each face. Points any way. */
function girder(k: Kit, a: V3, b: V3, w: number, bays: number, chord = 'trim', r = 0.09): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  const tx = dx / len, ty = dy / len, tz = dz / len;
  // u lies level where it can; v is the third axis
  let ux = 1, uz = 0;
  if (Math.abs(ty) <= 0.9) { const l = Math.hypot(tx, tz); ux = -tz / l; uz = tx / l; }
  const vx = ty * uz, vy = tz * ux - tx * uz, vz = -ty * ux;
  const h = w / 2, C: Array<[number, number]> = [[-h, -h], [h, -h], [h, h], [-h, h]];
  const at = (t: number, c: [number, number]): V3 => [a[0] + dx * t + ux * c[0] + vx * c[1], a[1] + dy * t + vy * c[1], a[2] + dz * t + uz * c[0] + vz * c[1]];
  for (const c of C) strut(k, chord, at(0, c), at(1, c), r, 4);
  for (let f = 0; f < 4; f++) {
    const c0 = C[f]!, c1 = C[(f + 1) % 4]!;
    for (let i = 0; i < bays; i++) strut(k, 'dark', at(i / bays, i % 2 ? c1 : c0), at((i + 1) / bays, i % 2 ? c0 : c1), r * 0.55, 3);
  }
}

/** Hazard chevrons on an upright face: slanted paint bars on a dark plate. The face looks along x (`facing` its sign) or along z. */
function chevrons(k: Kit, x: number, y: number, z: number, face: 'x' | 'z', facing: number, len: number, h: number, n: number): void {
  const o = facing * 0.04;
  if (face === 'x') k.box('dark', [0.06, h, len], [x, y, z]);
  else k.box('dark', [len, h, 0.06], [x, y, z]);
  for (let i = 0; i < n; i++) {
    const t = -len / 2 + (i + 0.5) * (len / n), w = (len / n) * 0.5;
    if (face === 'x') k.box('paint', [0.04, h * 0.98, w], [x + o, y, z + t], [0.55, 0, 0]);
    else k.box('paint', [w, h * 0.98, 0.04], [x + t, y, z + o], [0, 0, 0.55]);
  }
}

/** A rail with posts between two points at deck height y, and amber sodium lamps every few posts: a walkway's edge. */
function railing(k: Kit, a: V3, b: V3, posts: number, lampEvery = 0, key = 'trim'): void {
  const top = (p: V3): V3 => [p[0], p[1] + 0.6, p[2]];
  strut(k, key, top(a), top(b), 0.035, 3);
  for (let i = 0; i <= posts; i++) {
    const t = i / posts, p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    k.box('trim', [0.06, 0.6, 0.06], [p[0], p[1] + 0.3, p[2]]);
    if (lampEvery && i % lampEvery === 0) k.box('amber', [0.12, 0.1, 0.12], [p[0], p[1] + 0.66, p[2]]);
  }
}

/** The gantry arch's frames (x), its legs' half-span (z), the top chord and the lower chord the name board hangs between. */
const GANTRY_X = [-4, 5] as const, GANTRY_Z = 6.6, GANTRY_TOP = 12.4, GANTRY_LOW = 8.4;

/**
 * The great arch over the cargo deck that carries the name: two deep truss frames on four box-girder legs standing in the
 * habitat ring (inside the hub's solid circle, so nothing stands where she flies), catwalks, cable trays, chevron end blocks,
 * floods on the shoulders angled down at the deck and the berth, a hoist over the yard and the beacon mast on its back.
 */
function gantryArch(k: Kit): void {
  const [fx, rx] = GANTRY_X, Z = GANTRY_Z, top = GANTRY_TOP, low = GANTRY_LOW;
  for (const x of GANTRY_X) {
    for (const s of [-1, 1]) {
      const z = s * Z;
      k.box('trim', [1.8, 0.6, 1.8], [x, 1.3, z]);
      k.box('paint', [1.4, 0.3, 1.4], [x, 1.75, z]);
      girder(k, [x, 1.9, z], [x, top, z], 1.0, 7, 'trim', 0.11);
      // knee braces where the leg meets the beam
      strut(k, 'trim', [x, top - 2.8, z], [x, top - 0.3, z - s * 2.6], 0.12, 5);
      // a ladder up the outer face, sodium lamps on it
      for (const d of [-0.22, 0.22]) k.box('trim', [0.04, top - 2.2, 0.04], [x - 0.62, (top + 2.2) / 2, z + d]);
      for (let y = 3.2; y < top; y += 2.2) k.box('amber', [0.1, 0.12, 0.14], [x - 0.66, y, z]);
    }
    // the top chord and the lower one, braced between: one deep frame
    girder(k, [x, top, -Z - 0.8], [x, top, Z + 0.8], 1.0, 12, 'hull', 0.12);
    girder(k, [x, low, -Z], [x, low, Z], 0.6, 10, 'trim', 0.08);
    for (let i = 0; i < 6; i++) {
      const z0 = -Z + (i * 2 * Z) / 6, z1 = -Z + ((i + 1) * 2 * Z) / 6;
      strut(k, 'trim', [x + 0.5, i % 2 ? top - 0.5 : low, z0], [x + 0.5, i % 2 ? low : top - 0.5, z1], 0.07, 4);
    }
    // chevron end blocks over the legs, on both faces
    for (const s of [-1, 1]) {
      k.box('trim', [1.1, 1.1, 2.0], [x, top, s * (Z - 0.2)]);
      for (const f of [-1, 1]) chevrons(k, x + f * 0.58, top, s * (Z - 0.2), 'x', f, 1.9, 1.0, 5);
      stripes(k, x, top + 0.58, s * (Z - 0.2), 'z', 2.0, 1.0, 5);
    }
    // a cable tray under the top chord
    k.box('dark', [0.5, 0.1, 2 * Z], [x + 0.9, top - 0.75, 0]);
    k.box('trim', [0.06, 0.2, 2 * Z], [x + 1.15, top - 0.68, 0]);
  }
  // stringers tying the two frames, a catwalk along the top of each, and cables slung between
  for (const s of [-1, 1]) {
    girder(k, [fx, top, s * Z], [rx, top, s * Z], 0.8, 6, 'trim', 0.08);
    cable(k, [fx + 0.5, top - 0.6, s * (Z - 1.5)], [rx - 0.5, top - 0.6, s * (Z - 1.5)], 0.8, 0.07);
    // diagonal suspension struts from the shoulders down to the lower chord
    for (const x of GANTRY_X) strut(k, 'trim', [x + 0.3, top + 0.4, s * (Z + 0.6)], [x + 0.3, low + 0.2, s * 1.4], 0.06, 4);
  }
  for (const x of GANTRY_X) {
    k.box('deck', [1.1, 0.08, 2 * Z + 1.4], [x, top + 0.62, 0]);
    for (const e of [-0.55, 0.55]) railing(k, [x + e, top + 0.66, -Z - 0.6], [x + e, top + 0.66, Z + 0.6], 8, 2, 'paint');
  }
  k.box('deck', [rx - fx - 1, 0.08, 0.9], [(fx + rx) / 2, top + 0.62, 0]);
  railing(k, [fx + 0.6, top + 0.66, 0.45], [rx - 0.6, top + 0.66, 0.45], 5, 2, 'paint');
  // a catwalk behind the board, at the lower chord
  k.box('deck', [0.9, 0.08, 2 * Z - 1], [fx + 1.0, low - 0.32, 0]);
  railing(k, [fx + 1.4, low - 0.28, -Z + 0.5], [fx + 1.4, low - 0.28, Z - 0.5], 8, 2, 'paint');
  // floods on the front shoulders, angled down at the deck and out to the berth
  for (const z of [-Z, -2.4, 2.4, Z]) {
    k.box('trim', [0.7, 0.5, 0.9], [fx - 0.75, top - 0.75, z], [0, 0, -0.55]);
    k.box('lamp', [0.08, 0.42, 0.72], [fx - 1.1, top - 0.98, z], [0, 0, -0.55]);
  }
  for (const s of [-1, 1]) {
    k.box('trim', [0.7, 0.5, 0.9], [rx + 0.75, top - 0.75, s * Z], [0, 0, 0.55]);
    k.box('lamp', [0.08, 0.42, 0.72], [rx + 1.1, top - 0.98, s * Z], [0, 0, 0.55]);
  }
  // three small lamps on the top chord, leaning out over the board and pointing down onto it
  for (const z of [-3.2, 0, 3.2]) {
    strut(k, 'trim', [fx - 0.4, top - 0.2, z], [fx - 1.5, top - 0.3, z], 0.05, 4);
    k.box('trim', [0.42, 0.3, 0.6], [fx - 1.6, top - 0.45, z], [0, 0, 0.7]);
    k.box('lamp', [0.32, 0.05, 0.48], [fx - 1.68, top - 0.6, z], [0, 0, 0.7]);
  }
  // the hoist over the cargo yard, hanging from the front frame
  k.box('paint', [1.1, 0.6, 1.3], [fx, low - 0.7, -4.6]);
  for (const d of [-0.35, 0.35]) strut(k, 'dark', [fx, low - 1.0, -4.6 + d], [fx - 0.2, 3.6, -4.6 + d], 0.04, 3);
  k.box('paint', [1.2, 0.7, 1.0], [fx - 0.2, 3.3, -4.6]);
  stripes(k, fx - 0.2, 3.67, -4.6, 'z', 1.0, 1.2, 3);
  // the beacon mast you steer for, on the arch's back
  k.box('trim', [0.8, 4.6, 0.8], [rx, top + 2.9, 0]);
  k.box('trim', [2.4, 0.3, 0.3], [rx, top + 3.6, 0]);
  k.box('amber', [0.22, 4.0, 0.22], [rx - 0.45, top + 2.9, 0]);
  k.box('lamp', [1.2, 1.2, 1.2], [rx, top + 5.8, 0]);
}

/**
 * The keel below the hub: a tapering skirt to a cross of box-girder spines running out under the tank farm, a lower chord with
 * ballast blocks hung from it down to y -9, conduits and fuel lines along the spines, and lit maintenance walkways beside them.
 */
function keel(k: Kit): void {
  k.cyl('hull', 5.0, 3.4, 2.4, [0, -2.7, 0], 'y', 28);
  k.ring('trim', 4.3, 0.12, [0, -2.4, 0], 'y', 28);
  k.cyl('trim', 3.2, 1.8, 1.6, [0, -4.7, 0], 'y', 18);
  for (let i = 0; i < 18; i++) { const an = (i / 18) * TAU; k.box('win', [0.3, 0.16, 0.06], [Math.cos(an) * 4.6, -2.9, Math.sin(an) * 4.6], [0, -an + Math.PI / 2, 0]); }
  // the spines: one along x out under the eastern tanks, one along z under the north and south ones
  const y = -4.4;
  girder(k, [-8, y, 0], [14, y, 0], 1.6, 14, 'trim', 0.12);
  girder(k, [0, y, -11], [0, y, 13], 1.4, 12, 'trim', 0.11);
  // the keel post under the hub, down to the lower chord, with a lit band
  k.cyl('hull', 1.9, 1.3, 2.2, [0, -6.5, 0], 'y', 16);
  for (let i = 0; i < 10; i++) { const an = (i / 10) * TAU; k.box('win', [0.26, 0.14, 0.06], [Math.cos(an) * 1.72, -6.0, Math.sin(an) * 1.72], [0, -an + Math.PI / 2, 0]); }
  // the lower chord and its bracing, the ballast blocks hung from it, deepest under the hub
  const lo = -7.6;
  girder(k, [-6, lo, 0], [10, lo, 0], 1.0, 8, 'hull', 0.09);
  for (let i = 0; i < 8; i++) {
    const x0 = -6 + i * 2, x1 = x0 + 2;
    for (const s of [-1, 1]) strut(k, 'trim', [i % 2 ? x1 : x0, y - 0.8, s * 0.7], [i % 2 ? x0 : x1, lo + 0.5, s * 0.5], 0.08, 4);
  }
  for (const [bx, d] of [[-5.2, 1.2], [0, 1.4], [9.4, 1.2]] as const) {
    k.box('hull', [2.4, d, 2.4], [bx, lo - 0.5 - d / 2, 0]);
    k.box('trim', [2.6, 0.2, 2.6], [bx, lo - 0.5, 0]);
    for (const s of [-1, 1]) chevrons(k, bx, lo - 0.6 - d / 2, s * 1.24, 'z', s, 2.0, d * 0.5, 5);
  }
  // the tip under the hub: an antenna down to the strobe
  k.cyl('trim', 0.12, 0.12, 1.4, [0, -10.2, 0], 'y', 6);
  // corrugated radiator banks in frames hung from the cross spine, fins parallel to it
  for (const [z0, z1] of [[-10.5, -4], [5, 11.5]] as const) {
    const zc = (z0 + z1) / 2, zl = z1 - z0;
    for (const s of [-1, 1]) {
      k.box('hull', [0.14, 0.14, zl], [s * 1.3, y - 0.9, zc]);
      k.box('hull', [0.14, 0.14, zl], [s * 1.3, y - 2.5, zc]);
      for (const e of [z0, (z0 + z1) / 2, z1]) strut(k, 'trim', [s * 1.3, y - 0.5, e], [s * 1.3, y - 2.5, e], 0.07, 4);
      for (let f = 0; f < 6; f++) k.box('trim', [0.04, 1.4, zl - 0.4], [s * (0.95 + f * 0.13), y - 1.7, zc]);
    }
  }
  // conduits and fuel lines along the spines
  for (const s of [-1, 1]) {
    k.cyl('trim', 0.22, 0.22, 22, [3, y + 1.1, s * 1.15], 'x', 8);
    k.cyl('paint', 0.15, 0.15, 22, [3, y + 1.1, s * 1.55], 'x', 8);
    k.cyl('trim', 0.2, 0.2, 24, [s * 1.1, y + 1.0, 1], 'z', 8);
    for (let x = -6; x <= 13; x += 3.8) k.ring('dark', 0.3, 0.06, [x, y + 1.1, s * 1.15], 'x', 10);
  }
  // radiator banks beside the keel post, between the spine and the lower chord, fins parallel to the keel
  for (const s of [-1, 1]) {
    k.box('hull', [7, 0.14, 0.14], [5.5, y - 1.5, s * 1.9]);
    k.box('hull', [7, 0.14, 0.14], [5.5, lo + 0.2, s * 1.9]);
    for (const e of [2, 5.5, 9]) strut(k, 'trim', [e, y - 1.5, s * 1.9], [e, lo + 0.2, s * 0.6], 0.06, 4);
    for (let f = 0; f < 6; f++) k.box('trim', [6.6, 1.3, 0.04], [5.5, (y - 1.5 + lo + 0.2) / 2, s * (1.2 + f * 0.13)]);
  }
  // maintenance walkways beside the long spine, railed, under sodium lamps
  for (const s of [-1, 1]) {
    k.box('deck', [19, 0.08, 0.9], [3, y - 0.9, s * 1.55]);
    for (let x = -6.5; x < 13; x += 1.1) k.box('dark', [0.06, 0.05, 0.86], [x, y - 0.84, s * 1.55]);
    railing(k, [-6.5, y - 0.86, s * 2.0], [12.5, y - 0.86, s * 2.0], 9, 2, 'paint');
  }
}

/** The tanks' roll-cages, cradles, collars, manifolds and valves, and their pipes down to the keel. */
function tankCage(k: Kit, tx: number, tz: number, an: number, sphere: boolean): void {
  const ca = Math.cos(an), sa = Math.sin(an);
  if (sphere) {
    const r = 2.35, cy = 2.8;
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * TAU + 0.2, t1 = ((i + 1) / 8) * TAU + 0.2;
      const p: V3 = [tx + Math.cos(t) * r, 0, tz + Math.sin(t) * r], q: V3 = [tx + Math.cos(t1) * r, 0, tz + Math.sin(t1) * r];
      k.box('trim', [0.16, 5.2, 0.16], [p[0], 2.4, p[2]], [0, -t, 0]);
      if (i % 2) strut(k, 'dark', [p[0], 0.3, p[2]], [q[0], 2.6, q[2]], 0.05, 3);
      else strut(k, 'dark', [p[0], 2.9, p[2]], [q[0], 4.8, q[2]], 0.05, 3);
    }
    for (const y of [0.1, cy, 5.0]) k.ring('trim', r, 0.08, [tx, y, tz], 'y', 24);
    k.ring('trim', 1.97, 0.13, [tx, cy + 0.9, tz], 'y', 24);
    for (let i = 0; i < 8; i++) { const t = (i / 8) * TAU; k.box('trim', [0.22, 0.3, 0.16], [tx + Math.cos(t) * 2.04, cy + 0.9, tz + Math.sin(t) * 2.04], [0, -t, 0]); }
    // a ladder up the side toward the hub, lamps at the rungs' head
    const lx = tx - ca * (r + 0.1), lz = tz - sa * (r + 0.1);
    for (const d of [-0.22, 0.22]) k.box('trim', [0.04, 5.0, 0.04], [lx - sa * d, 2.5, lz + ca * d]);
    for (const y of [1.6, 3.4, 5.1]) k.box('amber', [0.12, 0.1, 0.12], [lx, y, lz]);
  } else {
    // a capsule along x: hoops, a box frame of rails round it, pylons into a cradle under it
    for (const e of [-3.1, -1.0, 1.0, 3.1]) {
      for (const d of [-1, 1]) k.box('trim', [0.14, 3.8, 0.14], [tx + e, 2.2, tz + d * 1.75]);
      k.box('trim', [0.14, 0.14, 3.6], [tx + e, 4.1, tz]);
      k.ring('trim', 1.6, 0.07, [tx + e, 2.4, tz], 'x', 18);
      for (const d of [-1, 1]) k.box('trim', [0.2, 0.16, 0.24], [tx + e, 2.4 + d * 1.6, tz]);
    }
    for (const [yy, d] of [[4.1, -1], [4.1, 1], [0.4, -1], [0.4, 1]] as const) k.box('trim', [6.4, 0.14, 0.14], [tx, yy, tz + d * 1.75]);
    for (const d of [-1, 1]) for (const [a0, a1] of [[-3.1, -1.0], [1.0, 3.1]] as const) strut(k, 'dark', [tx + a0, 0.4, tz + d * 1.75], [tx + a1, 4.1, tz + d * 1.75], 0.05, 3);
    for (const e of [-2.6, 2.6]) {
      k.box('hull', [0.5, 1.6, 0.5], [tx + e, -0.1, tz - 0.9]);
      k.box('hull', [0.5, 1.6, 0.5], [tx + e, -0.1, tz + 0.9]);
      k.box('trim', [0.7, 0.3, 2.4], [tx + e, -0.95, tz]);
    }
    for (const y of [1.2, 2.6, 3.8]) k.box('amber', [0.1, 0.1, 0.12], [tx - 3.25, y, tz + 1.75]);
  }
  // the manifold toward the hub: a junction box, two valve wheels, vent slits glowing amber
  const mx = tx - ca * 3.6, mz = tz - sa * 3.6;
  k.box('paint', [1.1, 0.8, 1.1], [mx, 0.2, mz], [0, -an, 0]);
  k.box('trim', [1.3, 0.12, 1.3], [mx, 0.66, mz], [0, -an, 0]);
  for (const d of [-0.32, 0.32]) {
    k.cyl('trim', 0.06, 0.06, 0.5, [mx - sa * d, 0.95, mz + ca * d], 'y', 5);
    k.ring('dark', 0.26, 0.045, [mx - sa * d, 1.2, mz + ca * d], 'y', 12);
  }
  for (const h of [-0.15, 0.05, 0.25]) k.box('amber', [0.6, 0.05, 0.03], [mx - ca * 0.57, 0.2 + h, mz - sa * 0.57], [0, -an + Math.PI / 2, 0]);
  k.box('paint', [0.5, 0.8, 0.4], [tx + sa * 2.9, 0.5, tz - ca * 2.9], [0, -an, 0]);
  k.box('amber', [0.04, 0.05, 0.3], [tx + sa * 2.9 - ca * 0.27, 0.65, tz - ca * 2.9 - sa * 0.27], [0, -an, 0]);
  // a fuel line from the tank's foot down to the keel
  strut(k, 'paint', [tx - ca * 1.2, -0.4, tz - sa * 1.2], [tx * 0.55, -3.3, tz * 0.55], 0.13, 6);
  strut(k, 'trim', [tx - ca * 0.6, -0.5, tz - sa * 0.6], [tx * 0.62, -3.6, tz * 0.62], 0.09, 5);
}

/** Frontier's cradle round the berth, on top of the shared arms: a second tier of trusses below, hydraulic rams, guide rails with lamps, fenders, and a service arch over the throat. */
function cradle(k: Kit, x0: number): void {
  for (const s of [-1, 1]) {
    const z = BERTH.z + s * 3.2, xs = BERTH.x - 2, len = x0 - xs, mid = (x0 + xs) / 2;
    truss(k, [xs + 0.5, -2.4, z], [x0, -2.4, z], 0.7, 8);
    for (let i = 0; i <= 4; i++) { const x = xs + 0.5 + (i * (len - 0.5)) / 4; strut(k, 'trim', [x, -1.7, z], [x, -1.2, z], 0.07, 4); }
    // hydraulic rams from the lower tier up to the arm: a yellow barrel and a bright rod
    for (const x of [xs + 2.5, mid, x0 - 2.5]) {
      const a: V3 = [x - 1.0, -2.1, z + s * 0.35], b: V3 = [x + 0.9, -0.5, z + s * 0.35], m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z + s * 0.35];
      strut(k, 'hull', a, m, 0.17, 8);
      strut(k, 'trim', m, b, 0.08, 6);
    }
    // a teal marker line down the inner edge of the deck: the runway in
    k.box('edge', [len - 1.2, 0.03, 0.07], [mid + 0.4, 0.27, z - s * 0.36]);
    // a guide rail along the inner edge, pips on it
    const zr = z - s * 0.55;
    k.box('paint', [len - 1.5, 0.16, 0.16], [mid + 0.6, 1.0, zr]);
    for (let i = 0; i <= 5; i++) {
      const x = xs + 1.4 + (i * (len - 2.5)) / 5;
      k.box('trim', [0.12, 0.7, 0.12], [x, 0.62, zr]);
      k.box('pipT', [0.16, 0.08, 0.16], [x, 1.12, zr]);
    }
    // an articulated alignment arm from the fender post, folded in toward her: two links, a knuckle, a pad, its pips
    const p0: V3 = [xs, 0.9, z - s * 0.9], kn: V3 = [xs + 1.1, 0.9, z - s * 1.5], pad: V3 = [xs + 2.3, 0.9, z - s * 1.15];
    strut(k, 'hull', p0, kn, 0.12, 6);
    strut(k, 'hull', kn, pad, 0.1, 6);
    k.cyl('trim', 0.2, 0.2, 0.36, kn, 'y', 10);
    k.box('dark', [0.7, 0.55, 0.16], [pad[0], pad[1], pad[2] - s * 0.1]);
    k.box('paint', [0.7, 0.08, 0.18], [pad[0], pad[1] + 0.3, pad[2] - s * 0.1]);
    k.box('pipT', [0.12, 0.08, 0.12], [pad[0] - 0.2, pad[1] + 0.38, pad[2] - s * 0.1]);
    k.box('pipA', [0.12, 0.08, 0.12], [kn[0], kn[1] + 0.22, kn[2]]);
    // the fender at the berth: a dark pad facing her, chevrons on it, a bumper strobe's housing at the tip
    k.box('dark', [1.6, 1.3, 0.3], [xs, 0.55, z - s * 0.85]);
    chevrons(k, xs, 0.55, z - s * 1.02, 'z', -s, 1.5, 1.0, 5);
    k.box('trim', [0.8, 0.5, 0.8], [BERTH.x - 3.6, 0.55, z]);
  }
  // the service arch over the throat, lamps on its underside pointing down the way in
  const ax = -12, az = BERTH.z;
  for (const s of [-1, 1]) {
    girder(k, [ax, 0.3, az + s * 3.4], [ax, 5.4, az + s * 3.4], 0.7, 4, 'trim', 0.08);
    k.box('trim', [1.0, 0.4, 1.0], [ax, 0.4, az + s * 3.4]);
  }
  k.box('trim', [0.8, 0.8, 7.8], [ax, 5.7, az]);
  for (const s of [-1, 1]) stripes(k, ax, 6.12, az + s * 3.2, 'z', 1.4, 0.8, 3);
  k.box('dark', [0.5, 0.3, 6.4], [ax, 5.18, az]);
  for (let i = -2; i <= 2; i++) k.box(i % 2 ? 'pipA' : 'pipT', [0.28, 0.08, 0.36], [ax, 4.99, az + i * 1.25]);
  for (const s of [-1, 1]) {
    k.box('trim', [0.6, 0.45, 0.7], [ax - 0.6, 5.25, az + s * 3.0], [0, 0, -0.5]);
    k.box('lamp', [0.08, 0.36, 0.56], [ax - 0.92, 5.1, az + s * 3.0], [0, 0, -0.5]);
  }
}

function frontier(k: Kit, g: Group, rnd: () => number, L: Livery, a: StationAnim): V3 {
  // the hub: a drum core on a broad skirt, a lit habitat ring round it, a control drum on top with a window band
  k.cyl('hull', 4.5, 5.5, 3, [0, 0, 0], 'y', 28);
  k.cyl('trim', 5.9, 5.9, 0.4, [0, -1.2, 0], 'y', 28);
  k.cyl('hull', 3, 3.6, 1.6, [0, 2.2, 0], 'y', 20);
  k.cyl('trim', 3.1, 3.1, 0.22, [0, 3.1, 0], 'y', 20);
  k.cyl('glass', 2.4, 3, 1.0, [0, 3.7, 0], 'y', 20);
  k.cyl('deck', 2.6, 2.6, 0.2, [0, 4.3, 0], 'y', 20);
  for (let i = 0; i < 36; i++) { const an = (i / 36) * TAU; if (rnd() > 0.22) k.box('win', [0.34, 0.2, 0.06], [Math.cos(an) * 3.62, 2.2, Math.sin(an) * 3.62], [0, -an + Math.PI / 2, 0]); }
  for (let i = 0; i < 24; i++) { const an = (i / 24) * TAU; k.box('cool', [0.06, 0.16, 0.6], [Math.cos(an) * 2.72, 3.75, Math.sin(an) * 2.72], [0, -an, 0]); }
  for (let i = 0; i < 12; i++) {
    const an = (i / 12) * TAU, ca = Math.cos(an), sa = Math.sin(an);
    k.box('hull', [2.6, 1.6, 2.2], [ca * 7, 0.2, sa * 7], [0, -an, 0]);
    k.box('deck', [2.2, 0.16, 1.8], [ca * 7, 1.08, sa * 7], [0, -an, 0]);
    if (i % 4 === 1) stripes(k, ca * 7, 1.18, sa * 7, Math.abs(ca) > Math.abs(sa) ? 'z' : 'x', 1.8, 0.4, 5);
    k.box('trim', [0.5, 0.5, 2.2], [Math.cos(an + 0.26) * 7, -0.2, Math.sin(an + 0.26) * 7], [0, -an - 0.26, 0]);
    for (const y of [0.0, 0.5]) for (const t of [-0.6, 0, 0.6]) if (rnd() > 0.25) k.box('win', [0.08, 0.2, 0.32], [ca * 8.33 - sa * t, y, sa * 8.33 + ca * t], [0, -an, 0]);
    k.cyl('trim', 0.22, 0.22, 0.7, [ca * 6.4 + sa * 0.5, 1.5, sa * 6.4 - ca * 0.5], 'y', 6);
  }
  for (let i = 0; i < 16; i++) { const an = (i / 16) * TAU; k.box('edge', [0.18, 0.12, 0.18], [Math.cos(an) * 4.6, 1.5, Math.sin(an) * 4.6]); }
  arms(k, -6);
  cradle(k, -6);
  keel(k);
  // cargo yard and the tank farm: pressure spheres and long capsule tanks in roll-cages, piped to the hub and down to the keel
  // a cargo lockup on the ring roof under the hoist: crates packed tight in a framed bay
  {
    const cx = -5.6, cz = -4.1, rot = Math.PI / 4, c = Math.cos(rot), sn = Math.sin(rot);
    const at = (u: number, v: number): [number, number] => [cx + u * c + v * sn, cz - u * sn + v * c];
    k.box('deck', [3.8, 0.2, 2.6], [cx, 1.25, cz], [0, rot, 0]);
    for (const [u, v] of [[-1.85, -1.25], [1.85, -1.25], [-1.85, 1.25], [1.85, 1.25]] as const) { const [x, z] = at(u, v); k.box('trim', [0.14, 2.4, 0.14], [x, 2.45, z]); }
    for (const v of [-1.25, 1.25]) { const [x, z] = at(0, v); k.box('trim', [3.8, 0.12, 0.12], [x, 3.6, z], [0, rot, 0]); }
    ['p1', 'hull', 'p1', 'hull'].forEach((key, i) => { const [x, z] = at(-0.85 + (i % 2) * 1.7, -0.58 + Math.floor(i / 2) * 1.16); crate(k, key, x, 1.83, z, rot, 1.6, 0.95, 1.05); });
    const [tx2, tz2] = at(-0.85, 0); crate(k, 'paint', tx2, 2.8, tz2, rot, 1.6, 0.95, 1.05);
  }
  PORT_TANKS.forEach(([tx, tz], i) => {
    const an = Math.atan2(tz, tx);
    if (i % 2) {
      k.cyl('bronze', 1.5, 1.5, 4.6, [tx, 2.4, tz], 'x', 16);
      for (const e of [-1, 1]) k.add('bronze', new SphereGeometry(1.5, 14, 8, 0, TAU, 0, Math.PI / 2).rotateZ(-e * Math.PI / 2), [tx + e * 2.3, 2.4, tz]);
      for (const e of [-1.4, 0, 1.4]) k.ring('trim', 1.52, 0.08, [tx + e, 2.4, tz], 'x', 16);
      for (const e of [-1.6, 1.6]) k.box('trim', [0.4, 1.8, 2.6], [tx + e, 0.7, tz]);
      stripes(k, tx, 3.92, tz, 'x', 3.6, 0.5, 5);
    } else tank(k, tx, tz, 1.9, an, 'bronze');
    tankCage(k, tx, tz, an, !(i % 2));
    // a bundle of three conduits from the hub's skirt out to the tank's manifold, banded where they run
    const ca = Math.cos(an), sa = Math.sin(an);
    for (const [d, h, r] of [[-0.28, -0.7, 0.16], [0.28, -0.7, 0.16], [0, -0.38, 0.12]] as const) strut(k, 'trim', [ca * 5.6 - sa * d, h, sa * 5.6 + ca * d], [ca * 8.7 - sa * d, h, sa * 8.7 + ca * d], r, 6);
    for (const t of [6.4, 7.6]) k.box('dark', [0.3, 0.55, 0.95], [ca * t, -0.6, sa * t], [0, -an, 0]);
    cable(k, [Math.cos(an) * 6, 1.4, Math.sin(an) * 6], [Math.cos(an) * 12.3, 2.7, Math.sin(an) * 12.3], 1.2, 0.09);
  });
  // the arch over the yard that carries the name, and radiators round the control drum
  gantryArch(k);
  for (let i = 0; i < 4; i++) {
    const an = (i / 4) * TAU + 0.78;
    k.box('hull', [0.1, 3.4, 5.2], [Math.cos(an) * 5.4, 3.7, Math.sin(an) * 5.4], [0, -an, 0]);
    strut(k, 'trim', [Math.cos(an) * 4.6, 2.4, Math.sin(an) * 4.6], [Math.cos(an) * 5.3, 4.8, Math.sin(an) * 5.3], 0.12, 4);
  }
  k.greebles('hull', rnd, -4, 4, -4, 4, 1.6, 14, 0.8);
  // a dish that turns on the hub roof
  const dk = new Kit();
  strut(dk, 'trim', [0, 0, 0], [0, 1.4, 0], 0.12, 5);
  dk.add('hull', new CylinderGeometry(1.7, 0.2, 0.55, 14, 1, true), [0.6, 1.9, 0], [0, 0, 0.6]);
  dk.box('lamp', [0.18, 0.18, 0.18], [0.6, 1.7, 0]);
  const dish = dk.build(matsOf('frontier'));
  dish.position.set(1.4, 4.4, -1.4);
  g.add(dish);
  a.spin.push({ o: dish, w: 0.35 });
  g.add(overgrown(rnd));
  const [fx, rx] = GANTRY_X, Z = GANTRY_Z, top = GANTRY_TOP;
  // halogen throws on dark grating: small, faint, where a lamp points
  pools(g, L.strip, [
    [0, 4.45, 0, 2.4], [-13, 0.35, BERTH.z, 3], [-17, 0.35, BERTH.z, 2.6], [-5.6, 1.4, -4.1, 2.2],
    [fx - 1.8, 1.2, -4, 2.2], [fx - 1.8, 1.2, 4, 2.2],
    ...PORT_TANKS.map(([x, z]): [number, number, number, number] => [x, 0.1, z, 2.6]),
  ], 0.08);
  strobes(g, a.strobe, [
    [rx, top + 7, 0], [fx, top + 1.4, -Z - 0.8], [fx, top + 1.4, Z + 0.8], [rx, top + 1.4, -Z - 0.8], [rx, top + 1.4, Z + 0.8],
    [0, -11, 0], [14.2, -4.4, 0],
    [BERTH.x - 3.6, 1.0, BERTH.z - 3.2], [BERTH.x - 3.6, 1.0, BERTH.z + 3.2],
  ]);
  return [fx - 1.1, (GANTRY_LOW + top) / 2 + 0.1, 0];
}

/**
 * Frontier Supply gone to seed (owner 2026-12-05, "NASA meets biotech"): the life of the rock field has taken the depot.
 * Vines spiral up three of the arch's legs and sag along its chords, beaded with light; tendrils hang from the lower
 * chords with ribbed seed pods at their ends; creepers run along the habitat ring and climb the hub; the ball tanks'
 * cages are wound round; fungus crowds the ring's decks and coral the tank tops. All of it one mesh, in the region's
 * one bio colour (rocks.ts ROCK_BIO), kept clear of the berth and the name board.
 */
function overgrown(rnd: () => number): Mesh {
  const parts: BufferGeometry[] = [], v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const place = (geo: BufferGeometry, at: V3, s: number, up: Vector3 = v(0, 1, 0)) => {
    const q = new Quaternion().setFromUnitVectors(v(0, 1, 0), up.normalize()).multiply(new Quaternion().setFromAxisAngle(v(0, 1, 0), rnd() * TAU));
    parts.push(geo.clone().applyMatrix4(new Matrix4().compose(v(...at), q, v(s, s, s))));
  };
  const [fx, rx] = GANTRY_X, Z = GANTRY_Z, top = GANTRY_TOP, low = GANTRY_LOW;
  // up three of the four legs: a spiral round the girder, not quite to the top on the last
  const legs: Array<[number, number, number]> = [[fx, -Z, 1], [rx, Z, 1], [fx, Z, 0.7]];
  legs.forEach(([x, z, reach], li) => {
    for (const ph of [0, Math.PI]) {
      const pts: Vector3[] = [], turns = 3 + li * 0.5, y1 = 1.9 + (top - 1.9) * reach;
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, a = ph + (t * turns + 0.12 * Math.sin(t * 17 + li * 2)) * TAU, r = 0.7 + Math.sin(t * 9 + li) * 0.12 + Math.sin(t * 23 + ph) * 0.08;
        pts.push(v(x + Math.cos(a) * r, 1.6 + (y1 - 1.6) * t, z + Math.sin(a) * r));
      }
      parts.push(vine(pts, ph ? 0.13 : 0.2, li * 2 + (ph ? 1 : 0)));
    }
    // shelves of fungus up the grown leg, facing out
    for (let y = 3; y < 1.9 + (top - 1.9) * reach - 1; y += 2.4 + rnd()) {
      const a = rnd() * TAU;
      place(fungusGeometry(60 + li * 7 + Math.round(y)), [x + Math.cos(a) * 0.8, y, z + Math.sin(a) * 0.8], 0.9 + rnd() * 0.4, v(Math.cos(a), 0.4, Math.sin(a)));
    }
  });
  // sagging along the frames' top chords from the grown legs, and over the stringer between them
  for (const [x, z0, z1] of [[fx, -Z, 0.5], [rx, Z, -1.5], [fx, Z, 2]] as const) {
    const pts: Vector3[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(v(x + 0.62, top - 0.6 - Math.sin(t * Math.PI) * 1.1, z0 + (z1 - z0) * t)); }
    parts.push(vine(pts, 0.15, 7));
  }
  {
    const pts: Vector3[] = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(v(fx + (rx - fx) * t, top - 0.55 - Math.sin(t * Math.PI) * 1.4, -Z - 0.55)); }
    parts.push(vine(pts, 0.15, 8));
  }
  // tendrils hanging from the lower chords, each ending in a pod; the longest near the middle
  const hangs: Array<[number, number, number]> = [];
  for (const x of GANTRY_X) for (let i = 0; i < 7; i++) {
    const z = -Z + 0.8 + (i * (2 * Z - 1.6)) / 6 + (rnd() - 0.5) * 0.6;
    if (rnd() < 0.5) continue;
    hangs.push([x + 0.35, low - 0.3, z]);
  }
  for (const [x, y, z] of hangs) {
    const len = 1.4 + rnd() * 2.2 * (1 - Math.abs(z) / (Z + 1)), sway = (rnd() - 0.5) * 0.6;
    const pts = [v(x, y, z), v(x + sway * 0.4, y - len * 0.45, z + sway * 0.3), v(x + sway, y - len, z + sway * 0.5)];
    parts.push(vine(pts, 0.07, Math.round(z * 3)));
    place(pod(0.8 + rnd() * 0.5), [x + sway, y - len + 0.05, z + sway * 0.5], 1);
  }
  // and from the keel's lower chord: longer, a pod or two at the end
  for (let x = -5.5; x <= 9.5; x += 1.6 + rnd()) {
    const y = -8.0, z = (rnd() - 0.5) * 1.4, len = 2 + rnd() * 3.5;
    parts.push(vine([v(x, y, z), v(x + 0.3, y - len * 0.5, z + 0.2), v(x - 0.2, y - len, z - 0.1)], 0.06, Math.round(x)));
    place(pod(0.8 + rnd() * 0.5), [x - 0.2, y - len, z - 0.1], 1);
  }
  // creepers along the habitat ring's roofs and down over its edge, and up the hub's skirt to the control drum
  for (const [a0, a1] of [[0.35, 2.4], [3.4, 5.2]] as const) {
    const pts: Vector3[] = [];
    for (let i = 0; i <= 30; i++) { const t = i / 30, a = a0 + (a1 - a0) * t, r = 7 + Math.sin(t * 13) * 0.7; pts.push(v(Math.cos(a) * r, 1.22 + Math.abs(Math.sin(t * 7)) * 0.15, Math.sin(a) * r)); }
    parts.push(vine(pts, 0.2, 3));
  }
  for (const a of [0.9, 2.1, 4.0, 5.0]) {
    const c = Math.cos(a), sn = Math.sin(a);
    parts.push(vine([v(c * 6.0, -1.1, sn * 6.0), v(c * 5.6, 0.2, sn * 5.6), v(c * 4.9, 1.6, sn * 4.9), v(c * 3.7, 2.4, sn * 3.7), v(c * 3.1, 3.2, sn * 3.1)], 0.17, Math.round(a * 3)));
  }
  // fungus crowding the ring's decks, coral on the tank tops; the ball tanks' cages wound round
  for (let i = 0; i < 12; i++) {
    const an = (i / 12) * TAU;
    if (i % 3 === 2 || (Math.cos(an) < -0.6 && Math.abs(Math.sin(an)) < 0.6)) continue; // the berth side stays clear
    place(fungusGeometry(30 + i), [Math.cos(an) * 7 + (rnd() - 0.5) * 0.6, 1.16, Math.sin(an) * 7 + (rnd() - 0.5) * 0.6], 1.1 + rnd() * 0.5);
  }
  PORT_TANKS.forEach(([tx, tz], i) => {
    if (i % 2) { place(coralGeometry(40 + i), [tx + 0.8, 3.9, tz - 0.3], 1.4); return; }
    const pts: Vector3[] = [];
    for (let j = 0; j <= 48; j++) { const t = j / 48, a = t * 4.5 * TAU + i, y = 0.4 + t * 4.6, r = 2.45 * Math.sqrt(Math.max(0.15, 1 - ((y - 2.8) / 2.9) ** 2)) + 0.1; pts.push(v(tx + Math.cos(a) * r, y, tz + Math.sin(a) * r)); }
    parts.push(vine(pts, 0.14, 5 + i));
    place(coralGeometry(50 + i), [tx, 5.4, tz], 1.2);
  });
  return overgrowth(parts, ROCK_BIO);
}

// ── Kellern: the company tower and its checkpoint ─────────────────────────

function kellern(k: Kit, g: Group, rnd: () => number, L: Livery, a: StationAnim): V3 {
  // the tower: an octagonal skirt, two white tiers with a navy band, a glass bridge, a landing deck on top
  k.cyl('trim', 8.4, 8.8, 1.0, [0, -1.0, 0], 'y', 8);
  k.cyl('hull', 7.2, 7.6, 3.2, [0, 0.9, 0], 'y', 8);
  k.cyl('accent', 7.28, 7.28, 0.5, [0, 1.9, 0], 'y', 8);
  polyWindows(k, rnd, 'cool', 8, 7.0, 0.4, 7, [0.38, 0.22], 0.15);
  polyWindows(k, rnd, 'cool', 8, 7.0, 1.0, 7, [0.38, 0.22], 0.25);
  k.cyl('deck', 6.4, 7.0, 0.3, [0, 2.65, 0], 'y', 8);
  k.cyl('hull', 5.0, 5.4, 3.0, [0, 4.2, 0], 'y', 8);
  k.cyl('accent', 5.06, 5.06, 0.4, [0, 5.2, 0], 'y', 8);
  polyWindows(k, rnd, 'cool', 8, 4.85, 3.6, 5, [0.36, 0.22], 0.1);
  polyWindows(k, rnd, 'cool', 8, 4.85, 4.3, 5, [0.36, 0.22], 0.2);
  k.cyl('glass', 4.1, 4.4, 1.6, [0, 6.5, 0], 'y', 16);
  for (let i = 0; i < 16; i++) { const an = (i / 16) * TAU; k.box('trim', [0.12, 1.6, 0.12], [Math.cos(an) * 4.28, 6.5, Math.sin(an) * 4.28]); }
  k.cyl('cool', 3.9, 3.9, 0.18, [0, 6.9, 0], 'y', 16);
  // the landing deck: overhangs the tower, edge lamps, a navy cross on a pale pad
  k.cyl('trim', 6.6, 6.0, 0.5, [0, 7.6, 0], 'y', 8);
  k.cyl('deck', 6.3, 6.3, 0.12, [0, 7.9, 0], 'y', 8);
  for (let i = 0; i < 16; i++) { const an = (i / 16) * TAU; k.box('edge', [0.22, 0.12, 0.22], [Math.cos(an) * 6.1, 8.0, Math.sin(an) * 6.1]); }
  k.box('accent', [5.4, 0.06, 0.9], [0, 8.0, 0]);
  k.box('accent', [0.9, 0.06, 5.4], [0, 8.0, 0]);
  k.ring('hull', 3.1, 0.12, [0, 7.98, 0], 'y', 32);
  // radiator fins on the lower tier roof, the company mast with its amber light
  for (let i = 0; i < 4; i++) {
    const an = (i / 4) * TAU + Math.PI / 4;
    k.box('hull', [0.12, 2.2, 3.2], [Math.cos(an) * 6.1, 3.8, Math.sin(an) * 6.1], [0, -an + Math.PI / 2, 0]);
    for (let j = -1; j <= 1; j++) k.box('accent', [0.14, 2.0, 0.12], [Math.cos(an) * 6.1 - Math.sin(an) * j, 3.8, Math.sin(an) * 6.1 + Math.cos(an) * j], [0, -an + Math.PI / 2, 0]);
  }
  k.box('trim', [0.5, 6, 0.5], [3.4, 11, -3.4]);
  k.box('amber', [0.3, 0.3, 0.3], [3.4, 14.2, -3.4]);
  k.box('trim', [2.2, 0.2, 0.2], [3.4, 12.6, -3.4]);
  // the claims office: a long white block across a skybridge, cool windows round it, panels and plant on the roof
  const [ox, oz] = [4, 15];
  k.box('hull', [9, 4.6, 8], [ox, 1.4, oz]);
  k.box('accent', [9.1, 0.5, 8.1], [ox, 2.4, oz]);
  k.box('trim', [9.4, 0.4, 8.4], [ox, 3.9, oz]);
  for (const y of [0.5, 1.4, 3.1]) {
    for (let j = 0; j < 9; j++) { if (rnd() > 0.2) k.box('cool', [0.5, 0.24, 0.06], [ox - 4 + j, y, oz - 4.03]); if (rnd() > 0.2) k.box('cool', [0.5, 0.24, 0.06], [ox - 4 + j, y, oz + 4.03]); }
    for (let j = 0; j < 7; j++) { if (rnd() > 0.2) k.box('cool', [0.06, 0.24, 0.5], [ox - 4.53, y, oz - 3 + j]); if (rnd() > 0.2) k.box('cool', [0.06, 0.24, 0.5], [ox + 4.53, y, oz - 3 + j]); }
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) k.box('glass', [2.2, 0.1, 1.5], [ox - 2.6 + i * 2.6, 4.2, oz - 1.4 + j * 2.6], [0.12, 0, 0]);
  k.greebles('hull', rnd, ox - 4, ox + 4, oz + 2, oz + 3.6, 4.1, 6, 0.7);
  k.box('hull', [1.6, 1.4, 6.5], [2.2, 2.4, 9.6], [0, -0.3, 0]);
  for (let j = 0; j < 5; j++) k.box('cool', [0.06, 0.3, 0.6], [1.38 + j * 0.25, 2.4, 7.6 + j * 1.0]);
  // two white fuel capsules with navy bands
  for (const [tx, tz] of PORT_TANKS.slice(2)) {
    k.cyl('hull', 1.6, 1.6, 5, [tx, 1.8, tz], 'x', 18);
    for (const e of [-1, 1]) k.add('hull', new SphereGeometry(1.6, 16, 8, 0, TAU, 0, Math.PI / 2).rotateZ(-e * Math.PI / 2), [tx + e * 2.5, 1.8, tz]);
    for (const e of [-1.6, 1.6]) { k.ring('accent', 1.63, 0.16, [tx + e, 1.8, tz], 'x', 18); k.box('trim', [0.5, 1.6, 2.8], [tx + e, 0.1, tz]); }
    k.cyl('trim', 0.2, 0.2, 8, [tx / 2, -0.2, tz / 2], 'x', 6);
  }
  arms(k, -7.5);
  // the checkpoint over the approach: an arch the ship flies under, a teal scan strip, amber at the leg tops
  const [axp, az0, az1] = KELLERN_ARCH;
  for (const z of [az0, az1]) {
    k.box('trim', [2.4, 0.6, 2.4], [axp, -0.6, z]);
    k.box('hull', [1.6, 11, 1.6], [axp, 4.6, z]);
    k.box('accent', [1.66, 0.6, 1.66], [axp, 1.4, z]);
    k.box('accent', [1.66, 0.6, 1.66], [axp, 2.6, z]);
    k.box('amber', [0.36, 0.36, 0.36], [axp - 0.9, 9.6, z]);
  }
  const amid = (az0 + az1) / 2, alen = az1 - az0 + 1.6;
  k.box('hull', [1.8, 1.6, alen], [axp, 10.4, amid]);
  k.box('accent', [1.86, 0.5, alen - 0.4], [axp, 10.6, amid]);
  k.box('edge', [0.12, 0.16, alen - 3], [axp - 0.95, 9.55, amid]);
  for (let i = 0; i < 6; i++) k.box('trim', [0.6, 0.6, 0.5], [axp - 1.0, 9.9, az0 + 2 + i * ((alen - 4) / 5)]);
  pools(g, L.strip, [[0, 8.05, 0, 4.5], [axp, -0.4, amid, 5.5], [-12, 0.3, BERTH.z, 5.5], [ox, 4.2, oz, 4]], 0.18);
  strobes(g, a.strobe, [[3.4, 14.9, -3.4], [axp, 11.4, az0], [axp, 11.4, az1], [ox + 4.4, 4.3, oz + 3.8]]);
  // a beacon that turns on the landing deck's rim
  const bk = new Kit();
  bk.box('trim', [0.4, 1.1, 0.4], [0, 0.55, 0]);
  bk.box('edge', [1.6, 0.2, 0.2], [0, 1.2, 0]);
  const beacon = bk.build(matsOf('kellern'));
  beacon.position.set(-4.6, 8, -2.2);
  g.add(beacon);
  a.spin.push({ o: beacon, w: 1.6 });
  return [-3.5, 12.2, 3.6];
}

// ── the Gutter: a breaker's yard round a gutted freighter, under a salvage crane ──

/** The breaking dock's portal frames down the hulk (its own x), the legs' half-span, and the frames' top and foot. */
const DOCK_X = [-14, -4.67, 4.67, 14] as const, DOCK_Z = 4.1, DOCK_TOP = 7.4, DOCK_FOOT = -5.2;

/**
 * The hulk the Gutter is breaking, in its own frame (bow +x): a long freighter cut open amidships, her frames and stringers
 * bare in the gap, a hot amber line where the torches are still working, plating in long even panels, a lit bridge aft and
 * three cold drives. One coherent hull, not a scrap heap.
 */
function gutterHulk(k: Kit): void {
  const hr = seeded(53);
  k.loft('hull', [[-14.2, 2.9, 2.9, 3.0, 0.4], [-12.6, 3.5, 3.3, 3.4, 0.45], [-3, 3.6, 3.4, 3.4, 0.45]]);
  k.loft('hull', [[3, 3.6, 3.4, 3.4, 0.45], [9.5, 3.5, 3.3, 3.3, 0.45], [12.4, 2.9, 2.7, 3.0, 0.5], [14.4, 1.5, 1.6, 2.2, 0.65]]);
  // a keel and a spine plate the length of her, a darker band at the waterline
  k.box('trim', [27.6, 0.4, 1.4], [0, -3.5, 0]);
  for (const [x0, x1] of [[-12.6, -3.2], [3.2, 11.6]] as const) {
    const mx = (x0 + x1) / 2, len = x1 - x0;
    k.box('accent', [len, 0.06, 1.4], [mx, 3.43, 0]);
    for (const sd of [-1, 1]) {
      // plating in long even panels with dark seams between, two rows a side
      for (const y of [1.55, -0.7]) k.box('accent', [len - 0.4, 1.25, 0.06], [mx, y, sd * 3.62]);
      k.box('trim', [len, 0.12, 0.08], [mx, 0.42, sd * 3.64]);
      k.box('trim', [len, 0.16, 0.08], [mx, -1.9, sd * 3.64]);
      for (let x = x0 + 1.6; x < x1; x += 2.2) k.box('trim', [0.06, 3.4, 0.08], [x, 0.4, sd * 3.64]);
      // her port lights, most of them still lit by the crews working inside
      for (let x = x0 + 0.8; x < x1 - 0.4; x += 1.1) if (hr() > 0.35) k.box('win', [0.36, 0.2, 0.08], [x, 0.85, sd * 3.66]);
    }
  }
  // the gap amidships: U-frames bare to the sky, stringers along them, a deck low in the hold and a mezzanine on one side
  for (let x = -2.6; x <= 2.65; x += 1.3) {
    for (const sd of [-1, 1]) {
      k.box('trim', [0.22, 6.2, 0.3], [x, 0.1, sd * 3.38]);
      strut(k, 'trim', [x, -2.6, sd * 2.6], [x, -3.3, sd * 3.3], 0.1, 4);
    }
    k.box('trim', [0.22, 0.3, 6.8], [x, -3.3, 0]);
  }
  for (const sd of [-1, 1]) for (const y of [-1.4, 0.6, 2.6]) k.box('dark', [6.2, 0.14, 0.12], [0, y, sd * 3.42]);
  k.box('deck', [6.0, 0.16, 6.2], [0, -2.5, 0]);
  k.box('deck', [6.0, 0.12, 1.6], [0, 0.6, -2.6]);
  railing(k, [-3, 0.66, -1.8], [3, 0.66, -1.8], 6, 2, 'trim');
  for (let x = -2.4; x <= 2.4; x += 1.2) k.box('lamp', [0.3, 0.06, 0.16], [x, 0.5, -2.2]);
  // the bulkheads the cut stopped at, and the torch line still working round their edge: amber, and one hot point
  for (const e of [-1, 1]) {
    const x = e * 2.94;
    k.box('dark', [0.1, 5.8, 6.4], [x, 0, 0]);
    for (const y of [-1.2, 1.2]) k.box('trim', [0.14, 0.12, 6.0], [x + e * 0.06, y, 0]);
    k.box('win', [0.08, 1.4, 0.9], [x + e * 0.08, -1.3, 1.6]);
    const glow = e < 0 ? [[0, 3.34, 0, 7.0, 0.07], [0, 0.4, 3.56, 0.07, 5.4]] : [[0, 3.34, -1.4, 4.2, 0.07]];
    for (const [, y, z, lz, ly] of glow) k.box('amber', [0.06, ly!, lz!], [x + e * 0.03, y!, z!]);
    k.box('lamp', [0.16, 0.16, 0.16], [x + e * 0.05, 3.34, e < 0 ? 3.5 : 0.7]);
  }
  // the bridge aft: a block on the deck, glazed forward, a cool light behind the glass, a mast and lamps on its roof
  k.loft('hull', [[-13.4, 2.2, 1.7, 0, 0.55], [-10.2, 2.1, 1.8, 0, 0.6], [-8.4, 1.4, 0.7, 0, 0.8]], [0, 3.35, 0]);
  k.loft('trim', [[-12.8, 1.3, 0.8, 0, 0.6], [-10.6, 1.2, 0.8, 0, 0.7], [-9.9, 0.8, 0.4, 0, 0.8]], [0, 5.1, 0]);
  k.box('glass', [0.06, 0.34, 3.0], [-9.3, 4.55, 0], [0, 0, 0.62]);
  k.box('cool', [0.04, 0.06, 2.6], [-9.28, 4.62, 0], [0, 0, 0.62]);
  strut(k, 'trim', [-11.8, 5.8, 0], [-11.8, 10, 0], 0.08, 4);
  strut(k, 'trim', [-11.8, 9.0, -0.9], [-11.8, 9.0, 0.9], 0.04, 3);
  k.box('lamp', [0.18, 0.18, 0.18], [-11.8, 10.1, 0]);
  for (const sd of [-1, 1]) for (let x = -12.8; x < -9.6; x += 0.55) k.box('win', [0.3, 0.14, 0.06], [x, 4.4, sd * 2.02]);
  // three cold drives in a dark stern plate, and her bow fairing
  k.box('trim', [0.3, 4.6, 5.2], [-14.3, -0.2, 0]);
  for (const z of [-1.7, 0, 1.7]) {
    k.cyl('trim', 0.95, 0.75, 1.4, [-15.0, -0.6, z], 'x', 12);
    k.cyl('dark', 0.7, 0.7, 0.1, [-15.72, -0.6, z], 'x', 12);
  }
  k.box('trim', [3.0, 0.12, 2.8], [12.6, 2.74, 0], [0, 0, -0.1]);
}

/**
 * The breaking dock round the hulk, in the hulk's frame: four portal frames of box girder astride her, standing inside the
 * hulk's solid circles; runways along their tops with catwalks and sodium lamps; a travelling gantry over the gap lifting a
 * cut plate out of her; hydraulic clamps holding her; floods on the frames throwing light down into the hold.
 */
function gutterDock(k: Kit): void {
  const Z = DOCK_Z, T = DOCK_TOP, F = DOCK_FOOT;
  for (const x of DOCK_X) {
    const w = x < -10 ? 2.95 : x > 10 ? 1.7 : 3.6;
    for (const s of [-1, 1]) {
      const z = s * Z;
      girder(k, [x, F, z], [x, T, z], 0.9, 8, 'trim', 0.11);
      k.box('hull', [1.3, 0.6, 1.3], [x, F - 0.1, z]);
      // a hazard-striped leg guard at the flight plane, where a pilot would clip it
      for (const f of [-1, 1]) chevrons(k, x + f * 0.5, 0, z, 'x', f, 1.0, 1.4, 3);
      // the clamp: a ram from the leg to the hull, a pad on her plating
      k.box('accent', [0.7, 0.6, Z - w], [x, -0.6, s * (Z + w) / 2]);
      k.box('trim', [1.1, 1.2, 0.2], [x, -0.6, s * (w + 0.12)]);
      // a knee brace into the top beam
      strut(k, 'trim', [x, T - 2.4, z], [x, T + 0.2, z - s * 2.2], 0.1, 4);
      // ladder lamps up the outer face
      for (let y = F + 1.4; y < T; y += 2.4) k.box('amber', [0.14, 0.12, 0.1], [x, y, s * (Z + 0.5)]);
    }
    girder(k, [x, T + 0.5, -Z - 0.7], [x, T + 0.5, Z + 0.7], 1.0, 8, 'hull', 0.12);
    girder(k, [x, F, -Z], [x, F, Z], 0.6, 6, 'trim', 0.08);
    // floods under the top beam, angled down into her
    for (const s of [-1, 1]) {
      k.box('trim', [0.6, 0.45, 0.7], [x, T - 0.15, s * 2.0], [s * 0.5, 0, 0]);
      k.box('lamp', [0.5, 0.06, 0.56], [x, T - 0.4, s * 2.05], [s * 0.5, 0, 0]);
    }
    k.box('trim', [1.2, 1.1, 1.2], [x, T + 0.6, -Z - 0.7]);
    for (const f of [-1, 1]) chevrons(k, x + f * 0.62, T + 0.6, -Z - 0.7, 'x', f, 1.1, 1.0, 3);
  }
  // the runways and their catwalks, lamps along the rails
  for (const s of [-1, 1]) {
    const z = s * Z;
    girder(k, [DOCK_X[0] - 0.6, T + 1.2, z], [DOCK_X[3] + 0.6, T + 1.2, z], 0.8, 26, 'trim', 0.09);
    k.box('accent', [29.2, 0.14, 0.3], [0, T + 1.66, z]);
    k.box('deck', [29.0, 0.07, 0.9], [0, T + 0.86, z + s * 1.0]);
    for (let x = -14; x <= 14; x += 1.0) k.box('dark', [0.05, 0.05, 0.86], [x, T + 0.92, z + s * 1.0]);
    railing(k, [-14.4, T + 0.9, z + s * 1.45], [14.4, T + 0.9, z + s * 1.45], 16, 2, 'trim');
  }
  // the gantry over the gap: a deep bridge girder on two end trucks, a trolley on it, the hoist lifting a cut plate out
  const gx = 0.4, gy = T + 2.4;
  girder(k, [gx, gy, -Z - 0.8], [gx, gy, Z + 0.8], 1.2, 10, 'hull', 0.12);
  for (const s of [-1, 1]) {
    k.box('accent', [2.4, 0.9, 1.4], [gx, T + 1.9, s * Z]);
    k.box('trim', [2.6, 0.2, 1.6], [gx, T + 2.42, s * Z]);
    stripes(k, gx, T + 2.54, s * Z, 'x', 2.4, 1.2, 5);
    k.box('amber', [0.16, 0.16, 0.16], [gx + 1.25, T + 1.9, s * Z]);
  }
  k.box('trim', [1.8, 0.8, 1.6], [gx, gy - 1.0, 0.9]);
  k.box('lamp', [1.2, 0.06, 1.1], [gx, gy - 1.42, 0.9]);
  for (const d of [-0.5, 0.5]) strut(k, 'dark', [gx + d, gy - 1.4, 0.9], [gx + d, 4.9, 0.9], 0.04, 3);
  k.box('trim', [2.0, 0.3, 0.3], [gx, 4.8, 0.9]);
  for (const d of [-0.8, 0.8]) strut(k, 'dark', [gx + d, 4.7, 0.9], [gx + d * 1.3, 3.9, 0.9], 0.03, 3);
  k.box('hull', [3.2, 0.14, 2.6], [gx, 3.8, 0.9], [0.12, 0, 0.06]);
  k.box('amber', [3.2, 0.03, 0.05], [gx, 3.84, 2.18], [0.12, 0, 0.06]);
}

/** A point of the dock's frame in the port's: the hulk lies at (16, -6), turned an eighth of a turn. */
const dockAt = (x: number, z: number, y: number): V3 => [16 + (x - z) * Math.SQRT1_2, y, -6 + (x + z) * Math.SQRT1_2];

function gutter(k: Kit, g: Group, rnd: () => number, L: Livery, a: StationAnim): V3 {
  // the hub: a faceted drum, chamfered top and bottom, a band of panels and two window lines round it; the Gutter's
  // look is the fleet's (render/hulls.ts): clean hot-rod forms in worn rust, amber light, no bolted-on junk
  k.lathe('hull', [[0, -3.3], [4.6, -3.1], [6.3, -2.2], [6.8, -1.3], [6.8, 1.7], [6.1, 2.45], [0, 2.45]], [0, 0, 0], 12);
  k.cyl('paint', 6.86, 6.86, 0.8, [0, 0.35, 0], 'y', 12);
  k.cyl('trim', 6.9, 6.9, 0.08, [0, 0.8, 0], 'y', 12);
  k.cyl('trim', 6.9, 6.9, 0.08, [0, -0.1, 0], 'y', 12);
  k.cyl('deck', 5.9, 5.9, 0.12, [0, 2.48, 0], 'y', 12);
  k.cyl('trim', 4.7, 4.7, 0.3, [0, -3.25, 0], 'y', 12);
  for (let i = 0; i < 12; i++) {
    const an = ((i + 0.5) / 12) * TAU, ca = Math.cos(an), sa = Math.sin(an);
    k.box('win', [0.08, 0.16, 1.9], [ca * 6.79, 1.25, sa * 6.79], [0, -an, 0]);
    for (const t of [-0.8, 0, 0.8]) if (rnd() > 0.3) k.box('win', [0.08, 0.22, 0.34], [ca * 6.79 - sa * t, -0.65, sa * 6.79 + ca * t], [0, -an, 0]);
    // ribs down the lower chamfer between the window bays
    const b = (i / 12) * TAU;
    strut(k, 'trim', [Math.cos(b) * 6.84, -1.3, Math.sin(b) * 6.84], [Math.cos(b) * 4.7, -3.15, Math.sin(b) * 4.7], 0.12, 4);
  }
  // the roof's edge: a rail with sodium lamps all round it
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * TAU, a1 = ((i + 1) / 12) * TAU;
    railing(k, [Math.cos(a0) * 5.8, 2.54, Math.sin(a0) * 5.8], [Math.cos(a1) * 5.8, 2.54, Math.sin(a1) * 5.8], 3, 3, 'trim');
  }
  // the exchange hall on the roof: one long low wedge, glazed along its flanks, a rust stripe down its back
  k.loft('hull', [[-4.4, 2.3, 1.5, 0, 0.6], [2.2, 2.4, 1.7, 0, 0.6], [4.2, 1.4, 0.9, 0, 0.75]], [0, 2.5, -1.9]);
  k.box('accent', [6.2, 0.05, 0.9], [-1.2, 4.2, -1.9]);
  for (const sd of [-1, 1]) k.box('win', [5.6, 0.22, 0.06], [-1.2, 3.3, -1.9 + sd * 2.36]);
  k.box('win', [0.06, 0.3, 1.6], [4.15, 2.9, -1.9]);
  // the name board's frame: two box-girder posts off the roof and a beam between, lamps on the posts' heads
  for (const z of [-4.7, -0.3]) {
    girder(k, [-3.6, 2.5, z], [-3.6, 5.6, z], 0.6, 4, 'trim', 0.08);
    k.box('amber', [0.16, 0.14, 0.16], [-3.6, 5.7, z]);
  }
  girder(k, [-3.6, 5.3, -4.7], [-3.6, 5.3, -0.3], 0.5, 4, 'trim', 0.07);
  // a pad on the roof with one of their hot rods on it, nose out, its edge lamps and a striped apron
  k.cyl('trim', 1.9, 2.0, 0.1, [-2.4, 2.55, 3.9], 'y', 12);
  k.ring('edge', 1.95, 0.04, [-2.4, 2.62, 3.9], 'y', 24);
  stripes(k, -2.4, 2.62, 1.6, 'x', 3.2, 0.5, 7);
  // the salvage crane: a box-girder tower on the roof, and a slewing head that turns
  k.box('trim', [2.6, 0.5, 2.6], [2, 2.75, 2]);
  girder(k, [2, 2.9, 2], [2, 15.8, 2], 1.5, 11, 'hull', 0.13);
  for (let y = 4.2; y < 15.8; y += 2.4) k.box('amber', [0.14, 0.12, 0.14], [2.82, y, 2]);
  const ck = new Kit();
  ck.cyl('trim', 1.2, 1.2, 0.4, [0, 0, 0], 'y', 12);
  ck.box('hull', [3.0, 0.6, 2.0], [-0.6, 0.5, 0]);
  // the cab beside the boom's root, glazed forward and down
  ck.loft('accent', [[-0.2, 0.7, 0.75, 0.6, 0.6], [1.4, 0.7, 0.75, 0.6, 0.6], [2.0, 0.55, 0.35, 0.5, 0.8]], [0, 0.5, 1.6]);
  ck.box('glass', [0.05, 0.5, 1.0], [1.72, 0.55, 1.6], [0, 0, -0.75]);
  ck.box('cool', [0.04, 0.06, 0.9], [1.74, 0.75, 1.6], [0, 0, -0.75]);
  // the A-frame, the boom and the counter-jib, tie bars from the peak to both ends
  girder(ck, [0, 0.8, 0], [0, 4.6, 0], 0.7, 4, 'trim', 0.09);
  girder(ck, [0.9, 0.6, 0], [17.5, 0.6, 0], 1.0, 16, 'hull', 0.1);
  girder(ck, [-1.2, 0.6, 0], [-6.6, 0.6, 0], 1.0, 5, 'hull', 0.1);
  for (const d of [-0.4, 0.4]) {
    strut(ck, 'trim', [0, 4.6, d], [12.5, 1.15, d], 0.05, 3);
    strut(ck, 'trim', [0, 4.6, d], [-6.3, 1.15, d], 0.05, 3);
  }
  ck.loft('trim', [[-6.7, 0.9, 0.6, 1.4, 0.5], [-4.5, 0.9, 0.6, 1.4, 0.5]], [0, 0, 0]);
  ck.box('accent', [2.24, 0.06, 0.4], [-5.6, 0.64, 0]);
  chevrons(ck, -6.72, -0.6, 0, 'x', -1, 1.6, 1.4, 4);
  for (let x = 2.5; x < 17; x += 2.0) for (const d of [-0.5, 0.5]) ck.box('amber', [0.12, 0.08, 0.12], [x, 0.06, d]);
  // the trolley, the falls and the hook block hanging off the boom
  ck.box('trim', [1.1, 0.45, 1.2], [12.5, 0.0, 0]);
  for (const d of [-0.3, 0.3]) strut(ck, 'dark', [12.5 + d, -0.2, 0], [12.5 + d, -3.6, 0], 0.035, 3);
  ck.box('accent', [0.9, 0.9, 0.7], [12.5, -3.9, 0]);
  stripes(ck, 12.5, -3.43, 0, 'x', 0.9, 0.7, 3);
  ck.box('trim', [0.2, 0.7, 0.2], [12.5, -4.6, 0]);
  ck.box('lamp', [0.22, 0.22, 0.22], [17.6, 1.2, 0]);
  const crane = ck.build(matsOf('gutter'));
  crane.position.set(2, 16, 2);
  g.add(crane);
  a.spin.push({ o: crane, w: 0.06 });
  // the hulk and its breaking dock, in one frame, its floods' light pooled on her deck and in the hold
  const hg = new Group(), hk = new Kit();
  gutterHulk(hk);
  gutterDock(hk);
  hg.add(hk.build(matsOf('gutter'), 0.6));
  pools(hg, L.strip, [[0, -2.3, 0, 4.2], [-8, 3.5, 0, 4.5], [8, 3.5, 0, 4.5], [0, 0.8, -2.6, 2.4]], 0.3);
  hg.position.set(16, 0, -6);
  hg.rotation.y = -Math.PI / 4;
  g.add(hg);
  // their hot rods: one on the roof pad, one in the hulk's open hold, as if bought in for parts
  for (const [x, y, z, ry, sc, kind] of [[-2.4, 3.15, 3.9, -0.5, 1.5, 'raptor'], [16, -1.6, -6, -Math.PI / 4 + 0.4, 1.7, 'scout']] as const) {
    const rod = parkedHull(kind, 'gutter');
    if (!rod) continue;
    rod.position.set(x, y, z);
    rod.rotation.y = ry;
    rod.scale.setScalar(sc);
    g.add(rod);
  }
  // the fuel sphere in its cage, piped to the hub along a banded conduit
  const [tx, tz] = PORT_TANKS[1]!, an = Math.atan2(tz, tx), ca = Math.cos(an), sa = Math.sin(an);
  tank(k, tx, tz, 1.9, an, 'bronze');
  tankCage(k, tx, tz, an, true);
  for (const [d, h, r] of [[-0.28, -0.7, 0.16], [0.28, -0.7, 0.16], [0, -0.38, 0.12]] as const) strut(k, 'trim', [ca * 6.4 - sa * d, h, sa * 6.4 + ca * d], [ca * 8.7 - sa * d, h, sa * 8.7 + ca * d], r, 6);
  // strings of lamps from the hub to the dock's nearest frames
  const hang: Array<[V3, V3, number]> = [[[4.7, 3.4, -3.1], dockAt(-4.67, DOCK_Z, 7.6), 1.8], [[1.3, 3.4, -5.4], dockAt(-14, DOCK_Z, 7.6), 2.2]];
  for (const [p, q, sag] of hang) {
    cable(k, p, q, sag, 0.05, 8);
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      k.box('win', [0.2, 0.2, 0.2], [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * 4 * t * (1 - t) - 0.18, p[2] + (q[2] - p[2]) * t]);
    }
  }
  arms(k, -6.5);
  pools(g, L.strip, [[0, 2.6, 0, 4.5], [-11, 0.3, BERTH.z, 5], [tx, 0.2, tz, 2.6]], 0.24);
  // strobes on the crane's peak and the dock's four corners
  const top = DOCK_TOP + 1.9;
  strobes(g, a.strobe, [[2, 21, 2], dockAt(-14.6, -DOCK_Z, top), dockAt(-14.6, DOCK_Z, top), dockAt(14.6, -DOCK_Z, top), dockAt(14.6, DOCK_Z, top)]);
  return [-4, 8.6, -2.5];
}


let rockMat: MeshStandardMaterial | null = null;
/** A rock a port is dug into: the field's own stone (rocks.ts shape and material), cold, `r` across, squashed by `sq`. */
function fieldRock(seed: number, r: number, sq: V3, at: V3, detail: number): Mesh {
  const geo = rockGeometry(seed, detail, 3, 0.42, 2, sq);
  geo.scale(r, r, r);
  geo.setAttribute('aHit', new BufferAttribute(new Float32Array(geo.attributes.position!.count), 1));
  rockMat ??= lavaRock(1.2, 0, 0.1, undefined, false);
  const m = new Mesh(geo, rockMat);
  m.position.set(...at);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ── a Holdfast: a hub dug into a rock, greenhouses on top, flak on the ridge ──

function holdfast(k: Kit, g: Group, rnd: () => number, L: Livery, a: StationAnim): V3 {
  const [rx, rz, rr] = HOLDFAST_ROCK;
  // the rocks are real field stone (rocks.ts), cratered and broken, not faceted lumps in plating
  g.add(fieldRock(11, rr, [1.15, 0.62, 1], [rx, -1.8, rz], 5), fieldRock(12, 6.2, [1, 0.7, 1], [-4, -1.6, -12], 4), fieldRock(13, 3, [1, 0.8, 1], [rx + 9, -1.2, rz - 7], 4));
  // the hub: a squat drum in olive with a band of warm windows, and a glass roof garden on it
  k.cyl('hull', 6.4, 7.0, 3.2, [0, 0.4, 0], 'y', 14);
  k.cyl('accent', 6.46, 6.46, 0.5, [0, 1.6, 0], 'y', 14);
  polyWindows(k, rnd, 'win', 14, 6.6, 0.3, 3, [0.36, 0.26], 0.2);
  polyWindows(k, rnd, 'win', 14, 6.6, 0.95, 3, [0.36, 0.26], 0.3);
  k.cyl('deck', 6.2, 6.4, 0.3, [0, 2.15, 0], 'y', 14);
  // habitat blocks cut into the rock face, lit, in rows; a dug road of lamps up the slope
  for (let i = 0; i < 9; i++) {
    const an = -1.9 + i * 0.32, bx = rx + Math.cos(an) * (rr * 0.92), bz = rz + Math.sin(an) * (rr * 0.82), h = 1.6 + (i % 3) * 0.8;
    k.box('hull', [2.6, h, 2.2], [bx, -0.6 + h / 2, bz], [0, -an, 0]);
    k.box('accent', [2.64, 0.2, 2.24], [bx, -0.6 + h, bz], [0, -an, 0]);
    for (let r = 0; r < Math.floor(h / 0.7); r++) for (const t of [-0.7, 0, 0.7]) if (rnd() > 0.25) k.box('win', [0.08, 0.22, 0.38], [bx + Math.cos(an) * 1.32 - Math.sin(an) * t, -0.2 + r * 0.7, bz + Math.sin(an) * 1.32 + Math.cos(an) * t], [0, -an, 0]);
  }
  for (let i = 0; i < 10; i++) { const t = i / 9; k.box('edge', [0.2, 0.12, 0.2], [2 + t * (rx - 4), 2.3 + t * 3.0, 5 + t * (rz - 6)]); }
  // greenhouses: glass domes on the rock's crown and the hub roof, a dim green inside, ribbed frames
  for (const [x, y, z, r] of [[rx - 1, 4.0, rz + 1, 3.2], [rx + 4, 3.0, rz - 4, 2.2], [rx - 5, 2.6, rz + 5, 2.0], [0, 2.3, 0, 3.6]] as const) {
    k.add('green', new SphereGeometry(r, 24, 12, 0, TAU, 0, Math.PI / 2), [x, y, z]);
    // a geodesic cage: ribs over the top, two rings round it, a footing ring of plate, a lit hatch at its foot
    for (let j = 0; j < 12; j++) k.add('trim', new SphereGeometry(r * 1.012, 24, 12, (j / 12) * TAU, 0.035, 0, Math.PI / 2), [x, y, z]);
    for (const h of [0.38, 0.72]) k.ring('trim', r * Math.cos(Math.asin(h)) * 1.012, 0.05, [x, y + r * h, z], 'y', 32);
    k.cyl('trim', r * 1.04, r * 1.08, 0.3, [x, y + 0.05, z], 'y', 24);
    k.box('win', [0.6, 0.5, 0.08], [x, y + 0.45, z + r * 1.02]);
  }
  // flak turrets on the ridge and at the berth: a ring base, a turret that turns, twin barrels
  for (const [x, y, z, w] of [[rx + 6, 3.4, rz + 3, 0.5], [-4, 2.8, -12, -0.4], [-9, 0.6, -2, 0.7], [rx - 7, 3.0, rz - 4, -0.6]] as const) {
    k.cyl('trim', 1.3, 1.6, 0.8, [x, y, z], 'y', 10);
    const tk = new Kit();
    tk.cyl('accent', 0.9, 1.1, 0.9, [0, 0.45, 0], 'y', 10);
    tk.box('accent', [1.6, 0.7, 1.2], [0.3, 1.0, 0]);
    for (const d of [-0.3, 0.3]) tk.cyl('trim', 0.12, 0.12, 2.8, [1.8, 1.15, d], 'x', 6);
    tk.box('edge', [0.14, 0.14, 0.14], [-0.5, 1.4, 0]);
    const tur = tk.build(matsOf('holdfast'));
    tur.position.set(x, y + 0.4, z);
    tur.rotation.y = w * 3;
    g.add(tur);
    a.spin.push({ o: tur, w: w * 0.4 });
  }
  // a drill rig sunk into the small rock, its lamp
  k.box('trim', [0.5, 8, 0.5], [-4, 2.4, -12]);
  truss(k, [-4, 6.2, -12], [-1, 6.6, -12], 0.6, 4);
  k.box('lamp', [0.4, 0.4, 0.4], [-4, 6.6, -12]);
  arms(k, -7);
  pools(g, L.win, [[0, 2.35, 0, 4.5], [-11, 0.3, BERTH.z, 5], [rx, 4.2, rz, 7]], 0.16);
  pools(g, L.strip, [[rx - 1, 4.05, rz + 1, 3.6]], 0.2);
  strobes(g, a.strobe, [[-4, 6.9, -12], [rx + 6, 5.4, rz + 3]]);
  return [-3.6, 7.4, 3.2];
}

// ── the Dust Traders: a raft of tents strung with lanterns ────────────────

function guild(k: Kit, g: Group, rnd: () => number, L: Livery, a: StationAnim): V3 {
  // the raft: a wide round deck of planks, a rim of bollards, a hall in the middle under a tent roof
  k.cyl('trim', 17.2, 17.6, 0.5, [0, -1.7, 0], 'y', 36);
  k.cyl('deck', 16.8, 16.8, 0.12, [0, -1.4, 0], 'y', 36);
  for (let i = 0; i < 22; i++) { const z = -16 + i * 1.52, w = 2 * Math.sqrt(Math.max(0, 16.6 * 16.6 - z * z)); if (i % 2) k.box('trim', [w, 0.04, 0.08], [0, -1.33, z]); }
  for (let i = 0; i < 24; i++) { const an = (i / 24) * TAU; k.cyl('trim', 0.25, 0.3, 0.7, [Math.cos(an) * 16.9, -1.0, Math.sin(an) * 16.9], 'y', 6); }
  k.cyl('hull', 5.4, 6.0, 3.0, [0, 0.1, 0], 'y', 12);
  polyWindows(k, rnd, 'win', 12, 5.6, 0.2, 2, [0.5, 0.5], 0.15);
  k.cyl('c0', 0.4, 7.2, 3.6, [0, 3.4, 0], 'y', 12);
  for (let i = 0; i < 12; i++) { const an = (i / 12) * TAU; strut(k, 'trim', [Math.cos(an) * 7.1, 1.65, Math.sin(an) * 7.1], [Math.cos(an) * 0.4, 5.2, Math.sin(an) * 0.4], 0.06, 4); }
  // the mast: pennants down its stays
  k.box('trim', [0.4, 12, 0.4], [0, 8, 0]);
  k.box('lamp', [0.5, 0.5, 0.5], [0, 14.2, 0]);
  for (let s = 0; s < 4; s++) {
    const an = (s / 4) * TAU + 0.4, end: V3 = [Math.cos(an) * 14, -0.8, Math.sin(an) * 14];
    strut(k, 'trim', [0, 13.6, 0], end, 0.04, 3);
    for (let j = 1; j < 8; j++) { const t = j / 8; k.box(`c${(j + s) % CLOTH.length}`, [0.06, 0.7, 0.5], [end[0] * t, 13.6 + (end[1] - 13.6) * t - 0.4, end[2] * t], [0, -an, 0]); }
  }
  // the stalls: tents in the traders' colours, poles at the corners, a lantern under each
  GUILD_TENTS.forEach(([x, z, r], i) => {
    const an = Math.atan2(z, x);
    k.box('deck', [r * 1.9, 0.2, r * 1.9], [x, -1.2, z], [0, -an, 0]);
    k.cyl(`c${(i + 1) % CLOTH.length}`, 0.15, r * 1.25, 1.8, [x, 2.2, z], 'y', 4);
    for (let c = 0; c < 4; c++) { const ca = (c / 4) * TAU + Math.PI / 4 - an; strut(k, 'trim', [x + Math.cos(ca) * r * 0.85, -1.2, z + Math.sin(ca) * r * 0.85], [x + Math.cos(ca) * r * 0.85, 1.4, z + Math.sin(ca) * r * 0.85], 0.06, 4); }
    k.box('lamp', [0.26, 0.26, 0.26], [x, 1.0, z]);
    for (let c = 0; c < 3; c++) crate(k, ['c3', 'p2', 'hull'][c]!, x - 0.8 + c * 0.8, -0.8, z + (c % 2 ? 0.6 : -0.6), an, 0.7, 0.6, 0.6);
  });
  // lanterns strung from the hall roof to every tent
  for (const [x, z] of GUILD_TENTS) {
    const top: V3 = [x * 0.38, 4.4, z * 0.38], end: V3 = [x, 3.0, z];
    cable(k, top, end, 0.8, 0.03, 6);
    for (let j = 1; j < 6; j++) { const t = j / 6; k.box('win', [0.22, 0.26, 0.22], [top[0] + (end[0] - top[0]) * t, top[1] + (end[1] - top[1]) * t - 0.8 * 4 * t * (1 - t) - 0.2, top[2] + (end[2] - top[2]) * t]); }
  }
  // two traders' skiffs moored off the deck, each its own colour
  GUILD_SKIFFS.forEach(([x, z], i) => {
    const sk = new Kit();
    sk.loft(`c${i === 0 ? 2 : 1}`, [[-4, 0.8, 0.8, 0.8, 0.5], [-2.6, 1.4, 1.2, 1.0, 0.5], [2, 1.3, 1.0, 1.0, 0.5], [4.2, 0.4, 0.4, 0.6, 0.7]]);
    sk.box('trim', [2.2, 0.8, 1.6], [-1.6, 1.4, 0]);
    sk.box('glass', [0.1, 0.5, 1.2], [-0.48, 1.5, 0]);
    sk.box('win', [0.06, 0.2, 0.8], [-0.44, 1.5, 0]);
    sk.box('edge', [0.24, 0.24, 0.24], [-4.2, 0.2, 0]);
    const s = sk.build(matsOf('guild'));
    s.position.set(x, -0.2, z);
    s.rotation.y = Math.atan2(-z, x) + Math.PI / 2;
    g.add(s);
    cable(k, [x * 0.86, -1.0, z * 0.86], [x * 0.95, -0.2, z * 0.95], 0.2, 0.04, 3);
  });
  arms(k, -6);
  pools(g, L.win, [...GUILD_TENTS.map(([x, z]): [number, number, number, number] => [x, -1.25, z, 4]), [0, -1.25, 0, 9], [-11, 0.3, BERTH.z, 5]], 0.2);
  strobes(g, a.strobe, [[0, 14.8, 0]]);
  return [-6.2, 8.4, -1.4];
}

const BODY: Record<PortStyle, (k: Kit, g: Group, rnd: () => number, L: Livery, a: StationAnim) => V3> = { frontier, kellern, gutter, holdfast, guild };

/** Where the work craft fly: radius, height over the deck, turns per second (signed), start angle. Clear of the docking arms' height. */
const CRAFT: Array<[number, number, number, number]> = [[17, 7.5, 0.045, 0.4], [21, 10.5, -0.032, 2.6]];

/**
 * A work skiff: a stubby hull in the depot's paint, a lit nose and a tail strobe (the depot's own, so it blinks with the
 * masts). Two materials, so two draws per craft.
 */
function skiff(m: Record<string, Material>, strobe: MeshBasicMaterial): Group {
  const k = new Kit();
  k.box('hull', [1.5, 0.45, 0.8], [0, 0, 0]);
  k.box('hull', [0.6, 0.3, 0.6], [-0.2, 0.34, 0]);
  for (const z of [-0.55, 0.55]) k.box('hull', [0.9, 0.22, 0.3], [-0.35, -0.08, z]);
  k.box('lamp', [0.12, 0.12, 0.5], [0.78, 0, 0]);
  const g = k.build({ hull: m.hull!, lamp: m.lamp! });
  const tail = new Mesh(strobeGeo, strobe);
  tail.scale.setScalar(0.5);
  tail.position.set(-0.8, 0.3, 0);
  g.add(tail);
  g.scale.setScalar(1.4);
  return g;
}

/** A faint warm haze round a lit depot: the lamps' light in the vented gas and dust, so the station sits in its own glow. */
function haze(g: Group, color: Color): void {
  if (typeof document === 'undefined') return;
  const s = new Sprite(new SpriteMaterial({ map: poolTexture(), color: color.clone().multiplyScalar(0.07), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(44);
  s.position.set(0, 2, 0);
  s.renderOrder = 1;
  g.add(s);
}

/**
 * A holder's depot, named on its board. `own` is the caller's lamp and window material (tinted by the port's mood); the animated
 * parts ride in `userData.anim` (StationAnim). Stands at the origin with its berth at local (-17, 6).
 */
export function buildStation(style: PortStyle, name: string, own?: { lamp: Material; win: Material }): Group {
  const L = LIVERY[style], g = new Group(), k = new Kit(), rnd = seeded(9 + style.length * 13);
  const anim: StationAnim = { spin: [], strobe: new MeshBasicMaterial({ color: new Color(2.4, 2.4, 2.4), toneMapped: false, fog: false }), neon: null, neonBase: new Color(), craft: [] };
  const signAt = BODY[style](k, g, rnd, L, anim);
  // a shaded depot keeps its own dim lamps and windows; the others take the port's mood-tinted ones
  const m = matsOf(style), lamp = (L.shaded ? m.lamp : own?.lamp) ?? m.lamp!;
  g.add(k.build({ ...m, lamp, win: (L.shaded ? m.win : own?.win) ?? windowMaterial() }, 0.6));
  for (const [r, h, w, ph] of CRAFT) {
    const o = skiff({ ...m, lamp }, anim.strobe);
    g.add(o);
    anim.craft.push({ o, r, h, w: w * TAU, ph });
  }
  if ('color' in lamp) haze(g, (lamp as MeshBasicMaterial).color);
  // the board faces the berth and leans back, so the ship coming in reads it from above
  const board = nameBoard(name, L, style === 'kellern' ? 8 : 9, style !== 'kellern');
  board.g.position.set(...signAt);
  board.g.rotation.set(0, -Math.PI / 2, 0);
  board.g.rotateX(-0.55);
  g.add(board.g);
  if (style === 'gutter' && board.mat instanceof MeshBasicMaterial) { anim.neon = board.mat; anim.neonBase.copy(board.mat.color); }
  g.userData.anim = anim;
  g.userData.board = board.mat;
  return g;
}

/**
 * Free a depot that is no longer wanted: the geometry built for it, its strobe, its name board and its glow pools.
 * The materials and textures shared between depots (the livery's metal, the window and lamp, the pool texture) stay.
 */
export function disposeStation(g: Group): void {
  const own = new Set<Material>();
  const a = g.userData.anim as StationAnim | undefined, board = g.userData.board as Material | undefined;
  if (a) own.add(a.strobe);
  if (board) own.add(board);
  g.traverse((o) => {
    const m = o as Mesh | Sprite;
    if ((m as Mesh).isMesh && m.geometry !== poolGeo && m.geometry !== strobeGeo) m.geometry.dispose();
    // pools and haze make a material of their own on the shared pool texture every time
    const mat = (m as Mesh).material as Material | Material[] | undefined;
    if (mat && !Array.isArray(mat) && (mat as MeshBasicMaterial).map === poolTex && poolTex) own.add(mat);
  });
  for (const m of own) {
    const t = m as MeshStandardMaterial;
    if (t.map && t.map !== poolTex) t.map.dispose();
    m.dispose();
  }
  g.removeFromParent();
}

/** Turn, blink and stutter a depot's moving parts: `time` is seconds. */
export function animateStation(g: Group, time: number, dt: number): void {
  const a = g.userData.anim as StationAnim | undefined;
  if (!a) return;
  for (const s of a.spin) s.o.rotation.y += s.w * dt;
  for (const c of a.craft) {
    // a slow ellipse round the depot, rising and settling a little, nose along the path and banked into the turn
    const an = c.ph + c.w * time, ca = Math.cos(an), sa = Math.sin(an);
    c.o.position.set(ca * c.r, c.h + Math.sin(an * 2 + c.ph) * 1.2, sa * c.r * 0.8);
    const tx = -sa * Math.sign(c.w), tz = ca * 0.8 * Math.sign(c.w);
    c.o.rotation.set(0, Math.atan2(-tz, tx), 0);
    c.o.rotateX(-0.18 * Math.sign(c.w));
  }
  const ph = time % 1.6;
  a.strobe.color.setScalar(ph < 0.07 || (ph > 0.22 && ph < 0.27) ? 2.4 : 0.06);
  if (a.neon) {
    // a neon that has seen hard use: steady, then a short stutter every few seconds
    const t = time % 5.3, out = (t > 4.6 && t < 4.68) || (t > 4.8 && t < 4.86);
    a.neon.color.copy(a.neonBase).multiplyScalar(out ? 0.25 : 1);
  }
}
