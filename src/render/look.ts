import type { Faction } from '../sim/enemies';

// ── one look for the whole game ──────────────────────────────────────────
// The paint, trim and glow of every faction's hulls in one table, and the
// emissive ceilings the rest of the renderer keeps under (docs/ART-PASS.md).
// A hull is a painted coat chipped to dark metal at the edges, the way the
// Wayward is; the faction is told by the coat, the trim line and the engines.

export interface HullLook {
  /** The bare structure: dark metal under the paint, seen in seams and where the paint is gone. */
  base: number;
  /** The main coat on armour plates. */
  paint: number;
  /** A replacement or older coat: a patched panel, a second colour. */
  patch: number;
  /** The darker undercoat of machinery. */
  under: number;
  /** The trim line, stripes and markings. */
  trim: number;
  /** Hard use, 0 to 1 (wear.ts). */
  worn: number;
}

// Each faction's hulls are dark structure with its coat on the armour: the
// colour sits on plates, so a silhouette shows its construction.
export const HULL_LOOK: Record<Faction, HullLook> = {
  // Custody: navy enamel on gunmetal, lighter navy panels (was a pale grey-white that washed the hulls out, owner 2026-11-21), orange warning decals
  custody: { base: 0x575d67, paint: 0x34598a, patch: 0x4d6d92, under: 0x40454e, trim: 0xd8672a, worn: 0.16 },
  // Gutter: oxidised iron, rust plate, scuffed industrial yellow, hazard stripes
  gutter: { base: 0x5e5853, paint: 0xa84b1b, patch: 0xc9941f, under: 0x4a4540, trim: 0xd99b26, worn: 0.35 },
  // Office: carbon composite and cold slate, a cold-white diagnostic line, nothing else
  office: { base: 0x404349, paint: 0x565a62, patch: 0x666a73, under: 0x313338, trim: 0xe6eaf0, worn: 0.12 },
  // Voice: blackened iron with tarnished brass, a furnace-orange seam
  voice: { base: 0x48413b, paint: 0x9a7a44, patch: 0x6e5832, under: 0x37312c, trim: 0xc4501a, worn: 0.8 },
  // Thren: obsidian under violet and pearl teal, magenta in the veins
  thren: { base: 0x3a2f48, paint: 0x52287f, patch: 0x0e8388, under: 0x2e253a, trim: 0xe024c3, worn: 0.3 },
};

/**
 * Independent traders' liveries (sim INDIE): each hull of the free trade wears one, picked by its id, so a busy lane
 * shows owners, not a faction. Restrained working colours; no red (red is threat).
 */
export const LIVERIES: HullLook[] = [
  // cream and teal over graphite, an amber stripe
  { base: 0x55585e, paint: 0xcfc6ae, patch: 0x2f6f78, under: 0x3e4045, trim: 0xc9963a, worn: 0.22 },
  // ochre and bone on charcoal
  { base: 0x505257, paint: 0xb8862e, patch: 0xc9bfa5, under: 0x3c3d41, trim: 0x2a2c30, worn: 0.28 },
  // white with a teal band
  { base: 0x5a5e64, paint: 0xd8d8d2, patch: 0x3c7d86, under: 0x404348, trim: 0x8a9096, worn: 0.16 },
  // forest green and bone, brass trim
  { base: 0x515651, paint: 0x587a5b, patch: 0xcfc6ae, under: 0x3b403b, trim: 0xb8862e, worn: 0.3 },
  // slate blue with an orange band
  { base: 0x52565d, paint: 0x667d98, patch: 0xc77a2e, under: 0x3c4047, trim: 0xd8d2c0, worn: 0.24 },
];

/** Emissive ceilings (linear, before tone mapping). Nothing but a weapon or a drive goes above `core`. */
export const GLOW = {
  /** Trim and panel lights: seen, never bloomed. */
  trim: 0.5,
  /** Lamps and running lights. */
  lamp: 1.6,
  /** Drives, shots, a hot core. */
  core: 3.6,
};

