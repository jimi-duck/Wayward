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

// Each faction's hulls are polished metal with its colours toned down on panels and bands (owner 2026-12-27: less
// colour, more polished metal), so a silhouette shows its construction and the faction reads from the coat.
export const HULL_LOOK: Record<Faction, HullLook> = {
  // Custody: polished steel with muted navy bands and blue-grey panels, orange warning decals (navy kept: a pale grey-white
  // paint washed the hulls out, owner 2026-11-21)
  custody: { base: 0xa3a8b0, paint: 0x56698a, patch: 0x7a8798, under: 0x60656e, trim: 0xb86a3a, worn: 0.12 },
  // Gutter: scuffed steel, faded rust plate, dull ochre panels, hazard stripes
  gutter: { base: 0x8f8983, paint: 0x8a5c40, patch: 0xa38b55, under: 0x605a54, trim: 0xb88c3c, worn: 0.35 },
  // Office: dark polished graphite and cold slate, a cold-white diagnostic line, nothing else
  office: { base: 0x979ba3, paint: 0x6e727a, patch: 0xa0a5af, under: 0x575a61, trim: 0xe6eaf0, worn: 0.1 },
  // Voice: blackened iron with polished brass, a furnace-orange seam
  voice: { base: 0x726a62, paint: 0xa88c5a, patch: 0x806c4a, under: 0x524b45, trim: 0xc4501a, worn: 0.6 },
  // Thren: obsidian under violet and pearl teal, magenta in the veins
  thren: { base: 0x3a2f48, paint: 0x52287f, patch: 0x0e8388, under: 0x2e253a, trim: 0xe024c3, worn: 0.3 },
};

/**
 * Independent traders' liveries (sim INDIE): each hull of the free trade wears one, picked by its id, so a busy lane
 * shows owners, not a faction. Polished steel with restrained working colours; no red (red is threat).
 */
export const LIVERIES: HullLook[] = [
  // cream and teal over steel, an amber stripe
  { base: 0x9ea2a8, paint: 0xbab3a0, patch: 0x52777c, under: 0x5d6065, trim: 0xb08e4a, worn: 0.18 },
  // ochre and bone on steel
  { base: 0x989a9f, paint: 0xa0834e, patch: 0xb5ad99, under: 0x5a5c60, trim: 0x2a2c30, worn: 0.22 },
  // white with a teal band
  { base: 0xa4a8ae, paint: 0xc6c6c1, patch: 0x5a8389, under: 0x606368, trim: 0x8a9096, worn: 0.14 },
  // forest green and bone, brass trim
  { base: 0x9a9e9a, paint: 0x63786a, patch: 0xb5ad99, under: 0x5b5f5b, trim: 0xa88a52, worn: 0.24 },
  // slate blue with an orange band
  { base: 0x9a9ea5, paint: 0x6f7f92, patch: 0xa87c4c, under: 0x5b5f66, trim: 0xc8c3b4, worn: 0.2 },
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

