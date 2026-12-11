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
}

/** The flag a played berth leaves. */
export const berthFlag = (id: string): string => `berth_${id}`;

export const BERTHS: BerthDef[] = [
  {
    // Halden's Reach opens at the fuel dock (owner, 5 December 2026): she restocks first, and the dock's stores clerk, asked about
    // the gates, sends her to Ilse. Played before the order is found, so a save already past it never sees it
    id: 'halden_dock',
    stop: 'halden',
    cast: ['Tobin Hale'],
    if: { not: ['ilse_lead', 'frag_order', 'ilse_met'] },
    lines: [
      { who: 'Tobin Hale', text: '“Fuel, rations, plating. Cyrite only, and I don’t ask whose ship it used to be. Nobody out here does.”' },
      { who: 'Juno', text: 'The Jump Gate won’t take my ship. Why are the gates locked?' },
      { who: 'Tobin Hale', text: '“They’ve been locked for seventy years. Not dead. The Continuance said the Krail was running out, so every jump had to count.”' },
      { who: 'ADA-1', text: '“It wasn’t running out. That old report at the first Sentinel said ninety-four per cent.”' },
      { who: 'Tobin Hale', text: '“Since then only government ships pass, and anyone who works for them. Everyone else stays where they were born.”' },
      { who: 'Tobin Hale', text: '“You had a company pass, I’d guess. The night you took that ship, every gate stopped knowing you.”' },
      { who: 'Tobin Hale', text: '“Keep your voice down. Kellern owns this dock. Ask Ilse Marrow. She was on watch the night the gates were locked. She keeps a skiff off the hospice ring now.”' },
      { who: 'Tobin Hale', text: '“I’ll tell her you’re coming. Fly slowly, and don’t give anyone a reason to look at you.”' },
    ],
    sets: ['ilse_lead'],
  },
  {
    // Halden's Reach: Ilse comes across to the fuel dock once the paper is aboard. Her lines are the radio's, whole: Ada's tender,
    // ADA-1 half remembering her, the lie the families were told, the paper, and the relay
    id: 'halden_ilse',
    stop: 'halden',
    cast: ['Ilse Marrow'],
    if: { has: ['frag_order'] },
    lines: [
      { who: 'Ilse Marrow', text: '“That’s Ada Aster’s ship. I’d know those lights anywhere. We stood watch together the night the gates went dark. Is her old core still aboard?”' },
      { who: 'ADA-1', text: '“Ilse. She used to cheat at cards on the long watches. I remember her voice, but not her face. Kellern’s lock took more of my memory than I thought.”' },
      { who: 'Juno', text: 'She was my grandmother.' },
      { who: 'Ilse Marrow', text: '“Before the lockdown, the Sentinels kept every gate open to peaceful ships and kept armed warships out. Ada and I were Wardens. We were meant to protect them. Then we helped lock them down.”' },
      { who: 'Ilse Marrow', text: '“They said she was lost in service. That was a lie. She didn’t die that night, Juno. Go to the Narrows. Ada left something there for you.”' },
      { who: 'Ilse Marrow', text: '“I’ve kept that paper for seventy years. They can erase a record, Juno, but they can’t erase this.”' },
      { who: 'Ilse Marrow', text: '“We used to run the Sentinel by your gate. If Ada’s core can wake it, ships may be able to trade with the outer systems again.”' },
    ],
    sets: ['ada_named'],
  },
  // the Marches: Oduya comes down to the claim hall once the moot has sat. What Kessel was told, what it was, and the relay; her
  // last line is the one the radio carried, as the moot left it (it stood with Juno, or it did not)
  {
    id: 'kessel_oduya',
    stop: 'm_kessel',
    cast: ['Councillor Oduya'],
    if: { has: ['pact_holdfast'] },
    lines: [
      { who: 'Councillor Oduya', text: '“My mother was working on an ore ship from Kessel when the gates closed. They told us she was lost in service. Three words, and seventy years without an answer.”' },
      { who: 'ADA-1', text: '“Lost in service. That’s what they told Ilse about Ada too. Those ships were sent towards gates that were already closed.”' },
      { who: 'Juno', text: 'They were turned away. Someone signed the order. L. C.' },
      { who: 'Councillor Oduya', text: '“Kessel Hold keeps its word. Our crews are working on the Sentinel by your gate. Keep Custody away while they get it running, and the Marches will open again.”' },
    ],
  },
  {
    id: 'kessel_oduya_own',
    stop: 'm_kessel',
    cast: ['Councillor Oduya'],
    if: { has: ['moot_heard'], not: ['pact_holdfast'] },
    lines: [
      { who: 'Councillor Oduya', text: '“My mother was working on an ore ship from Kessel when the gates closed. They told us she was lost in service. Three words, and seventy years without an answer.”' },
      { who: 'ADA-1', text: '“Lost in service. That’s what they told Ilse about Ada too. Those ships were sent towards gates that were already closed.”' },
      { who: 'Juno', text: 'They were turned away. Someone signed the order. L. C.' },
      { who: 'Councillor Oduya', text: '“There’s a broken Sentinel by your gate. The council won’t send a crew until they’ve heard your evidence. You’ll have to wake it yourself. Kessel won’t stop you.”' },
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
      { who: 'Dov Kessler', text: '“That dead Sentinel by the gate was the Aster’s, Juno. Your grandmother kept it running till the end. Wake it before you go. She’d want that.”' },
    ],
  },
];
