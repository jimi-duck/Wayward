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
   * thread payoff, a person and a cost, then Oren's third answer and the closing line, always shown.
   */
  road: { open: string; lines: Array<{ slot: 'thread' | 'person' | 'cost' | 'charter' | 'core'; if?: Need; text: string }>; close: string };
  /** ADA-1's word on the choice screen, under this ending, while she is aboard (the road only). */
  core?: string;
}

/** Oren's third question, answered on the road: one line shared by every ending. */
export const OREN_LINES: Array<{ flag: string; text: string }> = [
  { flag: 'oren_truth', text: 'You said it was for the truth. Oren writes that down.' },
  { flag: 'oren_mercy', text: 'You said mercy. Oren says that is the hardest one to keep.' },
  { flag: 'oren_freedom', text: 'You said freedom. Oren asks whose.' },
];

/** Sam, taken at the Seam (content/script/truth.ts): one line in every road ending, freed at the Threshold or still held. */
export const SAM_LINES: Array<{ flag: string; text: string }> = [
  { flag: 'sam_freed', text: 'Sam Okoro is back at Cerro by the end of the month. He keeps the code card in a frame.' },
  { flag: 'sam_taken', text: 'Sam Okoro is still aboard the Patience. Nobody at the Offices will say where it went.' },
];

export const ENDINGS: EndingDef[] = [
  {
    id: 'broadcast', name: 'Broadcast', pitch: 'Wake every Sentinel at once. Let them share what they remember.',
    // (the file is what opens it. A Signals part helps a thin one carry; it used to open the ending alone, with next to no evidence aboard,
    // while a pilot with six pieces of eight was turned away: 25 December 2026)
    needs: 'Needs: {most} of the {of} pieces of evidence. You have {n}. Or {half} and a Signals part, or the Voice.',
    ways: [{ file: MOST }, { file: HALF, marks: { signals: 1 } }, { flags: ['voice_read'] }],
    file: 'SEVERANCE · the broadcast copy',
    road: {
      open: 'The First Sentinel wakes the others. Each sends what it remembers across every band, under Ada’s key.',
      lines: [
        { slot: 'thread', if: { flags: ['field_line', 'thread_line_3'] }, text: 'It doesn’t leave on one ship. Quill and a hundred hulls carry copies into the core.' },
        { slot: 'person', if: { flags: ['frag_blackbox', 'ada_heard'] }, text: 'Ada’s voice goes first. “My name is Ada. I helped.”' },
        { slot: 'person', if: { flags: ['copy_warden'] }, text: 'Ilse Marrow reads the order aloud at Halden’s Reach. She stops twice. Not from age.' },
        { slot: 'person', if: { flags: ['brook_free'] }, text: 'Adam Brook reads Kellern’s real books on air, grandfather’s name and all.' },
        { slot: 'person', if: { flags: ['sable_home'] }, text: 'At the swarm gate, Sable hears every word. She sends one pattern back.' },
        { slot: 'person', if: { flags: ['ines_copy'] }, text: 'Ines Duarte’s copy is already out. The Guild ran it a day early, and charged for it.' },
        { slot: 'cost', text: 'Within a month, the Continuance sends its fleet to take the gates back. The fighting is out in the open now.' },
        { slot: 'charter', text: 'Everyone hears the truth: Varo’s Sentinel never failed, and the lockdown was a Charter rule that left everyone else where they were born. The First Sentinel restores the Covenant, Charter or not.' },
        { slot: 'core', if: { flags: ['implant_kept'] }, text: 'ADA-1 read the file down every Sentinel: Ada’s words first, then her own.' },
        { slot: 'core', if: { flags: ['implant_rewritten'] }, text: 'ADA-1 read it in her own voice. She said Ada’s name, then hers.' },
        { slot: 'core', if: { flags: ['implant_burned'] }, text: 'Juno sent it by hand, Sentinel by Sentinel. The ship stayed quiet.' },
      ],
      close: 'Everyone knows. That was the easy part.',
    },
    epilogue: [
      { text: 'The Wayward’s array points through the old gate. The file goes out on every band.' },
      { text: 'For a day nothing happens. Then the core worlds start asking what really happened at Varo.' },
      { if: { file: 1 }, text: 'It goes out whole: order, ledger, manifests, keys. Nobody can call it a forgery.' },
      { if: { allFlags: ['frag_blackbox', 'frag_charts', 'frag_workorder', 'frag_witnesses'] }, text: 'And behind it, the rest: the black box, the charts, the work order, the witnesses.' },
      { if: { flags: ['copy_warden'] }, text: 'Ilse Marrow reads the order aloud on the Narrows Sentinel, where she first heard it.' },
      { if: { flags: ['voice_read'] }, text: 'The Voice carries it into every terminal that still listens.' },
      { if: { flags: ['calloway_told'] }, text: 'Idris Calloway quits on an open channel. She reads the file aloud first.' },
      { if: { calm: ['office'] }, text: 'The Offices of Peace call it a forgery, then stop calling it anything.' },
      { if: { flags: ['ada_heard'] }, text: 'Ada Aster’s own voice opens the broadcast. Twenty-five years late, she is heard.' },
      { if: { flags: ['sig_used'] }, text: 'Lucan Calloway’s signature is on the first page. His daughter does not deny it.' },
      { if: { flags: ['brook_free'] }, text: 'Adam Brook walks free and reads Kellern’s real books on air.' },
      { if: { flags: ['oren_truth'] }, text: 'You said you wanted the truth heard. It is, on every band at once.' },
      { text: 'The gates stay dark. But now everyone knows who locked them down.' },
    ],
  },
  {
    id: 'unite', name: 'Unite', pitch: 'Put the network in the councils’ hands. Holdfasts, crews and fleets share the decisions. No governor.',
    needs: 'Needs: friends (standing 2) with two of miners, Frontier, Guild, Gutter. Or one, plus Contacts 2 or an ally. Or Kessel Hold and the Long Walk.',
    ways: [{ friends: 2 }, { friends: 1, marks: { contacts: 2 } }, { allFlags: ['pact_holdfast', 'pact_drift'] }, { friends: 1, flags: ['pact_holdfast', 'pact_drift'] }],
    file: 'SEVERANCE · the copy read at the Threshold council',
    road: {
      open: 'The First Sentinel answers to a council of Holdfasts, crews and fleets. No one group is in charge.',
      lines: [
        { slot: 'thread', if: { flags: ['thread_crews_3'] }, text: 'Hester’s crews come with their strike fund and their own list. Your name is on it.' },
        { slot: 'person', if: { flags: ['pact_drift', 'wren_trust'] }, text: 'The Long Walk turns its fleet toward the meeting. Wren flies point. Ma Saffi reads the list first.' },
        { slot: 'cost', if: { flags: ['job_missing_payroll_won', 'job_drift_cache_won', 'job_heavy_tanker_won'] }, text: 'Not everyone comes. Some remember the wages, the cache, the wreck. A union built on a debt is still in debt.' },
        { slot: 'charter', text: 'The councils keep to the Covenant and recognise no Charter: any peaceful ship can pass, armed warships cannot. The Core keeps its gates, and its Charters. The divide is out in the open now.' },
        { slot: 'core', if: { flags: ['implant_kept'] }, text: 'The councils made ADA-1 the first Warden of the open gates. She logs every crossing, and complains about most.' },
        { slot: 'core', if: { flags: ['implant_rewritten'] }, text: 'The councils offered ADA-1 a Warden’s post. She asked for a vote first.' },
        { slot: 'core', if: { flags: ['implant_burned'] }, text: 'The councils keep the gates by hand. Nobody tends them the way a tender did.' },
      ],
      close: 'Divided on purpose. Together by choice. For now.',
    },
    epilogue: [
      { text: 'Word goes out from the Threshold, and for once the Scatter comes when called.' },
      { if: { flags: ['pact_holdfast'] }, text: 'Kessel Hold opens its yards first, as Councillor Oduya promised.' },
      { if: { flags: ['pact_drift'] }, text: 'The Long Walk brings the Drift, and reads the names of the ships they lost.' },
      { if: { standing: { miners: 2 } }, text: 'The miners bring their cutters. Kellern’s yards go quiet for the first time in twenty-five years.' },
      { if: { standing: { gutter: 2 } }, text: 'The Gutter sends ships, and an invoice. Both arrive.' },
      { if: { standing: { guild: 2 } }, text: 'The Guild keeps the books. Nobody starves that winter.' },
      { if: { flags: ['passengers'] }, text: 'The Okafor family speak first at the council. They were there; they say so.' },
      { if: { flags: ['oduya_rigs'] }, text: 'The rigs you defended send their crews. Oduya counts them aloud.' },
      { if: { flags: ['wren_trust'] }, text: 'Wren Saffi navigates the Drift in. She knows every ship on the list.' },
      { if: { flags: ['tam_brother'] }, text: 'Sam Okoro and his brother bring the Breaker crews. The yards go quiet.' },
      { if: { flags: ['oren_freedom'] }, text: 'You told Oren it was freedom. The Scatter votes, and the vote is its own.' },
      { text: 'The Continuance sends a fleet to the Threshold. It finds the gate held.' },
    ],
  },
  {
    id: 'trade', name: 'Trade', pitch: 'Give Calloway the keys. She offers amnesty, a new name and a way home, but wants government ships given priority.',
    needs: 'Needs: Custody standing and the Offices not hunting you. Or Calloway turned.',
    ways: [{ flags: ['calloway_told', 'stalled'], calm: ['office'] }, { standing: { custody: 1 }, calm: ['office'] }, { flags: ['calloway_turned'] }],
    file: 'SEVERANCE · a receipt stamped by the Offices of Peace',
    road: {
      open: 'Calloway restores the Covenant with one change: government ships get priority. Armed warships are still barred. She calls it reform.',
      lines: [
        { slot: 'thread', if: { flags: ['key_taken', 'account_paid'] }, text: 'The registry is yours and clean. Kellern has nothing left to recover.' },
        { slot: 'person', if: { flags: ['ring_sold'] }, text: 'She already has the First Sentinel’s access codes. You sold them to her. She reads the Sentinel’s records before she reads your file.' },
        { slot: 'person', if: { flags: ['sig_used'] }, text: 'It says her father signed for five years. It doesn’t say how long he served.' },
        { slot: 'cost', text: 'The gates open slowly. The contracts are rewritten. A softer lock is still a lock. People notice.' },
        { slot: 'charter', text: 'The Sentinels open a few gates each year. Chartered ships go first; the Continuance still decides which Bonded get through after them. A handful of Merit Grants are issued, the first since the Severance.' },
        { slot: 'core', if: { flags: ['implant_kept'] }, text: 'The Office of Public Record keeps ADA-1 in a sealed vault. Her testimony is still inadmissible.' },
        { slot: 'core', if: { flags: ['implant_rewritten'] }, text: 'ADA-1 asked the Merit Board to hear her. They ruled her property. She keeps asking.' },
        { slot: 'core', if: { flags: ['implant_burned'] }, text: 'The Offices took the core as evidence and never opened it.' },
      ],
      close: 'Your new registry has your real name on it.',
    },
    epilogue: [
      { text: 'Calloway meets you at the Threshold with a pardon already signed. She does not look at the file.' },
      { if: { beaten: 1 }, text: 'Her ship still carries the scars you gave it. She mentions them once.' },
      { if: { flags: ['passengers', 'pod'] }, text: 'You get your helpers on the amnesty too. They agree.' },
      { if: { flags: ['calloway_turned'] }, text: 'Calloway signs the pardon herself, and the page beneath it. Her father’s name is struck out.' },
      { if: { flags: ['calloway_hostile'] }, text: 'Calloway signs, and does not forgive the cutter you shot. The pardon has conditions.' },
      { if: { flags: ['oren_mercy'] }, text: 'You asked for mercy for those who obeyed. The pardon names forty of them.' },
      { text: 'You go home to Cerro under another name. The gates stay dark. You try not to think about it.' },
    ],
  },
  {
    id: 'vanish', name: 'Vanish', pitch: 'Take the Wayward off the charts. Let someone else decide.',
    needs: 'Always open.',
    ways: [{}],
    file: 'SEVERANCE · a copy left in a dead drop',
    road: {
      open: 'You turn the transponder off and leave it off.',
      lines: [
        { slot: 'thread', if: { flags: ['route_sold', 'witness_sold'] }, text: 'Owen Pike hears what you sold on the way, and shuts the Quiet Line for good.' },
        { slot: 'person', if: { flags: ['sable_sold'] }, text: 'Somewhere in the Hollows, the Offices go looking for a swarm-raised pilot. You told them where.' },
        { slot: 'person', if: { flags: ['implant_burned'] }, text: 'The helm is yours alone. Nobody, living or otherwise, knows your name.' },
        { slot: 'cost', text: 'The file is still aboard. Calloway keeps looking. So does Custody. One day someone else will need it.' },
        { slot: 'charter', text: 'The Sentinels you woke are still awake. At their gates the Bonded still queue in the work lane, but now the line moves. No one knows who set them free.' },
        { slot: 'core', if: { flags: ['implant_kept'] }, text: 'Somewhere beyond the last chart, the WAYWARD travels on. Two old companions, neither quite sure where they’re going.' },
        { slot: 'core', if: { flags: ['implant_rewritten'] }, text: 'Somewhere past the last gate, two voices argue about where to go next.' },
        { slot: 'core', if: { flags: ['implant_burned'] }, text: 'The ship is quiet now. Sometimes Juno still catches herself waiting for an answer.' },
      ],
      close: 'Keep moving.',
    },
    epilogue: [
      { text: 'You leave a copy in a dead drop and point the Wayward at the dark.' },
      { if: { wrecksMin: 2 }, text: 'She has been wrecked twice and patched three times. She holds.' },
      { if: { flags: ['pod'] }, text: 'You left the Ares Drive survivor at the last port. They’ll tell it their way.' },
      { if: { hardcore: true }, text: 'One life, one ship, all the way through.' },
      { if: { fragments: 1 }, text: 'You keep what you pieced together. Someone should remember how it happened.' },
      { if: { flags: ['implant_burned'] }, text: 'You let ADA-1 rest before you go. The ship is quiet now.' },
      { if: { flags: ['implant_kept'] }, text: 'ADA-1 rides with you into the dark.' },
      { if: { flags: ['implant_rewritten'] }, text: 'ADA-1 came along. She says it was her own idea.' },
      { text: 'Someone will find the file, someday. It will be their choice then.' },
    ],
  },
];

export const ENDING_BY_ID = Object.fromEntries(ENDINGS.map((e) => [e.id, e])) as Record<EndingId, EndingDef>;
