// ── berths: the cast face to face ─────────────────────────────────────────
// Docking at a hub's port can open a berth scene (story delivery plan, pillar 4,
// owner 4 December 2026): the world is paused, the people present are on
// screen, and there is room for more than the radio's short lines. Talk happens
// at the berth; flying stays flying. A berth plays once. It never holds the
// gate: the flight's short versions and the log carry the facts the story needs
// (content/script/gists.ts).
//
// She usually docks after the story has run: the pacing pilot had woken the
// Sentinel first in 33 of 38 visits past Halden's Reach. So a berth goes on from
// what the radio said a minute ago, never says it again, and never sends her to
// do what she has done (`has`, `not`; 25 December 2026, tests/berths.test.ts).

export interface BerthLine {
  /** Who says it: a person of the cast (their face from ui/radio.ts FACE_OF), ADA-1 (`ADA-1`), or Juno (`Juno`: the player says it, on the button). */
  who: string;
  /** English, for t(). */
  text: string;
  /** Said only with this flag, or only without it: what is left to do from here, as she stands (World.berthDue). */
  has?: string;
  not?: string;
}

export interface BerthDef {
  id: string;
  /** The hub stop whose port it plays at (content/hubs.ts). */
  stop: string;
  /** The people at the berth, by name: the first is its host, in its heading. */
  cast: string[];
  /** Flags it needs, and flags that stop it. */
  if: { has?: string[]; not?: string[] };
  lines: BerthLine[];
  /** Flags it sets once played (with `berth_<id>`). */
  sets?: string[];
  /**
   * The favour it ends on (content/favours.ts): her two answers, in her own words, as the last two buttons. Yes sets `flag` and the scene starts
   * as she flies out; no may set a flag of its own (Dov does it without her). Either way the story goes on.
   */
  ask?: { yes: string; flag: string; no: { text: string; flag?: string } };
  /** A Mark step the host hands over, fitted free once played (the upgrades rework: parts from the world). The last line offers it. */
  gift?: string;
}

/** The flag a played berth leaves. */
export const berthFlag = (id: string): string => `berth_${id}`;

/** What is said at a berth as she stands: its lines, less the ones her flags rule out. */
export const berthLines = (b: BerthDef, flags: ReadonlySet<string>): BerthLine[] =>
  b.lines.filter((l) => (!l.has || flags.has(l.has)) && !(l.not && flags.has(l.not)));

export const BERTHS: BerthDef[] = [
  {
    // Halden's Reach opens at the fuel dock (owner, 5 December 2026): she restocks first. Kellern's accountant keeps the dock's
    // books; asked about the gates, he gives her a copy of the real ones and sends her to Ilse (owner, 14 December 2026: one
    // meeting at the supply dock in place of Tobin's scene and the Tallyhouse shuttle). Then he asks his favour: the crate of medicine
    // Kellern took the money for and never sent (1 January 2027: it was a stranger's call 31 seconds after she arrived). Played before the
    // order is found
    id: 'halden_dock',
    stop: 'halden',
    cast: ['Adam Brook'],
    if: { not: ['ilse_lead', 'frag_order', 'ilse_met'] },
    lines: [
      { who: 'Adam Brook', text: '“Adam Brook, Kellern accounts. Fuel, food, plating, help yourself. I won’t ask where you got the ship.”' },
      { who: 'Juno', text: 'The Jump Gate won’t let me through. Why are they all locked?' },
      { who: 'Adam Brook', text: '“Since Varo. The government said a Sentinel let the Thren in, so now you need a Charter to cross. That’s a gate pass. The likes of us don’t get one.”' },
      { who: 'ADA-1', text: '“It never did. Maud still had Varo’s warning, and the order that switched it off.”' },
      { who: 'Adam Brook', text: '“I’m not surprised. I keep Kellern’s real books, not the ones the inspectors get. Take a copy. Every payment that night was signed off by an L. C. I don’t know who that is.”' },
      { who: 'Adam Brook', text: '“Ilse Marrow might. She was a Warden, on duty that very night. She lives out by the hospice now.”' },
      { who: 'Adam Brook', text: '“See that crate? It’s medicine for the hospice. They paid for it, and Kellern never sent it. Three patrols between here and her, with searchlights. If one lands on you, stop dead. Would you sneak it out?”' },
    ],
    // the books are in her file, as the old Tallyhouse card left them
    sets: ['ilse_lead', 'frag_ledger', 'brook_met', 'clue_sig_reach', 'spike_aboard'],
    ask: { yes: 'Go on, load it up.', flag: 'crate_aboard', no: { text: 'Not this time. Sorry.' } },
  },
  {
    // Halden's Reach: Ilse comes across to the fuel dock once the paper is aboard: Ada's ship up close, ADA-1 and her old watch
    // partner, the lie the families were told, the paper, and the relay
    id: 'halden_ilse',
    stop: 'halden',
    cast: ['Ilse Marrow'],
    if: { has: ['frag_order'] },
    lines: [
      { who: 'Ilse Marrow', text: '“So this is Ada’s old ship. We worked a lot of long nights together, her and me. Is that computer of hers still on board?”' },
      { who: 'ADA-1', text: '“I’m here, Ilse. You used to cheat at cards. Kellern wiped a lot of my memory, but they left me that.”' },
      { who: 'Juno', text: 'She was my grandmother.' },
      { who: 'Ilse Marrow', text: '“Then you should know. Ada and I were Wardens. Looking after the Sentinels was the whole job. And when the order came, we’re the ones who locked them down.”' },
      { who: 'Ilse Marrow', text: '“Lost in service, they said. Rubbish. She didn’t die that night, Juno. Go to the Narrows, her old gate. She left something there for you.”' },
      { who: 'Ilse Marrow', not: 'relay_halden', text: '“The Sentinel at this gate’s called Arthur. Well, he was. Wake him up, tell him the truth, and he’ll let people through again. He always had lovely manners.”' },
      { who: 'Ilse Marrow', has: 'relay_halden', text: '“I heard Arthur come back on, all the way out here. Last time I heard that sound, I was the one switching him off. Thank you, Juno.”' },
    ],
    sets: ['ada_named'],
  },
  // the Marches: Oduya comes down to the claim hall once the moot has sat. What Kessel was told, what it was, and who kept
  // the names; as the moot left it (it stood with Juno, or it did not)
  {
    id: 'kessel_oduya',
    stop: 'm_kessel',
    cast: ['Councillor Oduya'],
    if: { has: ['pact_holdfast'] },
    lines: [
      { who: 'Councillor Oduya', text: '“Come in, Wayward. ‘Lost in service.’ Twenty-five years, and that’s all they’d ever tell me about my mother. You’re the first to bring proof.”' },
      { who: 'ADA-1', text: '“They said that about Ada as well. It’s what they say when they don’t want you asking.”' },
      { who: 'Juno', text: 'They were turned away. Somebody signed for it: L. C.' },
      { who: 'Councillor Oduya', not: 'relay_m_kessel', text: '“I watched our rigs burn from that window. The Sentinel just sat there and let the warships in. Good old Frank, we used to call him. We’ve never forgiven him.”' },
      { who: 'Councillor Oduya', has: 'relay_m_kessel', text: '“Eleven warships, he says, out loud, to anyone who’ll listen. Custody always told us four. I’ve hated Frank for twenty-five years. I’ll have to start again.”' },
      { who: 'Councillor Oduya', not: 'frag_manifests', text: '“Find Ma Saffi first, out on the Long Walk. She leads the Drift: families nobody would let land. She kept the names of every ship Frank turned away.”' },
      { who: 'Councillor Oduya', has: 'frag_manifests', not: 'relay_m_kessel', text: '“You’ve got Ma Saffi’s names now. Go and read them to Frank. Let’s hear what he’s got to say for himself.”' },
      { who: 'Councillor Oduya', text: '“Oh, and you’ve got a better ore rig. My crews fitted it while we were nattering. It’ll pull Cyrite in from further off.”' },
    ],
    gift: 'mk_rig',
  },
  {
    id: 'kessel_oduya_own',
    stop: 'm_kessel',
    cast: ['Councillor Oduya'],
    if: { has: ['moot_heard'], not: ['pact_holdfast'] },
    lines: [
      { who: 'Councillor Oduya', text: '“Come in, Wayward. ‘Lost in service.’ Twenty-five years, and that’s all they’d ever tell me about my mother. I’d hoped you’d tell me more.”' },
      { who: 'ADA-1', text: '“They said that about Ada as well. It’s what they say when they don’t want you asking.”' },
      { who: 'Juno', text: 'They were turned away. Somebody signed for it: L. C.' },
      { who: 'Councillor Oduya', not: 'relay_m_kessel', text: '“I watched our rigs burn from that window. The Sentinel just sat there and let the warships in. Good old Frank, we used to call him. We’ve never forgiven him.”' },
      { who: 'Councillor Oduya', has: 'relay_m_kessel', text: '“Eleven warships, he says, out loud, to anyone who’ll listen. Custody always told us four. I’ve hated Frank for twenty-five years. I’ll have to start again.”' },
      { who: 'Councillor Oduya', not: 'frag_manifests', text: '“Keep it to yourself, then. But see Ma Saffi first, out on the Long Walk. She leads the Drift, and she kept the names of every ship Frank turned away.”' },
      { who: 'Councillor Oduya', has: 'frag_manifests', not: 'relay_m_kessel', text: '“You’ve got Ma Saffi’s names now. Go and read them to Frank. Let’s hear what he’s got to say for himself.”' },
    ],
  },
  // the Salvage Belt: Dov Kessler at the Scrap Exchange, the moment she docks (1 January 2027: he used to call from the wreck, and talk again at
  // the dock after). The wreck in his yard is Ada's other ship, its recorder still running, and Custody has sent a crew to wipe it. He asks
  // her to keep them off while he cuts it out (content/favours.ts recorder); said no, he goes on his own and sends it across
  {
    id: 'belt_dov',
    stop: 'b_kessler',
    cast: ['Dov Kessler'],
    if: { not: ['frag_blackbox', 'kessler_met', 'aster_cutting'] },
    lines: [
      { who: 'Dov Kessler', text: '“Dov Kessler, scrapper. I’ve been cutting up an old Warden ship in my yard. Her flight recorder’s still running, right back to the night the gates shut.”' },
      { who: 'Juno', text: 'Whose ship was it?' },
      { who: 'Dov Kessler', text: '“Aster, it says on the door. I had her laser lenses out and on your guns before I’d read it. Sorry. They’re good lenses.”' },
      { who: 'ADA-1', text: '“Aster was Ada’s other ship, Juno. She took it out here five years ago, and never came back for me.”' },
      { who: 'Dov Kessler', text: '“Then you’ll want what’s on that recorder. Trouble is, Custody’s heard about it too. They’ve sent a crew to wipe it. Keep them off me while I cut it out?”' },
    ],
    gift: 'mk_guns',
    ask: { yes: 'Let’s go. I’ll keep them off you.', flag: 'dov_helped', no: { text: 'You go on. I’ll catch you up.', flag: 'dov_alone' } },
  },
  // the Drift Deep: Ossie Raine at Kindmere's stores, the moment she docks (1 January 2027: she used to hail from her ferry, and talk at the
  // dock after). Her map of every gate that turned her back shows the ring, and ADA-1 sees it first; then the warm thing in the rocks that
  // Walter can't hear past. Said no, the Sentinel still wakes, between the bursts of static (sim/relaywake.ts)
  {
    id: 'deep_ossie',
    stop: 'd_lantern',
    cast: ['Ossie Raine'],
    if: { not: ['ring_seen'] },
    lines: [
      { who: 'Ossie Raine', text: '“All right, love? Ossie Raine. I run the ferry. Every time a gate turned me back, I put a cross on this map. Twenty-five years of crosses.”' },
      { who: 'Juno', text: 'They go all the way round.' },
      { who: 'ADA-1', text: '“It’s a ring, Juno. Right round the core. That’s not a wall to keep the Thren out. That’s a fence.”' },
      { who: 'Ossie Raine', text: '“And now something warm’s turned up in the rocks, humming away. Walter, the Sentinel here, can’t hear a thing over it.”' },
      { who: 'Ossie Raine', text: '“It goes after a full hold. Get it to follow you out to the old rig, and he’ll hear you. I’ve stuck the ferry’s spare engines on you. She’s too slow to need them.”' },
    ],
    sets: ['ring_seen'],
    gift: 'mk_drive',
    ask: { yes: 'Go on. I’ll lead it off.', flag: 'warm_asked', no: { text: 'I’ll work round the noise.', flag: 'warm_no' } },
  },
  // the Yards and Free Ports: Ben Anand at the claim office, the moment she docks (1 January 2027: his shuttle used to come out to her with
  // a card, and he talked at the dock after). The first work order, and the rest on their way to the fire; he asks her to save them
  // (content/favours.ts orders). Whose seal it is waits for Mirren's list, and the name for the Tollgate
  {
    id: 'yards_anand',
    stop: 'y_nine',
    cast: ['Ben Anand'],
    if: { not: ['frag_workorder'] },
    lines: [
      { who: 'Ben Anand', text: '“Ben Anand. I do the paperwork here. This is where they built the gate breakers, Juno: the machines that shut the gates.”' },
      { who: 'Ben Anand', text: '“Here’s the order for the very first one, with the government’s seal on it. That’s my pension gone. Take it.”' },
      { who: 'Juno', text: 'Whose seal?' },
      { who: 'Ben Anand', text: '“Only ever the seal, never a name. Old Mirren’s got the names, in a biscuit tin, out at her pier. Mind your manners. Everyone’s tried to buy that tin.”' },
      { who: 'Ben Anand', text: '“Trouble is, security’s rumbled me. They’re chucking the rest of the orders out to burn, four of them, on the way to Mirren’s. Grab them for me? The fitters have put Yard Nine armour on you. No charge.”' },
    ],
    sets: ['frag_workorder', 'clue_sig_yards'],
    gift: 'mk_hull',
    ask: { yes: 'I’ll grab them.', flag: 'orders_asked', no: { text: 'I can’t, Ben. Sorry.', flag: 'orders_no' } },
  },
];
