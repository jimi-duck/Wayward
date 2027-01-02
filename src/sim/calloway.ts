import { t } from '../i18n';
import {
  ARCHIVE_BASE, ARCHIVE_TRUST, BROKEN, CALLOWAY_FACE, CALLOWAY_HP, HABIT, HP_BEATEN, HUNCH_LINES, KEPT, OFFER_FLOWN, OFFER_GAP, OFFER_NEAR, OFFER_TAKEN, PARLEY_TRUST, READ_AT, SAM_TIP, STRAIGHT,
  TOLD, TRICKS, TRICK_WORDS, WING_RUNS, type Trick,
} from '../content/calloway';
import { ON_ROAD } from '../content/road';
import type { SystemKind } from '../content/systems';
import { jumps, sysById, type Chart } from './chart';
import { CARD_BY_ID, type CardDef, type ChoiceDef } from './comms';
import type { RunStats } from './run';

// ── Calloway's file ───────────────────────────────────────────────────────
// sim/hunt.ts is where she is; this is what she knows. Across the journey
// she keeps a file on the Wayward, and the file changes how she comes:
//
//   tricks  · every way you have got away from her (a false heading, the
//             stores dumped, going dark, a false flight plan...) is counted, won
//             or lost, and each one she has seen works less well the next
//             time (content/calloway.ts LEARN off its odds). Running from
//             her brings a bigger wing; beating her ship, a heavier one.
//   habits  · once you have flown a few systems she reads your route: the
//             kind of system you stop in, and whether you run straight for
//             the Threshold. Where you are predictable she does not stop to
//             ask questions (sim/hunt.ts), so she gains on you there.
//   cares   · what your answers to everyone else say about you: people,
//             profit, or the guns. Her offers are chosen from it, from what
//             you have told her, and from who you know.
//   trust   · the truth told her and offers taken, less the lies and any
//             word broken. It decides whether she can be reached at the end.
//   the end · when you plot the last jump, to the Threshold, she is waiting
//             at the Jump Gate. That meeting is built from the file: what
//             she says, the ship she brings, and which ways past her exist.

/** Her read on your route: the kind of system you stop in, and whether you go straight for the Threshold. */
export interface Hunch {
  kind: SystemKind | null;
  straight: boolean;
}

/** How the last meeting ended, if you got past her. */
export type Ending = 'turned' | 'yielded' | 'spared' | 'bluffed' | 'dark' | 'beaten' | 'slipped';

export interface Dossier {
  /** Every trick she has seen, counted. */
  tricks: Partial<Record<Trick, number>>;
  /** What your answers to everyone else say you care about. */
  cares: { people: number; profit: number; fight: number };
  /** Times you told her the truth or met her halfway. */
  told: number;
  /** Offers she has made, and the ones you took. */
  offers: string[];
  took: string[];
  /** The day of her last offer (null: none yet). */
  lastOffer: number | null;
  /** Your word, given on her truce and not yet broken; and words broken. */
  promise: boolean;
  broken: number;
  ending: Ending | null;
}

/** What a sortie knows of her: the tricks she is wise to, her ship, her read on you, an offer to make, and the last meeting. */
export interface Nemesis {
  wise: Partial<Record<Trick, number>>;
  /** Her ship's hull, and extra hulls in her wing. */
  hp: number;
  wing: number;
  /** Her read on your route, for the cards' `hunch` lines: a system kind, and 'straight'. */
  hunch: string[];
  /** The same read on the way in: what she had of your route before this system (sim/pressure.ts says what changed). */
  was: string[];
  /** The offer she calls with (an id in content/calloway.ts OFFERS), if she has one this sortie. */
  offer: string | null;
  /** The last meeting, at the Jump Gate to the Threshold. */
  finale: CardDef | null;
  /** The battle there, when the Patience is burning: she asks for terms (sim/world.ts, PARLEY_AT). */
  parley: CardDef | null;
}

export const NO_NEMESIS: Nemesis = { wise: {}, hp: CALLOWAY_HP, wing: 0, hunch: [], was: [], offer: null, finale: null, parley: null };

export function newDossier(): Dossier {
  return { tricks: {}, cares: { people: 0, profit: 0, fight: 0 }, told: 0, offers: [], took: [], lastOffer: null, promise: false, broken: 0, ending: null };
}

const uses = (d: Dossier, t: Trick) => d.tricks[t] ?? 0;
/** Lies she has caught you in or been told: false headings and the file bluff. */
export const lies = (d: Dossier) => uses(d, 'lie') + uses(d, 'bluff');
/** The truth and kept bargains, less lies and broken words. */
export const trust = (d: Dossier) => d.told + KEPT * d.took.length - lies(d) - BROKEN * d.broken;

/** What you care about most, by your answers (null: nothing yet). */
export function care(d: Dossier): keyof Dossier['cares'] | null {
  let best: keyof Dossier['cares'] | null = null, v = 0;
  for (const k of ['people', 'profit', 'fight'] as const) if (d.cares[k] > v) { v = d.cares[k]; best = k; }
  return best;
}

/** The flag the Narrows' handshake sets: the archive's route is on every band. */
export const RELAY_BROADCAST = 'relay_broadcast';

/** Her read on your route from the trail: a habit once READ_AT systems are flown. */
export function hunchOf(c: Chart, trail: readonly string[], flags: readonly string[] = []): Hunch {
  // the road is straight by design, so reading it as a habit would stop her searching from the third stop on: she knows the
  // route only once the relay has broadcast it (docs/ROAD.md), and then for good
  if (c.regionSet === 'road') return { kind: null, straight: flags.includes(RELAY_BROADCAST) };
  const flown = trail.slice(1).map((id) => sysById(c, id)).filter((s) => s.kind !== 'edge' && s.kind !== 'home');
  if (flown.length < READ_AT) return { kind: null, straight: false };
  const count = new Map<SystemKind, number>();
  for (const s of flown) count.set(s.kind, (count.get(s.kind) ?? 0) + 1);
  let kind: SystemKind | null = null, n = 0;
  for (const [k, v] of count) if (v > n) { n = v; kind = k; }
  if (n < 2 || n / flown.length < HABIT) kind = null;
  let straight = 0;
  for (let i = 0; i < trail.length - 1; i++) if (jumps(c, trail[i]!, c.edge) - jumps(c, trail[i + 1]!, c.edge) === 1) straight++;
  return { kind, straight: straight / (trail.length - 1) >= STRAIGHT };
}

/**
 * Would her read of your route have you at `to`, going from `from`? The same habit hunchOf reads: the kind of system you
 * keep stopping in, or the next step straight toward the Threshold. The road is straight by design, so there one stop
 * is the only way and she expects it once she has the route. For the chart's "Calloway may expect this".
 */
export function expects(c: Chart, from: string, to: string, hunch: Hunch | undefined): boolean {
  if (!hunch) return false;
  if (hunch.kind && sysById(c, to).kind === hunch.kind) return true;
  if (!hunch.straight) return false;
  return c.regionSet === 'road' || jumps(c, from, c.edge) - jumps(c, to, c.edge) === 1;
}

const hunchWords = (h: Hunch | undefined): string[] => [...(h?.kind ? [h.kind] : []), ...(h?.straight ? ['straight'] : [])];

/** One answered card, as the run keeps it. */
type Answer = RunStats['cards'][number];

/**
 * Fold a sortie into her file: the tricks used on her, the truths told, the
 * offers made and taken, what your other answers say about you, and whether
 * you kept your word (`killedHers`: the sortie broke Custody or Office hulls).
 * Returns the log lines.
 */
export function study(d: Dossier, cards: readonly Answer[], killedHers: boolean, day: number): string[] {
  const lines: string[] = [];
  if (d.promise && killedHers) {
    d.promise = false;
    d.broken++;
    lines.push(t('You broke your word to Calloway · she won’t forget it'));
  }
  for (const a of cards) {
    const key = `${a.id}:${a.choice}`;
    const t = TRICKS[key];
    if (t) d.tricks[t] = uses(d, t) + 1;
    if (TOLD.has(key)) d.told++;
    const taken = OFFER_TAKEN[key];
    if (taken && !d.took.includes(taken)) { d.offers.push(taken); d.took.push(taken); }
    if (a.id.startsWith('offer_')) {
      if (!d.offers.includes(a.id)) d.offers.push(a.id);
      d.lastOffer = day;
      if (a.choice === 'accept') {
        d.took.push(a.id);
        if (a.id === 'offer_truce' || a.id === 'offer_stop') d.promise = true;
      }
      continue;
    }
    if (a.id.startsWith('calloway')) continue;
    const tone = CARD_BY_ID[a.id]?.choices.find((c) => c.id === a.choice)?.tone;
    if (tone === 'help') d.cares.people++;
    else if (tone === 'trade') d.cares.profit++;
    else if (tone === 'fight') d.cares.fight++;
  }
  return lines;
}

/** How the last meeting ended, from the answer given there and whether her ship was beaten. Null if she was not met there. */
export function ending(cards: readonly Answer[], beaten: boolean): Ending | null {
  // the battle's end first: beaten and asking for terms, she was let go or heard Ada
  const p = cards.find((x) => x.id === PARLEY_ID);
  if (p?.won && p.choice === 'spare') return 'spared';
  if (p?.won && p.choice === 'archive') return 'turned';
  const a = cards.find((x) => x.id === 'calloway_last');
  if (!a) return null;
  if (a.won && (a.choice === 'archive' || a.choice === 'stand')) return 'turned';
  if (a.won && a.choice === 'remind') return 'yielded';
  if (a.won && a.choice === 'owe') return 'turned';
  if (a.won && a.choice === 'bluff') return 'bluffed';
  if (a.won && a.choice === 'dark') return 'dark';
  return beaten ? 'beaten' : 'slipped';
}

export const ENDING_LINES: Record<Ending, string> = {
  turned: 'Calloway knew the truth by the last gate, and moved her ship aside',
  yielded: 'Calloway held her fire at the last gate · the Patience couldn’t take another beating',
  bluffed: 'Calloway let you through the last gate, to find out if the file was really out',
  dark: 'You drifted through the last gate with your lights off, right under Calloway’s guns',
  spared: 'You beat the Patience at the last gate, and let Calloway go',
  beaten: 'You beat the Patience at the last gate',
  slipped: 'You jumped out through the last gate with the Patience still firing',
};

/** The offer she would make now, if any: what you told her first, then who you know, then what you care about. `flown`: systems flown since Cerro. */
export function offerFor(d: Dossier, o: { day: number; behind: number; caught: number; flown: number; flags: readonly string[]; hurt?: boolean; netted?: boolean }): string | null {
  if (o.flown < OFFER_FLOWN || (o.caught < 1 && o.behind > OFFER_NEAR)) return null;
  if (d.lastOffer !== null && o.day < d.lastOffer + OFFER_GAP) return null;
  const c = care(d);
  const want: Array<[string, boolean]> = [
    ['offer_meet', d.told > 0],
    // a hull in a bad way, and what you have seen of the unknown, are things she notices first
    ['offer_shelter', !!o.hurt],
    ['offer_info', o.flags.some((f) => f === 'saw_thren' || f === 'saw_voice' || f === 'saw_object')],
    ['offer_name', o.flags.includes('gutter_friend')],
    ['offer_passage', !!o.netted || o.flown >= 6],
    ['offer_truce', c === 'fight'],
    ['offer_tank', c === 'profit'],
    ['offer_identity', o.flown >= 9],
    ['offer_home', true],
  ];
  return want.find(([id, ok]) => ok && !d.offers.includes(id))?.[0] ?? null;
}

/** What a sortie knows of her. `finale`: this sortie ends at the Threshold's Jump Gate. */
export function nemesis(d: Dossier, hunt: { caught: number; beaten: number; hunch?: Hunch }, o: { finale: boolean; offer: string | null; flags?: readonly string[]; was?: Hunch }): Nemesis {
  const hunch = hunchWords(hunt.hunch);
  return {
    wise: { ...d.tricks },
    hp: Math.round(CALLOWAY_HP * (1 + HP_BEATEN * hunt.beaten) * (o.finale && o.flags?.includes('sam_tip') ? SAM_TIP : 1) * 100) / 100,
    wing: Math.min(3, Math.floor(uses(d, 'run') / WING_RUNS)),
    hunch,
    was: hunchWords(o.was),
    offer: o.finale ? null : o.offer,
    finale: o.finale ? finaleCard(d, hunt, o.flags) : null,
    parley: o.finale ? parleyCard(d, o.flags) : null,
  };
}

const times = (n: number) => (n === 1 ? t('once') : n === 2 ? t('twice') : t('{n} times', { n }));

/** How many things between you she brings up at the last gate. */
const BETWEEN = 2;

/** The last meeting: at the Jump Gate to the Threshold, built from what is between you. */
export function finaleCard(d: Dossier, hunt: { caught: number; beaten: number; hunch?: Hunch }, flags: readonly string[] = []): CardDef {
  const has = (f: string) => flags.includes(f);
  const turned = has('calloway_turned'), hostile = has('calloway_hostile'), fleet = has('ashgrove_fleet');
  const trusted = trust(d), lied = lies(d), runs = uses(d, 'run');
  const wing = Math.min(3, Math.floor(runs / WING_RUNS));
  // Everything she remembers of you ran to over a hundred words here, in eight pairs of quotes, with Sam's life in the middle of it
  // (copy review, 26 December 2026). So: how she got here and what she wants, then the two things between you that matter most.
  // What she wants comes first because a short window scrolls the end of a long card (ui/comms.ts fitSheet).
  // (the road's three meetings before this one are story cards, not chance: the last of them ended with where she would be)
  const faced = ['calloway_asked', 'field_dropped', 'calloway_tolled'].filter(has).length, varo = has('calloway_varo');
  const open = t(has('calloway_tolled') ? 'I said I’d be here, Juno.' : hunt.caught + faced === 0 ? 'We’ve never met face to face, Juno. I thought we should, once.' : 'I didn’t have to follow you, Juno. I knew where you’d end up.');
  const between: string[] = [];
  const cold = !turned ? '' : t(varo ? 'I looked up your twelve ships. They’re in the log, every one. My guns are cold.' : 'I’ve read my father’s name twice now. My guns are cold.');
  // what she was told on the way out of the Last Toll, and went and checked: it is why she shuts gates
  if (!turned && varo) between.push(t('I looked up your twelve ships. They’re in the log, every one.'));
  if (!turned && has('sig_used') && has('field_dropped')) between.push(t('Five years. That’s all my father signed for. I’ve spent my whole career on the other twenty.'));
  if (d.broken) between.push(t('You gave me your word, and you broke it.'));
  if (lied >= 2) between.push(t('You’ve lied to me {n} times. I counted.', { n: lied }));
  // (the flag as well as her file: a game closed and opened again at the Narrows, after she took it, never reached the file)
  const owes = d.took.includes('offer_identity') || has('owes_calloway');
  if (owes) between.push(t('I gave you a name, Juno. You owe me an answer.'));
  if (d.told && trusted > 0) between.push(t('You told me the truth when it cost you. I remember that.'));
  if (hostile && !turned) between.push(t('You shot at my ship. I haven’t forgotten.'));
  if (has('thread_survey_3') || has('noor_met')) between.push(t('You’ve seen the Thren now. Open the gates, and they’ll follow every full hold home.'));
  if (lied === 1) between.push(t('You lied to me once. I noticed.'));
  if (d.took.length && !d.broken) between.push(t('You took what I offered, and I kept my word.'));
  for (const h of hunchWords(hunt.hunch)) if (HUNCH_LINES[h]) between.push(t(HUNCH_LINES[h]!).replace(/[“”]/g, ''));
  // what she has brought: the worst of it (that the Patience is patched up, the first answer says)
  const brought = fleet ? t('Custody’s fleet is lined up behind her.') : wing ? t('She’s brought a ship that stops you jumping. You ran off once too often.') : '';
  const held = has('sam_taken') && !has('sam_freed');
  const wants = turned ? (held ? t('I’ve got your friend Sam on board. Come in peace, and he goes home with you.') : t('The gate’s behind me. I won’t stop you.'))
    : held ? t('I’ve got your friend Sam on board. Switch your engines off, and he goes home with you.')
      : t('The last gate’s behind me. Switch your engines off.');
  const past = between.slice(0, turned ? BETWEEN - 1 : BETWEEN).join(' ');
  const text = [`“${[open, cold, wants].filter(Boolean).join(' ')}”`, past && `“${past}”`, brought].filter(Boolean).join('\n');

  const fight = { text: 'Weapons hot, one last time', calloway: 'fight' as const, blockade: 'pass' as const };
  const ships = [{ variant: 'lancer' as const, n: turned ? 0 : 1 }, { variant: 'enforcer' as const, n: (turned ? 0 : 2) + wing + (hostile ? 1 : 0) + (fleet ? 2 : 0) }].filter((x) => x.n > 0);
  const card = (choices: ChoiceDef[]): CardDef => ({
    id: 'calloway_last', kind: 'warning', caller: 'calloway', trigger: 'follow',
    from: 'Governor Idris Calloway · aboard the Patience', title: 'The last gate', ...(turned ? { status: 'Standing down' } : {}),
    text, quote: true, face: CALLOWAY_FACE, scars: Math.min(3, hunt.beaten), ships,
    cargo: `${t('The Governor’s ship')} · ${t('met {times}', { times: times(Math.max(1, hunt.caught + faced)) })}`,
    choices,
  });
  // She has read her father's name, and her guns are cold: there is nothing left to talk her out of, and nobody to jump away from.
  // The card used to offer all of it anyway, "Jump while she's shooting" included (copy review, 26 December 2026).
  if (turned) {
    return card([
      {
        id: 'stand', label: 'Thank her and go', tone: 'help', hint: ships.length ? 'She’s put her guns down. The ships with her haven’t.' : 'She’s put her guns down.',
        win: { text: has(ON_ROAD) ? 'The Patience moves aside' : 'The Patience moves aside · you fly through', blockade: 'pass', score: 4000, ...(held ? { flag: 'sam_freed' } : {}) },
      },
      { id: 'fight', label: 'Fight her', tone: 'fight', hint: 'She’s put her guns down. You haven’t.', win: fight },
    ]);
  }
  const choices: ChoiceDef[] = [
    {
      id: 'fight', label: 'Fight her', tone: 'fight',
      hint: [t('The Patience'), hunt.beaten ? t('beaten {times}, and patched up', { times: times(hunt.beaten) }) : '', has('sam_tip') ? t('with a bad left engine') : '', wing ? t('and {n} more ships', { n: wing }) : ''].filter(Boolean).join(', ') + '.',
      win: fight,
    },
    // (on the road the last gate is shut until the Sentinel by it is awake, so that is what running for it means: sim/gathering.ts)
    has(ON_ROAD) ? {
      id: 'run', label: 'Wake the gate while she’s shooting', tone: 'run', hint: 'Every ship here comes for you while you do it. Last it out and you’re through.',
      win: { text: 'Get to the Sentinel · the Patience is on you', calloway: 'run', blockade: 'pass' },
    } : {
      id: 'run', label: 'Jump while she’s shooting', tone: 'run', hint: 'Her field slows your jump, and every ship here comes for you. Last it out and you’re through.',
      win: { text: 'Getting ready to jump · the Patience is on you', calloway: 'run', blockade: 'pass' },
    },
  ];
  if (d.told > 0) {
    // while ADA-1 is aboard (not let rest at the Seam) she plays her own record of the room: Calloway's father signing (sentient-ship plan)
    const core = !has('implant_burned');
    choices.push({
      id: 'archive', label: core ? 'Let her hear Ada' : 'Show her the file', tone: 'help',
      hint: trusted > 1 ? 'She’s listened to you before. She might now.' : trusted > 0 ? 'She might read it. She might not.' : 'You’ve lied to her too often. She may not buy it.',
      odds: { base: ARCHIVE_BASE + ARCHIVE_TRUST * trusted },
      win: { text: core ? 'ADA-1 plays her the recording from the room: her father, signing. The Patience moves aside.' : 'She reads it all the way through. Then the Patience moves aside.', blockade: 'pass', score: 5000, ...(held ? { flag: 'sam_freed' } : {}) },
      lose: { text: '“It doesn’t change anything.” · weapons hot', calloway: 'fight', blockade: 'pass' },
    });
  }
  if (owes) {
    choices.push({
      id: 'owe', label: 'Pay what you owe', tone: 'help', hint: 'You took her name. Answer her one question, and she might move aside.',
      odds: { base: 0.55 + ARCHIVE_TRUST * Math.max(0, trusted) },
      win: { text: 'You answer her. She moves aside.', blockade: 'pass', score: 3000, ...(held ? { flag: 'sam_freed' } : {}) },
      lose: { text: '“That’s not an answer.” · weapons hot', calloway: 'fight', blockade: 'pass' },
    });
  }
  if (hunt.beaten >= 2) {
    choices.push({
      id: 'remind', label: 'Remind her how it went last time', tone: 'bluff', hint: t('You’ve beaten her {times}. Her crew know it.', { times: times(hunt.beaten) }),
      odds: { base: 0.2 + 0.15 * hunt.beaten },
      win: { text: 'Her crew won’t fight you again · she holds her fire', blockade: 'pass', score: 2500, ...(held ? { flag: 'sam_freed' } : {}) },
      lose: { text: '“Once more, then.” · weapons hot', calloway: 'fight', blockade: 'pass' },
    });
  }
  if (uses(d, 'bluff')) {
    choices.push({
      id: 'bluff', label: 'Tell her the file’s already out', tone: 'bluff', hint: t('She’s heard that {times}.', { times: times(uses(d, 'bluff')) }),
      odds: { base: 0.5, learn: 'bluff' },
      win: { text: '“If that’s true, there’s nothing left to stop.” · she lets you go, to find out', blockade: 'pass' },
      lose: { text: '“Not again, Juno.” · weapons hot', calloway: 'fight', blockade: 'pass' },
    });
  }
  if (uses(d, 'dark')) {
    choices.push({
      id: 'dark', label: 'Lights off, and drift', tone: 'bluff', hint: t('You’ve done it {times}. She’s watching for it.', { times: times(uses(d, 'dark')) }),
      needs: { fitted: ['ut_scanner', 'tech_office'] }, odds: { base: 0.6, heat: -0.2, learn: 'dark' },
      win: { text: 'Lights off · you drift into the gate’s shadow', blockade: 'pass' },
      lose: { text: 'She spots you straight away · weapons hot', calloway: 'fight', blockade: 'pass' },
    });
  }
  return card(choices);
}

export const PARLEY_ID = 'calloway_yield';

/**
 * The Threshold's battle ends in a choice (fresh review plan, item 14): once the Patience is burning she calls for
 * terms. Let her go, finish her, or, if you have ever told her the truth, let her hear Ada while she will listen.
 * Sam, if she holds him, leaves with her pods either way.
 */
export function parleyCard(d: Dossier, flags: readonly string[] = []): CardDef {
  const has = (f: string) => flags.includes(f);
  const held = has('sam_taken') && !has('sam_freed');
  const sam = held ? ['sam_freed'] : [];
  const text = held
    ? '“That’s enough, Juno. We’re on fire, and half my crew are in the pods. Sam’s with them. Let us go, and you can have him.”'
    : '“That’s enough, Juno. We’re on fire, and half my crew are in the pods. Let us go.”';
  const choices: ChoiceDef[] = [
    {
      id: 'spare', label: 'Let her go', tone: 'help', hint: 'She leaves, and takes her ships with her. Nobody else dies here.',
      win: { text: 'The Patience turns for home, and takes her ships with her', calloway: 'yield', score: 3000, flag: ['calloway_spared', ...sam] },
    },
  ];
  if (d.told > 0) {
    const core = !has('implant_burned');
    choices.push({
      id: 'archive', label: core ? 'Let her hear Ada' : 'Show her the file', tone: 'help',
      hint: 'She’s beaten, and she’s listening. She might believe it now.',
      odds: { base: ARCHIVE_BASE + ARCHIVE_TRUST * trust(d) + PARLEY_TRUST },
      win: { text: core ? 'ADA-1 plays her the recording from the room: her father, signing. Calloway puts her guns down.' : 'She reads it all. Then she puts her guns down.', calloway: 'yield', score: 5000, flag: ['calloway_spared', ...sam] },
      lose: { text: '“Not like this.” · she fights on' },
    });
  }
  choices.push({ id: 'finish', label: 'Finish it', tone: 'fight', hint: 'Break the Patience, and fly through.', win: { text: 'Weapons hot · finish the Patience' } });
  return {
    id: PARLEY_ID, kind: 'warning', caller: 'calloway', trigger: 'follow',
    from: 'Governor Idris Calloway · aboard the Patience', title: 'The Patience is on fire',
    text, face: CALLOWAY_FACE, ships: [], cargo: t('The Governor’s ship · on fire'), choices,
  };
}

/** Her file, in lines for the chart. */
export function fileLines(d: Dossier, hunch?: Hunch): string[] {
  const out: string[] = [];
  const known = (Object.keys(d.tricks) as Trick[]).filter((k) => uses(d, k) > 0);
  if (known.length) out.push(t('She’s wise to {list}', { list: known.map((k) => `${t(TRICK_WORDS[k])}${uses(d, k) > 1 ? ` (${uses(d, k)})` : ''}`).join(', ') }));
  const h = hunchWords(hunch);
  if (h.length) out.push(t('She knows your habits: {list}', { list: h.map((x) => t(x === 'straight' ? 'straight for the last gate' : x === 'port' ? 'you stop at ports' : x === 'mining' ? 'you stop where there’s mining' : x === 'transit' ? 'you stop in the quiet systems' : x === 'contested' ? 'you stop where there’s fighting' : 'you stop at every gate')).join(', ') }));
  if (d.broken) out.push(t('You broke your word to her'));
  else if (d.promise) out.push(t('Your word: you won’t kill any of Custody’s people'));
  return out;
}
