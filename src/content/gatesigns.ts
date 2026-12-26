import { OVERS, SLOGANS } from '../sim/scars';

// ── the signs by the Jump Gates ───────────────────────────────────────────
// Every live gate on the road stands beside a few public displays (sim/signs.ts
// picks, render/signs.ts draws). Their lines live here, as plain rows, so one
// can be added, edited or removed on its own. Write them in sentence case; the
// panel sets them in capitals.
//
//   official    · the Continuance's own, calm and sure
//   defaced     · the same, altered by hand: `[old|new]` shows the old words struck out and the new ones over them
//   resistance  · written by those the closure cost, angry and plain
//   krail       · the truth behind the Severance: Varo's warning (Wall: Varo’s last warning; the id is older)
//   civilian    · one person, to anyone who might hear
//   warden      · the old gate infrastructure, still running its protocol
//   rare        · found now and then; each has its own look
//
// Row options (all optional):
//   w       weight among its category (default 1)
//   relays  Warden relays she has woken before it can show (default 0)
//   needs   a flag she must hold: `clue_reserves` is Varo’s record (the id is older)
//   legs    only on these legs of the road, [first, last] (0 = the Reach)
//   gate    warden lines: `dark` while the gate's own relay sleeps, `lit` once she has woken it
//   look    which category's look a rare line wears (default: its own)
//   then    a rare line that follows it on the same panel, if its terms hold
//   id      a name to point at it with (default: made from the words)

export type SignCat = 'official' | 'defaced' | 'resistance' | 'krail' | 'civilian' | 'warden' | 'rare';
export type SignLook = Exclude<SignCat, 'rare' | 'krail'> | 'krail';

export interface SignRow {
  w?: number; relays?: number; needs?: string; legs?: [number, number]; gate?: 'dark' | 'lit'; look?: SignCat; then?: string; id?: string;
}
export interface SignDef extends SignRow {
  id: string; cat: SignCat; text: string; look: SignCat;
}

const slug = (s: string) => s.toLowerCase().replace(/\[[^|\]]*\|/g, '').replace(/[^a-z0-9]+/g, '_').slice(0, 28).replace(/^_|_$/g, '');

export const SIGNS: SignDef[] = [];
function add(cat: SignCat, lines: readonly string[], row: SignRow = {}, per: Record<number, SignRow> = {}): void {
  lines.forEach((text, i) => {
    const r = { ...row, ...per[i] };
    SIGNS.push({ ...r, id: r.id ?? `${cat}_${slug(text)}`, cat, text, look: r.look ?? cat });
  });
}

// A. Official Continuance broadcasts
add('official', [
  'The lockdown keeps you safe',
  'The gates are closed. The systems are secure.',
  'Closed gates. Safe homes.',
  'The government looks after what’s left.',
  'No Charter? Thank you for waiting.',
  'A quiet life is worth the wait.',
  'Trust the lockdown. Trust your government.',
  'The old gates only brought trouble.',
  'Your safety is all we think about.',
  'Stay home today. Be safe tomorrow.',
]);
// the billboard of each leg, as it always stood by its gate (sim/scars.ts)
SLOGANS.forEach((line, leg) => { if (leg > 0) add('official', [line], { w: 4, legs: [leg, leg] }); });

// B. Defaced government broadcasts: the official line, altered
add('defaced', [
  'The lockdown keeps you [safe|prisoners]',
  'The gates are closed. [The systems are secure.|We’re left to rot.]',
  'Closed gates. [Safe|Empty] homes.',
  'The government [looks after|forgot] what’s left.',
  '[A quiet life is worth the wait.|How long are we meant to wait?]',
  '[Trust the lockdown. Trust your government.|We did that last time.]',
  'The old gates only brought [trouble|us together].',
  'Your [safety|silence] is all we think about.',
]);

// C. Angry resistance broadcasts
add('resistance', [
  'You shut the gates. You left us out here.',
  'Twenty-five years. How much longer?',
  'The government never saved anybody.',
  'They’ve got the core. We’ve got the bill.',
  'Nobody asked us about the lockdown.',
  'You can’t run a place you walked away from.',
  'The gates belong to everyone.',
  'They took our future and called it peace.',
  'Nobody voted for this.',
  'We remember who shut the gates.',
  'The core eats. We queue.',
  'They sleep well. We don’t.',
  'They said five years.',
  'They shut the gates. We dug the graves.',
  'You can’t lock up the truth for ever.',
], {}, { 10: { relays: 1 }, 11: { relays: 1 }, 13: { relays: 2 }, 14: { relays: 2 } });
// what the Scatter writes over each leg's billboard once Ada's key has spoken (sim/scars.ts)
OVERS.forEach((line, i) => { if (i > 0 && !SIGNS.some((s) => s.text === line)) add('resistance', [line], { needs: 'relay_broadcast', w: 3, legs: [i, i === 6 ? 7 : i] }); });

// D. Varo, and the hidden truth (the group keeps its old id, krail). Each one waits for its place in the proof: the record first, the rest as relays wake
add('krail', [
  'Varo saw them coming. They knew.',
  'Nothing went wrong at Varo. Somebody decided it.',
  'The Sentinel warned them. They switched it off.',
  'How many of us died for a lie?',
  'Who ordered the lockdown?',
  'Find Varo’s warning. Find the truth.',
  'The gates aren’t broken. They’re gagged.',
  'It wasn’t the Sentinel. It was the order.',
  'Ask the Wardens what really happened.',
  'It’s all written down somewhere. They can’t hide the lot.',
], { needs: 'clue_reserves' }, {
  1: { relays: 2 }, 2: { relays: 3 }, 3: { relays: 4 }, 6: { relays: 5 }, 7: { relays: 6, w: 2 }, 8: { relays: 3 }, 9: { relays: 4 },
  // two questions anyone could scrawl, before she has seen a single record
  4: { needs: undefined, w: 0.5 }, 5: { needs: undefined, w: 0.5 },
});

// E. Civilian transmissions
add('civilian', [
  'My son was born after the lockdown. He’s never seen his dad.',
  'We waited for help. Nobody came.',
  'Twenty-five years. Still can’t get home.',
  'My family is on the other side.',
  'We sent 42 distress calls. Nobody answered.',
  'They said it was only for a bit.',
  'How do you explain a shut gate to a child?',
  'We’re still here. Did you forget us?',
  'Last transmission from Halden. Please, anyone.',
  'We used to be neighbours. Now we’re strangers.',
], {}, { 8: { legs: [0, 1] } });

// F. Automated Warden messages: a gate still running its first protocol
add('warden', [
  'Warden authority required.',
  'Sentinels offline.',
  'Crossing refused.',
  'Lockdown in force.',
  'No Warden on duty.',
  'Last ship through: 25 years ago.',
  'Emergency channel open. Nobody’s answered yet.',
  'This gate is locked.',
  'Can’t reach the other gates.',
  'Waiting for a Warden.',
], {}, {
  // true only while this gate's own relay sleeps
  1: { gate: 'dark' }, 2: { gate: 'dark' }, 4: { gate: 'dark' }, 7: { gate: 'dark' }, 8: { gate: 'dark' }, 9: { gate: 'dark' },
});
add('warden', ['Ada’s key works. Sentinel online.', 'Sentinel online. Calling the others.'], { gate: 'lit' });

// G. Rare transmissions: found, not met. A removed message may come back, much later
add('rare', [
  'We used to be able to go home.',
  'The Wardens never forgot you.',
  'Somebody’s still got the key.',
  'You can shut a gate. You can’t shut us up.',
  'Please answer. My daughter’s on the other side.',
  'This message will be removed.',
  'Message removed by the government.',
  'Message put back. We’re still here.',
], { w: 1 }, {
  0: { look: 'civilian' },
  1: { look: 'resistance', relays: 3 },
  2: { look: 'resistance', relays: 2 },
  3: { look: 'resistance' },
  4: { look: 'civilian' },
  5: { id: 'flagged', look: 'official', then: 'removed' },
  6: { id: 'removed', look: 'official', w: 0, then: 'restored' },
  7: { id: 'restored', look: 'resistance', w: 0, relays: 5 },
});
