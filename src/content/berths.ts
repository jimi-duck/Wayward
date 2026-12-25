// ── berths: the cast face to face ─────────────────────────────────────────
// Docking at a hub's port can open a berth scene (story delivery plan, pillar 4,
// owner 4 December 2026): the world is paused, the people present are on
// screen, and the long lines the radio used to carry are said here, word for
// word, where they can be read. Talk happens at the berth; flying stays flying.
// A berth plays once. It never holds the gate: the flight's short versions and
// the log carry the same facts (content/script/gists.ts).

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
      { who: 'Ilse Marrow', text: '“I’ve kept that paper for twenty-five years. They can erase a record, Juno, but they can’t erase this.”' },
      { who: 'Ilse Marrow', text: '“We used to run the Sentinel by your gate. If Ada’s core can wake it, ships may be able to trade with the outer systems again.”' },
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
      { who: 'Councillor Oduya', text: '“Kessel refused the lockdown. A month later Custody’s warships came through the Rift gate and burned our rigs. Our Sentinel should have stopped them. It had been ordered not to.”' },
      { who: 'Councillor Oduya', not: 'frag_manifests', text: '“Kessel Hold keeps its word. Every rig here will hear what you read. Now find Ma Saffi, out on the Long Walk. She kept the names of the ships they turned away.”' },
      { who: 'Councillor Oduya', has: 'frag_manifests', not: 'relay_m_kessel', text: '“The Sentinel by your gate turned those ships away, and let Custody’s warships through. Go and tell it what Ma Saffi told you.”' },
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
      { who: 'Councillor Oduya', text: '“Kessel refused the lockdown. A month later Custody’s warships came through the Rift gate and burned our rigs. Our Sentinel should have stopped them. It had been ordered not to.”' },
      { who: 'Councillor Oduya', not: 'frag_manifests', text: '“Keep your evidence, then. Kessel won’t stop you. But find Ma Saffi before you go, out on the Long Walk. She kept the names of the ships they turned away.”' },
      { who: 'Councillor Oduya', has: 'frag_manifests', not: 'relay_m_kessel', text: '“The Sentinel by your gate turned those ships away, and let Custody’s warships through. Go and tell it what Ma Saffi told you.”' },
    ],
  },
  // the Salvage Belt: Kessler comes over to the Scrap Exchange once Ada's recorder is cut free. Who she was to him, ADA-1 on her
  // cutter, what the recording said, and the relay by the gate (the radio's lines, whole)
  {
    id: 'belt_kessler',
    stop: 'b_kessler',
    cast: ['Dov Kessler'],
    if: { has: ['frag_blackbox'] },
    lines: [
      { who: 'Dov Kessler', text: '“Ada Aster’s granddaughter. Hm. She cut wrecks with me for years and never said a word about family. I’ll paint her name on the gate.”' },
      { who: 'ADA-1', text: '“This was her cutter. She died out here. I kept thinking she’d come back for the ship.”' },
      { who: 'Juno', text: 'She said she helped them close the gates.' },
      { who: 'Dov Kessler', text: '“That dead Sentinel by the gate was the Aster’s, Juno. Your grandmother hid something in it before the end. Wake it before you go. She’d want that.”' },
      { who: 'Dov Kessler', text: '“Her cutter’s lenses are still good. I’ve put them on your guns. Ada would have hated them going to scrap.”' },
    ],
    gift: 'mk_guns',
  },
  // the Drift Deep: Ossie ties the Quiet Ferry up at Kindmere's stores once he has shown her the ring (the radio's lines, whole)
  {
    id: 'deep_ossie',
    stop: 'd_lantern',
    cast: ['Ossie Raine'],
    if: { has: ['ring_seen'] },
    lines: [
      { who: 'Ossie Raine', text: '“Every gate that turned me back, I marked. Twenty-five years of marks on one chart. Don’t read them one by one. Look at them all at once.”' },
      { who: 'ADA-1', text: '“A ring. Not a wall against the Thren. A fence round the core. Ada called it that once. I thought she was being bitter.”' },
      { who: 'Juno', text: 'Someone built the machines that shut it. The yards will know.' },
      { who: 'Ossie Raine', text: '“Wake the Sentinel on this claim and it’ll tell you the rest. Mind the warm thing in the rock. It sings when you dig.”' },
      { who: 'Ossie Raine', text: '“The ferry’s spare thrusters are on your stern now. She’s too slow to need them. You aren’t.”' },
    ],
    gift: 'mk_drive',
  },
  // the Yards and Free Ports: Ben Anand at the claim office once every work order is aboard (the radio's lines, whole)
  {
    id: 'yards_anand',
    stop: 'y_nine',
    cast: ['Ben Anand'],
    if: { has: ['orders_all'] },
    lines: [
      { who: 'Ben Anand', text: '“All of them. BY9-001 to 005. The whole first ring of gate breakers, signed by the Continuance and countersigned by the Survey. That’s proof, Juno.”' },
      { who: 'ADA-1', text: '“Ada taught the Wardens to load the protocol those breakers carried. Two days of classes. She said nobody asked what it was for.”' },
      { who: 'Juno', text: 'Ada said the Free Ports kept the names.' },
      { who: 'Ben Anand', text: '“Go and see Old Mirren at the pier. Her mother took the minutes that night. If anyone kept the names, it’s her.”' },
      { who: 'Ben Anand', text: '“One more thing. Yard Nine plate, breaker grade. The fitters are bolting it on now. No charge.”' },
    ],
    gift: 'mk_hull',
  },
];
