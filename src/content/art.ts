import { PORT_NAMES } from './systems';

// ── artwork slots ─────────────────────────────────────────────────────────
// Where a picture made outside the game can sit, as data. An image is a file
// `src/art/<dir>/<id>.<ext>`; ui/art.ts finds the files at build time, and a
// slot with no file keeps the look it has today. The ids come from the game's
// own rows (a captain's id, an ending's id, a card's id, a ship variant), so
// the file names are decided here and tools/art-brief.pilot.ts can write the
// prompt for every one. docs/ART-SLOTS.md says what each is for and how to
// brief it; src/art/README.md says how to drop the files in.

export type SlotId = 'captain' | 'contact' | 'emblem' | 'ship' | 'place' | 'ending' | 'sighting' | 'file' | 'region' | 'fleet' | 'job' | 'phenomenon' | 'gate' | 'planet' | 'debrief' | 'baybanner' | 'spec' | 'unlock' | 'survival' | 'kind' | 'memory' | 'opener' | 'relay' | 'echo' | 'berth' | 'poi' | 'chase' | 'map' | 'key' | 'expanse' | 'online' | 'race';

export interface SlotDef {
  id: SlotId;
  /** The folder under src/art. */
  dir: string;
  /** Pixels to deliver (twice what the screen draws, so phones and sharp screens are covered). */
  w: number;
  h: number;
  /** Transparent background wanted (a cut-out), or a full picture. */
  alpha: boolean;
  /** The screen the game draws it on today ('' : the slot is ready but no screen draws it yet). */
  shownIn: string;
}

export const SLOTS: Record<SlotId, SlotDef> = {
  captain:  { id: 'captain',  dir: 'captains',  w: 640,  h: 800,  alpha: false, shownIn: 'comms header' },
  contact:  { id: 'contact',  dir: 'contacts',  w: 640,  h: 800,  alpha: false, shownIn: 'comms header' },
  emblem:   { id: 'emblem',   dir: 'emblems',   w: 256,  h: 256,  alpha: true,  shownIn: 'comms header' },
  ship:     { id: 'ship',     dir: 'ships',     w: 960,  h: 480,  alpha: true,  shownIn: 'comms read' },
  place:    { id: 'place',    dir: 'places',    w: 1280, h: 320,  alpha: false, shownIn: 'port' },
  ending:   { id: 'ending',   dir: 'endings',   w: 1280, h: 720,  alpha: false, shownIn: 'the Threshold' },
  sighting: { id: 'sighting', dir: 'sightings', w: 800,  h: 600,  alpha: false, shownIn: 'Archive' },
  file:     { id: 'file',     dir: 'file',      w: 800,  h: 600,  alpha: false, shownIn: 'Archive' },
  region:   { id: 'region',   dir: 'regions',   w: 1280, h: 480,  alpha: false, shownIn: '' },
  fleet:    { id: 'fleet',    dir: 'fleet',     w: 960,  h: 480,  alpha: false, shownIn: '' },
  job:      { id: 'job',      dir: 'jobs',      w: 960,  h: 1440, alpha: false, shownIn: 'job offer card, full height' },
  phenomenon: { id: 'phenomenon', dir: 'phenomena', w: 800, h: 600, alpha: false, shownIn: '' },
  gate:     { id: 'gate',     dir: 'gates',     w: 1280, h: 720,  alpha: false, shownIn: '' },
  planet:   { id: 'planet',   dir: 'planets',   w: 1280, h: 720,  alpha: false, shownIn: '' },
  debrief:  { id: 'debrief',  dir: 'debrief',   w: 1280, h: 720,  alpha: false, shownIn: '' },
  baybanner: { id: 'baybanner', dir: 'baybanners', w: 1280, h: 720, alpha: false, shownIn: '' },
  spec:     { id: 'spec',     dir: 'specs',     w: 1280, h: 720,  alpha: false, shownIn: '' },
  unlock:   { id: 'unlock',   dir: 'unlocks',   w: 1280, h: 720,  alpha: false, shownIn: 'Archive, beside an earned unlock' },
  survival: { id: 'survival', dir: 'survivals', w: 1280, h: 720,  alpha: false, shownIn: 'start menu, under the difficulty choice' },
  memory:   { id: 'memory',   dir: 'memories',  w: 1280, h: 720,  alpha: false, shownIn: 'the letter card of one of Ada’s memories, desktop' },
  opener:   { id: 'opener',   dir: 'openers',   w: 1920, h: 810,  alpha: false, shownIn: 'a hub system\u2019s cold open, and the chapter close' },
  relay:    { id: 'relay',    dir: 'relays',    w: 1280, h: 720,  alpha: false, shownIn: 'the Sentinel handshake card' },
  echo:     { id: 'echo',     dir: 'echoes',    w: 1280, h: 720,  alpha: false, shownIn: 'Archive, beside an echo once it has played' },
  berth:    { id: 'berth',    dir: 'berths',    w: 1280, h: 720,  alpha: false, shownIn: 'behind a berth scene' },
  poi:      { id: 'poi',      dir: 'pois',      w: 1280, h: 720,  alpha: false, shownIn: 'Navigation, the selected place' },
  chase:    { id: 'chase',    dir: 'chase',     w: 1280, h: 720,  alpha: false, shownIn: '' },
  map:      { id: 'map',      dir: 'map',       w: 1920, h: 1080, alpha: false, shownIn: 'the chapter close, beside Next' },
  key:      { id: 'key',      dir: 'key',       w: 1920, h: 820,  alpha: false, shownIn: 'the Archive, across its top' },
  expanse:  { id: 'expanse',  dir: 'expanse',   w: 1280, h: 720,  alpha: false, shownIn: 'port, the banner of an Expanse hub' },
  kind:     { id: 'kind',     dir: 'kinds',     w: 1280, h: 720,  alpha: false, shownIn: 'jump chart, beside each system' },
  // the two cards on the title's Online screen (duel, race) and its backdrop (backdrop, 1920×1080: it fills the screen)
  online:   { id: 'online',   dir: 'online',    w: 1280, h: 720,  alpha: false, shownIn: 'title, the Online screen (a card each, and the backdrop)' },
  // Wayward Race's own set (tools/race-art.py, docs/RACE.md "Pictures"): backdrops 1920×1080, rows and track cards 1280×720,
  // cup emblems and trophies 512×512 cut out
  race:     { id: 'race',     dir: 'race',      w: 1280, h: 720,  alpha: false, shownIn: 'Wayward Race: its title, cards, loading and results' },
};

/** Ada's eight memories: `memories/<n>` shows on the letter card `warden_note_<n>` (ui/comms.ts). */
export const MEMORIES = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
export const memoryOf = (cardId: string): string | null => /^warden_note_[1-8]$/.test(cardId) ? cardId.slice(-1) : null;

/** The planets the fuel stops hang over, and the two debrief scenes. */
export const PLANETS = ['rocky', 'ice', 'gas', 'dead'] as const;
/** The planet a system hangs over, worked out from its name (the same one every visit): the port banner shows it. */
export function planetOf(system: string): (typeof PLANETS)[number] {
  let n = 0;
  for (const c of system) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return PLANETS[n % PLANETS.length]!;
}
/** The debrief scenes: the run summary's cast-off and breach, the port's limping arrival, and the wreck screen's two (ui/wreck.ts). */
export const DEBRIEFS = ['castoff', 'limping', 'adrift', 'lost', 'breach'] as const;
/** One painted backdrop per refit bay tab (Suggested plus the nine in `content/web.ts`). */
/** The refit bay's 26 specialisations and 5 salvaged techs: each has an inspector picture (a node id in `content/web.ts`). */
export const SPECS = ['ph_cone', 'ph_lance', 'ph_array', 'tp_heavy', 'tp_swarm', 'tp_precision', 'mn_field', 'mn_chain', 'mn_gravity', 'pl_ignite', 'pl_wake', 'cl_storm', 'cl_juggernaut', 'mo_drift', 'mo_evasion', 'df_fortress', 'df_reactive', 'df_regenerative', 'pl_corona', 'cl_shock', 'mo_afterburner', 'ut_prospector', 'ut_salvager', 'ut_scanner', 'tech_gutter', 'tech_custody', 'tech_office', 'tech_voice', 'tech_thren', 'ph_chain', 'tp_well'] as const;
export const BAYBANNERS = ['suggested', 'hull', 'weapons', 'ordnance', 'engines', 'defence', 'utility', 'signals', 'reactor', 'synergies'] as const;

/** Formats the loader takes, best first. */
export const ART_EXT = ['webp', 'avif', 'png', 'jpg', 'jpeg'] as const;

/** The emblems: one per faction or crowd that opens a channel. Drawn as a single-colour mark, tinted in the game. */
export const EMBLEMS = ['custody', 'office', 'kellern', 'guild', 'frontier', 'miners', 'gutter', 'drift', 'voice', 'thren', 'core'] as const;

/**
 * Callers that open a channel with a name and a face: story and chance cards whose `from` is a person.
 * A value shares another card's portrait (the same person calling again). A caller with a row of their own in content/faces.ts shows that
 * face on every card, listed here or not; anybody else not listed shows their caller's emblem.
 */
export const CONTACTS: Record<string, string | null> = {
  story_sam: null, story_warden: null, story_ledger: null, story_moot: null, story_drift: null, story_broker: null,
  story_salvor: null, story_charts: null, story_ferry: null, story_workorder: null, story_crew: null, story_harbour: null,
  story_kesh: null, story_vell_betray: 'story_broker', story_ada: null, story_ferry_agent: 'story_ferry', story_tam_brother: 'story_sam', story_ines_offer: 'story_harbour', story_vell_reckoning: 'story_broker', story_tollgate: null, story_echo_sable: null, story_implant: null, story_draper: 'foreman', story_oren_who: 'story_toll', story_oren_cost: 'story_toll', story_oren_why: 'story_toll', story_calloway_narrows: null, story_witnesses: null, story_mirren_relay: 'story_witnesses', story_brook_arrest: 'story_ledger', story_order: 'story_warden', story_handwriting: 'story_warden', ilse_recording: 'story_warden', story_brook_road: 'story_ledger', story_brook_declined: 'story_ledger', story_oduya_rigs: 'story_moot', story_aide: null, story_toll: null,
  foreman: null, foreman_again: 'foreman', krail_seller: null, fuel_runner: null,
};

/** Cards whose caller is Calloway share her portrait with the captains' (captains/calloway). */
export const CALLOWAY_ID = 'calloway';

/** The ports' holders, for the banner: the id of a port's place art from its name (null: no art for it). */
export function placeOfPort(name: string, netted: boolean): string {
  if (netted) return 'netted';
  if (HUB_DOCKS[name]) return HUB_DOCKS[name]!;
  for (const [holder, names] of Object.entries(PORT_NAMES)) if (names.includes(name)) return holder === 'none' ? 'free' : holder;
  return 'frontier';
}
export const PLACES = ['kellern', 'frontier', 'guild', 'gutter', 'holdfast', 'free', 'netted'] as const;

/** A region's file name: "The Salvage Belt" is `salvage-belt`. */
export const regionSlug = (name: string) => name.replace(/^the\s+/i, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Hulls that are not in the spawner's variant list (sim/enemies.ts): the captains'
 * capital ships (a picture per captain, so `capital-<captain id>`), the ships that
 * go about their business in a system, and the Wayward itself as it is fitted.
 */
export const FLEET = [
  'capital-vance', 'capital-sorensen', 'capital-kade', 'capital-vex', 'capital-ashgrove', 'capital-pell', 'capital-chorus', 'capital-loom', 'capital-calloway',
  'tanker', 'hauler', 'courier', 'gunship', 'barge', 'salvager', 'drifter', 'ferry',
  'wayward-stock', 'wayward-guns', 'wayward-rig', 'wayward-signals', 'wayward-registry', 'wayward-registry-before', 'wayward-registry-after',
  // dead hulks for salvage, the Wayward hurt, and the nastier versions of three hulls
  'wreck-scout', 'wreck-hauler', 'wreck-gunship', 'wreck-capital', 'wayward-scuffed', 'wayward-half', 'wayward-last', 'raider', 'hunter', 'custody-cruiser',
  // a card's first hull, drawn for its caller: `<variant>-<caller>` is used before the plain hull (ui/comms.ts)
  'enforcer-kellern', 'freighter-frontier', 'freighter-guild', 'freighter-miners', 'lancer-calloway', 'scout-guild',
  // the repair gantry's rig, for the hull strip when a gantry calls
  'gantry',
] as const;

/**
 * The cards that open at a place, and the place scene each shows (a `jobs` picture, tall like the job scenes):
 * the depot, the audit dock, the Dust Market raft and Ned's yard.
 */
export const PLACE_SCENES: Record<string, string> = {
  depot_hail: 'sc_depot', audit_hail: 'sc_audit', market_stall: 'sc_market',
  // story beats: the Narrows checkpoint, the Last Toll, the Voice's foundry, the Thren, the helm, the Long Walk, Kessel Hold, the damping field
  narrows_checkpoint: 'sc_narrows', story_toll: 'sc_lasttoll', story_voice: 'sc_foundry', story_thren: 'sc_followers', story_implant: 'sc_helm',
  story_drift: 'sc_longwalk', story_oduya_rigs: 'sc_kessel', story_tollgate: 'sc_dampfield',
  // ADA-1's first word on the Thren: the followers stand in until sc_thren is drawn (Thren art brief, 2026-12-14)
  ada_thren: 'sc_followers',
};

/** An unlock's own picture (`unlocks/`), or the inspector picture of the thing it opens (`specs/`) where the upgrade is drawn already. */
export const UNLOCK_PICS = ['u_derelict', 'u_anomaly', 'u_ion', 'u_gold', 'u_ramjet'] as const;
export const UNLOCK_SPEC: Record<string, string> = { u_swarm: 'tp_swarm', u_graviton: 'mn_gravity', u_regenerative: 'df_regenerative', u_juggernaut: 'cl_juggernaut' };
/** The kinds of system the chart draws a picture for. */
export const KINDS = ['port', 'mining', 'contested', 'transit'] as const;

// ── the hub regions' pictures (art delivery of 6 December 2026) ───────────
// A hub is keyed by its stop (content/hubs.ts). Files that belong to regions or hubs that are not built yet (Yards and Ports,
// Hollows, Last Lanes) are already in src/art: they show when those hubs arrive.

/** The region a hub stop belongs to, as its pictures are named (`openers/`, `relays/`, `echoes/`, `gates/<region>-dark`). */
export const HUB_REGION: Record<string, string> = { halden: 'reach', m_kessel: 'marches', b_kessler: 'drift-belt', d_lantern: 'drift-belt', y_nine: 'yards-ports', h_forge: 'hollows', l_toll: 'last-lanes' };
/** The dock's berth backdrop (`berths/`). The Drift Deep borrows the Belt's dock and a Drift ship (`m_walk`) for Ossie's ferry until it has its own. */
export const HUB_BERTH: Record<string, string> = { halden: 'halden', m_kessel: 'kessel', b_kessler: 'belt', d_lantern: 'belt', y_nine: 'keelberth', h_forge: 'hollowforge', l_toll: 'wane-rest' };
/** The relay's own place picture (`pois/`). */
export const HUB_RELAY_POI: Record<string, string> = { halden: 'relay-halden', m_kessel: 'relay-kessel', b_kessler: 'relay-belt', d_lantern: 'd_lantern', y_nine: 'torchwall', h_forge: 'hollowforge', l_toll: 'lastlight' };
/** The hub's story place picture (`pois/`): Ilse's skiff, Ma Saffi's ship, the Aster. */
export const HUB_STORY_POI: Record<string, string> = { halden: 'hr_skiff', m_kessel: 'm_walk', b_kessler: 'bk_aster', d_lantern: 'm_walk', y_nine: 'cutton', h_forge: 'ashdeep', l_toll: 'thin-gap' };
/** Each hub dock's own port banner (`places/`), by the port's name. */
export const HUB_DOCKS: Record<string, string> = { 'Kellern Fuel Dock': 'kellern-fuel-dock', 'The Claim Hall': 'claim-hall', 'The Scrap Exchange': 'scrap-exchange' };

// ── the complete delivery (15 December 2026) ──────────────────────────────
// The later regions' docks and places (provisional names, brief batch G): stored until their hubs are built.
const LATER_DOCKS = ['keelberth', 'hollowforge', 'wane-rest'];
const LATER_POIS = [
  'cutton', 'anvil-slip', 'keelberth', 'torchwall', 'saltquay', 'penny-cross', 'mirrens-pier', 'gilt-market',
  'ashdeep', 'hollowforge', 'coldvault', 'palecairn', 'ghostcinder', 'gaunt-watch',
  'lastlight', 'thin-gap', 'dimrim', 'lone-step', 'dusk-mark', 'wane-rest',
];
/** The Expanse's three hubs by their place on the sector's lane (content/expanse.ts HUB_PLAN): the harbour near the start, the one hidden deep off the line, the market near the gate on. */
export const EXPANSE_KINDS = ['supply', 'haven', 'market'] as const;

/** The six regions in the order the road runs them: the frontier map's pins and the chapter close's Next. */
export const REGION_ORDER = ['reach', 'marches', 'drift-belt', 'yards-ports', 'hollows', 'last-lanes'] as const;
/** The regions' names as the player reads them (English, for t()). */
export const REGION_NAME: Record<string, string> = {
  reach: 'The Reach', marches: 'The Marches', 'drift-belt': 'The Drift Belt', 'yards-ports': 'The Yards and Free Ports', hollows: 'The Hollows', 'last-lanes': 'The Last Lanes',
};
/** Where each region sits on `map/frontier`, in percent across and down (measured on the delivered picture). */
export const MAP_PINS: Record<string, [number, number]> = {
  reach: [17.7, 73], marches: [28, 61], 'drift-belt': [40.4, 50], 'yards-ports': [54, 39.5], hollows: [68, 29.6], 'last-lanes': [83, 21],
};

const REGIONS_NEW = ['reach', 'marches', 'hollows', 'drift-belt', 'yards-ports', 'last-lanes'];
/** Names a slot takes beyond the ids the briefs list (the delivery's pictures, drawn by the hub screens). */
export const DELIVERED: Partial<Record<SlotId, string[]>> = {
  contact: ['story_hester', 'story_tobin', 'story_pike', 'story_dunne'],
  place: [...Object.values(HUB_DOCKS), ...LATER_DOCKS],
  gate: REGIONS_NEW.map((r) => `${r}-dark`),
  debrief: ['held'],
  opener: REGIONS_NEW,
  relay: REGIONS_NEW,
  echo: REGIONS_NEW,
  berth: ['halden', 'kessel', 'belt', ...LATER_DOCKS],
  poi: ['hr_skiff', 'marlow', 'branford', 'copperline', 'mk_moot', 'm_tamsin', 'm_walk', 'm_gannet', 'm_sallow', 'bk_aster', 'b_exchange', 'b_graveyard', 'b_tarik', 'd_lantern', 'd_still', 'relay-halden', 'relay-kessel', 'relay-belt', ...LATER_POIS],
  chase: ['custody-alerted', 'cutter-launch', 'port-shut'],
  map: ['frontier'],
  key: ['severance'],
  expanse: [...EXPANSE_KINDS],
  online: ['duel', 'race', 'backdrop'],
  // Wayward Race (docs/RACE.md "Pictures"): the twelve track cards past the four tracks today wait for steps 13 to 16
  race: [
    'title', 'results', 'load-dock', 'load-frontier', 'load-deep', 'load-crown',
    'mode-grandprix', 'mode-quick', 'mode-timetrial', 'mode-garage',
    'cup-dock', 'cup-frontier', 'cup-deep', 'cup-crown', 'cup-mirror', 'trophy-gold', 'trophy-silver', 'trophy-bronze',
    ...['kellern', 'lantern', 'belt', 'gates', 'sentinel', 'quarry', 'ice', 'wreck', 'hollow', 'nebula', 'reef', 'comet', 'freeport', 'flare', 'well', 'crown'].map((id) => `track-${id}`),
  ],
};
