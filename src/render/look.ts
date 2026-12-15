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
  custody: { base: 0x232830, paint: 0x1f3a5f, patch: 0x34506e, under: 0x1a1e25, trim: 0xd8672a, worn: 0.16 },
  // Gutter: oxidised iron, rust plate, scuffed industrial yellow, hazard stripes
  gutter: { base: 0x3a3532, paint: 0xa84b1b, patch: 0xc9941f, under: 0x2a2522, trim: 0xd99b26, worn: 0.35 },
  // Office: carbon composite and cold slate, a cold-white diagnostic line, nothing else
  office: { base: 0x18191c, paint: 0x30333a, patch: 0x3c3f47, under: 0x0e0e10, trim: 0xe6eaf0, worn: 0.12 },
  // Voice: blackened iron with tarnished brass, a furnace-orange seam
  voice: { base: 0x1c1917, paint: 0x8c6d3b, patch: 0x5a4627, under: 0x120f0e, trim: 0xc4501a, worn: 0.8 },
  // Thren: obsidian under violet and pearl teal, magenta in the veins
  thren: { base: 0x17111f, paint: 0x3b185f, patch: 0x0e8388, under: 0x100b18, trim: 0xe024c3, worn: 0.3 },
};

/**
 * Independent traders' liveries (sim INDIE): each hull of the free trade wears one, picked by its id, so a busy lane
 * shows owners, not a faction. Restrained working colours; no red (red is threat).
 */
export const LIVERIES: HullLook[] = [
  // cream and teal over graphite, an amber stripe
  { base: 0x34373c, paint: 0xcfc6ae, patch: 0x2f6f78, under: 0x1e2024, trim: 0xc9963a, worn: 0.22 },
  // ochre and bone on charcoal
  { base: 0x2e3034, paint: 0xb8862e, patch: 0xc9bfa5, under: 0x1c1d20, trim: 0x2a2c30, worn: 0.28 },
  // white with a teal band
  { base: 0x3a3d42, paint: 0xd8d8d2, patch: 0x3c7d86, under: 0x202226, trim: 0x8a9096, worn: 0.16 },
  // forest green and bone, brass trim
  { base: 0x2f332f, paint: 0x4c6a4f, patch: 0xcfc6ae, under: 0x1b1e1b, trim: 0xb8862e, worn: 0.3 },
  // slate blue with an orange band
  { base: 0x30343a, paint: 0x5a6f88, patch: 0xc77a2e, under: 0x1c1f24, trim: 0xd8d2c0, worn: 0.24 },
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

