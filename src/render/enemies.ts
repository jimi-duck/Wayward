import {
  AdditiveBlending, BoxGeometry, Color, Euler, Float32BufferAttribute, Group, InstancedMesh,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, Matrix4, Quaternion,
  Sprite, SpriteMaterial, Vector3, BufferGeometry, type Material, type Scene, type Texture,
} from 'three';
import { STEP } from '../core/loop';
import type { Boss } from '../sim/bosses';
import {
  ALIEN_ORDER, ALIEN_TYPES, BEAM_FIRE, BEAM_LEN, INDIE, JINK_ROLL, type Alien, type AlienKind, type EliteId, type Faction, type Shot, type Web,
} from '../sim/enemies';
import { instancedCaster } from './casters';
import { farPart } from './tint';
import { Kit, metal, seeded, SPIN_LOOP, SPIN_TIME, spinShader, type V3 } from './kit';
import { GLOW, HULL_LOOK, LIVERIES } from './look';
import { FleshMaterial } from './living';
import { capitalDesign, designFor, eliteDesign, indieDesign, type Extent } from './hulls';
import type { Effects } from './fx';
import { STREAK, type Streaks } from './streaks';
import { markHull } from './covenant';
import { HullBreaks, type BreakFx } from './breakup';

/** Hulls that carry the rebels' mark: the free haulers, never Custody's or the Office's. */
const MARKED = new Set(['freighter:gutter', 'freighter:voice']);

// ── the enemy ─────────────────────────────────────────────────────────────
// Built from the same industrial kit as the player's ships, so the whole sky
// is one world: weathered, heavy, lived-in. Each faction has its own metal
// (rust-brown, ochre, verdigris, black, amber crystal) and its own engine
// colour, which is how you read a hull 150 units out: the engines are lit
// bright enough to see long before the hull is.
//
//   scout   · a swept bird: a fuselage, angled wings, wingtip guns
//   raptor  · a long neck and a heavy head on a broad wing
//   stalker · forward-swept wings, a hunter's profile
//   lancer  · the heavy cruiser: a spine, a fan for a head, side hulls,
//             towers and batteries, three engines
//   warbird · a double crescent around a central hull
//   drone   · a foundry, every face crusted with machinery, green slits
//   weaver  · a crystal shard with blades
//   freighter · a long spine of cargo pods, slow and fat
//
// A variant is an archetype in another faction's metal and engines (a
// Office scout is the Whisper), so models are built per archetype and
// faction. Capital ships are their faction's hull at several times the
// size. Cloaking hulls get their own materials so each can fade on its own;
// an elite carries a halo in its modifier's colour.

export const NEON: Record<Faction, Color> = {
  gutter: new Color(3.6, 1.6, 0.2),
  custody: new Color(3.4, 2.5, 0.5),
  office: new Color(0.5, 3.4, 1.2),
  voice: new Color(0.7, 3.6, 0.6),
  thren: new Color(3.0, 1.0, 3.4),
};
/**
 * The light a hull shows from its own windows and slits (and its running lights): Custody's cyan optics, the Gutter's
 * halogen amber, the Office's cold white line, a Voice furnace's orange, the Thren's magenta veins. The drives and
 * the fire keep NEON (above), so a hull still reads as its faction from far off and a drive is never mistaken for ours.
 */
export const LAMP: Record<Faction, Color> = {
  gutter: new Color(3.4, 1.9, 0.3),
  custody: new Color(0.3, 2.8, 3.2),
  office: new Color(2.6, 2.8, 3.1),
  voice: new Color(3.6, 1.2, 0.25),
  thren: new Color(3.2, 0.5, 3.0),
};
const WEB = new Color(2.2, 0.9, 3.4);
/** A race hull's lane frame (Alien.onLane), scratch. */
const LANE_Q = new Quaternion();

/** A light on the hull, in model space: position, then length and width (a slit if they differ, a point if not). */
type Lamp = [number, number, number, number, number];

interface Model { root: Group; engines: V3[]; lamps: Lamp[]; lampColour?: Color; strobes?: V3[]; }

function lamp(c: Color): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: c, toneMapped: false });
  // a lit slit can sit on a turning part (a Voice drum)
  m.userData.kitSpin = true;
  m.onBeforeCompile = (shader) => spinShader(shader);
  return m;
}

/** An elite's halo: the colour says which modifier. */
const ELITE_GLOW: Record<EliteId, Color> = {
  armoured: new Color(1.6, 1.6, 1.7),
  swift: new Color(0.6, 2.2, 3.2),
  volatile: new Color(3.6, 1.4, 0.3),
  gunner: new Color(3.6, 0.5, 0.4),
  cloaked: new Color(0.6, 2.8, 1.2),
  regenerative: new Color(1, 3, 1.4),
  spinner: new Color(2.4, 0.9, 3.4),
};

/** Rough extent of each hull: nose x, tail x, half-width z, deck height y. */
const EXTENT: Partial<Record<AlienKind, Extent>> = {
  scout: [1.0, -0.7, 1.0, 0.28], stalker: [1.0, -0.7, 1.0, 0.28], raptor: [1.25, -0.9, 0.8, 0.22],
  lancer: [1.18, -1.05, 0.55, 0.3], warbird: [1.1, -0.6, 1.0, 0.3], freighter: [1.05, -1.05, 0.4, 0.2],
};
/** The extent of the hulls `dress` leaves alone (the foundry cube, the crystal): where an elite's accessories hang. */
const EXTENT_ELITE: Record<AlienKind, Extent> = {
  scout: [1.0, -0.7, 1.0, 0.28], stalker: [1.0, -0.7, 1.0, 0.28], raptor: [1.25, -0.9, 0.8, 0.22],
  lancer: [1.18, -1.05, 0.55, 0.3], warbird: [1.1, -0.6, 1.0, 0.3], freighter: [1.05, -1.05, 0.4, 0.2],
  drone: [0.8, -0.8, 0.65, 0.75], weaver: [1.0, -0.9, 0.7, 0.4],
};
/** Warning strobes on an elite: a hard red, on and off. */
const STROBE = new Color(3.4, 0.25, 0.2);

/**
 * What makes a hull of one faction not another, on top of the archetype's
 * shape (SHIPS.md): Gutter patched and lopsided, Custody ordered in heavy
 * rows, the Office slim swept crescents, the Voice machine crust, Thren
 * faceted blades. Each adds to the outline, not just the surface.
 */
function dress(k: Kit, kind: AlienKind, f: Faction, rnd: () => number): void {
  const e = EXTENT[kind];
  if (!e) return;
  const [nose, tail, w, h] = e, len = nose - tail, mid = (nose + tail) / 2;
  switch (f) {
    case 'gutter': {
      // a bolted-on plate and a pod on one side only, a hanging strut, a stripe
      const s = rnd() < 0.5 ? -1 : 1;
      k.box('hull', [len * 0.34, 0.07, w * 0.32], [mid - len * 0.1, h * 0.5, s * w * 0.55], [0, 0.12 * s, 0.08 * s]);
      k.box('trim', [len * 0.3, 0.015, w * 0.1], [mid - len * 0.1, h * 0.5 + 0.045, s * w * 0.55]);
      k.cyl('dark', 0.07, 0.07, len * 0.4, [mid - len * 0.2, -0.04, -s * w * 0.4], 'x', 7);
      k.box('dark', [0.05, 0.05, w * 0.35], [mid + len * 0.15, -0.1, s * w * 0.3]);
      k.box('hull', [len * 0.16, 0.12, 0.1], [tail + 0.1, 0.1, -s * w * 0.28], [0.2, 0, 0]);
      break;
    }
    case 'custody': {
      // armour plates in matched rows, and a band across the nose
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
        k.box('dark', [len * 0.22, 0.05, w * 0.22], [mid + len * (0.22 - i * 0.26), h * 0.55, s * w * 0.34]);
      }
      k.box('trim', [0.05, 0.03, w * 0.55], [nose - len * 0.2, h * 0.5, 0]);
      k.box('hull', [len * 0.5, 0.05, w * 0.1], [mid, h * 0.52, 0]);
      for (const s of [-1, 1]) k.box('hull', [len * 0.12, 0.1, w * 0.1], [tail + len * 0.08, 0, s * w * 0.25]);
      break;
    }
    case 'office': {
      // swept crescent fins sweeping back past the tail, a thin green line
      for (const s of [-1, 1]) {
        k.wedge('hull', [[mid + len * 0.1, s * w * 0.25], [mid - len * 0.2, s * w * 0.9], [tail - len * 0.25, s * w * 1.05], [tail + len * 0.1, s * w * 0.55], [mid - len * 0.25, s * w * 0.35]], 0.04, [0, 0.0, 0], [s * 0.1, 0, 0]);
        k.box('trim', [len * 0.5, 0.012, 0.025], [mid - len * 0.1, 0.03, s * w * 0.62], [0, -0.12 * s, 0]);
      }
      k.box('trim', [len * 0.6, 0.012, 0.03], [mid, h * 0.5 + 0.01, 0]);
      break;
    }
    case 'voice': {
      // a foundry crust: vent stacks, pipes along the flanks, a heavy brow
      for (let i = 0; i < 4; i++) k.cyl('dark', 0.05, 0.06, 0.16 + rnd() * 0.12, [tail + len * (0.2 + i * 0.16), h * 0.5 + 0.08, (rnd() - 0.5) * w * 0.3], 'y', 6);
      for (const s of [-1, 1]) {
        k.cyl('dark', 0.035, 0.035, len * 0.7, [mid - len * 0.05, h * 0.2, s * w * 0.3], 'x', 6);
        k.box('trim', [len * 0.16, 0.05, 0.03], [mid + len * 0.1, h * 0.5, s * w * 0.2]);
      }
      k.box('dark', [len * 0.25, 0.1, w * 0.45], [nose - len * 0.25, h * 0.35, 0]);
      k.greebles('dark', rnd, tail + 0.1, nose - 0.3, -w * 0.3, w * 0.3, h + 0.02, 10, 0.08);
      break;
    }
    case 'thren': {
      // faceted blades: a forward shard and swept crystals either side
      k.crystal('trim', 0.18, [nose + len * 0.12, 0, 0], [3.2, 0.5, 0.5]);
      for (const s of [-1, 1]) {
        k.crystal('hull', 0.2, [mid - len * 0.05, 0.02, s * w * 0.62], [2.4, 0.4, 0.9]);
        k.crystal('trim', 0.12, [tail + len * 0.15, 0.04, s * w * 0.4], [2.2, 0.5, 0.5]);
      }
      break;
    }
  }
}

/** A hull of unit radius, nose +X, in a faction's metal. */
function build(kind: AlienKind, faction: Faction): Model {
  const design = designFor(kind, faction);
  if (design) return { root: design.k.build(factionMaterials(faction), 0.04), engines: design.engines, lamps: design.lamps, lampColour: LAMP[faction] };
  const k = new Kit(), rnd = seeded(kind.length * 31 + kind.charCodeAt(0));
  const engines: V3[] = [];
  // Running lights and windows are not geometry: they are drawn as light
  // (HullView.flare), in the same draw as the drives and the shots.
  const lamps: Lamp[] = [];
  const lamp = (x: number, y: number, z: number, len = 0.06, wid = len) => lamps.push([x, y, z, len, wid]);
  const engine = (x: number, y: number, z: number, r: number) => {
    k.cyl('dark', r, r * 1.15, r * 2.2, [x + r, y, z], 'x', 12);
    k.cyl('dark', r * 0.95, r * 1.25, r * 0.6, [x - r * 0.3, y, z], 'x', 12, true);
    engines.push([x - r * 0.5, y, z]);
  };
  switch (kind) {
    case 'scout':
    case 'stalker': {
      const fwd = kind === 'stalker' ? 0.35 : -0.3;
      k.wedge('hull', [[1.0, 0], [0.45, 0.2], [-0.6, 0.22], [-0.7, 0], [-0.6, -0.22], [0.45, -0.2]], 0.28);
      k.box('dark', [0.4, 0.14, 0.22], [0.15, 0.2, 0]);
      for (const s of [-1, 1]) {
        k.wedge('dark', [[0.15, 0.18 * s], [fwd, 1.0 * s], [fwd - 0.32, 1.0 * s], [-0.5, 0.18 * s]], 0.07, [0, -0.04, 0], [s * 0.18, 0, 0]);
        k.cyl('dark', 0.04, 0.05, 0.6, [fwd + 0.05, -0.04 - s * 0.16, s * 0.98], 'x', 6);
        k.box('trim', [0.3, 0.02, 0.12], [fwd - 0.12, 0.0, s * 0.7]);
      }
      k.cyl('dark', 0.12, 0.16, 0.36, [0.85, 0.02, 0], 'x', 8);
      lamp(0.3, 0.285, 0, 0.22, 0.05);
      for (const s of [-1, 1]) lamp(fwd - 0.2, 0.03, s * 1.02);
      k.greebles('dark', rnd, -0.5, 0.4, -0.15, 0.15, 0.14, 8, 0.1);
      for (const s of [-1, 1]) engine(-0.75, 0, s * 0.16, 0.11);
      break;
    }
    case 'raptor':
      k.box('hull', [0.9, 0.12, 0.16], [0.65, 0.02, 0]);
      k.wedge('hull', [[1.25, 0], [1.05, 0.2], [0.9, 0.2], [0.9, -0.2], [1.05, -0.2]], 0.22);
      k.wedge('hull', [[0.25, 0.14], [-0.4, 0.8], [-0.9, 0.8], [-0.9, -0.8], [-0.4, -0.8], [0.25, -0.14]], 0.2);
      k.box('dark', [0.8, 0.1, 1.5], [-0.55, 0.14, 0]);
      lamp(1.13, 0.12, 0, 0.1, 0.04);
      for (const s of [-1, 1]) lamp(-0.9, 0.03, s * 0.82);
      k.greebles('dark', rnd, -0.85, -0.2, -0.7, 0.7, 0.19, 18, 0.1);
      for (const s of [-1, 1]) { k.cyl('dark', 0.05, 0.05, 0.55, [-0.4, -0.05, s * 0.82], 'x', 6); engine(-1.0, 0, s * 0.45, 0.12); }
      break;
    case 'lancer':
      k.wedge('hull', [[1.0, 0.55], [1.18, 0], [1.0, -0.55], [0.6, -0.22], [-1.0, -0.2], [-1.05, 0], [-1.0, 0.2], [0.6, 0.22]], 0.22);
      k.box('hull', [1.5, 0.18, 0.2], [-0.15, 0.2, 0]);
      for (const s of [-1, 1]) {
        k.box('hull', [1.0, 0.2, 0.22], [-0.45, -0.02, s * 0.36]);
        k.box('dark', [0.9, 0.06, 0.26], [-0.45, 0.11, s * 0.36]);
        for (let i = 0; i < 3; i++) k.cyl('dark', 0.025, 0.03, 0.2, [-0.2 - i * 0.25, -0.02, s * 0.52], 'z', 6);
      }
      k.box('hull', [0.22, 0.32, 0.18], [-0.35, 0.42, 0]);
      k.box('dark', [0.28, 0.04, 0.24], [-0.35, 0.6, 0]);
      lamp(-0.23, 0.5, 0, 0.03, 0.12);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) lamp(-0.1 - i * 0.2, 0.04, s * 0.49, 0.05);
      k.cyl('dark', 0.012, 0.012, 0.3, [-0.4, 0.75, 0], 'y', 5);
      k.box('trim', [0.6, 0.02, 0.5], [0.75, 0.12, 0]);
      k.greebles('dark', rnd, -0.95, 0.5, -0.18, 0.18, 0.29, 22, 0.08);
      for (const z of [-0.36, 0, 0.36]) engine(-1.15, 0, z, 0.1);
      break;
    case 'warbird':
      for (const s of [-1, 1]) {
        k.wedge('hull', [[0.9, 0.05 * s], [0.3, 0.95 * s], [-0.6, 1.05 * s], [-0.2, 0.4 * s], [-0.5, 0.05 * s]], 0.08, [0, s * 0.16, 0]);
        k.box('dark', [0.5, 0.04, 0.3], [0, s * 0.21, s * 0.6]);
      }
      k.wedge('hull', [[1.1, 0], [0.4, 0.16], [-0.6, 0.13], [-0.6, -0.13], [0.4, -0.16]], 0.3);
      k.box('trim', [0.5, 0.02, 0.12], [0.3, 0.16, 0]);
      lamp(0.78, 0.12, 0, 0.18, 0.04);
      for (const s of [-1, 1]) lamp(-0.55, s * 0.17, s * 1.03);
      k.greebles('dark', rnd, -0.5, 0.5, -0.12, 0.12, 0.15, 10, 0.08);
      engine(-0.75, 0, 0, 0.13);
      for (const s of [-1, 1]) engine(-0.65, s * 0.16, s * 0.9, 0.07);
      break;
    case 'drone': {
      k.box('dark', [1.4, 1.4, 1.4], [0, 0, 0]);
      // machinery on every face
      for (const [ax, sgn] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
        for (let i = 0; i < 14; i++) {
          const u = (rnd() - 0.5) * 1.2, v = (rnd() - 0.5) * 1.2, s = 0.08 + rnd() * 0.22, h = 0.04 + rnd() * 0.12;
          const pos: V3 = [0, 0, 0], size: V3 = [s, s, s];
          pos[ax] = sgn * (0.7 + h / 2); size[ax] = h;
          pos[(ax + 1) % 3] = u; pos[(ax + 2) % 3] = v;
          k.box(rnd() < 0.5 ? 'hull' : 'dark', size, pos);
        }
        for (let i = 0; i < 3; i++) {
          const pos: V3 = [0, 0, 0], size: V3 = [0.5, 0.03, 0.03];
          pos[ax] = sgn * 0.71; size[ax] = 0.02;
          pos[(ax + 1) % 3] = (rnd() - 0.5) * 1.0; pos[(ax + 2) % 3] = (rnd() - 0.5) * 1.0;
          if (ax === 1) { size[0] = 0.03; size[2] = 0.5; }
          k.box('lamp', size, pos);
        }
      }
      engines.push([-0.72, 0, 0]);
      break;
    }
    case 'weaver':
      k.crystal('trim', 0.8, [0, 0, 0], [1.5, 0.55, 0.8]);
      for (const s of [-1, 1]) k.wedge('hull', [[0.2, 0], [-0.4, 0.9 * s], [-0.7, 0.8 * s], [-0.3, 0]], 0.06);
      k.crystal('lamp', 0.25, [0.2, 0, 0], [1.6, 0.6, 0.8]);
      engines.push([-0.8, 0, 0]);
      break;
    case 'freighter': {
      // a spine, a bridge forward, cargo pods slung either side
      k.box('dark', [1.9, 0.12, 0.14], [-0.05, 0, 0]);
      k.wedge('hull', [[1.05, 0], [0.85, 0.16], [0.6, 0.18], [0.6, -0.18], [0.85, -0.16]], 0.24, [0, 0.04, 0]);
      for (let i = 0; i < 4; i++) {
        for (const s of [-1, 1]) {
          k.box('hull', [0.32, 0.26, 0.26], [0.35 - i * 0.36, 0, s * 0.22]);
          k.box('dark', [0.33, 0.04, 0.27], [0.35 - i * 0.36, 0.14, s * 0.22]);
          if (i % 2 === 0) lamp(0.35 - i * 0.36, 0.02, s * 0.37, 0.05);
        }
      }
      k.greebles('dark', rnd, -0.9, 0.5, -0.1, 0.1, 0.07, 10, 0.06);
      for (const s of [-1, 1]) engine(-1.05, 0, s * 0.16, 0.1);
      break;
    }
  }
  dress(k, kind, faction, seeded(kind.length * 17 + faction.length * 5));
  return { root: k.build(factionMaterials(faction)), engines, lamps, lampColour: LAMP[faction] };
}

/** The derelict for the sector event: a lancer hull, dark and dead. */
export function wreck(): Group {
  const design = capitalDesign('lancer', 'custody')!;
  const m: Model = { root: design.k.build(factionMaterials('custody', CAPITAL_GRAIN), 0.04), engines: design.engines, lamps: design.lamps };
  const dead = metal({ tint: 0x4a443f, roughness: 0.8, metalness: 0.5, scale: 1.6 * CAPITAL_GRAIN, worn: 0.5 });
  for (const c of m.root.children as Mesh[]) c.material = c.name === 'lamp' ? new MeshBasicMaterial({ color: new Color(0.6, 0.15, 0.05), toneMapped: false }) : dead;
  m.root.scale.setScalar(4.5);
  return m.root;
}

/**
 * Grown crystal: a dark smoky amber body that lights from inside. Facing
 * the eye it is deep and nearly black; at a glancing angle the edge fills
 * with amber, and every facet takes a slightly different depth, so a hull
 * reads as a cut stone with a light in it, not a painted shape.
 */
export function crystalMaterial(body: number, glow: number, core = 0.01, name = 'thren-crystal'): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(body).multiplyScalar(0.16), roughness: 0.2, metalness: 0.7, flatShading: true, envMapIntensity: 0.8 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uInner = { value: new Color(glow).multiplyScalar(1.5) };
    sh.uniforms.uCore = { value: core };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uInner; uniform float uCore;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 nv = normalize(vViewPosition);
        float edge = pow(1.0 - abs(dot(normalize(normal), nv)), 3.6);
        float facet = fract(sin(dot(floor(normal * 6.0), vec3(12.9, 78.2, 37.7))) * 43758.5) * 0.5 + 0.5;
        totalEmissiveRadiance += uInner * (uCore + edge * 1.7) * facet * facet * facet;`);
  };
  m.customProgramCacheKey = () => name;
  return m;
}

/** How hot a faction's lit slits run: the Office's are a thin quiet line, the Gutter's a working lamp. */
const SLIT: Record<Faction, number> = { gutter: 0.9, custody: 0.85, office: 0.4, voice: 0.55, thren: 0.6 };

/**
 * How each faction's hull catches the light: the structure's roughness and metalness, the coat's metalness (its
 * coloured panels and bands, a little rougher), and what they are meant to read as. Polished metal with the colour
 * toned down (owner 2026-12-27); the tints in look.ts are bright enough for a metal to reflect something.
 */
interface Feel { roughness: number; metalness: number; coat: number; finish: string }
const FEEL: Record<Faction, Feel> = {
  custody: { roughness: 0.32, metalness: 0.6, coat: 0.3, finish: 'polished steel, muted navy bands' },
  gutter: { roughness: 0.55, metalness: 0.5, coat: 0.15, finish: 'scuffed steel, faded rust and ochre' },
  office: { roughness: 0.3, metalness: 0.55, coat: 0.35, finish: 'dark polished graphite' },
  voice: { roughness: 0.42, metalness: 0.65, coat: 0.6, finish: 'blackened iron and polished brass' },
  thren: { roughness: 0.15, metalness: 0.1, coat: 0.04, finish: 'wet grown shell, Cyrite crystal' },
};

/** An independent trader's hull: cared-for polished steel in its owner's muted colours. */
const INDIE_FEEL: Feel = { roughness: 0.38, metalness: 0.5, coat: 0.2, finish: 'polished working hull' };
/** Which livery a trader wears: fixed by its id, spread evenly. */
const INDIE_SET: ReadonlySet<string> = new Set(INDIE);
const liveryOf = (id: number): number => ((id * 2654435761) >>> 0) % LIVERIES.length;
const factionMats = new Map<string, Record<string, Material>>();
/**
 * A faction's metal. `grain` multiplies the plating's repeats per model unit: a capital ship is drawn five times the
 * size of a fighter, so on the fighter's grain its plates would be slabs; finer grain gives it panels and seams.
 */
function factionMaterials(f: Faction, grain = 1, livery = -1): Record<string, Material> {
  const id = `${f}:${grain}:${livery}`;
  let m = factionMats.get(id);
  if (!m) {
    const l = livery >= 0 ? LIVERIES[livery]! : HULL_LOOK[f];
    const feel = livery >= 0 ? INDIE_FEEL : FEEL[f];
    const coat = { painted: true, bump: 0.005, worn: Math.min(1, l.worn + (grain > 1 ? 0.12 : 0)), roughness: feel.roughness + 0.1, metalness: feel.coat, engine: NEON[f].clone().multiplyScalar(0.12), vary: 1 };
    const lit = (c: number, k: number) => new MeshStandardMaterial({ color: c, emissive: new Color(c).multiplyScalar(k), roughness: 0.4, metalness: 0.2 });
    m = {
      hull: metal({ ...coat, tint: l.base, roughness: feel.roughness, metalness: feel.metalness, scale: 1.6 * grain }),
      paint: metal({ ...coat, tint: l.paint, scale: 1.25 * grain }),
      patch: metal({ ...coat, tint: l.patch, scale: 1.35 * grain }),
      dark: metal({ ...coat, tint: l.under, roughness: feel.roughness - 0.05, metalness: feel.metalness, scale: 1.6 * grain }),
      trim: f === 'thren' ? lit(l.trim, GLOW.trim * 0.35) : metal({ ...coat, tint: l.trim, scale: 1.9 * grain, emissive: new Color(l.trim).multiplyScalar(GLOW.trim * 0.12) }),
      glow: lamp(LAMP[f].clone().multiplyScalar(SLIT[f])),
      lamp: lamp(LAMP[f].clone().multiplyScalar(0.9)),
      crystal: crystalMaterial(l.paint, 0x0a6a6e, 0.05),
      violet: crystalMaterial(0x2a1040, 0xd030e0, 0.5, 'thren-violet'),
      flesh: FLESH,
    };
    factionMats.set(id, m);
  }
  return m;
}

/** A faction's hull materials, for a station built in its colours (the raider den is Gutter). */
export function hullMaterials(f: Faction): Record<string, Material> { return factionMaterials(f); }

/** A designed hull built whole in its faction's colours, unscaled (model units): a ship parked at a base. */
export function parkedHull(kind: AlienKind, faction: Faction): Group | null {
  const d = designFor(kind, faction);
  return d ? d.k.build(factionMaterials(faction), 0.04) : null;
}

/** The Thren's grown shell (living.ts): one material for every hull, since nothing in it is per faction. */
const FLESH = new FleshMaterial();

/** How much finer a capital ship's plating is cut than a fighter's. */
const CAPITAL_GRAIN = 2.6;

/** The Patience's size at the Narrows: the boss's (sim/bosses.ts BOSS_R 6, drawn at 0.85). */
const WATCHER_R = 6 * 0.85;

const FLASH = new MeshStandardMaterial({ color: 0x444444, emissive: new Color(3, 2.6, 2.2) });

/**
 * A hull material of its own (to fade it without fading every hull of its kind), shader and all: a material's `clone`
 * leaves out its `onBeforeCompile`, which is the whole of the kit's metal (the plating, the wear, the occlusion), so a
 * plain copy drew a hull that can cloak as flat paint with the plating map smeared over it.
 */
function ownCopy(m: Material): Material {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile;
  c.customProgramCacheKey = m.customProgramCacheKey;
  return c;
}

class HullView {
  readonly root = new Group();
  readonly body = new Group();
  readonly meshes: Mesh[];
  readonly mats: Material[];
  /** Engine nozzles in model space, and whether the flares show. */
  readonly engines: V3[];
  readonly lamps: Lamp[];
  readonly lampColour: Color | undefined;
  readonly strobes: V3[] | undefined;
  flaring = true;
  readonly halo: Sprite;
  private cloaked = -1;
  /** `own`: its own materials, so it can fade (cloak) without fading every hull of its kind. */
  constructor(readonly key: string, model: Model, glowTex: Texture, readonly colour: Color, readonly own = false, extra?: Model) {
    const copy = model.root.clone();
    if (extra) for (const c of extra.root.children) copy.add(c.clone());
    this.meshes = copy.children as Mesh[];
    if (own) for (const m of this.meshes) m.material = ownCopy(m.material as Material);
    this.mats = this.meshes.map((m) => m.material as Material);
    this.body.add(copy);
    this.engines = extra ? [...model.engines, ...extra.engines] : model.engines;
    this.lamps = extra ? [...model.lamps, ...extra.lamps] : model.lamps;
    this.lampColour = model.lampColour;
    this.strobes = extra?.strobes;
    this.halo = new Sprite(new SpriteMaterial({ map: glowTex, color: 0xffffff, blending: AdditiveBlending, depthWrite: false, opacity: 0.6 }));
    this.halo.visible = false;
    this.root.add(this.body, this.halo);
  }

  flash(on: boolean): void {
    this.meshes.forEach((m, i) => { m.material = on ? FLASH : this.mats[i]!; });
  }

  /** A race paint on a hull with its own materials: each one's colour times `tint` (the lights and glass keep theirs). */
  paint(tint: readonly [number, number, number]): void {
    if (!this.own) return;
    for (const m of this.mats) {
      const { color: c, emissive: e } = m as Material & { color?: Color; emissive?: Color };
      if (c && !(e && e.r + e.g + e.b > 0.02)) c.setRGB(c.r * tint[0], c.g * tint[1], c.b * tint[2]);
    }
  }

  /**
   * Fade out as the cloak comes up, and be gone by the time it is on: a cloaked hull (cloak above half) cannot be hit
   * (sim/enemies.ts `cloaked`), so nothing of it is drawn, not a shimmer. The shimmer is the decloak's tell, below half.
   */
  cloak(k: number, time: number): void {
    if (!this.own) return;
    const vis = k <= 0 ? 1 : k >= 0.5 ? 0 : Math.max(0.12, 1 - k * 2) + 0.06 * Math.sin(time * 9) * k;
    if (Math.abs(vis - this.cloaked) < 0.005) return;
    this.cloaked = vis;
    this.body.visible = vis > 0;
    for (const m of this.mats) { m.transparent = vis < 0.99; m.opacity = vis; m.depthWrite = vis >= 0.99; }
    this.flaring = k < 0.5;
  }

  /** The drives and running lights of this hull (see `lights`). */
  flare(streaks: Streaks, size: number, burn: number, time: number, id: number, far: number, sync = false): void {
    if (!this.flaring) return;
    this.body.updateWorldMatrix(true, false);
    lights(streaks, this.body.matrixWorld, this, this.colour, size, burn, time, id, far, sync);
  }
}

const LP = new Vector3(), LBACK = new Vector3(), LFWD = new Vector3();

/**
 * The drives and running lights, as streaks (streaks.ts): a white-hot nozzle
 * and a flame astern along the hull's own axis, so the plume points where the
 * ship is not going. `m` is the hull's world matrix; `size` its scale in the
 * world; `far` grows the flare with distance so a drive still shows from
 * across the sky.
 */
function lights(streaks: Streaks, m: Matrix4, model: { engines: V3[]; lamps: Lamp[]; lampColour?: Color | undefined; strobes?: V3[] | undefined }, colour: Color, size: number, burn: number, time: number, id: number, far: number, sync = false): void {
  const flick = 1 + Math.sin(time * 31 + id) * 0.06;
  LBACK.set(-1, 0, 0).transformDirection(m);
  LFWD.set(1, 0, 0).transformDirection(m);
  // running lights: a few points that blink out of step, windows that stay lit
  for (let i = 0; i < model.lamps.length; i++) {
    const [lx, ly, lz, len, wid] = model.lamps[i]!;
    // a pack holding its stations blinks as one, quick and in step: the tell that they are about to come together
    const slit = len !== wid, blink = slit ? 1 : sync ? 0.3 + 0.9 * Math.max(0, Math.sin(time * 7) * 3 - 1.5) : 0.35 + 0.65 * Math.max(0, Math.sin(time * 2.4 + id * 1.7 + i * 2.1) * 3 - 1.2);
    if (!slit && blink < 0.05) continue;
    LP.set(lx, ly, lz).applyMatrix4(m);
    streaks.push(LP.x, LP.y, LP.z, LFWD.x, LFWD.y, LFWD.z,
      Math.max(len * size, 0.05) * far, Math.max(wid * size, 0.05) * far, slit ? STREAK.slug : STREAK.orb, model.lampColour ?? colour, blink * (slit ? 0.9 : 1.1), 0);
  }
  // an elite's warning strobes: hard red, on and off, the two sides out of step
  if (model.strobes) {
    for (let i = 0; i < model.strobes.length; i++) {
      if (Math.sin(time * 11 + id + (i % 2 ? Math.PI : 0)) < 0.35) continue;
      const q = model.strobes[i]!;
      LP.set(q[0], q[1], q[2]).applyMatrix4(m);
      streaks.push(LP.x, LP.y, LP.z, LFWD.x, LFWD.y, LFWD.z, Math.max(0.09 * size, 0.06) * far, Math.max(0.09 * size, 0.06) * far, STREAK.orb, STROBE, 1.3, 0);
    }
  }
  for (const e of model.engines) {
    LP.set(e[0], e[1], e[2]).applyMatrix4(m);
    // the flame trails behind the nozzle: its head is at the nozzle
    streaks.push(LP.x, LP.y, LP.z, LFWD.x, LFWD.y, LFWD.z, size * (0.7 + 1.1 * burn) * flick * far, size * 0.2 * far, STREAK.torp, colour, 0.5, time * 5 + id);
    streaks.push(LP.x, LP.y, LP.z, LBACK.x, LBACK.y, LBACK.z, size * 0.3 * far, size * 0.3 * far, STREAK.orb, colour, 0.45, time * 3 + id);
  }
}

/** What the view keeps of each hull between frames: last velocity and heading, how hard the drives push, how fast it turns. */
interface Track { vx: number; vy: number; vz: number; face: number; thrust: number; turn: number; puff: number; smoke: number; rolled: boolean; seen: number }

/** Steering puffs and damage trails only show this close to the camera: past it they are a few pixels. */
const NEAR_FX = 95;
/** The thin grey trail a hull leaves astern once it is down to half its armour. */
const DAMAGE_SMOKE: [number, number, number] = [0.36, 0.35, 0.33];

const MAX_BATCH = 48;
/** A hull's small parts (the patches and trim), which a far hull can go without (HullLod.far). */
const MINOR = new Set(['patch', 'trim']);
/** Parts whose shadow nobody would miss (the small ones and the lights), left out of the shadow map under a HullLod. */
const SHADOWLESS = new Set(['patch', 'trim', 'glow', 'lamp']);
/** A far hull's parts drawn together (HullLod.far): the plating in one draw, the lights in another, each part's tint carried per vertex. */
const FAR_MERGE = [['hull', 'paint', 'dark'], ['glow', 'lamp']];

/**
 * Race's economies for the batched hulls (render/race.ts), off in the open game: a batch is culled against the view
 * from its hulls' own bounds, casts a shadow only with a hull within `shadow` of the camera, and when every hull in it
 * is further than `far` drops its small parts and draws the rest as two (farHull).
 */
export interface HullLod { shadow: number; far: number }

const WHITE = new Color(1, 1, 1), SOOT = new Color();

/**
 * Every plain hull of one model (kind and faction) in one set of draws: an
 * InstancedMesh per material, so twenty scouts cost what one does. Hulls that
 * need their own state (a cloak fading its materials, an elite's halo) stay
 * a HullView. A hit flash moves the hull to a second set drawn in the flash
 * material for the few frames it lasts.
 */
class HullBatch {
  private readonly sets: InstancedMesh[][];
  private readonly counts = [0, 0];
  /** The nearest hull to the camera this frame (HullLod), in world units. */
  private near = Infinity;
  /** The far hull (HullLod.far), built only where a HullLod asks: merged parts, and the names of the parts they stand for. */
  private readonly far: InstancedMesh[] = [];
  private readonly merged = new Set<string>();
  constructor(scene: Scene, readonly model: Model, readonly colour: Color, lod = false) {
    const src = model.root.children as Mesh[];
    if (lod) for (const names of FAR_MERGE) {
      const part = farPart(src, names);
      if (!part) continue;
      const im = new InstancedMesh(part.geo, part.mat, MAX_BATCH);
      im.name = 'far';
      im.count = 0;
      im.visible = false;
      im.receiveShadow = true;
      im.castShadow = false;
      im.setColorAt(0, WHITE);
      scene.add(im);
      this.far.push(im);
      for (const n of part.names) this.merged.add(n);
    }
    this.sets = [0, 1].map((flash) => src.map((m) => {
      const im = new InstancedMesh(m.geometry, flash ? FLASH : (m.material as Material), MAX_BATCH);
      im.name = m.name;
      im.count = 0;
      im.receiveShadow = true;
      im.visible = false;
      // drawn from the origin's bounding sphere otherwise: cull nothing, as the streaks do
      im.frustumCulled = false;
      // each hull its own soot: the colour per instance darkens a hull as its armour goes (set in add)
      im.setColorAt(0, WHITE);
      instancedCaster(im);
      scene.add(im);
      return im;
    }));
  }

  begin(): void {
    this.counts[0] = this.counts[1] = 0;
    this.near = Infinity;
  }

  /** How far this frame's hull is from the camera, for the race's economies. */
  seen(dist: number): void {
    this.near = Math.min(this.near, dist);
  }

  /**
   * Place one hull. False when the batch is full (the hull is simply not drawn). `left` is its armour left (0 to 1): a
   * hull that has taken a beating is blackened with soot and scorch, the paint and plating dulled toward char.
   */
  add(m: Matrix4, flash: boolean, left = 1): boolean {
    const k = flash ? 1 : 0, i = this.counts[k]!;
    if (i >= MAX_BATCH) return false;
    const t = Math.min(1, Math.max(0, (0.9 - left) / 0.7));
    SOOT.setScalar(1 - 0.55 * t * t * (3 - 2 * t));
    for (const im of this.sets[k]!) { im.setMatrixAt(i, m); im.setColorAt(i, SOOT); }
    if (!flash) for (const im of this.far) { im.setMatrixAt(i, m); im.setColorAt(i, SOOT); }
    this.counts[k] = i + 1;
    return true;
  }

  end(lod: HullLod | null = null): void {
    const far = !!lod && this.near > lod.far;
    for (const im of this.far) {
      im.count = this.counts[0]!;
      im.visible = far && im.count > 0;
      if (!im.visible) continue;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
    }
    for (const k of [0, 1]) {
      for (const im of this.sets[k]!) {
        im.count = this.counts[k]!;
        im.visible = im.count > 0;
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        if (!lod || !im.visible) continue;
        if (far && (MINOR.has(im.name) || (k === 0 && this.merged.has(im.name)))) { im.visible = false; continue; }
        im.castShadow = this.near <= lod.shadow && !SHADOWLESS.has(im.name);
        // bounds from this frame's hulls, so a batch behind the camera is not drawn at all
        im.computeBoundingSphere();
        im.frustumCulled = true;
      }
    }
  }

  /** Throwaway instanced meshes on the same materials, for compiling their programs ahead of play. */
  gallery(): InstancedMesh[] {
    return [...this.sets.flat(), ...this.far].map((im) => {
      const w = new InstancedMesh(im.geometry, im.material, 1);
      w.setColorAt(0, WHITE);
      w.frustumCulled = false;
      instancedCaster(w);
      return w;
    });
  }
}


export class EnemyView {
  private readonly models = new Map<string, Model>();
  private readonly capitals = new Map<string, Model>();
  private readonly elites = new Map<string, Model>();
  private readonly pools = new Map<string, HullView[]>();
  private readonly live = new Map<number, HullView>();
  private readonly batches = new Map<string, HullBatch>();
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly p = new Vector3();
  private readonly sc = new Vector3();
  private readonly beams: Mesh[] = [];
  private readonly webs: LineSegments[] = [];
  /** The capital ships on show: one in a fight, five in the review world. */
  private readonly bossViews = new Map<number, { root: Group; hull: HullView; mats: Material[] }>();
  private readonly c = new Color();
  private time = 0;
  /** The camera's position, for distance-aware glow sizes. */
  readonly eye = new Vector3();
  /** Race's economies for the batched hulls, and the camera they're measured from (null in the open game). */
  lod: HullLod | null = null;
  readonly lodEye = new Vector3();
  /** Where steering puffs and damage smoke go; the bench and the game set it. */
  fx: Effects | null = null;
  private readonly tracks = new Map<number, Track>();
  /** Hulls breaking in two (render/breakup.ts), and where each live hull was drawn last, so a kill can break the hull it was. */
  private readonly breaks: HullBreaks;
  private readonly poses = new Map<number, { m: Matrix4; r: number; root: Group; vel: Vector3; frame: number }>();
  /** Off on the calm effects (render/sector.ts sets it with Effects.calm). */
  breakUp = true;
  private readonly spare: Track[] = [];
  private frame = 0;

  constructor(private readonly scene: Scene, private readonly glowTex: Texture, private readonly streaks: Streaks) {
    this.breaks = new HullBreaks(scene);
    for (let i = 0; i < 8; i++) {
      const b = new Mesh(new BoxGeometry(1, 1, 1).translate(0.5, 0, 0), new MeshBasicMaterial({ color: NEON.voice.clone(), transparent: true, blending: AdditiveBlending, depthWrite: false }));
      b.visible = false;
      scene.add(b);
      this.beams.push(b);
    }
    const webGeo = webGeometry();
    for (let i = 0; i < 12; i++) {
      const w = new LineSegments(webGeo, new LineBasicMaterial({ color: WEB.clone(), transparent: true, toneMapped: false }));
      w.visible = false;
      scene.add(w);
      this.webs.push(w);
    }
  }

  private tradersQueued = false;

  /**
   * The independent traders' hulls (five classes in five liveries), built one at a time while the page is idle. Each is 7 to 20 ms
   * of building on the cloud bench (docs/PERF.md pass 40), which stalled a frame the first time that class and livery flew into
   * view. They share the fleets' shader programs, so only the build waited; once built a model is kept, as before.
   */
  buildTradersWhenIdle(): void {
    if (this.tradersQueued) return;
    this.tradersQueued = true;
    const todo: Array<[string, number]> = [];
    for (const v of INDIE) for (let l = 0; l < LIVERIES.length; l++) todo.push([v, l]);
    const idle = (f: (d: { timeRemaining(): number }) => void) =>
      typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(() => f({ timeRemaining: () => 8 }), 50);
    const next = (d: { timeRemaining(): number }) => {
      // one hull a slot, and only with room for it: a slot cut short waits for the next
      if (d.timeRemaining() >= 6) { const [v, l] = todo.shift()!; this.indie(v, l); }
      if (todo.length) idle(next);
    };
    idle(next);
  }

  /**
   * One of every hull, and the hit flash, for warming the shaders up before
   * a run: a program compiled mid-fight is a stall on a phone.
   */
  gallery(): Group {
    const g = new Group();
    for (const kind of ALIEN_ORDER) {
      const f = ALIEN_TYPES[kind].faction;
      g.add(new HullView(kind, this.model(kind, f), this.glowTex, NEON[f]).root);
    }
    g.add(new Mesh(new BoxGeometry(1, 1, 1), FLASH));
    // and a hull half cloaked: a fading hull draws see-through, which is another program for every material it has
    const fading = new HullView('scout', this.model('scout', 'office'), this.glowTex, NEON.office, true);
    fading.cloak(0.25, 0);
    g.add(fading.root);
    for (const kind of ALIEN_ORDER) g.add(...this.batch(kind, ALIEN_TYPES[kind].faction).gallery());
    return g;
  }

  /** The batches made so far (the race's ships), each in its own materials and the hit flash, for a warm-up's compile. */
  batchGallery(): Group {
    const g = new Group();
    for (const b of this.batches.values()) g.add(...b.gallery());
    return g;
  }

  /** A capital ship's hull: the fighter's design in finer plating, built the first time one arrives. */
  /** A capital's hull for the bench: the model on its own, nose +X, of unit radius. */
  capitalHull(kind: AlienKind, faction: Faction): Group { return this.capitalModel(kind, faction).root.clone(); }

  private capitalModel(kind: AlienKind, faction: Faction): Model {
    const key = `${kind}:${faction}`;
    let m = this.capitals.get(key);
    if (!m) {
      const design = capitalDesign(kind, faction);
      m = design ? { root: design.k.build(factionMaterials(faction, CAPITAL_GRAIN), 0.04), engines: design.engines, lamps: design.lamps, lampColour: LAMP[faction] } : this.model(kind, faction);
      this.capitals.set(key, m);
    }
    return m;
  }

  /** What a hull is made of, for the review benches: triangles in the fighter's model and in the capital's, and its metal. */
  hullInfo(kind: AlienKind, faction: Faction, variant = ''): { tris: number; capitalTris: number; feel: string } {
    const count = (g: Group) => { let n = 0; for (const c of g.children as Mesh[]) { const geo = c.geometry; n += (geo.index ? geo.index.count : geo.attributes.position!.count) / 3; } return n; };
    const f = FEEL[faction];
    if (INDIE_SET.has(variant)) return { tris: count(this.indie(variant, 0).root), capitalTris: 0, feel: `rough ${INDIE_FEEL.roughness} · metal ${INDIE_FEEL.metalness} · ${INDIE_FEEL.finish}` };
    return { tris: count(this.model(kind, faction).root), capitalTris: count(this.capitalModel(kind, faction).root), feel: `rough ${f.roughness} · metal ${f.metalness} · ${f.finish}` };
  }

  /** An elite's accessories for a hull, built once per elite, kind and faction. */
  private dress(kind: AlienKind, faction: Faction, elite: EliteId): Model {
    const key = `${elite}:${kind}:${faction}`;
    let m = this.elites.get(key);
    if (!m) {
      const d = eliteDesign(elite, EXTENT_ELITE[kind], kind.length * 13 + elite.length * 7);
      m = { root: d.k.build(factionMaterials(faction), 0.04), engines: d.engines, lamps: d.lamps, strobes: d.strobes };
      this.elites.set(key, m);
    }
    return m;
  }

  /** Where a hull was drawn this frame, kept for a kill (plain hulls by their batch's model, the rest by their own). */
  private pose(al: Alien, plain: boolean): void {
    let p = this.poses.get(al.id);
    if (!p) { p = { m: new Matrix4(), r: 1, root: (plain ? this.batch(al.kind, al.faction, al).model : this.modelOf(al)).root, vel: new Vector3(), frame: 0 }; this.poses.set(al.id, p); }
    p.m.copy(this.m); p.r = al.r; p.vel.set(al.vx, al.vy, al.vz); p.frame = this.frame;
  }

  private readonly breakFx: BreakFx = {
    burn: (x, y, z, size) => { this.fx?.burst(x, y, z, 3, [3, 1.3, 0.35], 3 + size * 3, 0.16 + size * 0.1, 0.35); this.fx?.dust(x, y, z, 0.3 + size * 0.4, [0.07, 0.065, 0.06], 1, 0.8, 1, 0.22); },
    pop: (x, y, z, size) => this.fx?.explode(x, y, z, size, [2.4, 1.2, 0.4], 'metal'),
  };

  /** A hull killed outright breaks in two, if it was in sight and there is room (render/breakup.ts). Drones and seeds just go up. */
  breakHull(id: number, kind: string, rnd: () => number = Math.random): boolean {
    const p = this.poses.get(id);
    if (!this.breakUp || !p || kind === 'drone' || p.r < 1) return false;
    return this.breaks.spawn(p.root, p.m, p.r, p.vel, rnd);
  }

  /** The model key of one hull: its kind and faction, or an independent trader's class and livery. */
  private keyOf(al: Alien): string { return INDIE_SET.has(al.variant) ? `${al.variant}:L${liveryOf(al.id)}` : `${al.kind}:${al.faction}`; }

  /** An independent trader's hull in one livery, built once. */
  private indie(variant: string, livery: number): Model {
    const key = `${variant}:L${livery}`;
    let m = this.models.get(key);
    if (!m) {
      const d = indieDesign(variant)!;
      m = { root: d.k.build(factionMaterials('gutter', 1, livery), 0.04), engines: d.engines, lamps: d.lamps, lampColour: LAMP.gutter };
      this.models.set(key, m);
    }
    return m;
  }

  private modelOf(al: Alien): Model { return INDIE_SET.has(al.variant) ? this.indie(al.variant, liveryOf(al.id)) : this.model(al.kind, al.faction); }

  private model(kind: AlienKind, faction: Faction): Model {
    const key = `${kind}:${faction}`;
    let m = this.models.get(key);
    if (!m) {
      m = build(kind, faction);
      // working hulls outside the government carry the rebels' mark scratched on their plates (docs/LORE.md)
      if (MARKED.has(key)) markHull(m.root);
      this.models.set(key, m);
    }
    return m;
  }

  private batch(kind: AlienKind, faction: Faction, al?: Alien): HullBatch {
    const key = al ? this.keyOf(al) : `${kind}:${faction}`;
    let b = this.batches.get(key);
    if (!b) { b = new HullBatch(this.scene, al ? this.modelOf(al) : this.model(kind, faction), NEON[faction], !!this.lod); this.batches.set(key, b); }
    return b;
  }

  private take(al: Alien): HullView {
    const key = `${this.keyOf(al)}:${al.canCloak ? 1 : 0}:${al.elite ?? ''}:${al.paint?.join(',') ?? ''}`;
    let pool = this.pools.get(key);
    if (!pool) { pool = []; this.pools.set(key, pool); }
    let v = pool.pop();
    if (!v) {
      v = new HullView(key, this.modelOf(al), this.glowTex, NEON[al.faction], al.canCloak || !!al.paint, al.elite ? this.dress(al.kind, al.faction, al.elite) : undefined);
      if (al.paint) v.paint(al.paint);
    }
    this.scene.add(v.root);
    return v;
  }

  /**
   * This frame's thrust and turn for one hull, from how its velocity and heading changed since the last frame, smoothed so the
   * sim's fixed steps don't flicker the drives. Close to the camera it also vents: a puff from the nose on a hard turn or a
   * hard brake, one from the flank when it starts a jink, and below half armour a thin trail of smoke astern.
   */
  private track(al: Alien, dt: number, dist: number): Track {
    let t = this.tracks.get(al.id);
    if (!t) {
      t = this.spare.pop() ?? { vx: 0, vy: 0, vz: 0, face: 0, thrust: 0, turn: 0, puff: 0, smoke: 0, rolled: false, seen: 0 };
      t.vx = al.vx; t.vy = al.vy; t.vz = al.vz; t.face = al.face; t.thrust = 0; t.turn = 0; t.puff = 0; t.smoke = 0; t.rolled = al.roll >= 0;
      this.tracks.set(al.id, t);
    }
    t.seen = this.frame;
    if (dt <= 0) return t;
    const fx = Math.cos(al.face), fz = -Math.sin(al.face), sx = -fz, sz = fx;
    const along = ((al.vx - t.vx) * fx + (al.vz - t.vz) * fz) / dt / Math.max(1, ALIEN_TYPES[al.kind].accel);
    let dface = al.face - t.face;
    dface -= Math.round(dface / (Math.PI * 2)) * Math.PI * 2;
    const k = 1 - Math.exp(-dt * 6);
    t.thrust += (Math.min(1.2, Math.max(0, along)) - t.thrust) * k;
    t.turn += (dface / dt - t.turn) * k;
    t.vx = al.vx; t.vy = al.vy; t.vz = al.vz; t.face = al.face;
    t.puff -= dt;
    const fxv = this.fx;
    if (!fxv || dist > NEAR_FX || al.kind === 'drone' || al.cloak > 0.3) { t.rolled = al.roll >= 0; return t; }
    const r = al.r, x = this.p.x, y = this.p.y, z = this.p.z;
    if (al.roll >= 0 && !t.rolled) {
      // the flank thrusters kick the roll off
      const d = -al.rollDir;
      fxv.gas(x + sx * d * r * 0.6, y, z + sz * d * r * 0.6, sx * d, 0.35, sz * d, 6, al.vx, al.vz, 0.85);
      t.puff = 0.12;
    } else if (t.puff <= 0 && Math.abs(t.turn) > 1.5) {
      // the nose jets on the outside of a hard turn
      const d = Math.sign(t.turn), nx = x + fx * r * 1.15, nz = z + fz * r * 1.15;
      fxv.gas(nx, y, nz, sx * d, 0.1, sz * d, 3, al.vx, al.vz, 0.7);
      t.puff = 0.1;
    } else if (t.puff <= 0 && along < -0.6) {
      // retro jets on a hard brake, forward from the nose
      fxv.gas(x + fx * r * 1.15, y, z + fz * r * 1.15, fx, 0, fz, 3, al.vx, al.vz, 0.7);
      t.puff = 0.12;
    }
    t.rolled = al.roll >= 0;
    const left = al.hp / al.maxHp;
    if (left <= 0.5 && left >= 0.34 && al.maxHp > 2) {
      t.smoke -= dt;
      if (t.smoke <= 0) {
        t.smoke = 0.06;
        fxv.dust(x - fx * r * 1.45, y + 0.1, z - fz * r * 1.45, 0.5 + r * 0.18, DAMAGE_SMOKE, 1, 0.5, 1.3, 0.42);
      }
    }
    return t;
  }

  update(aliens: readonly Alien[], bosses: readonly Boss[], shots: readonly Shot[], webs: readonly Web[], alpha: number, dt: number): void {
    this.time += dt;
    this.frame++;
    SPIN_TIME.value = this.time % SPIN_LOOP;
    const back = (1 - alpha) * STEP;

    // plain hulls: batched per model. Cloakers and elites keep a view of their own.
    for (const b of this.batches.values()) b.begin();
    const seen = new Set<number>();
    for (const al of aliens) {
      const plain = !al.canCloak && !al.elite && !al.paint;
      this.p.set(al.x - al.vx * back, al.y - al.vy * back, al.z - al.vz * back);
      if (al.kind === 'drone') {
        this.e.set(0, this.time * 0.4 + al.id, 0);
      } else {
        // yaw, then pitch with the climb, then bank (and a jink's barrel roll)
        const hs = Math.hypot(al.vx, al.vz);
        const pitch = Math.atan2(al.vy, Math.max(4, hs)) * 0.8;
        const roll = al.roll >= 0 ? al.rollDir * Math.PI * 2 * smooth(al.roll / JINK_ROLL) : 0;
        this.e.set(al.bank + roll + Math.sin(this.time * 1.7 + al.id) * 0.04, al.face, pitch, 'YZX');
      }
      const dist = this.p.distanceTo(this.eye);
      // the drives follow the thrust: a coasting hull runs them low, one pushing hard lights them long, and the pack's go lights every member at once
      const tr = this.track(al, dt, dist);
      const cruise = 0.45 * Math.min(1, Math.hypot(al.vx, al.vy, al.vz) / 30);
      let burn = Math.max(cruise + tr.thrust * 0.9, al.burst ? 1 + al.burst * 1.4 : 0);
      // a hull down to half its armour runs a drive that catches and cuts out
      const left = al.hp / al.maxHp;
      if (left <= 0.5 && al.maxHp > 2 && Math.sin(this.time * 23 + al.id) * Math.sin(this.time * 7.3 + al.id * 2) > 0.45) burn *= 0.15;
      // the pack's tell, or a hull of traffic flashing its lights as it gives way
      const sync = (al.mode === 'muster' && !al.play?.go) || (al.signal ?? 0) > 0;
      // engines read from far off: the flare keeps a size on screen as the hull shrinks with distance
      const far = Math.min(2.4, Math.sqrt(Math.max(1, dist / 40)));
      this.q.setFromEuler(this.e);
      if (al.onLane) this.q.premultiply(LANE_Q.set(al.onLane.x, al.onLane.y, al.onLane.z, al.onLane.w));
      this.m.compose(this.p, this.q, this.sc.setScalar(al.r));
      this.pose(al, plain);
      if (plain) {
        const batch = this.batch(al.kind, al.faction, al);
        batch.add(this.m, al.hitT > 0, al.maxHp > 1 ? al.hp / al.maxHp : 1);
        if (this.lod) batch.seen(this.p.distanceTo(this.lodEye));
        lights(this.streaks, this.m, batch.model, batch.colour, al.r, burn, this.time, al.id, far, sync);
        continue;
      }
      seen.add(al.id);
      let v = this.live.get(al.id);
      if (!v) { v = this.take(al); this.live.set(al.id, v); }
      v.root.position.copy(this.p);
      v.root.scale.setScalar(al.r);
      if (al.onLane) v.body.quaternion.copy(this.q); else v.body.rotation.copy(this.e);
      v.flash(al.hitT > 0 && al.cloak < 0.5);
      v.cloak(al.cloak, this.time + al.id);
      v.halo.visible = !!al.elite && al.cloak < 0.5;
      if (al.elite) {
        (v.halo.material as SpriteMaterial).color.copy(ELITE_GLOW[al.elite]).multiplyScalar(al.elite === 'volatile' ? 0.22 + 0.12 * Math.sin(this.time * 12) : 0.24);
        v.halo.scale.setScalar(2.6 + Math.sin(this.time * 3 + al.id) * 0.15);
      }
      v.flare(this.streaks, al.r, burn, this.time, al.id, far, sync);
    }
    for (const b of this.batches.values()) b.end(this.lod);
    for (const [id, t] of this.tracks) if (t.seen !== this.frame) { this.tracks.delete(id); this.spare.push(t); }
    // a pose kept a moment past the hull, so the kill's event (read after this update) still finds it
    for (const [id, p] of this.poses) if (this.frame - p.frame > 2) this.poses.delete(id);
    this.breaks.update(dt, this.fx ? this.breakFx : null);
    for (const [id, v] of this.live) {
      if (seen.has(id)) continue;
      v.root.removeFromParent();
      this.pools.get(v.key)!.push(v);
      this.live.delete(id);
    }

    // the capital ships
    for (const [id, bv] of this.bossViews) {
      if (bosses.some((b) => b.id === id)) continue;
      bv.root.removeFromParent();
      this.bossViews.delete(id);
    }
    for (const boss of bosses) {
      const bv = this.bossViews.get(boss.id) ?? this.makeBoss(boss);
      bv.root.position.set(boss.x - boss.vx * back, boss.y - boss.vy * back, boss.z - boss.vz * back);
      const pitch = boss.arriving ? Math.atan2(boss.vy, Math.max(6, Math.hypot(boss.vx, boss.vz))) * 0.5 : 0;
      bv.hull.body.rotation.set(Math.sin(this.time * 0.6) * 0.03, boss.face, pitch, 'YZX');
      if (boss.faction === 'voice') bv.hull.body.rotation.y = this.time * 0.15;
      // untargetable above half cloak (sim/bosses.ts), so unseen too
      const vis = boss.cloak >= 0.5 ? 0 : 1 - boss.cloak * 1.6;
      bv.hull.body.visible = vis > 0;
      for (const m of bv.mats) { m.opacity = vis; m.transparent = vis < 1; }
      bv.hull.flaring = boss.cloak < 0.5;
      bv.hull.flare(this.streaks, boss.r * 0.85, 0.5, this.time, boss.id, 1);
      bv.hull.flash(boss.hitT > 0);
    }

    // Calloway's ship at the Narrows (sim/narrows.ts): a capital in sight off the gate's flank, watching, no part of the fight
    this.drawWatcher();

    // enemy fire: a hot slug in a glow of its faction's colour; plasma is a pulsing orb
    for (const b of shots) {
      if (b.from === 'tutor-missile') {
        // the opening's torpedo: a long hot body with a white-orange head, so it reads from across the screen
        this.c.setRGB(3.4, 1.5, 0.5);
        this.streaks.push(b.x - b.vx * back, b.y - b.vy * back + 0.1, b.z - b.vz * back, b.vx, b.vy, b.vz, 1.5, 0.5, STREAK.slug, this.c, 1.3, this.time * 2 + b.id * 0.31);
        continue;
      }
      const plasma = b.hp > 0, r = plasma ? b.r * (1.1 + Math.sin(this.time * 14 + b.id) * 0.15) : b.r;
      this.c.copy(NEON[b.faction]).multiplyScalar(plasma ? 0.7 : 0.55);
      this.streaks.push(b.x - b.vx * back, b.y - b.vy * back + 0.1, b.z - b.vz * back, b.vx, b.vy, b.vz,
        plasma ? r * 4.2 : r * 7, plasma ? r * 3.2 : r * 2.6, plasma ? STREAK.orb : STREAK.slug, this.c, plasma ? 1.2 : 0.9, this.time * 2 + b.id * 0.31);
    }

    // beams: a thin telegraph while winding up, then the cut
    const bms = [
      ...aliens.filter((a) => a.beamT > 0).map((a) => ({ x: a.x, y: a.y, z: a.z, beamT: a.beamT, beamAng: a.beamAng })),
      ...bosses.flatMap((boss) => boss.beams.filter((b) => b.beamT > 0).map((b) => ({ ...b, y: boss.y }))),
    ];
    this.beams.forEach((mesh, i) => {
      const b = bms[i];
      mesh.visible = !!b;
      if (!b) return;
      const live = b.beamT <= BEAM_FIRE;
      const w = live ? 0.55 + Math.sin(this.time * 40) * 0.08 : 0.08;
      mesh.position.set(b.x, b.y + 0.2, b.z);
      mesh.rotation.set(0, b.beamAng, 0);
      mesh.scale.set(BEAM_LEN, w, w);
      (mesh.material as MeshBasicMaterial).opacity = live ? 1 : 0.45;
    });

    // webs
    this.webs.forEach((mesh, i) => {
      const w = webs[i];
      mesh.visible = !!w && w.r > 0.1;
      if (!w) return;
      mesh.position.set(w.x, 0.05, w.z);
      mesh.scale.setScalar(w.r);
      mesh.rotation.y = this.time * 0.3 + w.id;
      (mesh.material as LineBasicMaterial).opacity = Math.min(1, w.life);
    });

  }

  /** Where the Patience is at the Narrows, set by the sector before update (null: not there). */
  watcher: { x: number; z: number; face: number } | null = null;
  private watcherView: HullView | null = null;

  private drawWatcher(): void {
    const w = this.watcher;
    if (!w) { if (this.watcherView) this.watcherView.root.visible = false; return; }
    if (!this.watcherView) {
      // the same hull the Threshold's Patience flies (makeBoss: a Custody lancer in capital plating, at the boss's size)
      const v = new HullView('lancer', this.capitalModel('lancer', 'custody'), this.glowTex, NEON.custody);
      v.root.scale.setScalar(WATCHER_R);
      this.scene.add(v.root);
      this.watcherView = v;
    }
    const v = this.watcherView;
    v.root.visible = true;
    v.root.position.set(w.x, 0, w.z);
    v.body.rotation.set(Math.sin(this.time * 0.4) * 0.02, w.face, 0, 'YZX');
    v.flare(this.streaks, WATCHER_R, 0.35, this.time, -7731, 1);
  }

  private makeBoss(b: Boss) {
    const kind = { gutter: 'raptor', custody: 'lancer', office: 'warbird', voice: 'drone', thren: 'weaver' }[b.faction] as AlienKind;
    const model = this.capitalModel(kind, b.faction);
    // its own materials, so the cloak can fade them
    const own: Model = { root: model.root.clone(), engines: model.engines, lamps: model.lamps, lampColour: model.lampColour };
    const mats: Material[] = [];
    for (const m of own.root.children as Mesh[]) { m.material = (m.material as Material).clone(); mats.push(m.material); }
    const hull = new HullView(kind, own, this.glowTex, NEON[b.faction]);
    hull.root.scale.setScalar(b.r * 0.85);
    const root = new Group();
    root.add(hull.root);
    this.scene.add(root);
    const view = { root, hull, mats };
    this.bossViews.set(b.id, view);
    return view;
  }
}

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

/** A Thren web of unit radius: three rings and eight spokes. */
function webGeometry(): BufferGeometry {
  const pts: number[] = [];
  for (const r of [0.35, 0.68, 1]) {
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2;
      pts.push(Math.cos(a0) * r, 0, Math.sin(a0) * r, Math.cos(a1) * r, 0, Math.sin(a1) * r);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    pts.push(0, 0, 0, Math.cos(a), 0, Math.sin(a));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pts, 3));
  return g;
}
