// ── each system its own place ─────────────────────────────────────────────
// The owner, 10 December 2026: "after each jump the look and feel of the space
// should be different … like there is always something new to explore". A
// region keeps its colours, its stone and its life (render/signature.ts); on
// top of that every system is one kind of place (a SETTING), with its own sun,
// its own turn of the region's colours and its own great thing in the sky.
// The road's systems are chosen here by name, so no two in a row are alike and
// each fits what happens there; any other system (the Expanse, the Arcade)
// draws one from its seed. The rules that paint them live in render/ (sky.ts,
// environment.ts, phenomena.ts); docs/SKY.md "Every system its own place".

export const SETTINGS = ['open', 'nebula', 'dark', 'rings', 'cluster', 'binary', 'comet', 'giant', 'world', 'pulsar', 'hole', 'rift'] as const;
export type Setting = (typeof SETTINGS)[number];

/** The kind of star a system's sun is: its colour (sRGB hex) and size against the usual. */
export type SunClass = 'yellow' | 'white' | 'blue' | 'orange' | 'amber';
export const SUNS: Record<SunClass, { colour: string; size: number }> = {
  yellow: { colour: '#ffe2bc', size: 1 },
  white: { colour: '#f2f2ff', size: 0.9 },
  blue: { colour: '#c4d8ff', size: 0.75 },
  orange: { colour: '#ffc48a', size: 1.2 },
  // a swollen old star, the `giant` setting's: amber, never red
  amber: { colour: '#ffb46e', size: 1 },
};

/** How a kind of place is painted. Multipliers are against the region's own (1 leaves it). */
export interface SettingDef {
  /** English, for t(): a few words under the system's name on the jump's title card. */
  line: string;
  /** The suns it may have (one is drawn per system). */
  suns: SunClass[];
  /** The sky: nebula glow, cloud size, stars, and dark dust laid over everything (0 none, 1 most of the sky). */
  glow: number;
  clouds: number;
  stars: number;
  dust: number;
  /** A star cluster painted into the sky (0 none, 1 the setting's own great thing). */
  cluster: number;
  /** The near layers: ice glitter, rubble streams, middle-distance banks and their dark share, and the haze's thickness. */
  glitter: number;
  streams: number;
  banks: number;
  dark: number;
  fog: number;
  /** Rime on the field's rock, at least this much (0 to 1): ice in a giant's rings or a comet's wake. */
  frost: number;
  /** Whether the region's painted nebula shows (render/plates.ts); otherwise the drawn one, or none. */
  plate: boolean;
}

const D: Omit<SettingDef, 'line' | 'suns'> = { glow: 1, clouds: 1, stars: 1, dust: 0, cluster: 0, glitter: 1, streams: 1, banks: 1, dark: 1, fog: 1, frost: 0, plate: true };

export const SETTING_DEFS: Record<Setting, SettingDef> = {
  // clear and starry, the world the thing to look at
  open: { ...D, line: 'Open space', suns: ['yellow', 'white'], glow: 0.7, clouds: 0.7, stars: 1.5, banks: 0.6 },
  // inside the gas: lit cloud all round, the stars behind it dimmed, banks close in
  nebula: { ...D, line: 'Inside a nebula', suns: ['white', 'yellow'], glow: 1.55, clouds: 1.6, stars: 0.6, glitter: 0.6, banks: 1.9, dark: 0.6, fog: 1.4 },
  // a dark cloud: dust hides most of the sky, the sun comes through it orange
  dark: { ...D, line: 'Dark cloud', suns: ['orange'], glow: 0.55, clouds: 1.1, stars: 0.45, dust: 0.8, glitter: 0.5, banks: 1.5, dark: 2.2, fog: 1.5, plate: false },
  // in a giant's rings: the giant fills the sky, ice everywhere
  rings: { ...D, line: 'In the rings', suns: ['white', 'blue'], glow: 0.8, stars: 1.1, glitter: 2.4, streams: 1.5, banks: 0.7, frost: 0.6, plate: false },
  // a star cluster: thousands of bright stars, little gas, a hot blue sun
  cluster: { ...D, line: 'Star cluster', suns: ['blue', 'white'], glow: 0.55, clouds: 0.6, stars: 2.4, cluster: 1, glitter: 1.2, banks: 0.5, plate: false },
  // two suns, two colours of light
  binary: { ...D, line: 'Twin suns', suns: ['yellow', 'orange', 'white'], glow: 0.9, stars: 1.1 },
  // a great comet across the sky, ice in the dust
  comet: { ...D, line: 'Comet', suns: ['yellow', 'white'], glow: 0.8, stars: 1.2, glitter: 1.8, frost: 0.4 },
  // a swollen amber giant fills a corner of the sky, warm light on everything
  giant: { ...D, line: 'Giant star', suns: ['amber'], glow: 0.85, clouds: 0.9, stars: 0.8, glitter: 1.3, banks: 0.8, fog: 0.9, plate: false },
  // close over a world: it fills the lower sky
  world: { ...D, line: 'Close orbit', suns: ['yellow', 'orange', 'white'], glow: 0.75, stars: 1, banks: 0.7, plate: false },
  // a pulsar in the wreck of its star: beams sweep the sky
  pulsar: { ...D, line: 'Pulsar', suns: ['white', 'blue'], glow: 0.9, stars: 1.1, glitter: 1.1, plate: false },
  // a black hole, its disc and the sky bent round it
  hole: { ...D, line: 'Black hole', suns: ['white', 'yellow'], glow: 0.75, clouds: 0.9, stars: 1.1, banks: 0.8, plate: false },
  // torn space: a rift and the other sky inside it
  rift: { ...D, line: 'Torn space', suns: ['white'], glow: 1.1, clouds: 1.1, stars: 0.7, banks: 1.2, dark: 1.3, fog: 1.2, plate: false },
};

/**
 * The road's systems by name, in the order she flies them (region by region, each gate system after its stops). Stops a
 * hub folds in (content/hubs.ts) are kept so an old save that still flies them gets a place too. No two systems she flies
 * in a row share a setting (tests/skies.test.ts), and a hub shows its region's painted nebula.
 */
export const SYSTEM_SETTINGS: Record<string, Setting> = {
  // the Reach
  Ringhold: 'open', Northfold: 'dark', 'Halden’s Reach': 'rings', Tallyhouse: 'binary', 'Miners’ Gap': 'dark', Copperline: 'comet', 'The Narrows': 'binary',
  // the Marches
  Wake: 'nebula', 'Kessel Hold': 'world', 'Tamsin Field': 'dark', 'The Long Walk': 'cluster', 'Gannet Reach': 'comet', 'Sallow Port': 'open', 'The Rift': 'rift',
  // the Salvage Belt
  Breakwater: 'giant', 'Scrap Exchange': 'open', 'The Graveyard': 'dark', 'Kessler’s Wreck': 'giant', Kiln: 'binary', 'Tarik’s Lamps': 'nebula', 'The Scrapgate': 'rings',
  // the Drift Deep
  Longwater: 'nebula', 'The Quiet Ferry': 'open', 'Lantern Mile': 'comet', 'Ninth Fold': 'dark', Hushlight: 'cluster', Stillwater: 'rings', Kindmere: 'world', 'The Slow Door': 'hole',
  // the Breaker Yards
  Cutton: 'binary', 'Yard Nine': 'open', 'Anvil Slip': 'giant', Keelberth: 'nebula', Torchwall: 'dark', 'Davit Dock': 'world', 'The Breaker': 'pulsar',
  // the Free Ports
  Saltquay: 'rings', 'Duarte Harbour': 'binary', 'Penny Cross': 'comet', 'Mirren’s Pier': 'cluster', 'Gilt Market': 'nebula', Ninehaven: 'pulsar', 'The Tollgate': 'giant',
  // the Hollows
  Ashdeep: 'dark', Hollowforge: 'nebula', Coldvault: 'rings', Palecairn: 'binary', Ghostcinder: 'cluster', 'Gaunt Watch': 'world', 'The Seam': 'rift',
  // the Last Lanes
  Lastlight: 'giant', 'The Last Toll': 'cluster', 'Thin Gap': 'rift', Dimrim: 'dark', 'Lone Step': 'open', 'Dusk Mark': 'hole', 'Wane Rest': 'nebula', 'The Threshold': 'pulsar',
};

/** The road's hubs (and the stops that were hubs before them) show their region's painted nebula whatever their setting. */
export const PLATE_SYSTEMS = new Set(['Halden’s Reach', 'Kessel Hold', 'Kessler’s Wreck', 'The Quiet Ferry', 'Yard Nine', 'Duarte Harbour', 'Hollowforge', 'The Last Toll']);

/** A string to a whole number (FNV-1a), so a system's setting is the same on every visit. */
function hash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The setting for a system: by name on the road; an Expanse sector steps through all twelve (five on each time, so the
 * next is never the same); any other system draws one from its id. Cerro, the opening's system, has none (null): it
 * stays as it was built.
 */
export function settingOf(def: { name?: string; system?: string; home?: boolean }): Setting | null {
  if (def.home) return null;
  const named = def.name ? SYSTEM_SETTINGS[def.name] : undefined;
  if (named) return named;
  const sector = /^expanse_(\d+)$/.exec(def.system ?? '');
  if (sector) return SETTINGS[(Number(sector[1]) * 5) % SETTINGS.length]!;
  return SETTINGS[hash(def.system ?? def.name ?? '') % SETTINGS.length]!;
}
