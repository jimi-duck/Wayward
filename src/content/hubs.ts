// ── hub systems: places to stay, not stops to pass ────────────────────────
// The core redesign (owner, 4 December 2026; docs/HUBS.md): six regions, two
// systems each, far fewer gates, and a gate that is down when Juno finds it.
// A hub system folds several of the road's old stops into one wide system:
// each old stop becomes a point of interest off her line, with its own script,
// played when she flies into it. The Jump Gate out is dark until she has what
// it needs. Behind `?hubs` (the flag below) while the Reach is the slice.

/** The flag a journey started with `?hubs` carries: the Reach plays as a hub system. */
export const HUBS_FLAG = 'hubs';

/** A point of interest in a hub system: one of the road's old stops, flown to. */
export interface HubArea {
  /** The old stop's script key (content/script/): its rows play here. */
  script: string;
  /** English, for t(): its name once she has been there. */
  name: string;
  /** English, for t(): the one word ADA-1's scan gives it before that. */
  word: string;
  /** English, for t(): one line on the Navigation screen before she has been there, and after. */
  line: string;
  lineSeen: string;
  /** Its symbol on the Navigation screen and the HUD: a dock, a signal, or hostile hulls (with a soft red zone on the map). */
  sym: 'dock' | 'signal' | 'hostile';
  /** Where: a share of the way to the Jump Gate, and units off the line (+ starboard). `port`: at the system's port. */
  along: number;
  off: number;
  at?: 'port';
  /** Inside this, she is there (units). */
  r: number;
}

/**
 * What the dark Jump Gate needs, in order: the first missing flag is the reason the HUD gives (English, for t()). `step` is the
 * need as a line on the HUD's list, and `at` where it is done: the story place waiting for her, or the gate's relay.
 */
export interface HubNeed { flags: string[]; why: string; step: string; at?: 'story' | 'relay' }

/**
 * A named clock on the chase (story delivery plan, pillar 5): Wanted crossing `at` is told by its name, with the next one as its
 * reason, so she sees what is coming before it comes. `does`: Calloway's cutter sets out for the system, or the port shuts on her
 * (no docking, no respite) until Wanted falls back under half.
 */
export interface HubClock { at: number; name: string; does?: 'calloway' | 'port' }

export interface HubDef {
  /** The road stop that becomes the hub (its script plays everywhere outside the areas). */
  stop: string;
  /** Units from the arrival to the Jump Gate: wide enough to look around in. */
  lane: number;
  /** The region's question, the top line while she is here (English, for t()). */
  question: string;
  areas: HubArea[];
  /** The old stops of the leg folded into the hub (by name): the road skips them. */
  absorbed: string[];
  needs: HubNeed[];
  /** The chase's named clocks, in order of Wanted. */
  clocks: HubClock[];
  /** The chase grows with time in the system: the first hull, the calm between, who comes. Never inside the port's reach. */
  chase: { first: number; calm: number; who: string[]; heatRate: number };
  /** The rock: a share of a normal system's, and the most bulwarks at once. The flights are long, so the open space is thinner. */
  field: { density: number; bulwarks: number };
}

/** The flag a stop's woken relay leaves (as sim/evidence.ts relayFlag). */
const lit = (stop: string): string => `relay_${stop}`;

export const HUBS: Record<string, HubDef> = {
  halden: {
    stop: 'halden',
    lane: 4000,
    question: 'Who signed the order that shut the gates?',
    areas: [
      { script: 'copperline', name: 'Kellern Fuel Dock', word: 'Dock', line: 'Kellern’s fuel dock · trade, stores, refit', lineSeen: 'Kellern’s fuel dock · trade, stores, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'marlow', name: 'Tallyhouse', word: 'Shuttle', line: 'A small shuttle, holding still off the lanes', lineSeen: 'Kellern’s accounts station', sym: 'signal', along: 0.38, off: -1500, r: 420 },
      { script: 'branford', name: 'Miners’ Gap', word: 'Beacon', line: 'A beacon with armed hulls round it', lineSeen: 'Hester’s gate, and the pirates’ toll beacon', sym: 'hostile', along: 0.66, off: 1550, r: 420 },
    ],
    absorbed: ['Northfold', 'Tallyhouse', 'Miners’ Gap', 'Copperline'],
    needs: [
      { flags: ['frag_order', 'order_aboard'], why: 'find the order first', step: 'Find the order', at: 'story' },
      { flags: [lit('halden')], why: 'wake the relay', step: 'Wake the relay', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Custody alerted' },
      { at: 0.75, name: 'Calloway’s cutter launches', does: 'calloway' },
      { at: 1, name: 'Kellern shuts its fuel dock', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'enforcer'], heatRate: 0.2 },
    field: { density: 0.6, bulwarks: 2 },
  },
  // the Marches (owner, 4 December 2026: the next region as a hub): Kessel Hold's moot, with Wake, Tamsin Field, the Long Walk, Gannet
  // Reach and Sallow Port folded in; the Rift is the region's gate system, as the Narrows is the Reach's
  m_kessel: {
    stop: 'm_kessel',
    lane: 4200,
    question: 'Who will stand with you?',
    areas: [
      { script: 'm_sallow', name: 'The Claim Hall', word: 'Dock', line: 'Kessel’s claim hall · trade, stores, refit', lineSeen: 'Kessel’s claim hall · trade, stores, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'm_tamsin', name: 'Tamsin Field', word: 'Raiders', line: 'Gutter hulls round an old field', lineSeen: 'Gutter ground · an offer on your debt', sym: 'hostile', along: 0.3, off: 1600, r: 420 },
      { script: 'm_walk', name: 'The Long Walk', word: 'Fleet', line: 'A slow fleet that never stops', lineSeen: 'Ma Saffi’s Drift fleet · the names they kept', sym: 'signal', along: 0.5, off: -1700, r: 460 },
      { script: 'm_gannet', name: 'Gannet Reach', word: 'Rigs', line: 'Mining rigs, and armed hulls boarding them', lineSeen: 'Holdfast rigs · Kellern boarding parties', sym: 'hostile', along: 0.78, off: 1500, r: 420 },
    ],
    absorbed: ['Wake', 'Tamsin Field', 'The Long Walk', 'Gannet Reach', 'Sallow Port'],
    needs: [
      { flags: ['moot_heard'], why: 'be heard at the moot first', step: 'Be heard at the moot', at: 'story' },
      { flags: [lit('m_kessel')], why: 'wake the relay', step: 'Wake the relay', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Kellern hears of you' },
      { at: 0.75, name: 'Calloway’s cutter launches', does: 'calloway' },
      { at: 1, name: 'Kessel shuts the claim hall', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'enforcer'], heatRate: 0.15 },
    field: { density: 0.5, bulwarks: 1 },
  },
};

/** The hub a stop becomes on a `?hubs` journey, if any. */
export const hubOf = (script: string | undefined, flags: Iterable<string>): HubDef | undefined => {
  if (!script || !HUBS[script]) return undefined;
  for (const f of flags) if (f === HUBS_FLAG) return HUBS[script];
  return undefined;
};

/** Every stop name a `?hubs` journey skips. */
export const ABSORBED: ReadonlySet<string> = new Set(Object.values(HUBS).flatMap((h) => h.absorbed));

/** The flag a point of interest leaves once she has been there. */
export const poiFlag = (script: string): string => `poi_${script}`;

/** Wanted at which ADA-1, asked, names the next clock instead of the region's question. */
export const ASK_CLOCK_HEAT = 0.25;
/** Seconds from the cutter's clock to Calloway in the system. */
export const CUTTER_SECS = 40;
/** A shut port opens again once Wanted falls under this. */
export const PORT_OPENS = 0.5;

/** Inside this of a hub system's port, nothing comes for her: respite (as the Expanse's HUB_REACH). */
export const HUB_PORT_REACH = 380;
