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
    // meeting at the supply dock in place of Tobin's scene and the Tallyhouse shuttle). Played before the order is found
    id: 'halden_dock',
    stop: 'halden',
    cast: ['Adam Brook'],
    if: { not: ['ilse_lead', 'frag_order', 'ilse_met'] },
    lines: [
      { who: 'Adam Brook', text: '“Adam Brook, Kellern accounts. Fuel, food, plating, it all goes on the company’s books. I won’t ask where you got the ship.”' },
      { who: 'Juno', text: 'The Jump Gate won’t let me through. Why are they all locked?' },
      { who: 'Adam Brook', text: '“Since Varo. The government said a Sentinel let the Thren in, so now you need a Charter to cross. That’s a gate pass. The likes of us don’t get one.”' },
      { who: 'ADA-1', text: '“It never did. Maud, the first Sentinel we woke, still had Varo’s warning. And the order that switched it off.”' },
      { who: 'Adam Brook', text: '“I know. I keep Kellern’s real books, not the ones the inspectors get. Food and medicine, paid for and never sent. And who pocketed the difference.”' },
      { who: 'Adam Brook', text: '“Take a copy. Every payment that night was signed off by an L. C. I don’t know who that is. Ilse Marrow might.”' },
      { who: 'Adam Brook', text: '“She was a Warden, on duty that very night. She lives out by the hospice now. I’ll tell her you’re coming. Go easy on her.”' },
    ],
    // the books are in her file, as the old Tallyhouse card left them
    sets: ['ilse_lead', 'frag_ledger', 'brook_met', 'clue_sig_reach', 'spike_aboard'],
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
  // the Salvage Belt: Kessler comes over to the Scrap Exchange once Ada's recorder is cut free. What she was looking for out here,
  // what the recording said, and her Sentinel by the gate: still to wake, or reading out the names of the wrecks he cuts up
  {
    id: 'belt_kessler',
    stop: 'b_kessler',
    cast: ['Dov Kessler'],
    if: { has: ['frag_blackbox'] },
    lines: [
      { who: 'Dov Kessler', text: '“I asked her once what she was after, out here, all those years. ‘Something I broke,’ she said. I thought she meant a drill.”' },
      { who: 'ADA-1', text: '“She’d come back to the ship covered in dust and tell me it was going well. It never was.”' },
      { who: 'Juno', text: 'She said she helped them shut the gates.' },
      { who: 'Dov Kessler', text: '“I heard. And I’d still have a cuppa with her tomorrow. She spent her last years trying to put it right. I don’t see anyone else bothering.”' },
      { who: 'Dov Kessler', not: 'relay_b_kessler', text: '“She used to park next to the Sentinel and chat to it for hours. Betty, she called it. Never got a word back. Go and wake her up, Juno.”' },
      { who: 'Dov Kessler', has: 'relay_b_kessler', text: '“Betty’s reading out the ships in my field now, one at a time. I’ve switched the cutters off. You don’t strip a ship while somebody’s saying its name.”' },
      { who: 'Dov Kessler', text: '“Ada’s old laser lenses are still good. I’ve stuck them on your guns. She’d have hated to see them go for scrap.”' },
    ],
    gift: 'mk_guns',
  },
  // the Drift Deep: Ossie ties the Quiet Ferry up at Kindmere's stores once he has shown her the ring. What his passengers ask at every
  // shut gate, where the machines came from, and what he can tell them now
  {
    id: 'deep_ossie',
    stop: 'd_lantern',
    cast: ['Ossie Raine'],
    if: { has: ['ring_seen'] },
    lines: [
      { who: 'Ossie Raine', text: '“You know what my passengers ask, at every gate? ‘Is it this one?’ Twenty-five years of telling them no, not this one.”' },
      { who: 'ADA-1', text: '“Ada had a map like yours, Ossie. She kept it face down.”' },
      { who: 'Juno', text: 'Somebody built the machines that shut them. The yards will know.' },
      { who: 'Ossie Raine', not: 'relay_d_lantern', text: '“Ask the Sentinel here first. Old Walter. He was awake that night, and he hears more than he lets on.”' },
      { who: 'Ossie Raine', has: 'relay_d_lantern', text: '“They will. Now listen to that lot in the back. They’ve heard Walter’s awake, and they’re asking again. ‘Is it this one?’ Tonight I get to say yes.”' },
      { who: 'Ossie Raine', text: '“I’ve stuck the ferry’s spare engines on you. She’s too slow to need them. You’re not.”' },
    ],
    gift: 'mk_drive',
  },
  // the Yards and Free Ports: Ben Anand at the claim office once every work order is aboard. Why a records man kept them, and whose
  // seal he had been filing (ADA-1 leaves the Wardens' classes to Ada, who tells it herself one gate on)
  {
    id: 'yards_anand',
    stop: 'y_nine',
    cast: ['Ben Anand'],
    if: { has: ['orders_all'] },
    lines: [
      { who: 'Ben Anand', text: '“That’s my desk cleared, then. Nineteen years in records, and it all fits in one box.”' },
      { who: 'ADA-1', text: '“You could have burned those orders, Ben. Any day in nineteen years.”' },
      { who: 'Ben Anand', text: '“You don’t burn a record. You file it, and you wait for somebody to ask.”' },
      { who: 'Juno', not: 'frag_witnesses', text: 'I’m asking. Whose seal is it?' },
      { who: 'Ben Anand', not: 'frag_witnesses', text: '“Only ever the seal, never a name. Old Mirren’s got the names, in a biscuit tin, out at her pier. Mind your manners. Everyone’s tried to buy that tin.”' },
      { who: 'Juno', has: 'frag_witnesses', text: 'L. C. is Lucan Calloway. He’s on Mirren’s list.' },
      { who: 'Ben Anand', has: 'frag_witnesses', text: '“Lucan Calloway? That’s the Governor’s dad! Nineteen years I’ve been filing that seal, and I never once asked whose it was. Nobody did.”' },
      { who: 'Ben Anand', text: '“One more thing. Yard Nine armour, the good stuff. The fitters are bolting it on now. No charge.”' },
    ],
    gift: 'mk_hull',
  },
];
