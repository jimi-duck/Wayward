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
      { who: 'Adam Brook', text: '“Adam Brook, Kellern accounts. Fuel, rations, plating, all on Kellern’s books. I don’t ask whose ship it used to be.”' },
      { who: 'Juno', text: 'The Jump Gate won’t take my ship. Why are the gates locked?' },
      { who: 'Adam Brook', text: '“Twenty-five years now. The Continuance said a gate mind let the Thren into Varo, so only ships with a Charter could pass.”' },
      { who: 'ADA-1', text: '“It didn’t. The first Sentinel still had Varo’s warning, and the order that switched it off.”' },
      { who: 'Adam Brook', text: '“I know. I keep Kellern’s real books, not the ones the auditors see. What was promised, what was delivered, and who was paid to keep the rest.”' },
      { who: 'Adam Brook', text: '“Take a copy. Every payment from the night the gates closed is signed L. C. I can’t tell you who that is. Ilse Marrow might.”' },
      { who: 'Adam Brook', text: '“She was on watch that night. She keeps a skiff off the hospice ring now. I’ll tell her you’re coming. Fly slowly.”' },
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
      { who: 'Ilse Marrow', text: '“So this is Ada’s ship, up close. We stood a lot of watches together. Is her old core still aboard?”' },
      { who: 'ADA-1', text: '“I’m here, Ilse. You used to cheat at cards on the long watches. Kellern’s lock took a lot of my memory, but it left me that.”' },
      { who: 'Juno', text: 'She was my grandmother.' },
      { who: 'Ilse Marrow', text: '“Before the lockdown, the Sentinels kept every gate open to peaceful ships and kept armed warships out. Ada and I were Wardens. We were meant to protect them. Then we helped lock them down.”' },
      { who: 'Ilse Marrow', text: '“They said she was lost in service. That was a lie. She didn’t die that night, Juno. Go to the Narrows. Ada left something there for you.”' },
      { who: 'Ilse Marrow', not: 'relay_halden', text: '“We used to run the Sentinel by your gate. If Ada’s core can wake it, ships may be able to trade with the outer systems again.”' },
      { who: 'Ilse Marrow', has: 'relay_halden', text: '“I heard your gate wake, all the way out at the ring. The last time I heard that sound, I was the one switching it off. Thank you, Juno.”' },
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
      { who: 'Councillor Oduya', text: '“Come in, Wayward. ‘Lost in service.’ In twenty-five years that’s all anyone would tell me about my mother. You’re the first to bring proof.”' },
      { who: 'ADA-1', text: '“That’s what they told Ilse about Ada too. Those ships were sent towards gates that were already closed.”' },
      { who: 'Juno', text: 'They were turned away. Someone signed the order. L. C.' },
      { who: 'Councillor Oduya', not: 'relay_m_kessel', text: '“I watched our rigs burn from that window. The Sentinel just sat there and let the warships through. We’ve never forgiven it.”' },
      { who: 'Councillor Oduya', has: 'relay_m_kessel', text: '“Eleven warships, it says, out loud, to anyone listening. Custody always told us four. I’ve hated that Sentinel for twenty-five years. I’ll have to start again.”' },
      { who: 'Councillor Oduya', not: 'frag_manifests', text: '“Find Ma Saffi before you talk to it, out on the Long Walk. She kept the names of the ships it turned away.”' },
      { who: 'Councillor Oduya', has: 'frag_manifests', not: 'relay_m_kessel', text: '“You’ve got Ma Saffi’s names now. Go and read them to it. Then ask it why.”' },
      { who: 'Councillor Oduya', text: '“And take a rig head from our stores. My crews fitted it while we talked. It pulls ore from further off.”' },
    ],
    gift: 'mk_rig',
  },
  {
    id: 'kessel_oduya_own',
    stop: 'm_kessel',
    cast: ['Councillor Oduya'],
    if: { has: ['moot_heard'], not: ['pact_holdfast'] },
    lines: [
      { who: 'Councillor Oduya', text: '“Come in, Wayward. ‘Lost in service.’ In twenty-five years that’s all anyone would tell me about my mother. I’d hoped you’d say more.”' },
      { who: 'ADA-1', text: '“That’s what they told Ilse about Ada too. Those ships were sent towards gates that were already closed.”' },
      { who: 'Juno', text: 'They were turned away. Someone signed the order. L. C.' },
      { who: 'Councillor Oduya', not: 'relay_m_kessel', text: '“I watched our rigs burn from that window. The Sentinel just sat there and let the warships through. We’ve never forgiven it.”' },
      { who: 'Councillor Oduya', has: 'relay_m_kessel', text: '“Eleven warships, it says, out loud, to anyone listening. Custody always told us four. I’ve hated that Sentinel for twenty-five years. I’ll have to start again.”' },
      { who: 'Councillor Oduya', not: 'frag_manifests', text: '“Keep your evidence, then. But find Ma Saffi before you talk to it, out on the Long Walk. She kept the names of the ships it turned away.”' },
      { who: 'Councillor Oduya', has: 'frag_manifests', not: 'relay_m_kessel', text: '“You’ve got Ma Saffi’s names now. Go and read them to it. Then ask it why.”' },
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
      { who: 'Dov Kessler', text: '“I asked her once what she was looking for out here, all those years. ‘Something I broke,’ she said. I thought she meant a drill.”' },
      { who: 'ADA-1', text: '“She’d come back to the ship covered in dust and tell me it was going well. It never was.”' },
      { who: 'Juno', text: 'She said she helped them close the gates.' },
      { who: 'Dov Kessler', text: '“I heard it too. I’d still cut a wreck with her tomorrow. She spent her last years trying to mend it. I don’t see anyone else doing that.”' },
      { who: 'Dov Kessler', not: 'relay_b_kessler', text: '“She used to park by that dead Sentinel at the gate and talk to it for hours. Go and wake it, Juno. She’d want it to be you.”' },
      { who: 'Dov Kessler', has: 'relay_b_kessler', text: '“And now her Sentinel’s reading out the ships in my field, one at a time. I’ve switched the cutters off. You don’t strip a ship while somebody’s saying its name.”' },
      { who: 'Dov Kessler', text: '“Her cutter’s lenses are still good. I’ve put them on your guns. Ada would have hated them going to scrap.”' },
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
      { who: 'ADA-1', text: '“Ada had a chart like yours, Ossie. She kept it face down.”' },
      { who: 'Juno', text: 'Someone built the machines that shut them. The yards will know.' },
      { who: 'Ossie Raine', not: 'relay_d_lantern', text: '“Ask the Sentinel here first. It was awake that night. It’ll know how the order came.”' },
      { who: 'Ossie Raine', has: 'relay_d_lantern', text: '“They will. Now listen to that lot in the back. They’ve heard your Sentinel, and they’re asking again. Tonight I get to say yes.”' },
      { who: 'Ossie Raine', text: '“The ferry’s spare thrusters are on your stern now. She’s too slow to need them. You aren’t.”' },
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
      { who: 'Ben Anand', not: 'frag_witnesses', text: '“There’s only ever the seal, never a name. Old Mirren has the names, out at the pier. Mind how you ask. People have been trying to buy that box off her for years.”' },
      { who: 'Juno', has: 'frag_witnesses', text: 'It’s Lucan Calloway’s seal. Mirren had the names.' },
      { who: 'Ben Anand', has: 'frag_witnesses', text: '“Calloway. Nineteen years I’ve been filing that man’s seal, and I never once asked whose it was. Nobody did.”' },
      { who: 'Ben Anand', text: '“One more thing. Yard Nine plate, breaker grade. The fitters are bolting it on now. No charge.”' },
    ],
    gift: 'mk_hull',
  },
];
