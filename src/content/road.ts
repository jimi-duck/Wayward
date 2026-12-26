import type { Holder, SystemKind } from './systems';
import type { CordonDef } from '../sim/cordon';

// ── the Warden's Road: the Reach as fixed stops ─────────────────────────────
// Behind `?road` the Reach is not a chart to choose across but one line of
// stops, in order (docs/ROAD.md). Each row fixes what the seeded chart would
// have dealt: the name, the kind, who holds it, its port and whether it is a
// breather. Skies and rock stay seeded. The column is the index in `ROAD`;
// the Narrows, the gate out, follows the last row.

/** The flag a road journey carries from its first day: the road's own lines and chips (a job's thread) are shown only with it. */
export const ON_ROAD = 'on_road';

/** What a stop is for in the story, so a script and a pilot can say why it is there. */
type RoadRole = 'start' | 'landfall' | 'hub' | 'work' | 'turn' | 'breather' | 'pressure' | 'reckoning';

export interface RoadStop {
  /** The system's name. Absent: the chart deals one (only a save from before v26 has a dealt name on the road). */
  name?: string;
  kind: Exclude<SystemKind, 'home' | 'gate' | 'edge'>;
  holder: Holder;
  /** The port's name; null for none; absent: the chart deals it. */
  port?: string | null;
  /** A breather: nothing hunts you here and no cards call. */
  quiet?: boolean;
  role: RoadRole;
  /** What the stop is for, in a few words, for the Course screen (provisional: the story thread owns the copy). */
  purpose?: string;
  /**
   * What is going on here, for the pause card's Objective: one or two short sentences (30 words at most) that give a
   * little more than the HUD (who, why, what is at stake). Absent: the card shows the purpose. The story thread owns it.
   */
  brief?: string;
  /** A job (content/missions.ts) pinned here, and nowhere else. */
  job?: string;
  /** The key of this stop's script (content/script/). */
  script: string;
  /** Units from the arrival to its Jump Gate, where the scene here needs the room (absent: the chart's, 550 to 650). */
  lane?: number;
  /** A moment of the unknown (content/situations.ts ARC) pinned to a stop with no job: one meeting a leg, at a fixed stop. A stop holds one or the other. */
  scene?: string;
}

export const ROAD: RoadStop[] = [
  // the audit dock's system: named, so the chart, the title card and the story agree from the first jump (owner 2026-11-22)
  { name: 'Ringhold', purpose: 'where Kellern wants you', kind: 'port', holder: 'kellern', role: 'start', script: 'audit' },
  { name: 'Northfold', purpose: 'the quiet way to Halden’s Reach', brief: 'ADA-1 found a quiet gate, and this is it. All the others are being watched, and your ship’s been reported stolen. Nobody’s after you just yet.', kind: 'transit', holder: 'none', port: null, role: 'landfall', job: 'nothing_to_declare', script: 'northfold' },
  { name: 'Halden’s Reach', purpose: 'meet Ilse Marrow', brief: 'Ilse Marrow was a Warden, on duty the night the gates shut. She kept the order that did it. She’s out by the hospice, waiting for you.', kind: 'port', holder: 'kellern', port: 'Kellern Fuel Dock', role: 'hub', script: 'halden' },
  { name: 'Tallyhouse', purpose: 'meet Adam Brook, who does the books', brief: 'Kellern’s accounts office. Adam Brook keeps the real books: who got paid for food and medicine that never turned up. He’s waiting in his shuttle.', kind: 'port', holder: 'kellern', port: 'Kellern Claim Office', role: 'turn', script: 'marlow' },
  { name: 'Miners’ Gap', purpose: 'Custody’s closing in', brief: 'Hester’s crews use this gate to get to work. Pirates have blocked it with a toll beacon, and Custody’s not far behind you. Don’t hang about.', kind: 'contested', holder: 'gutter', port: null, role: 'pressure', job: 'pirate_toll', script: 'branford' },
  { name: 'Copperline', scene: 'brook_transport', purpose: 'a clerk in trouble', brief: 'Kellern’s last port before the Narrows. Get fixed up while you can. Custody’s worked out who copied the real books, and Adam Brook’s in trouble.', kind: 'port', holder: 'kellern', port: 'Kellern Fuel Dock', role: 'reckoning', script: 'copperline' },
];


/** The gate out of the Reach, as the Course screen names it. */
export const NARROWS = { name: 'The Narrows', purpose: 'Ada’s old gate, dark for twenty-five years', ada: 'the gate Ada looked after' } as const;

// ── the road past the Narrows: seven legs, seven stops each ─────────────────
// The narrative overhaul (docs/overhaul/BEAT_MAP.md) lays every region out as
// the Reach is: one lane per stop, in the same order of roles (landfall, hub,
// work, turn, breather, pressure, reckoning), then the region's gate, where an
// arrival plays at a Warden relay. The rows fix the name, kind, holder, port,
// breather and pinned job; skies and rock stay seeded.

const stop = (role: RoadRole, name: string, kind: RoadStop['kind'], holder: Holder, script: string, o: Partial<RoadStop> = {}): RoadStop =>
  ({ name, kind, holder, port: null, role, script, ...(role === 'breather' ? { quiet: true } : {}), ...o });

/** The Marches: who stands with you. */
const MARCHES: RoadStop[] = [
  stop('landfall', 'Wake', 'transit', 'none', 'm_wake', { purpose: 'a lifeboat, and raiders', brief: 'You’re through the Narrows, and into the systems that have been cut off for twenty-five years. There are raiders about, and a lifeboat calling for help.', job: 'lifeboat_wake' }),
  stop('hub', 'Kessel Hold', 'port', 'holdfast', 'm_kessel', { port: 'The Claim Hall', purpose: 'the council wants to hear you', brief: 'A mining town that said no to the lockdown, and paid for it. Everyone here lost somebody. The council’s meeting now, and they want to hear what you’ve found.', job: 'keep_distance' }),
  stop('work', 'Tamsin Field', 'contested', 'gutter', 'm_tamsin', { purpose: 'somebody offers to clear your debt', brief: 'This is gang country, and Kellern’s debt collectors have caught up with you. They’re offering to clear what you owe. There’s bound to be a catch.', job: 'wanted' }),
  // Low Harrow, the breather, is cut (living-world plan, 22 November 2026): its scored hull, Wren's rule and the watcher are here now
  stop('turn', 'The Long Walk', 'transit', 'none', 'm_walk', { purpose: 'the Drift, and twenty-three names', brief: 'The Drift: families who were halfway home when the gates shut, and they’ve been moving ever since. Ma Saffi kept the names of the ships that got turned away.', scene: 'drift_walk' }),
  stop('pressure', 'Gannet Reach', 'mining', 'holdfast', 'm_gannet', { purpose: 'Kellern’s boarding the rigs', brief: 'Kellern’s people are boarding Kessel’s rigs and taking them over. Kessel stood up for you, and they’re counting on you now. Expect a fight.', job: 'missing_shift' }),
  stop('reckoning', 'Sallow Port', 'transit', 'guild', 'm_sallow', { port: 'The Dust Hall', purpose: 'get fixed up before the Rift', brief: 'Your last chance for repairs before the Rift. There’s a dead Sentinel here, and somebody wants a tanker robbed: one that’s carrying air filters people round here need.', job: 'heavy_tanker' }),
];

/** The Salvage Belt: what things are worth. */
const BELT: RoadStop[] = [
  stop('landfall', 'Breakwater', 'transit', 'none', 'b_breakwater', { purpose: 'listen to the wrecks', brief: 'The Belt’s full of wrecks, and the Dust Traders make a living selling them for scrap. Some people out here are down to their last air filter.', job: 'one_filter' }),
  stop('hub', 'Scrap Exchange', 'port', 'guild', 'b_exchange', { port: 'The Dust Exchange', purpose: 'everyone knows what you’ve got', brief: 'The Belt’s market. Word’s got round about your file, and Val, a dealer for the gangs, is the first to name a price for it.', job: 'ransom_crew' }),
  stop('work', 'The Graveyard', 'mining', 'guild', 'b_graveyard', { purpose: 'a wreck that remembers', brief: 'A field full of broken ships. One of them still has a recording: somebody met something out here, and turned back. The Dust Traders want it opened.', job: 'wreck_remembered' }),
  stop('turn', 'Kessler’s Wreck', 'contested', 'guild', 'b_kessler', { purpose: 'a recorder, still running', brief: 'Dov Kessler’s taking apart an old Warden ship, and its recorder’s still running. It goes right back to the night the gates shut. He can’t get it out alone.' , scene: 'thren_swarm' }),
  stop('pressure', 'Kiln', 'contested', 'gutter', 'b_kiln', { purpose: 'somebody’s selling you out', brief: 'The gangs run this place. Somebody’s told Custody where you’re headed, and patrol ships are on the way. A witness here knows who, and wants to get out.', job: 'the_witness' }),
  stop('reckoning', 'Tarik’s Lamps', 'transit', 'guild', 'b_tarik', { port: 'Scrap Barge', purpose: 'the maps they burned', brief: 'Tarik Silva draws the old gate routes by hand, off maps the government burned. Put the shut gates together and they make a shape. He can show you.', job: 'long_walk' }),
];

/** The Drift Deep: the ring. */
const DEEP: RoadStop[] = [
  stop('landfall', 'Longwater', 'transit', 'none', 'd_longwater', { purpose: 'ask the Drift which gates are shut', brief: 'Out here it’s nearly all Drift: families who never stop moving. The gates were shut in a pattern, and one of them might have worked it out.', scene: 'lane_signal' }),
  stop('hub', 'The Quiet Ferry', 'transit', 'none', 'd_ferry', { port: 'Free Dock', purpose: 'a lift past the next gate, no questions', brief: 'Ossie Raine runs a ferry nobody bothers with. She’ll get you a gate ahead of whoever’s behind you, for some supplies and no questions.' }),
  stop('work', 'Lantern Mile', 'mining', 'none', 'd_lantern', { purpose: 'a map of every shut gate', brief: 'Ossie Raine’s ferry has been turned back at every gate out here, and she’s marked them all on one map. And something in the rock’s getting louder.', job: 'something_dark' }),
  stop('turn', 'Ninth Fold', 'transit', 'none', 'd_fold', { purpose: 'somebody on board is watching', brief: 'There’s money here for robbing a payroll ship. The trouble is, it’s Hester’s crews’ wages.', job: 'missing_payroll' }),
  stop('breather', 'Hushlight', 'transit', 'none', 'd_hush', { purpose: 'a very quiet Sentinel', brief: 'There’s a Sentinel here that never makes a sound. Things drift in behind you, and no two maps agree.', scene: 'thren_shadow' }),
  stop('pressure', 'Stillwater', 'mining', 'holdfast', 'd_still', { purpose: 'Hester’s own rig', brief: 'This is Hester’s own rig, and Custody’s followed you out here. Her crew’s on its last shift, and she wants you there till it’s done.', job: 'last_shift' }),
  stop('reckoning', 'Kindmere', 'port', 'holdfast', 'd_kindmere', { port: 'Kindmere Stores', purpose: 'a gate only Tarik knows', brief: 'The last shop before the Slow Door. On a map, the shut gates make a ring. Tarik’s found one way through it, and he’s the only one who knows it.', job: 'tarik_bend' }),
];

/** The Breaker Yards: who built it. */
const YARDS: RoadStop[] = [
  stop('landfall', 'Cutton', 'transit', 'none', 'y_cutton', { purpose: 'forty people locked in a dock', brief: 'This is where Custody breaks up old ships, and they watch it closely. Forty people are locked in a dock here, waiting for the cutters. Their radio’s still on.', job: 'cradle_crew' }),
  stop('hub', 'Yard Nine', 'port', 'kellern', 'y_nine', { port: 'Kellern Claim Office', purpose: 'where they built the gate breakers', brief: 'Kellern’s shipyard, where they built the gate breakers: the machines that shut the gates. A clerk called Ben Anand has the first order for them. It’ll cost him his pension.', job: 'needle' }),
  stop('work', 'Anvil Slip', 'mining', 'kellern', 'y_anvil', { purpose: 'a cargo train broke up here', brief: 'A cargo train broke up here, right on the edge of the yards. The scrappers have already had most of it.' }),
  stop('turn', 'Keelberth', 'contested', 'kellern', 'y_keel', { purpose: 'Sam’s voice, down the line', brief: 'You haven’t heard from Sam since the Narrows. Now your Sentinels are passing his calls along. His brother Eben works here, and the ships coming in are all scratched up.', job: 'voice_wire' }),
  stop('pressure', 'Torchwall', 'contested', 'gutter', 'y_torch', { purpose: 'the crews might walk out', brief: 'The yard crews have had enough. Hester’s people need a way through, and Kellern’s security’s coming for you either way.', job: 'kill_zone' }),
  stop('reckoning', 'Davit Dock', 'port', 'frontier', 'y_davit', { port: 'Free Dock', purpose: 'something in the dock', brief: 'A Custody yard, with something in the dock that isn’t a ship. You can pick up what you need here, before the Breaker.', scene: 'yard_hulk' }),
];

/** The Free Ports: who was in the room. */
const PORTS: RoadStop[] = [
  stop('landfall', 'Saltquay', 'transit', 'none', 'f_saltquay', { purpose: 'the Free Ports kept the names', brief: 'The gangs run the Free Ports. Everyone trades, and nobody asks. They’ve also kept the names of the people who were in the room when it was all decided.', scene: 'voice_guide' }),
  stop('hub', 'Duarte Harbour', 'port', 'guild', 'f_duarte', { port: 'The Dust Exchange', purpose: 'a dock, no questions', brief: 'A Dust Traders’ harbour, with very good manners. Nobody asks what you’re carrying, and you can get fixed up here.' }),
  stop('work', 'Penny Cross', 'mining', 'gutter', 'f_penny', { purpose: 'something likes a full hold', brief: 'A rough little mining stop. Something here answers when your hold’s full of Cyrite, and the Governor’s patrol wants your copy of the file.' }),
  stop('turn', 'Mirren’s Pier', 'transit', 'none', 'f_mirren', { purpose: 'forty names in a biscuit tin', brief: 'Old Mirren’s got a list of everyone who was in the room when the order was read. Forty names. She’ll let you see it.', job: 'be_bait' }),
  stop('pressure', 'Gilt Market', 'contested', 'gutter', 'f_gilt', { purpose: 'everybody wants a copy', brief: 'A busy market, and everybody wants a look at your file. The Governor’s patrol is using a Sentinel here to keep tabs on you.', job: 'lose_prefect' }),
  stop('reckoning', 'Ninehaven', 'port', 'gutter', 'f_nine', { port: 'The Bent Nail', purpose: 'static on the way in', brief: 'There’s static on the way in, and Ada’s first note in it. Then the Voice speaks up: old factory machines that nobody ever switched off.', scene: 'thren_exchange' }),
];

/** The Hollows: what it was for. */
const HOLLOWS: RoadStop[] = [
  stop('landfall', 'Ashdeep', 'transit', 'none', 'h_ashdeep', { purpose: 'where the gates were made', brief: 'Nobody lives in the Hollows. There’s only the Voice, the old factory machines nobody switched off, and the Thren coming and going. The gates were made here.', job: 'finders_keepers' }),
  stop('hub', 'Hollowforge', 'mining', 'voice', 'h_forge', { port: 'The Factory Dock', purpose: 'where the Sentinels were made', brief: 'The old factory where the Sentinels were made. It’s still running, with nobody in charge. That’s the Voice. It’ll fit parts for Cyrite, no questions asked.' }),
  stop('work', 'Coldvault', 'contested', 'voice', 'h_vault', { purpose: 'a tug that wants your ship', brief: 'Kellern’s tug has caught up with you. They want their ship back, and this is their last try at it.', job: 'recovery_order' }),
  stop('turn', 'Palecairn', 'transit', 'thren', 'h_cairn', { purpose: 'two voices want a favour', brief: 'Two of them, and they both want a favour. Echo broke off from the Voice, and wants setting free. Sable, brought up by the Thren, wants to go home.', job: 'sables_crossing' }),
  stop('pressure', 'Ghostcinder', 'contested', 'thren', 'h_cinder', { purpose: 'the swarm gate', brief: 'The swarm gate, and the hardest crossing yet. The Voice’s drones aren’t fighting the Thren. They’re holding the gates open for them. Hold your course, and don’t shoot.', scene: 'foundry_both' }),
  stop('reckoning', 'Gaunt Watch', 'mining', 'none', 'h_gaunt', { purpose: 'somebody who works for the Governor', brief: 'Noor Haddad works for the Governor, and wants to know what you’re going to do with the file.', job: 'ring_centre' }),
];

/** The Last Lanes: what you do with it. The Threshold follows the last row. */
const LAST: RoadStop[] = [
  stop('landfall', 'Lastlight', 'transit', 'none', 'l_lastlight', { purpose: 'the last Sentinel but one', brief: 'The last stretch. One more Sentinel, then the last gate. Whatever you’re going to do with the file, make up your mind before you get there.', job: 'drift_cache' }),
  stop('hub', 'The Last Toll', 'port', 'none', 'l_toll', { port: 'The Last Toll', purpose: 'everyone ends up here', brief: 'Oren Lisle looks after the Last Toll, an old toll booth at the end of every road. He’ll ask three questions on the way, one at each light.', job: 'dead_drop' }),
  stop('work', 'Thin Gap', 'transit', 'thren', 'l_gap', { purpose: 'the first question', brief: 'Oren’s first question: who are you, to be carrying all that? Tell him, or don’t. He writes it down either way.' }),
  stop('turn', 'Dimrim', 'mining', 'none', 'l_dimrim', { purpose: 'the second question', brief: 'Oren’s second question: what’s it cost other people? He’ll write down what you say, and you’ll hear it again at the end.' }),
  stop('breather', 'Lone Step', 'transit', 'none', 'l_step', { purpose: 'the third question', brief: 'Oren’s third question: what’s it all for? Truth, mercy or freedom. He’ll write down what you say, and you’ll hear it again at the end.' }),
  stop('pressure', 'Dusk Mark', 'contested', 'voice', 'l_dusk', { purpose: 'Ashgrove again', brief: 'Nothing on the scope agrees here. Inspector Ashgrove’s waiting. He’ll wave you through or come after you, depending on how you’ve treated him.', scene: 'unknown_pulse' }),
  stop('reckoning', 'Wane Rest', 'transit', 'none', 'l_wane', { lane: 1800, purpose: 'the last gate’s ahead', brief: 'Governor Calloway’s ship, the Patience, is parked in front of the last gate. If you’ve helped people on the way, some of them might turn up.' }),
];

/** Every leg of the road, the Reach first (its audit dock included). */
export const LEGS: RoadStop[][] = [ROAD, MARCHES, BELT, DEEP, YARDS, PORTS, HOLLOWS, LAST];

/** Each leg's gate: its script key, and what the Course says of it. The last is the Threshold. */
/**
 * The Reach's relays (spaceways plan, step 4, owner 24 November 2026): a Warden relay by each stop's gate, woken by her own key.
 * Their flags (`relay_<script>`) are not the road's gates (GATES), so the lit-relay count Ada's notes speak of is unchanged.
 * `twist`: buried (a rock sits on the mast, she mines it clear first), guarded (a Custody picket sits on it).
 */
export const REACH_RELAYS: Record<string, { twist?: RelayTwist }> = {
  halden: {},
  marlow: {},
  branford: { twist: 'buried' },
  copperline: { twist: 'guarded' },
};

/** A relay's twist: what is in the way of waking it (sim/world.ts stepTwist). */
export type RelayTwist = 'buried' | 'guarded' | 'adrift' | 'given' | 'split' | 'jammed' | 'hungry' | 'refused' | 'loud' | 'chorus' | 'threshold';

/**
 * The legs' relays (spaceways plan, step 6), past the Narrows: a stop that gains one, or a road gate (GATES, a relay already) that
 * gains a twist. `adrift`: the mast tumbles on a slow loop and she keeps in its ring as it goes. `given`: once the moot stood with
 * her (`pact_holdfast`), Kessel's crews wake it and she holds the ring while they do; else she wakes it herself. `split`: three small
 * masts, one a stage; each woken mast sends its wave, and the next is marked. `jammed`: bursts of static strike the mast on a
 * cycle, and the charge only runs between them. `hungry`: the core drinks her jump fluid as it charges, and starves when the
 * tank is dry (she mines to feed it). `refused`: the locals ask her to leave it dark (a card in the ring's approach): she wakes it
 * and they are found, or leaves it and the long way round costs jump fluid, and the gate opens without it.
 */
export const LEG_RELAYS: Record<string, { twist?: RelayTwist }> = {
  // (its Sentinel was 'given', woken by Kessel's crews, until 12 December 2026: it hears her like every hub's)
  m_kessel: {},
  // (its Sentinel stood adrift and tumbling until 6 December 2026; owner: Sentinels stand still)
  rift: {},
  // the Belt: Aster's own relay in Kessler's yard, and the Scrapgate's, split across three masts of welded hulls
  b_kessler: {},
  scrapgate: { twist: 'split' },
  // the Drift Deep: a relay on Lantern Mile's claim, jammed by bursts of static from the warm thing moving there
  d_lantern: { twist: 'jammed' },
  // the Breaker Yards: Keelberth's relay, the one Sam calls through, drinks from her tank as it wakes
  y_keel: { twist: 'hungry' },
  // the Yards and Free Ports as one hub (19 December 2026): Yard Nine's own Sentinel, by its gate
  y_nine: {},
  // the Free Ports: Mirren's Pier's relay is dark on purpose; waking it shows the pier to Custody (the Tollgate keeps its scene)
  f_mirren: { twist: 'refused' },
  // the Hollows: Hollowforge's relay sings as it wakes, and the Thren follow the noise; she wakes it fast and loud, or drifting and quiet
  h_forge: { twist: 'loud' },
  // the Last Lanes: Lastlight's relay, the last before the Threshold; every relay she lit on the way answers, and it wakes the faster for each
  l_lastlight: { twist: 'chorus' },
  // the Last Lanes as a hub: Lastlight is folded in, so its chorus Sentinel is the Toll's
  l_toll: { twist: 'chorus' },
  // the Threshold's own relay, by Wane Rest's gate (spaceways plan, step 7): woken under Calloway's guns, with whoever came flying cover
  l_wane: { twist: 'threshold' },
};

export const GATES: Array<{ script: string; purpose: string; /** What is going on at this gate, for the pause card (as RoadStop.brief). */ brief?: string }> = [
  { script: 'narrows', purpose: NARROWS.purpose, brief: 'Custody’s locked the gate, and their field won’t let anybody near it. The Sentinel here was Ada’s. Her key will still wake it, and the Governor’s on her way.' },
  { script: 'rift', purpose: 'a checkpoint, and Ashgrove', brief: 'The gate between the Marches and the Belt. Inspector Ashgrove’s got a checkpoint here, and he wants to see your papers. The Sentinel’s kept Ada’s next note.' },
  { script: 'scrapgate', purpose: 'a gate made of ships', brief: 'This gate’s built out of the ships they turned back. Its Sentinel has kept another of Ada’s notes, and this one’s in her own voice.' },
  { script: 'slowdoor', purpose: 'what the gates were for', brief: 'The gate into the yards, with little Thren drifting all over it. They’ll leave you alone if you leave them alone. Ada’s next note says what the gates were for.' },
  { script: 'breaker', purpose: 'a machine for shutting gates', brief: 'That thing by the gate is a gate breaker: one of the machines that shut the gates. Ada’s next note is about who built them, and what she did.' },
  { script: 'tollgate', purpose: 'Calloway’s shut you in', brief: 'The Governor’s shut this gate behind you. Your guns won’t work, and you can’t jump. She wants to talk about the name on that order.' },
  { script: 'seam', purpose: 'the Voice wants Ada’s key', brief: 'The Voice is on every screen here, and it wants Ada’s key. The Sentinel’s kept her next note.' },
  { script: 'threshold', purpose: 'the last gate' },
];


/** What a job of the road costs another thread when it is won (docs/overhaul/BEAT_MAP.md §4): the collision chips. */
export const COLLISIONS: Record<string, { standing?: Partial<Record<'miners' | 'frontier' | 'guild' | 'gutter', number>>; unflag?: string }> = {
  heavy_tanker: { standing: { miners: -1 } },
  missing_payroll: { standing: { miners: -2 } },
  drift_cache: { unflag: 'wren_trust' },
};


// ── the chases: one hunted stop a leg (owner, 16 November 2026) ─────────────
// Every leg has a stop (the pressure stop, where it fits) where someone comes after Juno by name: the
// first hull soon after arrival and more after every calm, mostly from ahead,
// with a red notice saying who and why (content/script/chase.ts). Never a
// breather. The Belt keeps its two (Val sold her heading), shaken by paying or
// jamming her. A named captain does not come to a chased stop, so the hunts
// never stack.

export interface LegChase {
  /** Who comes, as variant ids (sim/enemies.ts), mostly from ahead. */
  who: string[];
  /** Seconds to the first hull, and after each calm. */
  first: number;
  calm: number;
  /** Heat at arrival, and the share of the pursuit from ahead. */
  heat: number;
  ahead: number;
  /** Any of these flags shakes it. */
  shaken?: string[];
  /** A cordon across the lane (sim/cordon.ts): the chase waits until it sees her, and never comes if she runs through it cold. */
  cordon?: CordonDef;
}

const HUNT = { first: 25, calm: 8, heat: 0.3, ahead: 0.6 } as const;
/** The chased stops, by script key. */
export const LEG_CHASES: Record<string, LegChase> = {
  // the Reach: the stolen hull is posted; milder, the first leg
  branford: { who: ['enforcer', 'picket'], first: 40, calm: 12, heat: 0.2, ahead: 0.4 },
  // the Marches: Kellern security boards the rigs, then comes for her
  m_gannet: { who: ['picket', 'picket', 'lancer'], ...HUNT },
  // the Belt: the Offices bought her heading from Val
  // Kiln is the Belt's set piece: a silent run through the cordon the Offices strung on her heading (living-world plan)
  b_kiln: { who: ['picket', 'picket', 'lancer'], first: 20, calm: 6, heat: 0.3, ahead: 0.6, shaken: ['vell_paid', 'vell_exposed'], cordon: { n: 4, along: 0.45 } },
  b_tarik: { who: ['picket', 'picket', 'lancer'], first: 20, calm: 6, heat: 0.3, ahead: 0.6, shaken: ['vell_paid', 'vell_exposed'] },
  // the Drift Deep: Custody follows her into the swarm
  d_still: { who: ['picket', 'lancer'], ...HUNT },
  // the Breaker Yards: Kellern's yard security, sent to break the strike
  y_torch: { who: ['whisper', 'whisper', 'picket'], ...HUNT },
  // the Free Ports: the Governor's pickets want her copy of the file. At Penny Cross, not Gilt Market:
  // Gilt's job is a sneak past a patrol, and a chase on top of a sneak cannot be won
  f_penny: { who: ['picket', 'picket', 'lancer'], ...HUNT },
  // the Hollows: Foundry drones at Hollowforge (Ghostcinder, the pressure stop, is a crossing with no fighting)
  h_forge: { who: ['drone', 'probe'], ...HUNT },
  // the Last Lanes: the Patience's pickets
  l_dusk: { who: ['picket', 'lancer', 'lancer'], ...HUNT },
};
