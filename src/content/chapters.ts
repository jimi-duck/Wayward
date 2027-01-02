import { BOARD_CARDS, BOARDS, boardFlag, boardPick } from './board';
import { HUBS } from './hubs';
import type { MemoryView } from './memories';
import { sentinelName } from './sentinels';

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
      { flag: 'ilse_met', who: 'Ilse Marrow', did: 'kept that paper for twenty-five years, and gave it to you' },
      // his arrest is the way out of the Reach (content/hubs.ts), so the close knows how it went
      { flag: 'brook_free', who: 'Adam Brook', did: 'got Kellern’s books out, and you got him out' },
      { flag: 'brook_taken', who: 'Adam Brook', did: 'got Kellern’s books out, and got locked up for it' },
      { flag: 'brook_met', not: ['brook_free', 'brook_taken'], who: 'Adam Brook', did: 'got Kellern’s books out, and he’ll pay for it' },
      { flag: 'job_pirate_toll_won', who: 'Hester', did: 'got her gate back, and her crews are working again' },
    ],
    alone: 'Nobody, this time. You did it on your own.',
    next: { line: 'The Narrows, then Kessel Hold', hub: 'm_kessel' },
  },
  {
    stop: 'm_kessel',
    region: 'The Marches',
    stood: [
      { flag: 'pact_holdfast', who: 'Councillor Oduya', did: 'put the whole council behind you, and a better ore rig on your ship' },
      { flag: 'drift_walked', who: 'Ma Saffi', did: 'gave you the names of the lost ships, and walked the Drift to the gate with you' },
      { flag: 'job_missing_shift_won', who: 'Hester', did: 'put you on her list, for bringing nine people home' },
    ],
    alone: 'Nobody stood with you this time. The Marches watched you go.',
    next: { line: 'The Rift, then the Salvage Belt', hub: 'b_kessler' },
  },
  {
    stop: 'b_kessler',
    region: 'The Salvage Belt',
    stood: [
      { flag: 'friend_dov', who: 'Dov Kessler', did: 'cut Ada’s recorder out while you kept Custody off' },
      { flag: 'job_long_walk_won', who: 'Hauler Dunne', did: 'got home on one engine, with you beside him' },
    ],
    alone: 'Nobody stood with you this time. The Belt let you go.',
    next: { line: 'The Scrapgate, then the Drift Deep', hub: 'd_lantern' },
  },
  {
    stop: 'd_lantern',
    region: 'The Drift Deep',
    stood: [
      { flag: 'ring_seen', who: 'Ossie Raine', did: 'marked every shut gate for twenty-five years, and showed you the ring' },
      // (by the job's own flag: `rig_held` comes with the news at the jump, after this page, so she was never on it)
      { flag: 'job_last_shift_won', not: ['job_last_shift_tow'], who: 'Hester', did: 'held her own rig with you, right to the end of the shift' },
    ],
    alone: 'Nobody stood with you this time. The Deep went quiet behind you.',
    next: { line: 'The Slow Door, then the Yards and Free Ports', hub: 'y_nine' },
  },
  {
    stop: 'y_nine',
    region: 'The Yards and Free Ports',
    stood: [
      { flag: 'frag_workorder', who: 'Ben Anand', did: 'gave you the first work order, and his pension with it' },
      { flag: 'forty_held', who: 'Old Mirren', did: 'gave you her mother’s list of the forty' },
      { flag: 'job_cradle_crew_won', who: 'Joss Peller', did: 'got everyone out of a locked dock, with your help' },
    ],
    alone: 'Nobody stood with you this time. The yards kept working.',
    next: { line: 'The Breaker and the Tollgate, then the Hollows', hub: 'h_forge' },
  },
  {
    stop: 'h_forge',
    region: 'The Hollows',
    stood: [
      { flag: 'berth_forge_voice', who: 'The Voice', did: 'kept the lights on, and told you what it remembers' },
      { flag: 'friend_kestrel', who: 'The Kestrel’s crew', did: 'got out of the wreck, because you stopped for them' },
      { flag: 'echo_trust', who: 'Echo', did: 'broke away from the Voice, and kept its drones off your back' },
      { flag: 'sable_trust', who: 'Sable', did: 'got you past the swarm' },
      { flag: 'noor_truth', who: 'Noor Haddad', did: 'held the Governor up for a day' },
    ],
    alone: 'Nobody stood with you this time. The factory kept working.',
    next: { line: 'The Seam, then the Last Lanes', hub: 'l_toll' },
  },
  {
    stop: 'l_toll',
    region: 'The Last Lanes',
    stood: [
      { flag: 'oren_asked', who: 'Oren Lisle', did: 'asked you three questions, and wrote down the answers' },
      { flag: 'ashgrove_clean', who: 'Inspector Ashgrove', did: 'waved you through at Dusk Mark, and put it in writing' },
    ],
    alone: 'Nobody stood with you this time. The lights stayed on.',
    next: { line: 'Wane Rest, then the last gate', question: 'Who’s coming with you through the last gate?' },
  },
];

/** The page between two systems: a big one's close, or the piece of Ada's story a small one's Sentinel kept (content/memories.ts). */
export type PageView = ChapterView | MemoryView;

/** What the close card shows, read off the flags. */
export interface ChapterView {
  kind: 'chapter';
  stop: string;
  /** The Sentinel she told it to, by name. */
  sentinel: string;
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
    kind: 'chapter',
    stop: def.stop,
    sentinel: sentinelName(def.stop),
    region: def.region,
    question: HUBS[def.stop]?.question ?? '',
    told,
    stood: def.stood.filter((s) => flags.has(s.flag) && !s.not?.some((f) => flags.has(f))).map(({ who, did }) => ({ who, did })),
    alone: def.alone,
    next: def.next.line,
    nextQuestion: def.next.question ?? (def.next.hub ? HUBS[def.next.hub]?.question : undefined) ?? '',
  };
}
