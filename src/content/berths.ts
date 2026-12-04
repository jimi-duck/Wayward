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
    // Halden's Reach: Ilse comes across to the fuel dock once the paper is aboard. Her lines are the radio's, whole: Ada's tender,
    // ADA-1 half remembering her, the lie the families were told, the paper, and the relay
    id: 'halden_ilse',
    stop: 'halden',
    cast: ['Ilse Marrow'],
    if: { has: ['frag_order'] },
    lines: [
      { who: 'Ilse Marrow', text: '“That’s Ada Aster’s tender. I’d know her lamps anywhere. We stood watch together the night it went dark. Is her old core still in there?”' },
      { who: 'ADA-1', text: '“Ilse. She cheated at cards on the long watches. I remember her voice. I don’t remember her face. Kellern’s lock took more of me than I thought.”' },
      { who: 'Juno', text: 'She was my grandmother.' },
      { who: 'Ilse Marrow', text: '“Lost in service. That’s all they ever told anyone, and it was a lie. She didn’t die that night, Juno. Go to the Narrows. Ada left it listening for you.”' },
      { who: 'Ilse Marrow', text: '“Seventy years I’ve kept that paper. They can wipe a record, Juno, but they can’t wipe paper.”' },
      { who: 'Ilse Marrow', text: '“The relay by your gate was ours, once. Let Ada’s core talk to it, and Halden can trade with the outer systems again.”' },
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
      { who: 'Councillor Oduya', text: '“My mother crewed an ore hull out of Kessel the night the gates closed. Lost in service, they told us. Three words, and seventy years of nothing.”' },
      { who: 'ADA-1', text: '“Lost in service. Ilse was told the same of Ada. One form, for everyone they turned away.”' },
      { who: 'Juno', text: 'They were turned away. On an order signed L. C.' },
      { who: 'Councillor Oduya', text: '“Kessel Hold keeps its word. Our crews are on the dead relay by your gate. Keep Custody off them while they wake it, and the Marches open again.”' },
    ],
  },
  {
    id: 'kessel_oduya_own',
    stop: 'm_kessel',
    cast: ['Councillor Oduya'],
    if: { has: ['moot_heard'], not: ['pact_holdfast'] },
    lines: [
      { who: 'Councillor Oduya', text: '“My mother crewed an ore hull out of Kessel the night the gates closed. Lost in service, they told us. Three words, and seventy years of nothing.”' },
      { who: 'ADA-1', text: '“Lost in service. Ilse was told the same of Ada. One form, for everyone they turned away.”' },
      { who: 'Juno', text: 'They were turned away. On an order signed L. C.' },
      { who: 'Councillor Oduya', text: '“There’s a dead relay by your gate. The moot won’t send crews for a file it hasn’t heard. Wake it yourself. Kessel won’t stand in your way.”' },
    ],
  },
];
