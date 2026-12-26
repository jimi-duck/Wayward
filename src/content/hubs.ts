import { dhypot } from '../core/dmath';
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
  /**
   * Nothing to do here, only to see: its old stop's job is not dealt to it, nor any other (Ghostcinder: in a hub its scene, a
   * swarm orbiting the site, sat on the place she flies into and could not be left alive; its residents show the same thing).
   */
  sight?: true;
}

/**
 * What the dark Jump Gate needs, in order: the first missing flag is the reason the HUD gives (English, for t()). `step` is the
 * need as a line on the HUD's list, and `at` where it is done: the story place waiting for her, or the gate's relay.
 */
/** `at: 'area'` points the step at one of the hub's areas (`area`, its script): the need is met inside it, by its own story place. */
export interface HubNeed { flags: string[]; why: string; step: string; at?: 'story' | 'relay' | 'port' | 'area'; area?: string }

/**
 * A named clock on the chase (story delivery plan, pillar 5): Wanted crossing `at` is told by its name, with the next one as its
 * reason, so she sees what is coming before it comes. `does`: Calloway's cutter sets out for the system, or the port shuts on her
 * (no docking, no respite) until Wanted falls back under half.
 */
export interface HubClock { at: number; name: string; does?: 'calloway' | 'port' }

export interface HubDef {
  /** The road stop that becomes the hub (its script plays everywhere outside the areas). */
  stop: string;
  /** Units from the arrival to the Jump Gate: wide enough to look around in, but no flight to anything is over 20 km (owner, 5 December 2026: "too much flying"). tests/hubs.test.ts holds it. */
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
  /**
   * Where the hub's own story place waits for her: a share of the way to the Jump Gate and units off the line (+ starboard). Far
   * enough that she has flown in, looked round and heard one hail before the story starts (owner, 5 December 2026: "bombarded with
   * messages… makes 0 sense directly after flying in"). A hull that meets her waits here until she is near.
   */
  meet: { along: number; off: number };
  /** Where the system's dead Jump Gate stands (the same frame), when not where every system's does (sim/scars.ts). */
  dead?: { along: number; off: number };
  /** The rock: a share of a normal system's, and the most bulwarks at once. The flights are long, so the open space is thinner. */
  field: { density: number; bulwarks: number };
  /**
   * The Thren here, 0 to 1 (as SortieDef.thren): a persistent threat, met more the further out she goes (owner, 6 December 2026,
   * docs/SENTINELS.md: "I want to see more of them"). None in the Reach, where there are only signs of them.
   */
  thren?: number;
  /** Who lives here besides the people (docs/SENTINELS.md): the Thren and the Voice, seen, not fought (sim/residents.ts). */
  residents?: Resident[];
  /**
   * Seconds in before any job rings by radio here, and none of those is set at its places: the Last Toll opens with Calloway and ADA-1, and its
   * places are Oren's lights (25 December 2026); Hollowforge opens with the pattern. Unset: the hub's own job, or its first folded stop's, rings on arrival, and the rest go to places that have none.
   */
  jobsFrom?: number;
  /** What the system shows of its history, to look at: nothing to do there (render/places.ts SightView). */
  sights?: Sight[];
}

/**
 * What a sight is (render/places.ts builds each):
 *   gutted  · a hull with the Thren's cuts on it, rocks scored the same way round it
 *   severed · a passenger hull turned back at the gates on Severance night, dark, never made it home
 *   convoy  · Drift ships holding a loose line, patched and lit: a fleet with nowhere to land
 *   rig     · a Kellern strip rig clamped to a moonlet, lit like a city, no one to be seen
 *   burned  · the same rig, burned out and cold (Kessel's, after it stood up)
 *   eaten   · a worked-out rig on what is left of its moon, where the Thren come to feed
 *   net     · Custody's net: buoys strung across a lane, a scan sweeping it
 *   train   · an ore train the Thren broke up: its tug cut open, the cars torn off their couplings, lamps still lit in the last
 *   raided  · a hauler raiders emptied (the Cerro opening, sim/tutor.ts)
 */
export type SightLook = 'gutted' | 'raided' | 'severed' | 'convoy' | 'rig' | 'burned' | 'eaten' | 'net' | 'train';

/**
 * Scenery with a story in it (docs/SENTINELS.md: in the Reach only signs of the Thren, "scarred rocks, a gutted barge"; the living-world
 * plan, 21 November 2026: a world she reads by looking): where it lies (a share of the way to the gate, units off the line, + starboard),
 * and ADA-1's one line when she first comes near.
 */
export interface Sight {
  id: string;
  look: SightLook;
  along: number; off: number;
  /** Unset where the hub's script has the scene (its rows wait on the flag `sight_<id>`: the Kestrel). */
  say?: string;
  sayR: number;
  /** What it is, said beside it when she flies close (sim/sitetags.ts): a name and one line of what it shows. */
  tag?: { name: string; line: string };
}

/**
 * Something that lives in a hub and keeps to itself (owner, 6 December 2026: "I want to see more of them, same with the other aliens"):
 * Voice drones picking at a dark Sentinel, a Thren weaver nesting in a wreck, a far shimmer in the Reach. It turns only if shot.
 */
export interface Resident {
  /** A variant (sim/enemies.ts VARIANTS). */
  variant: string;
  n: number;
  /** Where it lives: the hub's Sentinel, one of its areas by script, one of its sights by id, or the Jump Gate (`lane`). */
  at: 'relay' | 'lane' | string;
  /** Units from there (x across the system, z along it). From the Jump Gate: across her way in (the Sentinel stands at 100), and back toward her. */
  dx: number; dz: number;
  /** Sits where it is, or drifts away off the lanes once she has seen it. */
  act: 'hold' | 'pass';
  /** What the scope calls it. */
  tag: string;
  /** It goes once this flag is set (Voice drones leave a Sentinel she has woken). */
  until?: string;
  /** It goes this many seconds after ADA-1 has named it (Voice drones scatter as she comes to the Sentinel: never in her fight there). */
  shy?: number;
  /** ADA-1's one line when she first comes within `sayR` of it. */
  say: string;
  sayR: number;
  /** A Wall clue she has once ADA-1 has named it. */
  wall?: string;
}

/**
 * Who lives at one of the road's gates between the hubs, by its script (content/road.ts GATES): the same rules as a hub's residents. The
 * Slow Door always told her that motes were gathering on the gate, and to let them pass, with none to be seen (25 December 2026).
 */
export const GATE_RESIDENTS: Readonly<Record<string, Resident[]>> = {
  slowdoor: [{ variant: 'mote', n: 6, at: 'lane', dx: -90, dz: 70, act: 'pass', tag: 'Motes on the gate', say: '“Motes, on the gate. Don’t fire, Juno. Let them pass.”', sayR: 360, wall: 'slow_motes' }],
};

/** The flag a stop's woken relay leaves (as sim/evidence.ts relayFlag). */
const lit = (stop: string): string => `relay_${stop}`;

export const HUBS: Record<string, HubDef> = {
  halden: {
    stop: 'halden',
    lane: 1800,
    question: 'Who ordered the gates to be shut?',
    areas: [
      { script: 'copperline', name: 'Kellern Fuel Dock', word: 'Dock', line: 'Kellern’s fuel dock · trade, stores, refit', lineSeen: 'Kellern’s fuel dock · trade, stores, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      // (Tallyhouse is no place of its own: Brook gives her the books at the fuel dock, owner 14 December 2026)
      { script: 'branford', name: 'Miners’ Gap', word: 'Beacon', line: 'A beacon guarded by armed ships', lineSeen: 'Hester’s gate, blocked by a pirate toll', sym: 'hostile', along: 0.74, off: 720, r: 320 },
    ],
    absorbed: ['Northfold', 'Tallyhouse', 'Miners’ Gap', 'Copperline'],
    needs: [
      // met by casting off from the dock (World.undock), not by Brook's scene: she restocks and refits there first (owner, 12 December 2026)
      { flags: ['restocked_halden', 'ilse_met', 'frag_order', 'order_aboard'], why: 'restock at the fuel dock first', step: 'Restock and refit at Kellern Fuel Dock', at: 'port' },
      { flags: ['frag_order', 'order_aboard'], why: 'find the order first', step: 'Find the order', at: 'story' },
      { flags: [lit('halden')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Custody alerted' },
      { at: 0.75, name: 'Calloway’s cutter launches', does: 'calloway' },
      { at: 1, name: 'Kellern shuts its fuel dock', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'enforcer'], heatRate: 0.2 },
    // (past the fuel dock, where she goes first: owner, 5 December 2026)
    meet: { along: 0.6, off: -380 },
    // (its ring of debris lay across the straight way from the dock to Ilse until 25 December 2026: now she passes it on her way to the Sentinel)
    dead: { along: 0.75, off: -420 },
    field: { density: 0.6, bulwarks: 2 },
    // only signs of the Thren here: a far shimmer, crossing off the lanes, away from her (docs/SENTINELS.md)
    sights: [
      { id: 'hr_barge', look: 'gutted', along: 0.42, off: 560, say: '“That barge. See the cuts, and the rock round it scored the same way? Thren. Nothing else cuts hull like that.”', sayR: 260, tag: { name: 'Gutted barge', line: 'Thren cuts · the rock round it scored the same' } },
      { id: 'hr_vell', look: 'severed', along: 0.2, off: -560, say: '“A passenger hull. The Annie Vell. Turned back at the gate the night it shut, and she never made it home. Twenty-five years out here.”', sayR: 320, tag: { name: 'Annie Vell', line: 'Turned back at the gate · Severance night' } },
      { id: 'hr_drift', look: 'convoy', along: 0.9, off: -640, say: '“Drift ships. They were between gates when the lanes shut, and no system would take them in. They’ve kept moving ever since.”', sayR: 480, tag: { name: 'The Drift', line: 'A fleet with nowhere to land' } },
    ],
    residents: [{ variant: 'mote', n: 3, at: 'relay', dx: -520, dz: -160, act: 'pass', tag: 'A far shimmer', say: '“See that shimmer? Thren. They used to stay far out past the lanes. Not any more.”', sayR: 650, wall: 'clue_ghost' }],
  },
  // the Marches (owner, 4 December 2026: the next region as a hub): Kessel Hold's moot, with Wake, Tamsin Field, the Long Walk, Gannet
  // Reach and Sallow Port folded in; the Rift is the region's gate system, as the Narrows is the Reach's
  m_kessel: {
    stop: 'm_kessel',
    lane: 1800,
    question: 'Who will stand by you?',
    areas: [
      { script: 'm_sallow', name: 'The Claim Hall', word: 'Dock', line: 'Kessel’s claim hall · trade, stores, refit', lineSeen: 'Kessel’s claim hall · trade, stores, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'm_tamsin', name: 'Tamsin Field', word: 'Raiders', line: 'Gutter ships around an old mining field', lineSeen: 'Gutter territory · an offer to clear your debt', sym: 'hostile', along: 0.22, off: -760, r: 320 },
      { script: 'm_walk', name: 'The Long Walk', word: 'Fleet', line: 'A fleet that never stops moving', lineSeen: 'Ma Saffi’s Drift fleet · the names they remember', sym: 'signal', along: 0.62, off: 860, r: 320 },
      { script: 'm_gannet', name: 'Gannet Reach', word: 'Rigs', line: 'Mining rigs under attack', lineSeen: 'Holdfast rigs · Kellern troops on board', sym: 'hostile', along: 0.86, off: -600, r: 320 },
    ],
    absorbed: ['Wake', 'Tamsin Field', 'The Long Walk', 'Gannet Reach', 'Sallow Port'],
    needs: [
      { flags: ['moot_heard'], why: 'be heard by the council first', step: 'Be heard by the council', at: 'story' },
      // (since 25 December 2026: the Sentinel asks where the ships it turned away went, and only Ma Saffi's names answer that. Before, Kessel
      // was the council and the gate, ninety seconds, and most players never met the fleet that is the region's set piece)
      { flags: ['frag_manifests'], why: 'hear Ma Saffi’s names first', step: 'Hear Ma Saffi’s names on the Long Walk', at: 'area', area: 'm_walk' },
      { flags: [lit('m_kessel')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Kellern hears of you' },
      { at: 0.75, name: 'Calloway’s cutter launches', does: 'calloway' },
      { at: 1, name: 'Kessel shuts the claim hall', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'enforcer'], heatRate: 0.15 },
    meet: { along: 0.5, off: -260 },
    field: { density: 0.5, bulwarks: 1 },
    thren: 0.15,
    // one of the twenty-three that ran for the Narrows on the night, and the rigs Custody burned when Kessel stood up (docs/CANON.md; ADA-1 said Kellern, 25 December 2026)
    sights: [
      { id: 'mk_bell', look: 'severed', along: 0.38, off: 620, say: '“The Merrow Bell. One of the twenty-three that ran for the Narrows that night. The gate turned her away, and Kessel towed her home like this.”', sayR: 320, tag: { name: 'Merrow Bell', line: 'One of the twenty-three · turned away at the Narrows' } },
      { id: 'mk_rigs', look: 'burned', along: 0.4, off: -600, say: '“Holdfast rigs. Custody burned them when Kessel stood up after the Severance. Kessel left them hanging here, so nobody forgets.”', sayR: 420, tag: { name: 'Burned rigs', line: 'Kessel stood up · Custody burned them' } },
    ],
    // the Voice's drones pick at the Sentinel's mast while it sleeps, and scatter as she comes to it
    residents: [{ variant: 'drone', n: 2, at: 'relay', dx: 26, dz: -18, act: 'hold', tag: 'Voice drones', until: 'relay_m_kessel', shy: 6, say: '“Voice drones, picking at the Sentinel’s mast. They strip what nobody guards. Leave them be.”', sayR: 420 }],
  },
  // the Salvage Belt (owner, 5 December 2026: the next region as a hub): Kessler's Wreck, where Ada's cutter lies, with Breakwater,
  // the Scrap Exchange, the Graveyard, Kiln and Tarik's Lamps folded in; the Scrapgate is the region's gate system
  b_kessler: {
    stop: 'b_kessler',
    lane: 1800,
    question: 'Who helped close the gates?',
    areas: [
      { script: 'b_exchange', name: 'The Scrap Exchange', word: 'Dock', line: 'The Dust Traders’ market · trade, stores, refit', lineSeen: 'The Dust Traders’ market · trade, stores, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'b_graveyard', name: 'The Graveyard', word: 'Wrecks', line: 'A field of old ships, one still sending', lineSeen: 'The Graveyard · a wreck that kept its log', sym: 'signal', along: 0.22, off: -760, r: 320 },
      { script: 'b_kiln', name: 'Kiln', word: 'Pickets', line: 'Gutter ships, and pickets watching them', lineSeen: 'Kiln · a witness who wants out', sym: 'hostile', along: 0.62, off: 860, r: 320 },
      { script: 'b_tarik', name: 'Tarik’s Lamps', word: 'Lamps', line: 'Lamps drifting in a line, far off the lanes', lineSeen: 'Tarik’s Lamps · a slow hauler needs an escort', sym: 'signal', along: 0.86, off: -600, r: 320 },
    ],
    absorbed: ['Breakwater', 'Scrap Exchange', 'The Graveyard', 'Kiln', 'Tarik’s Lamps'],
    needs: [
      { flags: ['frag_blackbox'], why: 'free the Aster’s recorder first', step: 'Free the Aster’s recorder', at: 'story' },
      { flags: [lit('b_kessler')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'The Offices of Peace hear of you' },
      { at: 0.75, name: 'Calloway’s cutter launches', does: 'calloway' },
      { at: 1, name: 'The Exchange shuts its berths', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'enforcer'], heatRate: 0.15 },
    meet: { along: 0.5, off: -260 },
    field: { density: 0.55, bulwarks: 1 },
    thren: 0.1,
    // who profits: Kellern's strip rig, lit all night, eating a moon down to its core
    sights: [
      { id: 'bk_rig', look: 'rig', along: 0.4, off: 640, say: '“Kellern strip rig. Lit up like a city, and not a soul aboard. It eats a moon a year, and every gram goes through the gates they keep shut.”', sayR: 460, tag: { name: 'Kellern strip rig', line: 'Bonded contract · every gram goes to the core' } },
    ],
    // a weaver nests in a wreck at the Graveyard (docs/SENTINELS.md); it keeps to its nest unless shot
    residents: [
      { variant: 'weaver', n: 1, at: 'b_graveyard', dx: 150, dz: 90, act: 'hold', tag: 'A weaver, nesting', say: '“Something’s nesting in that wreck. A weaver. Leave it be and it may leave us be.”', sayR: 450 },
      // (the scan says pickets watch the Gutter ships at Kiln; until 25 December 2026 there were none. They see the hull, and go to tell someone)
      { variant: 'picket', n: 2, at: 'b_kiln', dx: 190, dz: -170, act: 'hold', tag: 'Custody pickets, watching', shy: 6, say: '“Custody pickets, watching the Gutter ships. They’ve seen us, Juno.”', sayR: 420 },
    ],
  },
  // the Drift Deep (owner, 19 December 2026: the second half as hubs, to the six-region map): the Deep joins the Belt's region,
  // as its second system. Lantern Mile, where the warm thing jams the Sentinel, with Longwater, the Quiet Ferry, Ninth Fold,
  // Hushlight, Stillwater and Kindmere folded in; Ossie Raine's ferry carries the chart that shows the ring; then the Slow Door
  d_lantern: {
    stop: 'd_lantern',
    lane: 1800,
    question: 'What shape do the closed gates make?',
    areas: [
      { script: 'd_kindmere', name: 'Holdfast Stores', word: 'Dock', line: 'Kindmere’s Holdfast stores · trade, stores, refit', lineSeen: 'Kindmere’s Holdfast stores · trade, stores, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'd_hush', name: 'Hushlight', word: 'Quiet', line: 'A quiet Sentinel, far off the lanes', lineSeen: 'Hushlight · a quiet Sentinel, and a voice', sym: 'signal', along: 0.3, off: 820, r: 320 },
      { script: 'd_still', name: 'Stillwater', word: 'Rig', line: 'A Holdfast rig, raiders closing', lineSeen: 'Stillwater · Hester’s own rig', sym: 'hostile', along: 0.82, off: -680, r: 320 },
    ],
    // (the scenes of the ones with no place here ring in this order. Ninth Fold's payroll is Hester's crews' wages and comes back at the
    // Threshold, so it goes ahead of Longwater's stray signal; the Quiet Ferry's race for a wreck went to Hollowforge, which had no job by
    // radio. There were five jobs here, and once they had room between them the last two were never heard: 25 December 2026)
    absorbed: ['Ninth Fold', 'Longwater', 'The Quiet Ferry', 'Hushlight', 'Stillwater', 'Kindmere'],
    needs: [
      { flags: ['ring_seen'], why: 'see Ossie Raine’s chart first', step: 'See Ossie Raine’s chart', at: 'story' },
      { flags: [lit('d_lantern')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Custody follows you into the Deep' },
      { at: 0.75, name: 'Calloway’s cutter launches', does: 'calloway' },
      { at: 1, name: 'Kindmere shuts its stores', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'lancer'], heatRate: 0.15 },
    meet: { along: 0.5, off: -300 },
    field: { density: 0.5, bulwarks: 1 },
    thren: 0.15,
    // the warm thing in the rock is the Survey's to wonder at; out here a Drift raft drifts by, and motes trail the far lanes
    // what the Thren are: a worked-out rig on the last of its moon, a knot of motes feeding on the Cyrite dust left in it
    sights: [
      { id: 'dl_eaten', look: 'eaten', along: 0.62, off: 700, say: '“That was a moon, Juno. Kellern took it down to the core, and now the Thren come to feed on the dust. They follow the Cyrite. Wherever it’s dug, they come.”', sayR: 460, tag: { name: 'Worked-out rig', line: 'Mined to the core · the Thren feed on the dust' } },
    ],
    residents: [
      { variant: 'mote', n: 4, at: 'd_hush', dx: -200, dz: 120, act: 'pass', tag: 'Motes, drifting', say: '“Motes, out by Hushlight. They drift toward anything carrying Cyrite. We’re carrying Cyrite.”', sayR: 600 },
      { variant: 'mote', n: 5, at: 'dl_eaten', dx: 20, dz: -10, act: 'hold', tag: 'Thren, feeding', say: '“Leave them to it. They’re not hunting, they’re eating.”', sayR: 220 },
    ],
  },
  // the Yards and Free Ports (owner, 19 December 2026, the six-region map): one region, one hub. Yard Nine, where Ben Anand has the
  // first work order, with the Yards' and the Free Ports' other stops folded in; Old Mirren's pier, Ninehaven's singing Sentinel
  // and Torchwall are places. Then the Breaker and the Tollgate, the region's gates, one after the other
  y_nine: {
    stop: 'y_nine',
    lane: 1800,
    question: 'Who built the gate breakers, and who gave the order?',
    areas: [
      { script: 'y_davit', name: 'Kellern Claim Office', word: 'Dock', line: 'Yard Nine’s claim office · trade, stores, refit', lineSeen: 'Yard Nine’s claim office · trade, stores, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'f_mirren', name: 'Mirren’s Pier', word: 'Pier', line: 'An old pier, a skiff tied up at it', lineSeen: 'Mirren’s Pier · forty names in a box', sym: 'signal', along: 0.22, off: -760, r: 320 },
      { script: 'f_nine', name: 'Ninehaven', word: 'Static', line: 'A free port, static on the approach', lineSeen: 'Ninehaven · a Sentinel that sings', sym: 'signal', along: 0.62, off: 860, r: 320 },
      { script: 'y_torch', name: 'Torchwall', word: 'Security', line: 'A yard crossing, security ships on it', lineSeen: 'Torchwall · Hester’s crews need a way through', sym: 'hostile', along: 0.86, off: -600, r: 320 },
    ],
    absorbed: ['Cutton', 'Anvil Slip', 'Keelberth', 'Torchwall', 'Davit Dock', 'Saltquay', 'Duarte Harbour', 'Penny Cross', 'Mirren’s Pier', 'Gilt Market', 'Ninehaven'],
    needs: [
      { flags: ['frag_workorder'], why: 'find the first work order first', step: 'Find the first work order', at: 'story' },
      { flags: ['frag_witnesses'], why: 'read the Forty at Mirren’s Pier first', step: 'Read the Forty at Mirren’s Pier', at: 'area', area: 'f_mirren' },
      { flags: [lit('y_nine')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Yard security is told' },
      { at: 0.75, name: 'Calloway’s cutter launches', does: 'calloway' },
      { at: 1, name: 'Kellern shuts its claim office', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'lancer'], heatRate: 0.1 },
    // (well past the pier: the work orders spill from here toward it, and need the room)
    meet: { along: 0.6, off: -200 },
    field: { density: 0.5, bulwarks: 1 },
    thren: 0,
    // Custody's net: the hunt closing, strung across the yard's crossing for every hull to see
    sights: [
      { id: 'yn_net', look: 'net', along: 0.4, off: 560, say: '“Custody’s net. Buoys strung across the crossing, scanning every hull that comes through. That’s for us, Juno.”', sayR: 420, tag: { name: 'Custody net', line: 'Every hull scanned · Varo safety measure' } },
    ],
    // a breaker that was never sent, still on its slip, with Voice drones in its field
    residents: [{ variant: 'drone', n: 2, at: 'relay', dx: 30, dz: -20, act: 'hold', tag: 'Voice drones', until: 'relay_y_nine', shy: 6, say: '“Voice drones on the Sentinel again. They know these yards. They helped build what came out of them.”', sayR: 420 }],
  },
  // the Hollows (owner, 19 December 2026, the six-region map): Hollowforge, a Voice foundry still running, with the rest of the
  // Hollows folded in. Nothing human lives here, but the foundry's berth still works: it fits parts and sells stores, unmanned, so
  // the long stretch from Yard Nine to the Last Toll has a work bay in it (upgrades rework, 24 December 2026). Palecairn's two voices,
  // Kellern's tug at Coldvault, the swarm gate at Ghostcinder and Noor's cutter at Gaunt Watch are places. Then the Seam
  h_forge: {
    stop: 'h_forge',
    lane: 1800,
    question: 'What are the Thren and the Voice?',
    areas: [
      { script: 'h_cairn', name: 'Palecairn', word: 'Voices', line: 'A dead Sentinel, and a lone scout', lineSeen: 'Palecairn · two voices want something', sym: 'signal', along: 0.35, off: 820, r: 320 },
      { script: 'h_vault', name: 'Coldvault', word: 'Tug', line: 'A spoil field, a Kellern tug waiting', lineSeen: 'Coldvault · a tug for your registry', sym: 'hostile', along: 0.22, off: -760, r: 320 },
      { script: 'h_cinder', name: 'Ghostcinder', word: 'Swarm', line: 'The swarm gate, Thren in numbers', lineSeen: 'Ghostcinder · hold your fire', sym: 'hostile', along: 0.8, off: 700, r: 320, sight: true },
      { script: 'h_gaunt', name: 'Gaunt Watch', word: 'Cutter', line: 'A Continuance cutter, no weapons showing', lineSeen: 'Gaunt Watch · the Governor’s aide', sym: 'signal', along: 0.66, off: -820, r: 320 },
    ],
    absorbed: ['Ashdeep', 'Coldvault', 'Palecairn', 'Ghostcinder', 'Gaunt Watch'],
    // (its one job by radio, the race for a wreck, waits for the pattern on the scope: that comes first here)
    jobsFrom: 60,
    needs: [
      { flags: ['pattern_seen'], why: 'fly by the pattern first', step: 'Fly by the pattern', at: 'story' },
      { flags: ['voices_heard'], why: 'hear the two voices at Palecairn first', step: 'Hear the voices at Palecairn', at: 'area', area: 'h_cairn' },
      { flags: [lit('h_forge')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'The foundry’s drones wake' },
      { at: 0.75, name: 'Calloway’s cutter launches', does: 'calloway' },
      { at: 1, name: 'The whole foundry turns on you' },
    ],
    chase: { first: 360, calm: 40, who: ['drone', 'probe'], heatRate: 0.1 },
    meet: { along: 0.5, off: -300 },
    field: { density: 0.5, bulwarks: 1 },
    thren: 0.1,
    // the ore train her Sentinels sent on alone (content/script/arrivals.ts tg_escort), on her way from Palecairn to the gate. Its scene is the
    // script's: content/script/legs.ts hf_kestrel
    sights: [
      { id: 'hf_kestrel', look: 'train', along: 0.6, off: 440, sayR: 260, tag: { name: 'Ore train Kestrel', line: 'Broken up · no escort' } },
    ],
    // the swarm gate: the Thren drifting through it (Sable's crossing brings the foundry's drones, if she takes Sable home)
    residents: [
      { variant: 'mote', n: 4, at: 'h_cinder', dx: -60, dz: 30, act: 'pass', tag: 'Thren, passing through', say: '“The swarm gate. They’re going through, and nothing’s stopping them. Hold your fire, Juno. Gunfire draws them.”', sayR: 420 },
    ],
  },  // the Last Lanes (owner, 19 December 2026, the six-region map): Oren Lisle's Last Toll, with Lastlight and his three lights folded
  // in. The lights are places along the way, one question at each, in order; Dusk Mark is the Patience's pickets. Then Wane Rest,
  // the last quiet before the Threshold, stays a stop of its own
  l_toll: {
    stop: 'l_toll',
    lane: 1800,
    question: 'What will you do with the file?',
    areas: [
      { script: 'l_gap', name: 'Thin Gap', word: 'Light', line: 'A lit buoy, Oren’s first light', lineSeen: 'Thin Gap · the first question', sym: 'signal', along: 0.25, off: 700, r: 300 },
      { script: 'l_dimrim', name: 'Dimrim', word: 'Light', line: 'A lit buoy, Oren’s second light', lineSeen: 'Dimrim · the second question', sym: 'signal', along: 0.5, off: -720, r: 300 },
      { script: 'l_step', name: 'Lone Step', word: 'Light', line: 'A lit buoy, Oren’s third light', lineSeen: 'Lone Step · the third question', sym: 'signal', along: 0.75, off: 700, r: 300 },
      { script: 'l_dusk', name: 'Dusk Mark', word: 'Pickets', line: 'The Patience’s pickets, waiting', lineSeen: 'Dusk Mark · the Patience’s pickets, guns down', sym: 'hostile', along: 0.8, off: -1060, r: 320 },
    ],
    absorbed: ['Lastlight', 'Thin Gap', 'Dimrim', 'Lone Step', 'Dusk Mark'],
    jobsFrom: 60,
    needs: [
      { flags: ['light_1'], why: 'answer Oren at his first light', step: 'Answer Oren at Thin Gap', at: 'area', area: 'l_gap' },
      { flags: ['light_2'], why: 'answer Oren at his second light', step: 'Answer Oren at Dimrim', at: 'area', area: 'l_dimrim' },
      { flags: ['light_3'], why: 'answer Oren at his third light', step: 'Answer Oren at Lone Step', at: 'area', area: 'l_step' },
      { flags: [lit('l_toll')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'The Patience’s pickets are told' },
      { at: 0.75, name: 'Calloway’s cutter launches', does: 'calloway' },
      { at: 1, name: 'Oren shuts his window', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'lancer'], heatRate: 0.1 },
    meet: { along: 0.5, off: 300 },
    field: { density: 0.5, bulwarks: 1 },
    // no swarms: the Patience is the fight out here, and at the late game's depth a drawn swarm wrecked the pilot at the Sentinel
    thren: 0,
    // the net drawn tight at the end of the road, and the Drift come this far to see what she does
    sights: [
      { id: 'lt_net', look: 'net', along: 0.3, off: -420, say: '“The Patience’s net, strung right across the last lanes. Calloway wants every hull counted before it reaches the Threshold.”', sayR: 420, tag: { name: 'Custody net', line: 'The Patience counts every hull' } },
      // (by Oren's last light, where everyone passes: the port side is Dusk Mark's, and only a wanderer ever saw them there)
      { id: 'lt_drift', look: 'convoy', along: 0.92, off: 600, say: '“The Drift. They’ve come all the way out here. Word travels, Juno. They want to see what you do.”', sayR: 480, tag: { name: 'The Drift', line: 'Come to the end of the road' } },
    ],
    // Dusk Mark is the Patience's pickets, waiting: they hold their fire, and Ashgrove and then Calloway say why (content/script/legs.ts lk_*)
    residents: [{ variant: 'picket', n: 3, at: 'l_dusk', dx: -60, dz: -130, act: 'hold', tag: 'The Patience’s pickets, holding fire', say: '“The Patience’s pickets. Guns down, all three. They’re waiting for something, Juno.”', sayR: 340 }],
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

/** Where a hub's own story place waits: its meeting point, along the line to the Jump Gate (`lane`). */
export const meetAt = (hub: HubDef, b: { lane: { x: number; z: number } }): { x: number; z: number } => {
  const d = dhypot(b.lane.x, b.lane.z) || 1, fx = b.lane.x / d, fz = b.lane.z / d;
  return { x: fx * d * hub.meet.along - fz * hub.meet.off, z: fz * d * hub.meet.along + fx * hub.meet.off };
};

/** Units from a hub's meeting point inside which a hull waiting there comes out to her. */
export const MEET_NEAR = 260;

/** Inside this of a hub system's port, nothing comes for her: respite (as the Expanse's HUB_REACH). */
export const HUB_PORT_REACH = 380;
