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
/**
 * `at: 'area'` points the step at one of the hub's areas (`area`, its script): the need is met inside it, by its own story place.
 * `at: 'favour'` is the hub's favour (content/favours.ts): its scene starts as the step comes up, and the step is done however it went, or
 * once what it was for is in her file (Ada's recorder, the order). A Sentinel already awake is past it: an older save's open gate never shuts.
 */
export interface HubNeed { flags: string[]; why: string; step: string; at?: 'story' | 'relay' | 'port' | 'area' | 'favour'; area?: string }

/**
 * A named clock on the chase (story delivery plan, pillar 5), for ADA-1 when asked what is coming. `does`: one of Custody's captains sets out
 * for the system (sim/captains.ts: fight, outrun them, or talk), or the port shuts on her (no docking, no respite) until Wanted falls back under
 * half. (It was Calloway herself until 1 January 2027. When the Governor appears it should mean something: sim/patience.ts.)
 */
export interface HubClock { at: number; name: string; does?: 'captain' | 'port' }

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
  /** A quiet one: no Custody patrol flies up to look her over (sim/traffic.ts). */
  quiet?: true;
  /** Who lives here besides the people (docs/SENTINELS.md): the Thren and the Voice, seen, not fought (sim/residents.ts). */
  residents?: Resident[];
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
 *   moot    · Kessel's council: what rigs it has left, moored nose-in round its hall
 *   eaten   · a worked-out rig on what is left of its moon, where the Thren come to feed
 *   net     · Custody's net: buoys strung across a lane, a scan sweeping it
 *   train   · an ore train the Thren broke up: its tug cut open, the cars torn off their couplings, lamps still lit in the last
 *   chorus  · a Sentinel's ring, broken open, a light still running round what is left of it: Doris, who said no
 *   lamp    · one of Oren's lights: an old channel marker, dark until he puts it on (`lit`)
 *   raided  · a hauler raiders emptied (the Cerro opening, sim/tutor.ts)
 */
export type SightLook = 'gutted' | 'raided' | 'severed' | 'convoy' | 'rig' | 'burned' | 'moot' | 'eaten' | 'net' | 'train' | 'chorus' | 'lamp';

/**
 * Scenery with a story in it (docs/SENTINELS.md: in the Reach only signs of the Thren, "scarred rocks, a gutted barge"; the living-world
 * plan, 21 November 2026: a world she reads by looking): where it lies (a share of the way to the gate, units off the line, + starboard).
 * Its tag says what it is as she flies close; ADA-1 described each one too until 1 January 2027, over what Juno could see.
 */
export interface Sight {
  id: string;
  look: SightLook;
  along: number; off: number;
  /** ADA-1's one line as she first comes near, for the one that is a story beat (the Drift, at the end of the road). Unset, it is only seen; a
   *  hub's script may have the scene (its rows wait on the flag `sight_<id>`: the Kestrel). */
  say?: string;
  sayR: number;
  /** What it is, said beside it when she flies close (sim/sitetags.ts): a name and one line of what it shows. */
  tag?: { name: string; line: string };
  /** A light: dark until this flag is set. */
  lit?: string;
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
  /** It goes this many seconds after she has come near it (Voice drones scatter as she comes to the Sentinel: never in her fight there). */
  shy?: number;
  /** How near she comes before she has seen it (units). Nothing is said: its tag on the scope says what it is (owner, 1 January 2027). */
  sayR: number;
  /** A Wall clue she has once she has seen it. */
  wall?: string;
}

/**
 * Who lives at one of the road's gates between the hubs, by its script (content/road.ts GATES): the same rules as a hub's residents.
 */
export const GATE_RESIDENTS: Readonly<Record<string, Resident[]>> = {
  slowdoor: [{ variant: 'mote', n: 6, at: 'lane', dx: -90, dz: 70, act: 'pass', tag: 'Thren on the gate', sayR: 360, wall: 'slow_motes' }],
};

/** The flag a stop's woken relay leaves (as sim/evidence.ts relayFlag). */
const lit = (stop: string): string => `relay_${stop}`;

export const HUBS: Record<string, HubDef> = {
  halden: {
    stop: 'halden',
    lane: 1800,
    question: 'Who ordered the gates to be shut?',
    areas: [
      { script: 'copperline', name: 'Kellern Fuel Dock', word: 'Dock', line: 'Kellern’s fuel dock · trade, supplies, refit', lineSeen: 'Kellern’s fuel dock · trade, supplies, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      // (Tallyhouse is no place of its own: Brook gives her the books at the fuel dock, owner 14 December 2026)
      { script: 'branford', name: 'Miners’ Gap', word: 'Beacon', line: 'A beacon guarded by armed ships', lineSeen: 'Hester’s gate, blocked by pirates', sym: 'hostile', along: 0.74, off: 720, r: 320 },
    ],
    absorbed: ['Northfold', 'Tallyhouse', 'Miners’ Gap', 'Copperline'],
    needs: [
      // she restocks and refits first (owner, 12 December 2026), then has the talk on her way out (1 January 2027): the need is met as she leaves,
      // however that is (World.undock, World.partWays)
      { flags: ['restocked_halden', 'ilse_met', 'frag_order', 'order_aboard'], why: 'meet Adam Brook at the fuel dock first', step: 'Restock and meet Adam Brook at Kellern Fuel Dock', at: 'port' },
      // Brook's crate is the way to Ilse, who has the order (content/favours.ts crate)
      { flags: ['frag_order', 'order_aboard'], why: 'take the hospice its medicine first', step: 'Take the hospice its medicine', at: 'favour' },
      { flags: [lit('halden')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Custody alerted' },
      { at: 0.75, name: 'Custody sends a warship', does: 'captain' },
      { at: 1, name: 'Kellern shuts its fuel dock', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'enforcer'], heatRate: 0.2 },
    // (past the fuel dock, where she goes first: owner, 5 December 2026. Brook's crate goes here past three patrols; further out, toward the
    // gate, her way to Ilse passed the Thren's shimmer and ADA-1's card about them broke in before the order: 1 January 2027)
    meet: { along: 0.6, off: -380 },
    // (its ring of debris lay across the straight way from the dock to Ilse until 25 December 2026: now she passes it on her way to the Sentinel)
    dead: { along: 0.75, off: -420 },
    field: { density: 0.6, bulwarks: 2 },
    // only signs of the Thren here: a far shimmer, crossing off the lanes, away from her (docs/SENTINELS.md)
    sights: [
      { id: 'hr_barge', look: 'gutted', along: 0.42, off: 560, sayR: 260, tag: { name: 'Gutted barge', line: 'Cut open by the Thren · every ore tank empty' } },
      { id: 'hr_vell', look: 'severed', along: 0.2, off: -560, sayR: 320, tag: { name: 'Annie Vell', line: 'Turned back the night the gates shut' } },
      { id: 'hr_drift', look: 'convoy', along: 0.9, off: -640, sayR: 480, tag: { name: 'The Drift', line: 'Families with nowhere to land' } },
    ],
    residents: [{ variant: 'mote', n: 3, at: 'relay', dx: -520, dz: 300, act: 'pass', tag: 'A far shimmer', sayR: 800, wall: 'clue_ghost' }],
  },
  // the Marches (owner, 4 December 2026: the next region as a hub): Kessel Hold and its council, with Wake, Tamsin Field, the Long Walk, Gannet
  // Reach and Sallow Port folded in; the Rift is the region's gate system, as the Narrows is the Reach's
  m_kessel: {
    stop: 'm_kessel',
    lane: 1800,
    question: 'Who will stand by you?',
    areas: [
      { script: 'm_sallow', name: 'The Claim Hall', word: 'Dock', line: 'Kessel’s claim hall · trade, supplies, refit', lineSeen: 'Kessel’s claim hall · trade, supplies, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'm_tamsin', name: 'Tamsin Field', word: 'Raiders', line: 'Gang ships around an old mining field', lineSeen: 'Gang territory · an offer to clear your debt', sym: 'hostile', along: 0.22, off: -760, r: 320 },
      { script: 'm_walk', name: 'The Long Walk', word: 'Fleet', line: 'A fleet that never stops moving', lineSeen: 'Ma Saffi’s Drift fleet · names they won’t forget', sym: 'signal', along: 0.62, off: 860, r: 320 },
      { script: 'm_gannet', name: 'Gannet Reach', word: 'Rigs', line: 'Mining rigs, gone quiet', lineSeen: 'Gannet Reach · nine miners hiding in the wrecks', sym: 'hostile', along: 0.86, off: -600, r: 320 },
    ],
    absorbed: ['Wake', 'Tamsin Field', 'The Long Walk', 'Gannet Reach', 'Sallow Port'],
    needs: [
      // Councillor Oduya, at the claim hall with the whole council on the line (content/berths.ts kessel_oduya; 1 January 2027: a call, a card at
      // the council's rigs and a scene at the dock, one after another)
      { flags: ['moot_heard'], why: 'meet Councillor Oduya at the Claim Hall first', step: 'Meet Councillor Oduya at the Claim Hall', at: 'port' },
      // (since 25 December 2026: the Sentinel asks where the ships it turned away went, and only Ma Saffi's names answer that. Before, Kessel
      // was the council and the gate, ninety seconds, and most players never met the fleet that is the region's set piece)
      { flags: ['frag_manifests'], why: 'find Ma Saffi first', step: 'Get the lost ships’ names from Ma Saffi', at: 'area', area: 'm_walk' },
      // ...and the families walk to the gate with her: Frank sees who he turned away (1 January 2027)
      { flags: ['drift_walk_over', 'friend_drift', lit('m_kessel')], why: 'walk the Drift to the gate first', step: 'Walk the Drift to the Jump Gate', at: 'favour' },
      { flags: [lit('m_kessel')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Kellern hears of you' },
      { at: 0.75, name: 'Custody sends a warship', does: 'captain' },
      { at: 1, name: 'Kessel shuts the claim hall', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'enforcer'], heatRate: 0.15 },
    meet: { along: 0.5, off: -260 },
    field: { density: 0.5, bulwarks: 1 },
    thren: 0.15,
    // one of the twenty-three that ran for the Narrows on the night, and the rigs Custody burned when Kessel stood up (docs/CANON.md; ADA-1 said Kellern, 25 December 2026)
    sights: [
      { id: 'mk_bell', look: 'severed', along: 0.38, off: 620, sayR: 320, tag: { name: 'Merrow Bell', line: 'One of twenty-three · turned away at the Narrows' } },
      { id: 'mk_rigs', look: 'burned', along: 0.4, off: -600, sayR: 420, tag: { name: 'Burned rigs', line: 'Kessel said no · Custody burned them' } },
      // (by her way from the claim hall to Ma Saffi; it was where she met the council until 1 January 2027)
      { id: 'mk_council', look: 'moot', along: 0.46, off: 350, sayR: 200, tag: { name: 'Kessel’s council', line: 'Twelve families, moored round one hall' } },
    ],
    // the Voice's drones pick at the Sentinel's mast while it sleeps, and scatter as she comes to it
    residents: [{ variant: 'drone', n: 2, at: 'relay', dx: 26, dz: -18, act: 'hold', tag: 'Drones on the Sentinel', until: 'relay_m_kessel', shy: 6, sayR: 420 }],
  },
  // the Salvage Belt (owner, 5 December 2026: the next region as a hub): Kessler's Wreck, where Ada's cutter lies, with Breakwater,
  // the Scrap Exchange, the Graveyard, Kiln and Tarik's Lamps folded in; the Scrapgate is the region's gate system
  b_kessler: {
    stop: 'b_kessler',
    lane: 1800,
    question: 'What happened to Ada?',
    areas: [
      { script: 'b_exchange', name: 'The Scrap Exchange', word: 'Dock', line: 'The Dust Traders’ market · trade, supplies, refit', lineSeen: 'The Dust Traders’ market · trade, supplies, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'b_graveyard', name: 'The Graveyard', word: 'Wrecks', line: 'A field of old ships, picked over for scrap', lineSeen: 'The Graveyard · a Thren nests in the wrecks', sym: 'signal', along: 0.22, off: -760, r: 320 },
      { script: 'b_kiln', name: 'Kiln', word: 'Patrols', line: 'Gang ships, and Custody watching them', lineSeen: 'Kiln · a witness who wants out', sym: 'hostile', along: 0.62, off: 860, r: 320 },
      { script: 'b_tarik', name: 'Tarik’s Lamps', word: 'Lamps', line: 'Lamps drifting in a line, a long way out', lineSeen: 'Tarik’s Lamps · a slow hauler needs an escort', sym: 'signal', along: 0.86, off: -600, r: 320 },
    ],
    absorbed: ['Breakwater', 'Scrap Exchange', 'The Graveyard', 'Kiln', 'Tarik’s Lamps'],
    needs: [
      // Dov asks at the dock (content/berths.ts belt_dov; 1 January 2027): the recorder is his favour, and the gate waits for what is on it
      { flags: ['berth_belt_dov', 'kessler_met', 'frag_blackbox'], why: 'meet Dov at the Scrap Exchange first', step: 'Meet Dov Kessler, a scrapper, at the Scrap Exchange', at: 'port' },
      { flags: ['frag_blackbox'], why: 'free Ada’s recorder first', step: 'Free Ada’s recorder', at: 'favour' },
      { flags: [lit('b_kessler')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'The Governor hears of you' },
      { at: 0.75, name: 'Custody sends a warship', does: 'captain' },
      { at: 1, name: 'The Exchange shuts its berths', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'enforcer'], heatRate: 0.15 },
    meet: { along: 0.5, off: -260 },
    field: { density: 0.55, bulwarks: 1 },
    thren: 0.1,
    // who profits: Kellern's strip rig, lit all night, eating a moon down to its core
    sights: [
      { id: 'bk_rig', look: 'rig', along: 0.4, off: 640, sayR: 460, tag: { name: 'Kellern strip rig', line: 'A moon a year · all of it goes to the core' } },
    ],
    // a weaver nests in a wreck at the Graveyard (docs/SENTINELS.md); it keeps to its nest unless shot
    residents: [
      { variant: 'weaver', n: 1, at: 'b_graveyard', dx: 150, dz: 90, act: 'hold', tag: 'Thren, nesting', sayR: 450 },
      // (the scan says pickets watch the Gutter ships at Kiln; until 25 December 2026 there were none. They see the hull, and go to tell someone)
      { variant: 'picket', n: 2, at: 'b_kiln', dx: 190, dz: -170, act: 'hold', tag: 'Custody patrol, watching', shy: 6, sayR: 420 },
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
      { script: 'd_kindmere', name: 'Kindmere Stores', word: 'Dock', line: 'Kindmere’s stores · trade, supplies, refit', lineSeen: 'Kindmere’s stores · trade, supplies, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'd_hush', name: 'Hushlight', word: 'Quiet', line: 'A quiet Sentinel, a long way out', lineSeen: 'Hushlight · a quiet Sentinel, Thren drifting by', sym: 'signal', along: 0.3, off: 820, r: 320 },
      { script: 'd_still', name: 'Stillwater', word: 'Rig', line: 'A mining rig, raiders closing', lineSeen: 'Stillwater · Hester’s own rig', sym: 'hostile', along: 0.82, off: -680, r: 320 },
    ],
    // (the scenes of the ones with no place here ring in this order. Ninth Fold's payroll is Hester's crews' wages and comes back at the
    // Threshold, so it goes ahead of Longwater's stray signal; the Quiet Ferry's race for a wreck went to Hollowforge, which had no job by
    // radio. There were five jobs here, and once they had room between them the last two were never heard: 25 December 2026)
    absorbed: ['Ninth Fold', 'Longwater', 'The Quiet Ferry', 'Hushlight', 'Stillwater', 'Kindmere'],
    needs: [
      // Ossie shows her the ring at the dock (content/berths.ts deep_ossie; 1 January 2027)
      { flags: ['ring_seen'], why: 'meet Ossie at Kindmere Stores first', step: 'Meet Ossie Raine, who runs the ferry, at Kindmere Stores', at: 'port' },
      // ...and the Sentinel can't hear a thing until what is humming in the rocks is led off
      { flags: ['warm_over', 'friend_ossie', lit('d_lantern')], why: 'lead the warm thing away first', step: 'Lead the warm thing away from the Sentinel', at: 'favour' },
      { flags: [lit('d_lantern')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Custody follows you into the Deep' },
      { at: 0.75, name: 'Custody sends a warship', does: 'captain' },
      { at: 1, name: 'Kindmere shuts its stores', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'lancer'], heatRate: 0.15 },
    meet: { along: 0.5, off: -300 },
    field: { density: 0.5, bulwarks: 1 },
    thren: 0.15,
    // the warm thing in the rock is the Survey's to wonder at; out here a Drift raft drifts by, and motes trail the far lanes
    // what the Thren are: a worked-out rig on the last of its moon, a knot of motes feeding on the Cyrite dust left in it
    sights: [
      { id: 'dl_eaten', look: 'eaten', along: 0.62, off: 700, sayR: 460, tag: { name: 'Worked-out rig', line: 'Dug hollow by Kellern · the Thren moved in after' } },
    ],
    residents: [
      { variant: 'mote', n: 4, at: 'd_hush', dx: -200, dz: 120, act: 'pass', tag: 'Thren, drifting', sayR: 600 },
      { variant: 'mote', n: 5, at: 'dl_eaten', dx: 20, dz: -10, act: 'hold', tag: 'Thren, feeding', sayR: 220 },
    ],
  },
  // the Yards and Free Ports (owner, 19 December 2026, the six-region map): one region, one hub. Yard Nine, where Ben Anand has the
  // first work order, with the Yards' and the Free Ports' other stops folded in; Old Mirren's pier, Doris's broken ring at Ninehaven
  // and Torchwall are places. Then the Breaker and the Tollgate, the region's gates, one after the other
  y_nine: {
    stop: 'y_nine',
    lane: 1800,
    question: 'Who built the machines that shut the gates, and who ordered them?',
    areas: [
      { script: 'y_davit', name: 'Kellern Claim Office', word: 'Dock', line: 'Yard Nine’s claim office · trade, supplies, refit', lineSeen: 'Yard Nine’s claim office · trade, supplies, refit', sym: 'dock', along: 0, off: 0, at: 'port', r: 380 },
      { script: 'f_mirren', name: 'Mirren’s Pier', word: 'Pier', line: 'An old pier, a little boat tied up at it', lineSeen: 'Mirren’s Pier · forty names in a biscuit tin', sym: 'signal', along: 0.22, off: -760, r: 320 },
      { script: 'f_nine', name: 'Ninehaven', word: 'Radio', line: 'A free port, with the radio on', lineSeen: 'Ninehaven · the Night Shift goes out from here', sym: 'signal', along: 0.62, off: 860, r: 320 },
      { script: 'y_torch', name: 'Torchwall', word: 'Security', line: 'A yard crossing, with security on it', lineSeen: 'Torchwall · workers locked in a dock', sym: 'hostile', along: 0.86, off: -600, r: 320 },
    ],
    absorbed: ['Cutton', 'Anvil Slip', 'Keelberth', 'Torchwall', 'Davit Dock', 'Saltquay', 'Duarte Harbour', 'Penny Cross', 'Mirren’s Pier', 'Gilt Market', 'Ninehaven'],
    needs: [
      // Ben Anand hands it over at the dock (content/berths.ts yards_anand; 1 January 2027)
      { flags: ['frag_workorder'], why: 'meet Ben Anand at the claim office first', step: 'Meet Ben Anand, a clerk, at the claim office', at: 'port' },
      { flags: ['orders_over', 'friend_anand', lit('y_nine')], why: 'save Ben’s work orders first', step: 'Save the other work orders from the fire', at: 'favour' },
      { flags: ['frag_witnesses'], why: 'get Old Mirren’s list first', step: 'Get the list of names from Old Mirren', at: 'area', area: 'f_mirren' },
      { flags: [lit('y_nine')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Yard security’s onto you' },
      { at: 0.75, name: 'Custody sends a warship', does: 'captain' },
      { at: 1, name: 'Kellern shuts its claim office', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'lancer'], heatRate: 0.1 },
    // (the work orders spill out of the claim office toward the pier since Ben met her there, 1 January 2027: sim/world.ts trailStart)
    meet: { along: 0.6, off: -200 },
    field: { density: 0.5, bulwarks: 1 },
    thren: 0,
    // Custody's net: the hunt closing, strung across the yard's crossing for every hull to see
    sights: [
      { id: 'yn_net', look: 'net', along: 0.4, off: 560, sayR: 420, tag: { name: 'Custody net', line: 'Every ship scanned · ‘for your safety’' } },
      // what is left of the Sentinel that said no (content/script/truth.ts sd_heard), at Ninehaven
      { id: 'yn_doris', look: 'chorus', along: 0.66, off: 800, sayR: 260, tag: { name: 'What’s left of Doris', line: 'Switched off, broken open, and still on the air' } },
    ],
    // a breaker that was never sent, still on its slip, with Voice drones in its field
    residents: [{ variant: 'drone', n: 2, at: 'relay', dx: 30, dz: -20, act: 'hold', tag: 'Drones on the Sentinel', until: 'relay_y_nine', shy: 6, sayR: 420 }],
  },
  // the Hollows (owner, 19 December 2026, the six-region map): Hollowforge, the old factory that made the Sentinels, with the rest of the
  // Hollows folded in. Nothing human lives here, but its dock still works: it fits parts and sells stores, so the long stretch from Yard
  // Nine to the Last Toll has a work bay in it (upgrades rework, 24 December 2026), and the Voice is there (1 January 2027,
  // content/berths.ts forge_voice). Then the Kestrel, then Hilda. Palecairn's two voices, Kellern's tug at Coldvault, the swarm gate at
  // Ghostcinder and Noor's cutter at Gaunt Watch are places off to the side. Then the Seam
  h_forge: {
    stop: 'h_forge',
    lane: 1800,
    question: 'What really happened at Varo?',
    areas: [
      { script: 'h_cairn', name: 'Palecairn', word: 'Voices', line: 'A dead Sentinel, and one small ship', lineSeen: 'Palecairn · two voices want a favour', sym: 'signal', along: 0.35, off: 820, r: 320 },
      { script: 'h_vault', name: 'Coldvault', word: 'Tug', line: 'A spoil heap, and a Kellern tug waiting', lineSeen: 'Coldvault · a tug that wants your ship', sym: 'hostile', along: 0.22, off: -760, r: 320 },
      { script: 'h_cinder', name: 'Ghostcinder', word: 'Swarm', line: 'The swarm gate, with Thren all over it', lineSeen: 'Ghostcinder · hold your fire', sym: 'hostile', along: 0.8, off: 700, r: 320, sight: true },
      { script: 'h_gaunt', name: 'Gaunt Watch', word: 'Ship', line: 'A government ship, no weapons showing', lineSeen: 'Gaunt Watch · somebody who works for the Governor', sym: 'signal', along: 0.66, off: -820, r: 320 },
    ],
    absorbed: ['Ashdeep', 'Coldvault', 'Palecairn', 'Ghostcinder', 'Gaunt Watch'],
    needs: [
      // (a strange signal to fly by, and then two voices at Palecairn, until 1 January 2027: four steps, and what happened at Varo in none of
      // them. By the scene's own flag: an older save may have met the Voice at Ninehaven, and has not heard this)
      { flags: ['berth_forge_voice', lit('h_forge')], why: 'see who’s at the Factory Dock first', step: 'See who’s left the lights on at the Factory Dock', at: 'port' },
      // the Voice says so: people in lifepods, and scrappers after them, on her way to the gate
      { flags: ['kestrel_over', 'friend_kestrel', lit('h_forge')], why: 'help the Kestrel’s crew first', step: 'Get to the Kestrel’s crew before the scrappers', at: 'favour' },
      { flags: [lit('h_forge')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      // (the Voice means her no harm: these are its guards, and they do as they were told twenty-five years ago)
      { at: 0.5, name: 'The factory’s old guard drones wake up' },
      { at: 0.75, name: 'Custody sends a warship', does: 'captain' },
      { at: 1, name: 'Every guard drone in the factory’s after you' },
    ],
    chase: { first: 360, calm: 40, who: ['drone', 'probe'], heatRate: 0.1 },
    meet: { along: 0.5, off: -300 },
    field: { density: 0.5, bulwarks: 1 },
    thren: 0.1,
    // the ore train that went on alone, its escort sent home by her own Sentinels (content/script/arrivals.ts tg_cost), on her way from the dock
    // to the gate: the system's favour (content/favours.ts kestrel), and what its people say after it is the script's (legs.ts hf_train)
    sights: [
      { id: 'hf_kestrel', look: 'train', along: 0.6, off: 440, sayR: 260, tag: { name: 'Ore train Kestrel', line: 'Broken up · no escort' } },
    ],
    // the swarm gate: the Thren drifting through it (Sable's crossing brings the foundry's drones, if she takes Sable home)
    residents: [
      { variant: 'mote', n: 4, at: 'h_cinder', dx: -60, dz: 30, act: 'pass', tag: 'Thren, passing through', sayR: 420 },
    ],
  },
  // the Last Lanes (owner, 19 December 2026, the six-region map): Oren Lisle's Last Toll, with Lastlight and his three lights folded in. He
  // asks his questions at the booth (content/berths.ts last_oren), a lamp comes on for each answer, and she follows the lamps to the gate.
  // ADA-1 asks hers on the way, by the second, and nothing else is said. There is no favour: this is the quiet before the end (1 January
  // 2027). Dusk Mark is the Patience's pickets, off to the side. Then Wane Rest, before the Threshold, stays a stop of its own
  l_toll: {
    stop: 'l_toll',
    lane: 1800,
    question: 'What will you do with what you know?',
    areas: [
      { script: 'l_dusk', name: 'Dusk Mark', word: 'Patrol', line: 'Calloway’s patrol, waiting', lineSeen: 'Dusk Mark · Calloway’s patrol, guns down', sym: 'hostile', along: 0.8, off: -1060, r: 320 },
    ],
    absorbed: ['Lastlight', 'Thin Gap', 'Dimrim', 'Lone Step', 'Dusk Mark'],
    needs: [
      { flags: ['oren_asked', lit('l_toll')], why: 'meet the toll keeper first', step: 'Meet Oren Lisle, who looks after the Last Toll', at: 'port' },
      { flags: ['lamp_3', lit('l_toll')], why: 'follow Oren’s lights first', step: 'Follow Oren’s lights', at: 'story' },
      { flags: [lit('l_toll')], why: 'reactivate the Sentinel', step: 'Reactivate the Sentinel', at: 'relay' },
    ],
    clocks: [
      { at: 0.5, name: 'Calloway’s patrol knows you’re here' },
      { at: 0.75, name: 'Custody sends a warship', does: 'captain' },
      { at: 1, name: 'Oren shuts his window', does: 'port' },
    ],
    chase: { first: 360, calm: 40, who: ['picket', 'lancer'], heatRate: 0.1 },
    meet: { along: 0.5, off: 300 },
    field: { density: 0.5, bulwarks: 1 },
    // no swarms: the Patience is the fight out here, and at the late game's depth a drawn swarm wrecked the pilot at the Sentinel
    thren: 0,
    // and no “Routine check. Hold your course.” over Oren's lights and ADA-1's question, from the people who want her most (2 January 2027)
    quiet: true,
    // the net drawn tight at the end of the road, and the Drift come this far to see what she does
    sights: [
      { id: 'lt_net', look: 'net', along: 0.3, off: -420, sayR: 420, tag: { name: 'Custody net', line: 'The Patience counts every ship' } },
      // Oren's three lights, on her line from his booth to the gate: dark until she answers him, then lit one after another toward it
      { id: 'lt_lamp1', look: 'lamp', along: 0.535, off: 150, lit: 'light_1', sayR: 0, tag: { name: 'Oren’s first light', line: 'For who you are' } },
      { id: 'lt_lamp2', look: 'lamp', along: 0.69, off: 100, lit: 'light_2', sayR: 0, tag: { name: 'Oren’s second light', line: 'For what it cost' } },
      { id: 'lt_lamp3', look: 'lamp', along: 0.845, off: 50, lit: 'light_3', sayR: 0, tag: { name: 'Oren’s third light', line: 'For what it’s all for' } },
      // (past his last light and off to starboard, in sight of the gate: ADA-1 says who they are as she comes out of the quiet at that light, never
      // in the middle of it, and before the Sentinel has its questions)
      { id: 'lt_drift', look: 'convoy', along: 0.94, off: 330, say: '“It’s the Drift. They’ve come all this way. Word gets about, Juno. They want to see what you’ll do.”', sayR: 360, tag: { name: 'The Drift', line: 'Come to the end of the road' } },
    ],
    // Dusk Mark is the Patience's pickets, waiting: they hold their fire, and Ashgrove and then Calloway say why (content/script/legs.ts lk_*)
    residents: [{ variant: 'picket', n: 3, at: 'l_dusk', dx: -60, dz: -130, act: 'hold', tag: 'Calloway’s patrol, holding fire', sayR: 340 }],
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
/** Seconds from that clock to the captain in the system. */
export const CUTTER_SECS = 40;
/** A shut port opens again once Wanted falls under this. */
export const PORT_OPENS = 0.5;

/** Where a hub's own story place waits: its meeting point, along the line to the Jump Gate (`lane`). */
export const meetAt = (hub: HubDef, b: { lane: { x: number; z: number } }): { x: number; z: number } => spotAt(hub.meet, b);

/** A spot in a hub: a share of the way to the Jump Gate, and units off it (+ starboard). */
export const spotAt = (spot: { along: number; off: number }, b: { lane: { x: number; z: number } }): { x: number; z: number } => {
  const d = dhypot(b.lane.x, b.lane.z) || 1, fx = b.lane.x / d, fz = b.lane.z / d;
  return { x: fx * d * spot.along - fz * spot.off, z: fz * d * spot.along + fx * spot.off };
};

/** Units from a hub's meeting point inside which a hull waiting there comes out to her. */
export const MEET_NEAR = 260;

/** Inside this of a hub system's port, nothing comes for her: respite (as the Expanse's HUB_REACH). */
export const HUB_PORT_REACH = 380;
