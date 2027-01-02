import type { ShipSystem } from './modules';
import type { Standing } from '../sim/comms';
import type { Faction } from '../sim/enemies';

// ── the endings ───────────────────────────────────────────────────────────
// At the Threshold the chase stops being about escape, and you decide what
// the Severance file is worth. Four answers (Seal and Sell cut 18 December 2026), as data: each is opened by what
// the journey built (standing, the ship's systems, flags from the cards,
// how the hunt went), and each has an epilogue. sim/endings.ts reads the
// journey against these rows; the Threshold panel shows every ending, the
// open ones to choose and the shut ones with what they still need.
//
// An ending opens if any one of its `ways` is met. A way is met when all of
// its parts are. Vanish has an empty way: it is always open.
//
// Epilogue lines with an `if` show only when it is met, so the same ending
// reads differently for a gunship that beat Calloway twice and a quiet
// hauler that talked its way through.

export type EndingId = 'broadcast' | 'unite' | 'trade' | 'vanish';
/** Endings cut on 18 December 2026 (docs/CANON.md): a save or record that names one is read as having none. */
export const CUT_ENDINGS: readonly string[] = ['sell', 'seal'];

/** The Scatter's own people: the standings that count as friends for Unite. */
export const SCATTER: readonly Standing[] = ['miners', 'frontier', 'guild', 'gutter'];
/** Standing at which someone counts as a friend. */
export const FRIEND = 2;

/** How much of the Severance file opens Broadcast by itself, and how much with a Signals part to help it carry. */
export const MOST = 0.75, HALF = 0.5;

/** One way to open an ending, or a condition on an epilogue line. Every part given must hold. */
export interface Need {
  /** Standing with each at least this much. */
  standing?: Partial<Record<Standing, number>>;
  /** Friends (standing FRIEND or more) among the Scatter's people, at least. */
  friends?: number;
  /** Marks fitted in each ship system, at least. */
  marks?: Partial<Record<ShipSystem, number>>;
  /** Any one of these flags set on the cards. */
  flags?: string[];
  /** Every one of these flags set. */
  allFlags?: string[];
  /** Any one of these modules fitted. */
  module?: string[];
  /** None of these factions at the hunters tier or above. */
  calm?: Faction[];
  /** Calloway beaten at least this many times. */
  beaten?: number;
  /** Chits aboard, at least. */
  chits?: number;
  /** Pieces of the Severance's history in the file (content/story.ts), at least. */
  fragments?: number;
  /** How much of the whole file those pieces are, at least: 1 is every one (eight on the road, four on the old charts). */
  file?: number;
  /** Wrecks survived, at least / at most. */
  wrecksMin?: number;
  wrecksMax?: number;
  hardcore?: boolean;
}

export interface EndingDef {
  id: EndingId;
  name: string;
  /** One line: what the choice is. */
  pitch: string;
  /** What opens it, in words, for the panel while it is shut. `{n}`, `{of}`, `{most}` and `{half}` are pieces of the file (sim/endings.ts needsOf). */
  needs: string;
  ways: Need[];
  /** The Archive's entry for the file, once this ending is reached. */
  file: string;
  epilogue: Array<{ if?: Need; text: string }>;
  /**
   * The road's epilogue (docs/overhaul/SCRIPT_EN_DE.md §12): an opener, then at most one line of each slot in this order, the
   * thread payoff, a person and a cost, then Oren's third answer and the closing line, always shown. Doris signs off the Night Shift
   * in every one, once Juno knows who she is (script/truth.ts `sd_heard`, the same stop as Ada's fourth note).
   */
  road: { open: string; lines: Array<{ slot: 'thread' | 'person' | 'cost' | 'charter' | 'doris' | 'core'; if?: Need; text: string }>; close: string };
  /** ADA-1's word on the choice screen, under this ending, while she is aboard (the road only). */
  core?: string;
}

/**
 * Oren's book (content/berths.ts last_oren): what she said to his three questions, in his words, in every ending. He wrote it down before she had
 * chosen, so it holds her to nothing but what she said.
 */
export const OREN_BOOK = {
  page: 'There’s a page for you in Oren’s book, out at the Last Toll. ‘{who} {cost} {why}’',
  who: [
    { flag: 'oren_pilot', text: 'A hauler pilot, she says.' },
    { flag: 'oren_heir', text: 'Ada Aster’s granddaughter.' },
  ],
  cost: [
    { flag: 'oren_owned', text: 'It cost her best mate, and she didn’t dodge it.' },
    { flag: 'oren_blamed', text: 'Blames the government. Fair enough.' },
  ],
  why: [
    { flag: 'oren_truth', text: 'Said it was for the truth.' },
    { flag: 'oren_mercy', text: 'Said it was for mercy.' },
    { flag: 'oren_freedom', text: 'Said it was for freedom.' },
  ],
} as const;

/** The last gate holds her to it, as Oren said it would: what the First Sentinel says to her before the choice (ui/ending.ts). */
export const TOLD_OREN: ReadonlyArray<{ flag: string; text: string }> = [
  { flag: 'oren_truth', text: 'You told Oren it was all for the truth.' },
  { flag: 'oren_mercy', text: 'You told Oren it was all for mercy.' },
  { flag: 'oren_freedom', text: 'You told Oren it was all for freedom.' },
];
export const SHALL_I = 'So, Juno. They’re all listening. What shall I tell them?';

/** The same, for a journey that answered only his third question, or kept quiet at the others: one line shared by every ending. */
export const OREN_LINES: Array<{ flag: string; text: string }> = [
  { flag: 'oren_truth', text: 'You said it was for the truth. Oren writes that down.' },
  { flag: 'oren_mercy', text: 'You said mercy. Oren reckons that’s the hardest one to keep.' },
  { flag: 'oren_freedom', text: 'You said freedom. Oren wants to know whose.' },
];

/** Sam, taken at the Seam (content/script/truth.ts): one line in every road ending, freed at the Threshold or still held. */
export const SAM_LINES: Array<{ flag: string; text: string }> = [
  { flag: 'sam_freed', text: 'Sam Okoro’s back in Cerro by the end of the month. He’s had the code card framed. It’s in the loo.' },
  { flag: 'sam_taken', text: 'Sam Okoro’s still on the Patience. Nobody will say where it’s gone.' },
];

export const ENDINGS: EndingDef[] = [
  {
    id: 'broadcast', name: 'Broadcast', pitch: 'Wake every Sentinel at once, and let them tell everyone what they remember.',
    // (the file is what opens it. A Signals part helps a thin one carry; it used to open the ending alone, with next to no evidence aboard,
    // while a pilot with six pieces of eight was turned away: 25 December 2026)
    // (the Voice's help, its third way, is the old chart's: on the road it is met once, and asks for nothing)
    needs: 'Needs: {most} of the {of} pieces of evidence (you’ve got {n}). Or {half} and a Signals part.',
    ways: [{ file: MOST }, { file: HALF, marks: { signals: 1 } }, { flags: ['voice_read'] }],
    file: 'THE LOCKDOWN · the broadcast copy',
    road: {
      open: 'The First Sentinel wakes all the others. And they all start talking, on every channel, all at once.',
      lines: [
        { slot: 'thread', if: { flags: ['field_line', 'thread_line_1'] }, text: 'It doesn’t go out on just one ship. Ilse and a hundred others race copies into the core.' },
        { slot: 'person', if: { flags: ['frag_blackbox', 'ada_heard'] }, text: 'Ada’s voice goes first. “My name’s Ada. I helped.”' },
        { slot: 'person', if: { flags: ['copy_warden'] }, text: 'Ilse Marrow reads the order out loud at Halden’s Reach. She has to stop twice.' },
        { slot: 'person', if: { flags: ['brook_free'] }, text: 'Adam Brook reads Kellern’s real books out on air, his grandad’s name and all.' },
        { slot: 'person', if: { flags: ['sable_home'] }, text: 'At the Thren’s gate, Sable hears every word. She sends one pattern back.' },
        { slot: 'person', if: { flags: ['ines_copy'] }, text: 'Ines Duarte’s copy is out already. The Dust Traders ran it a day early, and charged for it.' },
        { slot: 'cost', text: 'Within a month, the government sends its fleet to take the gates back. The fight’s out in the open now.' },
        { slot: 'charter', text: 'Everyone knows now. Varo’s Sentinel never went wrong, and a Charter was only ever a way to keep people where they were born. The First Sentinel brings the Promise back, for everybody.' },
        { slot: 'doris', if: { flags: ['warden_note_4'] }, text: '“This is Doris, and that was the last ever Night Shift,” says the radio. “Morning, everyone.”' },
        { slot: 'core', if: { flags: ['implant_kept'] }, text: 'ADA-1 reads the file out through every Sentinel: Ada’s words first, then her own.' },
        { slot: 'core', if: { flags: ['implant_rewritten'] }, text: 'ADA-1 reads it in her own voice. She says Ada’s name, then hers.' },
        { slot: 'core', if: { flags: ['implant_burned'] }, text: 'Juno sends it by hand, Sentinel by Sentinel. The ship stays quiet.' },
      ],
      close: 'Everyone knows. That was the easy part.',
    },
    epilogue: [
      { text: 'The Wayward points itself at the old gate, and the file goes out on every channel.' },
      { text: 'For a day, nothing happens. Then people in the core start asking what really happened at Varo.' },
      { if: { file: 1 }, text: 'It all goes out: the order, the books, the names, the key. Nobody can call it a fake.' },
      { if: { allFlags: ['frag_blackbox', 'frag_charts', 'frag_workorder', 'frag_witnesses'] }, text: 'And behind it, all the rest: Ada’s recorder, the maps, the work order, the witnesses.' },
      { if: { flags: ['copy_warden'] }, text: 'Ilse Marrow reads the order out loud at the Narrows, where she first heard it.' },
      { if: { flags: ['voice_read'] }, text: 'The Voice puts it on every screen that’s still switched on.' },
      { if: { flags: ['calloway_told'] }, text: 'Idris Calloway quits on an open channel. She reads the file out first.' },
      { if: { calm: ['office'] }, text: 'The government calls it a fake. Then it stops calling it anything.' },
      { if: { flags: ['ada_heard'] }, text: 'Ada Aster’s own voice opens the broadcast. It’s twenty-five years late, but everyone hears it.' },
      { if: { flags: ['sig_used'] }, text: 'Lucan Calloway’s signature is on the first page. His daughter doesn’t deny it.' },
      { if: { flags: ['brook_free'] }, text: 'Adam Brook walks free, and reads Kellern’s real books out on air.' },
      { if: { flags: ['oren_truth'] }, text: 'You said you wanted the truth heard. It is, on every channel at once.' },
      { text: 'The gates stay dark. But now everyone knows who shut them.' },
    ],
  },
  {
    id: 'unite', name: 'Unite', pitch: 'Hand the gates to the people who live out here. Towns, crews and fleets decide together. No governor.',
    needs: 'Needs: two of these on your side. Kessel Hold, the Drift, the miners, Frontier Supply, the Dust Traders, the gangs.',
    ways: [{ friends: 2 }, { friends: 1, marks: { contacts: 2 } }, { allFlags: ['pact_holdfast', 'pact_drift'] }, { friends: 1, flags: ['pact_holdfast', 'pact_drift'] }],
    file: 'THE LOCKDOWN · the copy read to the council',
    road: {
      open: 'The First Sentinel answers to a council now: towns, crews and fleets. Nobody’s in charge. It takes them a week to agree on lunch.',
      lines: [
        { slot: 'thread', if: { flags: ['thread_crews_1'] }, text: 'Hester’s crews turn up with sandwiches, a strike fund and a list. Your name’s on it.' },
        { slot: 'person', if: { flags: ['pact_drift', 'wren_trust'] }, text: 'The Drift comes too, with Wren flying out in front. Before anybody gets a word in, Ma Saffi reads out the names.' },
        // (Brannock: the wages, the cases and the wreck it named left the road on 1 January 2027)
        { slot: 'cost', if: { allFlags: ['job_wanted_bring', 'job_wanted_won'] }, text: 'Not everyone comes. Some of them remember Brannock, and who you handed her to. They’ve not forgotten.' },
        { slot: 'charter', text: 'The council keeps the Promise, and does away with the Charter. Come in peace and you can come through. The core keeps its own gates shut. At least now everybody can see the fence.' },
        { slot: 'doris', if: { flags: ['warden_note_4'] }, text: 'Doris reads out what the council’s decided, every evening at six. It’s called the Day Shift now.' },
        { slot: 'core', if: { flags: ['implant_kept'] }, text: 'They make ADA-1 the first Warden of the open gates. She writes down every ship that comes through, and moans about most of them.' },
        { slot: 'core', if: { flags: ['implant_rewritten'] }, text: 'They offer ADA-1 a Warden’s job. She asks for a vote first.' },
        { slot: 'core', if: { flags: ['implant_burned'] }, text: 'They look after the gates by hand. Nobody does it the way Ada’s ship did.' },
      ],
      close: 'Divided on purpose. Together by choice. For now.',
    },
    epilogue: [
      { text: 'Word goes out from the last gate, and for once the outer systems come when they’re called.' },
      { if: { flags: ['pact_holdfast'] }, text: 'Kessel Hold opens its yards first, as Councillor Oduya promised.' },
      { if: { flags: ['pact_drift'] }, text: 'The Drift comes, and reads out the names of the ships they lost.' },
      { if: { standing: { miners: 2 } }, text: 'The miners turn up with their drills. Kellern’s yards go quiet for the first time in twenty-five years.' },
      { if: { standing: { gutter: 2 } }, text: 'The gangs send ships, and a bill. Both turn up.' },
      { if: { standing: { guild: 2 } }, text: 'The Dust Traders keep the books. Nobody goes hungry that winter.' },
      { if: { flags: ['passengers'] }, text: 'The Okafor family speak first at the council. They were there, and they say so.' },
      { if: { flags: ['oduya_rigs'] }, text: 'The rigs you stood up for send their crews. Oduya counts them out loud.' },
      { if: { flags: ['wren_trust'] }, text: 'Wren Saffi leads the Drift in. She knows every ship on the list.' },
      { if: { flags: ['tam_brother'] }, text: 'Sam Okoro and his brother bring the yard crews. The yards go quiet.' },
      { if: { flags: ['oren_freedom'] }, text: 'You told Oren it was for freedom. The outer systems vote, and the vote’s their own.' },
      { text: 'The government sends a fleet to the last gate. There’s a crowd waiting for it.' },
    ],
  },
  {
    id: 'trade', name: 'Trade', pitch: 'Give Calloway the key. You get a clean record and a way home. Government ships get to go first.',
    needs: 'Needs: Governor Calloway won over. Or Custody on your side, and her people not hunting you.',
    ways: [{ flags: ['calloway_told', 'stalled'], calm: ['office'] }, { standing: { custody: 1 }, calm: ['office'] }, { flags: ['calloway_turned'] }],
    file: 'THE LOCKDOWN · a receipt, stamped by the Governor',
    road: {
      open: 'Calloway brings the Promise back, with one change: government ships go first. No warships, mind. She calls it reform.',
      lines: [
        { slot: 'thread', if: { flags: ['key_taken', 'account_paid'] }, text: 'The ship’s yours now, all above board. Kellern’s got nothing left to come and take.' },
        { slot: 'person', if: { flags: ['ring_sold'] }, text: 'She already had the First Sentinel’s codes. You sold them to her. She reads its records before she reads your file.' },
        { slot: 'person', if: { flags: ['sig_used'] }, text: 'It says her father signed for five years. It doesn’t say who kept it going for the other twenty.' },
        { slot: 'cost', text: 'The gates open, slowly. The contracts get rewritten. A softer lock’s still a lock, and people notice.' },
        { slot: 'charter', text: 'A few gates open every year. Ships with a Charter still go first, and the government still decides who gets one. It’s a longer list than it was.' },
        { slot: 'doris', if: { flags: ['warden_note_4'] }, text: 'The Night Shift’s still on the air. Doris says she’ll pack it in when the Charter does.' },
        { slot: 'core', if: { flags: ['implant_kept'] }, text: 'The government keeps ADA-1 locked in a vault. What she remembers still doesn’t count as evidence.' },
        { slot: 'core', if: { flags: ['implant_rewritten'] }, text: 'ADA-1 asks to be heard. They rule that she’s property. She keeps asking.' },
        { slot: 'core', if: { flags: ['implant_burned'] }, text: 'They took what was left of ADA-1 as evidence, and never opened it.' },
      ],
      close: 'Your new papers have your real name on them.',
    },
    epilogue: [
      { text: 'Calloway meets you at the last gate with the pardon already signed. She doesn’t look at the file.' },
      { if: { beaten: 1 }, text: 'Her ship’s still got the scars you gave it. She mentions them once.' },
      { if: { flags: ['passengers', 'pod'] }, text: 'You get your friends pardoned too. They take it.' },
      { if: { flags: ['calloway_turned'] }, text: 'Calloway signs the pardon herself, and the page beneath it. Her father’s name is crossed out.' },
      { if: { flags: ['calloway_hostile'] }, text: 'Calloway signs, but she hasn’t forgiven you for shooting at her ship. There are conditions.' },
      { if: { flags: ['oren_mercy'] }, text: 'You asked for mercy for the ones who followed orders. The pardon names forty of them.' },
      { text: 'You go home to Cerro under another name. The gates stay dark. You try not to think about it.' },
    ],
  },
  {
    id: 'vanish', name: 'Vanish', pitch: 'Take the Wayward off the map. Let somebody else decide.',
    needs: 'Always open.',
    ways: [{}],
    file: 'THE LOCKDOWN · a copy left where somebody will find it',
    road: {
      open: 'You switch off your ID signal, and you leave it off.',
      lines: [
        { slot: 'thread', if: { flags: ['route_sold', 'witness_sold'] }, text: 'Ilse hears what you sold on the way, and shuts the Quiet Line for good.' },
        { slot: 'person', if: { flags: ['sable_sold'] }, text: 'Somewhere in the Hollows, the Governor’s people go looking for a girl the Thren brought up. You told them where.' },
        { slot: 'person', if: { flags: ['implant_burned'] }, text: 'It’s just you at the controls now. Nobody, living or otherwise, knows your name.' },
        { slot: 'cost', text: 'The file’s still on board. Calloway keeps looking. So does Custody. One day, somebody else will need it.' },
        { slot: 'charter', text: 'The Sentinels you woke are still awake. People without a Charter still queue at their gates, but now the queue moves. Nobody knows who to thank.' },
        { slot: 'doris', if: { flags: ['warden_note_4'] }, text: 'The Night Shift’s still on. Some nights Doris plays a song for a friend, and won’t say who.' },
        { slot: 'core', if: { flags: ['implant_kept'] }, text: 'Somewhere off the edge of the map, the WAYWARD flies on. Two old friends, and neither’s quite sure where they’re going.' },
        { slot: 'core', if: { flags: ['implant_rewritten'] }, text: 'Somewhere past the last gate, two voices are arguing about where to go next.' },
        { slot: 'core', if: { flags: ['implant_burned'] }, text: 'The ship’s quiet now. Sometimes Juno still catches herself waiting for an answer.' },
      ],
      close: 'Keep moving.',
    },
    epilogue: [
      { text: 'You leave a copy where somebody will find it, and point the Wayward at the dark.' },
      { if: { wrecksMin: 2 }, text: 'She’s been wrecked twice and patched up three times. She’s holding.' },
      { if: { flags: ['pod'] }, text: 'You left the Ares Drive survivor at the last port. They’ll tell it their way.' },
      { if: { hardcore: true }, text: 'One life, one ship, all the way through.' },
      { if: { fragments: 1 }, text: 'You keep what you pieced together. Somebody should remember how it happened.' },
      { if: { flags: ['implant_burned'] }, text: 'You let ADA-1 rest before you go. The ship’s quiet now.' },
      { if: { flags: ['implant_kept'] }, text: 'ADA-1 rides with you into the dark.' },
      { if: { flags: ['implant_rewritten'] }, text: 'ADA-1 came along. She says it was her own idea.' },
      { text: 'Somebody will find the file, some day. Then it’ll be up to them.' },
    ],
  },
];

export const ENDING_BY_ID = Object.fromEntries(ENDINGS.map((e) => [e.id, e])) as Record<EndingId, EndingDef>;
