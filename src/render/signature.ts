// ── each region its own look (space plan step 6) ──────────────────────────
// The regions used to differ mostly by colour. Each now leans the near and middle layers its own way, so the space
// round the ship says where you are before any label does. One row per palette (render/sky.ts PALETTES); the far
// works (farworks.ts LEAN) and the sky's events (phenomena.ts PHENOM) lean by the same index.

export interface Signature {
  /** Ice glitter round the ship: how much (0 none, 1 the usual), and how warm (0 clean ice, 1 metal flakes). */
  glitter: number;
  flakes: number;
  /** Rubble streams: how many against the usual, and whether they all run one way, long and quick (pulled toward something). */
  streams: number;
  pull: boolean;
  /** Middle-distance banks: how thick against the usual, the share that are dark dust or smoke, and glow from within. */
  banks: number;
  dark: number;
  inner: number;
  /** Lane markers: blink in step (ordered space) or a chase; teal and amber in turn (port lamps); their colour. */
  laneStep: boolean;
  laneAlt: boolean;
  lane: [number, number, number];
  /**
   * Life on the rock (rocks.ts ROCK_BIO): the region's one accent glow (linear, about 1 at its brightest channel) and how much
   * of the field is grown over, 0 to 1. Never red: red is threat only.
   */
  bio: [number, number, number];
  life: number;
  /** Of the life standing off the rock (render/growth.ts), the share that is tube coral; the rest is glowing-gilled fungus. */
  coral: number;
  /**
   * The region's stone (rocks.ts ROCK_REGION): its dark and light shades (linear), how strongly it is layered, rime on its
   * open crests (0 to 1), a glassy or metal sheen (0 to 1), and the shape its rocks lean to (a stretch on the instance,
   * long by flat by deep, about 1 on average).
   */
  stone: { dark: [number, number, number]; light: [number, number, number]; strata: number; frost: number; sheen: number; stretch: [number, number, number] };
  /**
   * The region's geology: which four of the rock characters its field rocks take (rocks.ts ROCK_SHAPES): 0 blocky,
   * 1 long shard, 2 rounded and pitted, 3 flat slab, 4 contact binary, 5 rubble pile, 6 one great basin, 7 fresh spall.
   */
  shapes: [number, number, number, number];
}

const PLAIN_STONE: Signature['stone'] = { dark: [0.04, 0.038, 0.036], light: [0.14, 0.127, 0.113], strata: 1, frost: 0, sheen: 0, stretch: [1, 1, 1] };

const WARM: [number, number, number] = [1.0, 0.86, 0.62];
const TEAL: [number, number, number] = [0.2, 0.95, 0.85];
const BASE: Signature = { glitter: 1, flakes: 0, streams: 1, pull: false, banks: 1, dark: 0.33, inner: 0, laneStep: false, laneAlt: false, lane: WARM, bio: TEAL, life: 0.55, coral: 0.5, stone: PLAIN_STONE, shapes: [0, 1, 2, 3] };

const SIGNATURES: Signature[] = [
  // the Reach: order. Clean ice that glitters, few loose streams, cool lane lights blinking in step
  { ...BASE, glitter: 1.6, streams: 0.7, laneStep: true, lane: [0.78, 0.95, 1.05], bio: [0.25, 0.85, 1.0], life: 0.4, coral: 0.8,
    stone: { dark: [0.032, 0.036, 0.044], light: [0.12, 0.128, 0.142], strata: 0.6, frost: 0.3, sheen: 0, stretch: [1.05, 0.95, 1] }, shapes: [2, 6, 0, 4] },
  // the Marches: farmed rock and raids. Smoke banks, warm convoy lights chasing down their lanes
  { ...BASE, glitter: 0.8, flakes: 0.2, dark: 0.5, bio: [1.0, 0.58, 0.16], life: 0.7, coral: 0.15,
    stone: { dark: [0.05, 0.034, 0.024], light: [0.19, 0.13, 0.082], strata: 1.6, frost: 0, sheen: 0, stretch: [1.18, 0.72, 1.12] }, shapes: [3, 0, 7, 5] },
  // the Hollows: nothing human. Gas that glows faintly from within, little ice, no lights at all (phenomena has no traffic here)
  { ...BASE, glitter: 0.4, streams: 0.7, dark: 0.2, inner: 0.35, bio: [0.38, 0.82, 0.42], life: 0.55, coral: 0.4,
    stone: { dark: [0.018, 0.024, 0.021], light: [0.075, 0.092, 0.082], strata: 0.3, frost: 0, sheen: 0.4, stretch: [0.94, 1.1, 0.96] }, shapes: [5, 4, 6, 2] },
  // arcade extras
  BASE,
  { ...BASE, bio: [0.5, 0.55, 1.0] },
  // the Salvage Belt: wreck fields. Metal flakes glinting in the dust, more rubble
  { ...BASE, glitter: 1.4, flakes: 1, streams: 1.35, bio: [1.0, 0.62, 0.2], life: 0.6, coral: 0.25,
    stone: { dark: [0.048, 0.03, 0.02], light: [0.16, 0.095, 0.058], strata: 0.8, frost: 0, sheen: 0.28, stretch: [1.1, 0.9, 1] }, shapes: [7, 1, 0, 6] },
  // the Drift Deep: dark and sparse. Thin cold dust, few streams, the little ice there is
  { ...BASE, glitter: 0.5, streams: 0.5, banks: 0.6, bio: [0.25, 0.65, 1.0], life: 0.6, coral: 0.85,
    stone: { dark: [0.036, 0.046, 0.062], light: [0.14, 0.165, 0.2], strata: 0.4, frost: 0.55, sheen: 0.1, stretch: [1, 1, 1] }, shapes: [2, 6, 4, 5] },
  // the Breaker Yards: cutting smoke and loose plate glinting
  { ...BASE, glitter: 1.1, flakes: 0.8, dark: 0.55, bio: [0.72, 0.95, 0.2], life: 0.35, coral: 0.3,
    stone: { dark: [0.03, 0.03, 0.032], light: [0.105, 0.1, 0.095], strata: 0.4, frost: 0, sheen: 0.45, stretch: [1.22, 0.84, 0.9] }, shapes: [7, 1, 3, 0] },
  // the Free Ports: the busiest lanes, port lamps teal and amber in turn
  { ...BASE, glitter: 0.8, flakes: 0.3, banks: 1.1, laneAlt: true, life: 0.45,
    stone: { dark: [0.04, 0.032, 0.027], light: [0.135, 0.11, 0.09], strata: 0.8, frost: 0, sheen: 0.05, stretch: [1, 0.95, 1.05] } },
  // the Last Lanes: torn space. Rubble pulled in long streams one way, toward the Threshold; gas lit faintly from inside
  { ...BASE, glitter: 0.6, streams: 1.4, pull: true, banks: 0.8, dark: 0.4, inner: 0.15, bio: [0.55, 0.6, 1.0], life: 0.65, coral: 0.7,
    stone: { dark: [0.014, 0.014, 0.02], light: [0.065, 0.065, 0.085], strata: 0.3, frost: 0.4, sheen: 0.3, stretch: [1.42, 0.74, 0.8] }, shapes: [1, 7, 5, 4] },
];

/** The signature for a sky: its region's, leaned by the system's setting (content/skies.ts SettingDef: glitter, streams, banks, dark share). */
export function signatureFor(sky: { palette?: number; look?: { near: { glitter: number; streams: number; banks: number; dark: number } } }): Signature {
  const sig = signatureOf(sky.palette), n = sky.look?.near;
  if (!n) return sig;
  return { ...sig, glitter: sig.glitter * n.glitter, streams: sig.streams * n.streams, banks: sig.banks * n.banks, dark: Math.min(0.92, sig.dark * n.dark) };
}

/** The signature for a sky's palette (the arcade's and unknown ones get the plain look). */
export function signatureOf(palette: number | undefined): Signature {
  return SIGNATURES[palette ?? -1] ?? BASE;
}
