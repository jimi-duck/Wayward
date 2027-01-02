import type { CardDef } from '../sim/comms';
import { HUBS } from './hubs';

// ── Ada's memories ────────────────────────────────────────────────────────
// Ada Aster left her story on this road, in eight pieces. Seven Sentinels kept one each, and Juno gets it at every small system between
// the big ones. The ship kept the eighth, for the other side of the last gate (LAST_MEMORY, below).
//
// Until 1 January 2027 each was a letter that opened over the flight a moment after its Sentinel woke: up to 120 words, in or near a
// fight, with a call from somebody else right behind it. Now it is the page between two systems (ui/close.ts): Ada's picture, about
// seventy words, and where the road goes next. Her whole note is in the evidence file for anyone who wants it (content/wall.ts, ui/chart.ts).
// The Seam's is the one that opens in flight, on the same page: Sam has to ring after it, as she leaves.

/** One paragraph. A plain one is on the page and in the file; `file` is only in the file. */
type Line = string | { file: string };

export interface MemoryDef {
  /** Which of the eight. */
  n: number;
  /** The small system whose Sentinel kept it (content/road.ts GATES). */
  stop: string;
  /** English, for t(): what it is called. */
  title: string;
  /** English, for t(): who kept it safe. */
  kept: string;
  /** Her own voice on a recording, not a note. */
  spoken?: boolean;
  lines: Line[];
  /** The evidence row the whole note is kept with. */
  wall: string;
  /** Where the road goes next, and the question waiting there: the next hub's (content/hubs.ts), or its own. */
  next: { line: string; hub?: string; question?: string };
}

export const ADAS_MEMORIES: MemoryDef[] = [
  {
    n: 1, stop: 'narrows', title: 'I switched her off', kept: 'Winnie, the Narrows Sentinel', wall: 'rec_closing',
    lines: [
      'I was the Warden here. The Sentinel’s called Winnie. We did the crossword together, every night shift. There’s one we never finished.',
      'The night they shut the gates, I switched her off. My key, my hand. She asked me why, and I couldn’t look at her.',
      'They’d told me it would bring peace. It didn’t.',
      { file: 'I believed them. I’d buried too many friends in the wars between the systems.' },
      { file: 'They said the Sentinel at Varo went wrong, as well. That wasn’t true either, and I found out too late.' },
      { file: 'I’ve left my story with eight of the Sentinels on this road. Wake them up, and they’ll pass it on.' },
      'Find the Drift next: the families nobody would let land. They know who we turned away.',
    ],
    next: { line: 'Kessel Hold, in the Marches', hub: 'm_kessel' },
  },
  {
    n: 2, stop: 'rift', title: 'Twenty-three names', kept: 'Peg, the Rift Sentinel', wall: 'rec_turnaway',
    lines: [
      'Twenty-three ships ran for the core that night: the rich worlds in the middle, where it was safe. Every one of them got turned back, at gates I’d helped to lock.',
      'I wrote them all down. Ship, captain, how many on board. I’ve never once managed to read it out.',
      { file: 'The Drift did. They kept better books than me, and they read them out loud.' },
      'I’m going back out to the Salvage Belt. If I don’t come home, start looking there.',
    ],
    next: { line: 'Kessler’s Wreck, in the Salvage Belt', hub: 'b_kessler' },
  },
  {
    n: 3, stop: 'scrapgate', title: 'Everybody’s keys', kept: 'Patch, the Scrapgate Sentinel', spoken: true, wall: 'rec_keys',
    lines: [
      '“Is this on? Right. That night, every Warden had to hand their key in to me. Ilse said, ‘Don’t lose it.’ I didn’t lose it. I didn’t hand it in, either.”',
      { file: '“I told them all it would bring peace. I believed that, for a while.”' },
      '“I made one key out of the lot. It opens every gate there is, and you’re sat right next to it.”',
      '“Now find a map of the gates they shut, and have a good look at the shape.”',
    ],
    next: { line: 'Lantern Mile, in the Drift Deep', hub: 'd_lantern' },
  },
  {
    n: 4, stop: 'slowdoor', title: 'The Promise', kept: 'Olive, the Slow Door Sentinel', wall: 'rec_ring',
    lines: [
      'Come in peace and you can come through. No warships. And nobody gets to shut a gate on people.',
      'That was the Promise. I could say it off by heart when I was twelve.',
      { file: 'The Sentinels kept an eye out for the Thren, too, and warned people when a swarm was coming. Nobody does that now.' },
      'The Sentinels never broke it. We did. They were there to look after people, and we made them into jailers.',
      'Now ask at Yard Nine who built the gate breakers: the machines that shut the gates.',
    ],
    next: { line: 'Yard Nine, where they break up ships', hub: 'y_nine' },
  },
  {
    n: 5, stop: 'breaker', title: 'The bit I’ve been putting off', kept: 'Ivy, the Breaker Sentinel', wall: 'rec_readings',
    lines: [
      { file: 'They built thirty-one gate breakers at Yard Nine, all ready for the day one government ran every gate. Kellern built them. Custody signed for them.' },
      'Somebody had to teach the Wardens how to load the new rules in: the ones that turned the Sentinels into jailers.',
      { file: 'The Survey Office, the government’s scientists, wrote the rules. They needed a Warden to explain them.' },
      'That was me. Two days of classes, in a nice room, with good coffee. Nobody asked what it was for. Nor did I.',
      'I was there when they signed it, too. That’s the next one. It took me a while to write.',
    ],
    next: { line: 'The Tollgate', question: 'Who is L. C.?' },
  },
  {
    n: 6, stop: 'tollgate', title: 'Forty people in a room', kept: 'Norman, the Tollgate Sentinel', wall: 'rec_minutes',
    lines: [
      'There were forty of us in that room. The wars had only just finished, and we’d all buried somebody.',
      { file: 'Halvard Brook and I were the only two Wardens.' },
      'Lucan Calloway wanted one government and no more wars. Five years, he said, and then the gates would open again. He signed it L. C.',
      { file: 'Three people made sure those five years never ended: the boss of Kellern, the head of Custody and the chief at the Survey Office.' },
      'Nobody said no. I said yes because I wanted the funerals to stop. They didn’t. They just happened out of sight.',
      { file: 'I’ve been saying sorry to the Sentinels ever since.' },
      'Next is Hollowforge, the old factory where the Sentinels were made.',
      { file: 'Something in there’s still awake. Go and talk to it.' },
    ],
    next: { line: 'Hollowforge, in the Hollows', hub: 'h_forge' },
  },
  {
    n: 7, stop: 'seam', title: 'The plan', kept: 'Alf, the Seam Sentinel', wall: 'rec_sealed',
    lines: [
      { file: 'I saw what those five years did. Kessel’s rigs on fire. Families shot at, by a gate I’d helped to lock.' },
      'The ship and I made a plan. My key wakes the Sentinels, one at a time. You tell them the truth, and they make up their own minds.',
      'The last gate’s called the Threshold. The First Sentinel’s there, and all the others listen to it. Wake that one, and it can give them all their old rules back.',
      'I never got that far. I was too scared of what it’d ask me.',
    ],
    next: { line: 'The Last Toll, and then the last gate', hub: 'l_toll' },
  },
];

/** The flag a memory leaves once Juno has it (the endings and the script read it), and the id of the card it opens as in flight. */
export const memoryFlag = (n: number): string => `warden_note_${n}`;
/** The memory a small system's Sentinel kept. */
export const memoryAt = (stop: string | undefined): MemoryDef | undefined => ADAS_MEMORIES.find((m) => m.stop === stop);
/** The memory a card in flight is, by its id. */
export const memoryOfCard = (card: string): MemoryDef | undefined => ADAS_MEMORIES.find((m) => memoryFlag(m.n) === card);
/** The memory an evidence row keeps whole. */
export const memoryOfRow = (wall: string): MemoryDef | undefined => ADAS_MEMORIES.find((m) => m.wall === wall);

/** What is on the page. */
export const pageOf = (m: MemoryDef): string[] => m.lines.filter((l): l is string => typeof l === 'string');
/** All of it, for the evidence file. */
export const wholeOf = (m: MemoryDef): string[] => m.lines.map((l) => (typeof l === 'string' ? l : l.file));

/** What the page shows. */
export interface MemoryView {
  kind: 'memory';
  n: number;
  stop: string;
  title: string;
  kept: string;
  spoken: boolean;
  lines: string[];
  /** Where the road goes next, and its question (both empty on the last: there is only the choice). */
  next: string;
  nextQuestion: string;
  /** English, for t(): what is said of who kept it, where "Kept safe by …" is not it. */
  keptLine?: string;
  /** English, for t(): Juno answers her, on the button, instead of flying on. */
  answer?: string;
}

export function memoryView(m: MemoryDef): MemoryView {
  return {
    kind: 'memory', n: m.n, stop: m.stop, title: m.title, kept: m.kept, spoken: !!m.spoken, lines: pageOf(m),
    next: m.next.line, nextQuestion: m.next.question ?? (m.next.hub ? HUBS[m.next.hub]?.question : undefined) ?? '',
  };
}

/** A memory as the card that opens it in flight (the Seam's: content/script/arrivals.ts). The screen draws its page (ui/close.ts). */
export const memoryCard = (m: MemoryDef): CardDef => ({
  id: memoryFlag(m.n), trigger: 'story', kind: 'warning', caller: 'unknown', glass: 'cyan', status: 'Read only', quote: true, notitle: true,
  gist: `Ada’s memory ${m.n} of 8`, from: `Ada Aster · kept by ${m.kept}`, title: m.title,
  text: pageOf(m).join('\n'),
  cargo: 'The Wayward · a note a Sentinel kept',
  choices: [{ id: 'close', label: 'Fly on', tone: 'help', hint: '', win: { text: `Ada’s memory ${m.n} of 8 · saved in the file`, flag: [memoryFlag(m.n), m.wall] } }],
});

/**
 * The eighth: to Juno by name, read once she is through the last gate and before she chooses. ADA-1 held on to it until then, or left it out for
 * her if she was let rest at the Last Toll; Ada wrote the one letter, and it is the same either way. (Until 2 January 2027 a ship that had gone
 * quiet got a different one, to "whoever's flying her", on a page of its own.)
 */
const LAST_MEMORY = {
  title: 'Dear Juno',
  lines: [
    'If you’re reading this, my ship found you. I asked her to look after my family, if she ever could. I’m sorry. That wasn’t fair on either of you.',
    'You’ve just done the bit I was too scared to do.',
    'The key would have worked for anyone. So whatever you do next, do it because you want to. I’ve had enough of people signing things for other people.',
    'Tell the ship I said thank you. She’ll pretend she doesn’t care.',
  ],
  kept: { keptLine: 'Kept safe by ADA-1, till you got here', answer: 'You could have asked me' },
  burned: { keptLine: 'ADA-1 left this out for you, before she went', answer: 'I wish I could' },
} as const;

export function lastMemory(flags: readonly string[]): MemoryView {
  const { title, lines, kept, burned } = LAST_MEMORY;
  return { kind: 'memory', n: 8, stop: 'threshold', title, kept: '', spoken: false, lines: [...lines], next: '', nextQuestion: '', ...(flags.includes('implant_burned') ? burned : kept) };
}
