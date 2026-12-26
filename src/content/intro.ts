// ── the intro: the cold open before a new Story's first flight (ui/intro.ts) ──
// The government's broadcast, then Doris on the Night Shift cutting in over it, then Juno: about a minute (owner's copy, 12 December 2026,
// cut to three beats and the Varo lie by the review of 18 December 2026; docs/CANON.md). The world, the lie and the Sentinels in five beats, before the first job. Shown once when a new Story starts; any key or tap moves on.

/** Whose voice a beat is in: the government (cyan, flat), the Night Shift (ochre; `lantern` is its old name), or the title card on her. */
export type IntroVoice = 'cps' | 'lantern' | 'her';

export interface IntroBeat {
  voice: IntroVoice;
  /** The small line above: the source and the hour. */
  kick: string;
  /** The lines, shown one at a time. */
  lines: string[];
}

export const INTRO: IntroBeat[] = [
  { voice: 'cps', kick: 'Government broadcast · Day 9,131 of the Emergency', lines: [
    'Attention, citizens. Twenty-five years ago the machine that ran Varo’s gate, a Sentinel, let in an alien swarm: the Thren. Forty thousand died.',
    'Since that night, every Jump Gate answers to your government. Stay in your home system.',
    'Your contract is your purpose. Complete it.',
  ] },
  { voice: 'lantern', kick: 'Pirate radio · the Night Shift', lines: [
    'Evening, night owls. Doris here, on the Night Shift: the station the government can’t find.',
    'Varo’s Sentinel never went wrong. It saw the swarm coming, and somebody switched its warning off.',
  ] },
  { voice: 'her', kick: 'Cerro system', lines: [
    'Juno Aster',
    'Hauler. Born in Cerro. Owned by Kellern Mining.',
    'Travel permit: the company port and back. Status: compliant.',
  ] },
];

/** Seconds a line stays before the next one comes in: long enough to read twice, unhurried (owner, 12 December 2026: "still slightly
 * fast to read"; was 2.2 + 0.32 a word). */
export function lineHold(line: string): number {
  return 3 + 0.45 * line.split(/\s+/).length;
}

/** Seconds a beat's last line stays before the next beat, on top of its own hold. */
export const BEAT_REST = 2;
