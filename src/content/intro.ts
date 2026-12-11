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
    'The Krail never ran out. Every gate had a Sentinel, a mind built to keep the lanes open to everyone and warships out.',
  ] },
  { voice: 'lantern', kick: 'Lantern · 02:14 · unlicensed transmission', lines: [
    'So they made the Wardens switch them off. Then they sent the warships through, one system at a time.',
    'Kessel Hold said no. They burned it. Twenty-three ships ran for the Narrows, and the gate turned them away.',
  ] },
  { voice: 'lantern', kick: 'Lantern · 02:14 · unlicensed transmission', lines: [
    'The Sentinels aren’t dead. They’re asleep, and they still believe the lie.',
    'Every gate open to every peaceful ship. Remember it. Someone’s going to wake them.',
  ] },
  { voice: 'her', kick: 'Cerro system', lines: [
    'Juno Aster',
    'Contract hauler, Kellern Mining. Born in Cerro. Not allowed to leave.',
  ] },
];

/** Seconds a line stays before the next one comes in: long enough to read twice. */
export function lineHold(line: string): number {
  return 2.2 + 0.32 * line.split(/\s+/).length;
}
