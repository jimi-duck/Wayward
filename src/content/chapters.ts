import { BOARD_CARDS, BOARDS, boardFlag, boardPick } from './board';
import { HUBS } from './hubs';

// ── a region's close: the episode's last page ─────────────────────────────
// Story delivery plan, pillar 6 (owner, 4 December 2026). When a hub's dark
// Jump Gate is awake and the sky is calm, a close card holds the world for a
// moment: what Juno told the Sentinel (her own answers on the Board, and how it
// took them), who stood with her, and where the road goes next with the
// question waiting there. Nothing on it is new story: it is what she did.

export interface ChapterDef {
  /** The hub stop (content/hubs.ts) it closes. */
  stop: string;
  /** English, for t(): the region's name. */
  region: string;
  /** Who stood with her: shown when the flag is set (and none of `not`), the person's name and what they did. */
  stood: Array<{ flag: string; not?: string[]; who: string; did: string }>;
  /** English, for t(): the line when nobody did. */
  alone: string;
  /** Where the road goes next, and the question waiting there: the next hub's (content/hubs.ts), or its own. */
  next: { line: string; hub?: string; question?: string };
}

/** The flag a close leaves: it shows once. */
export const chapterFlag = (stop: string): string => `chapter_${stop}`;

export const CHAPTERS: ChapterDef[] = [
  {
    stop: 'halden',
    region: 'Halden’s Reach',
    stood: [
      { flag: 'ilse_met', who: 'Ilse Marrow', did: 'kept the paper twenty-five years, and gave it to you' },
      // his arrest is the way out of the Reach (content/hubs.ts), so the close knows how it went
      { flag: 'brook_free', who: 'Adam Brook', did: 'got Kellern’s books out, and you got him out' },
      { flag: 'brook_taken', who: 'Adam Brook', did: 'got Kellern’s books out, and went to a cell for it' },
      { flag: 'brook_met', not: ['brook_free', 'brook_taken'], who: 'Adam Brook', did: 'got Kellern’s books out, and will pay for it' },
      { flag: 'job_pirate_toll_won', who: 'Hester', did: 'put her crews on the Sentinel when Custody came' },
    ],
    alone: 'Nobody, this time. You flew it on your own.',
    next: { line: 'The Narrows, then the Marches', hub: 'm_kessel' },
  },
  {
    stop: 'm_kessel',
    region: 'The Marches',
    stood: [
      { flag: 'pact_holdfast', who: 'Councillor Oduya', did: 'heard your evidence, and sent crews to the Sentinel' },
      { flag: 'drift_walked', who: 'Ma Saffi', did: 'gave you the names of the lost ships, and walked her fleet to the gate with you' },
      { flag: 'job_missing_shift_won', who: 'Hester', did: 'helped bring nine people home, and put you on her list' },
    ],
    alone: 'No one stood with you this time. The Marches watched you leave.',
    next: { line: 'The Rift, then the Salvage Belt', hub: 'b_kessler' },
  },
  {
    stop: 'b_kessler',
    region: 'The Salvage Belt',
    stood: [
      { flag: 'kessler_met', who: 'Dov Kessler', did: 'cut Ada’s recorder free with you' },
      { flag: 'job_ransom_crew_won', who: 'The Dust Traders', did: 'got their boy back, and kept a berth for you' },
      { flag: 'job_long_walk_won', who: 'Hauler Dunne', did: 'got home on one drive, with you beside him' },
    ],
    alone: 'No one stood with you this time. The Belt let you go.',
    next: { line: 'The Scrapgate, then the Drift Deep', hub: 'd_lantern' },
  },
  {
    stop: 'd_lantern',
    region: 'The Drift Deep',
    stood: [
      { flag: 'ring_seen', who: 'Ossie Raine', did: 'kept twenty-five years of marks, and showed you the ring' },
      { flag: 'rig_held', who: 'Hester', did: 'held her own rig with you through the last shift' },
      { flag: 'job_missing_payroll_warn', who: 'The barge crews', did: 'got their month of wages home because you warned them' },
    ],
    alone: 'No one stood with you this time. The Drift moved on.',
    next: { line: 'The Slow Door, then the Yards and Free Ports', hub: 'y_nine' },
  },
  {
    stop: 'y_nine',
    region: 'The Yards and Free Ports',
    stood: [
      { flag: 'frag_workorder', who: 'Ben Anand', did: 'gave you the first work order, and his pension with it' },
      { flag: 'forty_held', who: 'Old Mirren', did: 'let you read her mother’s list of the Forty' },
      { flag: 'job_cradle_crew_won', who: 'Joss Peller', did: 'got forty crew out of a sealed cradle with you' },
    ],
    alone: 'No one stood with you this time. The yards kept working.',
    next: { line: 'The Breaker and the Tollgate, then the Hollows', hub: 'h_forge' },
  },
  {
    stop: 'h_forge',
    region: 'The Hollows',
    stood: [
      { flag: 'echo_trust', who: 'Echo', did: 'broke from the Voice to jam it for you' },
      { flag: 'sable_trust', who: 'Sable', did: 'guided you past the swarm' },
      { flag: 'noor_truth', who: 'Noor Haddad', did: 'held the Governor back a day' },
    ],
    alone: 'No one stood with you this time. The foundry kept working.',
    next: { line: 'The Seam, then the Last Lanes', hub: 'l_toll' },
  },
  {
    stop: 'l_toll',
    region: 'The Last Lanes',
    stood: [
      { flag: 'oren_asked', who: 'Oren Lisle', did: 'heard your three answers and wrote them down' },
      { flag: 'ashgrove_clean', who: 'Inspector Ashgrove', did: 'signed you through at Dusk Mark' },
    ],
    alone: 'No one stood with you this time. The lights kept burning.',
    next: { line: 'Wane Rest, then the Threshold', question: 'Who comes with you through the last gate?' },
  },
];

/** What the close card shows, read off the flags. */
export interface ChapterView {
  stop: string;
  region: string;
  question: string;
  /** Each blank of the Board she answered: what she said, and whether the Sentinel believed it. */
  told: Array<{ said: string; right: boolean }>;
  stood: Array<{ who: string; did: string }>;
  alone: string;
  next: string;
  nextQuestion: string;
}

export function chapterView(def: ChapterDef, flags: ReadonlySet<string>): ChapterView {
  const board = BOARDS.find((b) => b.stop === def.stop);
  const told = (board?.cards ?? []).flatMap((id) => {
    const c = BOARD_CARDS.find((x) => x.id === id);
    const pick = c?.choices.find((ch) => flags.has(boardPick(id, ch.id)));
    return pick ? [{ said: pick.label, right: flags.has(boardFlag(id, true)) }] : [];
  });
  return {
    stop: def.stop,
    region: def.region,
    question: HUBS[def.stop]?.question ?? '',
    told,
    stood: def.stood.filter((s) => flags.has(s.flag) && !s.not?.some((f) => flags.has(f))).map(({ who, did }) => ({ who, did })),
    alone: def.alone,
    next: def.next.line,
    nextQuestion: def.next.question ?? (def.next.hub ? HUBS[def.next.hub]?.question : undefined) ?? '',
  };
}
