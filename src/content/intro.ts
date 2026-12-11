// ── the intro: the cold open before a new Story's first flight (ui/intro.ts) ──
// The Continuance's broadcast, then the Lantern cutting in over it, then Juno (docs/LORE.md). The world, the lie and the
// Sentinels in five beats, before the first job. Shown once when a new Story starts; any key or tap moves on.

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
    'Citizens. Seventy years ago the Krail ran out. To keep you alive, the outer Jump Gates were locked to all but government ships.',
    'Stay in your home system. Work your contract. Report any unregistered ship.',
    'The Continuance keeps you safe.',
  ] },
  { voice: 'lantern', kick: 'Lantern · 02:14 · unlicensed transmission', lines: [
    'They’re lying to you. They’ve been lying for seventy years.',
    'The Krail never ran out. Every gate has a Sentinel, a mind built to keep the gates open to everyone and maintain the peace.',
  ] },
  { voice: 'lantern', kick: 'Lantern · 02:14 · unlicensed transmission', lines: [
    'The Continuance got the Wardens to override and lock down the Sentinels. Then they sent their ships through, and took control one system at a time.',
    'Kessel stood up to them. They erased their memory and their system, leaving twenty-three ships, which took flight.',
  ] },
  { voice: 'lantern', kick: 'Lantern · 02:14 · unlicensed transmission', lines: [
    'The Sentinels aren’t dead. They’re offline, and they still believe the Continuance lie.',
    'The gates used to connect and liberate the people, with only peaceful ships allowed passage. Remember it.',
  ] },
  { voice: 'her', kick: 'Cerro system', lines: [
    'Juno Aster',
    'Contract hauler, Kellern Mining. Born in Cerro. Jump ID: Kellern → ringworld',
  ] },
];

/** Seconds a line stays before the next one comes in: long enough to read twice. */
export function lineHold(line: string): number {
  return 2.2 + 0.32 * line.split(/\s+/).length;
}
