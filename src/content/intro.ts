// ── the intro: the cold open before a new Story's first flight (ui/intro.ts) ──
// The Continuance's broadcast (three beats), then the Lantern cutting in over it, then Juno (owner's copy, 12 December 2026;
// docs/LORE.md). The world, the lie and the Sentinels in five beats, before the first job. Shown once when a new Story starts; any key or tap moves on.

/** Whose voice a beat is in: the regime (cyan, flat), the Lantern (ochre), or the title card on her. */
export type IntroVoice = 'cps' | 'lantern' | 'her';

export interface IntroBeat {
  voice: IntroVoice;
  /** The small line above: the source and the hour. */
  kick: string;
  /** The lines, shown one at a time. */
  lines: string[];
}

export const INTRO: IntroBeat[] = [
  { voice: 'cps', kick: 'Continuance Public Service · Day 25,571 of the Emergency', lines: [
    'Attention, citizens. Seventy years ago, the Krail ran out.',
    'The Continuance acted. The outer Jump Gates were closed to all civilian traffic.',
    'Because of this, you are alive.',
  ] },
  { voice: 'cps', kick: 'Continuance Public Service · Day 25,571 of the Emergency', lines: [
    'Your home system is your home. Stay in it.',
    'Your contract is your purpose. Complete it.',
    'Unregistered ships put us all at risk. Report them.',
  ] },
  { voice: 'cps', kick: 'Continuance Public Service · Day 25,571 of the Emergency', lines: [
    'Some citizens try to leave. Those who do lose their ship, their papers and their freedom.',
    'When one system defied the Continuance, it was removed. Order was restored.',
    'The Continuance keeps you safe.',
  ] },
  { voice: 'lantern', kick: 'Pirate transmission · unregistered frequency', lines: [
    'Ask yourself one thing. If the gates are closed, why do their warships and miners still cross?',
    'They closed the gates to keep you in.',
    'Every gate has a Sentinel, built to let peaceful ships through. They were overridden and locked down. Not destroyed.',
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
