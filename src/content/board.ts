import type { CardDef, ChoiceDef } from '../sim/comms';

// ── the Board: the Sentinel questions her ──────────────────────────────────
// Story delivery plan, pillar 2 (owner, 4 December 2026), reworked as the Sentinel's hearing (owner, 6 December 2026: "more like
// the earlier parts which question you about who did what… you have to remember, or the Sentinel isn't going to believe you…
// three options"). Once her key's link is made, a hub's Sentinel asks her three things in its own voice: two answers each, and
// the override as the third ("the combat option should always be there"): taking it ends the questions and she forces the gate.
// Each answer is something the story has already told her by then (the Wall's rows up to this hub: content/wall.ts), so a player
// who listened can answer without reading every item. Two right of three and it believes her: it opens the gate itself. Fewer,
// and it refuses and calls Custody: she forces the override (sim/relaywake.ts stepHearing). She is never locked out. The right
// answer is never first (the first is marked when the card opens, so a mashed key is a guess).

/** Right answers out of a hub's three it needs to believe her. */
export const BOARD_TRUST = 2;

export interface BoardDef {
  /** The hub stop (content/hubs.ts) whose relay asks it. */
  stop: string;
  /** The cards, in order: each one blank. */
  cards: string[];
}

/** A blank answered: the card's id, and whether it was right. */
export const boardFlag = (card: string, right: boolean): string => `${card}_${right ? 'right' : 'wrong'}`;
/** Which answer she gave a blank (the chapter close reads it back to her: content/chapters.ts). */
export const boardPick = (card: string, answer: string): string => `${card}_${answer}`;
/** Set when the relay has asked: it asks once. */
export const boardAsked = (stop: string): string => `board_asked_${stop}`;

const TITLE = 'The Sentinel wants answers';
/** The third answer to every question: she gives up on talking and forces it. */
export const BOARD_FORCE = 'force';
const SENTINEL = 'Gate Sentinel';

/** One of a Sentinel's questions: two answers, `right` the true one (never first), and the override. The last one has no `next`. */
function blank(id: string, step: string, text: string, answers: Array<[id: string, label: string]>, right: string, next?: string): CardDef {
  return {
    id, kind: 'warning', caller: 'sentinel', trigger: 'story', glass: 'cyan', status: step, quote: true,
    from: SENTINEL, title: TITLE,
    text,
    cargo: 'Gate Sentinel · checking her account against its records',
    choices: answers.map(([aid, label]): ChoiceDef => {
      const ok = aid === right;
      return {
        id: aid, label, tone: 'help' as const, hint: '',
        win: {
          text: ok ? 'It matches the Sentinel’s records' : 'The Sentinel’s records say otherwise',
          flag: [boardFlag(id, ok), boardPick(id, aid)],
          ...(next ? { follow: { card: next, after: 0.4, quick: true } } : {}),
        },
      };
    }).concat([{
      // (owner, 6 December 2026: the fight is always there as the third answer: she stops talking and takes the gate)
      id: BOARD_FORCE, label: 'Force the override', tone: 'fight' as const, tag: 'Combat', hint: 'It calls Custody · a long hold under fire',
      win: { text: 'You stop answering and go for the override', flag: [boardPick(id, BOARD_FORCE)] },
    }]),
  };
}

export const BOARD_CARDS: CardDef[] = [
  // the Reach: what Ilse's order, its signature and the first Sentinel's stock report already told her
  blank('board_halden_1', 'Question 1 of 3',
    '“Warden authority recognised. Government restrictions removed. Public traffic stays blocked until I understand. The record says this network failed through neglect. What shut these gates?”',
    [['neglect', 'Neglect, as the record says'], ['order', 'An order, signed and sealed']], 'order', 'board_halden_2'),
  blank('board_halden_2', 'Question 2 of 3',
    '“Whose name is on that order?”',
    [['ada', 'Ada Aster’s'], ['lc', 'Initials only: L. C.']], 'lc', 'board_halden_3'),
  blank('board_halden_3', 'Question 3 of 3',
    '“The order cites a Krail shortage. Was there one?”',
    [['empty', 'Yes, the stores were empty'], ['full', 'No, reserves stood at 94%']], 'full'),
  // the Marches: the manifests, Kellern's books and Ada's own memory at the Narrows
  blank('board_kessel_1', 'Question 1 of 3',
    '“Warden authority recognised. Government restrictions removed. Before I open this gate: ships were turned away the night it closed. What happened to them?”',
    [['lost', 'They were lost in the dark'], ['routed', 'They were sent to closed gates on purpose']], 'routed', 'board_kessel_2'),
  blank('board_kessel_2', 'Question 2 of 3',
    '“My records show the Krail leaving the outer systems. Where did it go?”',
    [['kessel', 'Kessel hoarded it'], ['core', 'Into core stores and private accounts']], 'core', 'board_kessel_3'),
  blank('board_kessel_3', 'Question 3 of 3',
    '“Who powered down the Narrows Sentinel that night?”',
    [['custody', 'Custody, from outside'], ['ada', 'Its own watch officer, Ada Aster']], 'ada'),
  // the Salvage Belt: Ada's last call from her wreck, and the Rift Sentinel's turn-away log
  blank('board_belt_1', 'Question 1 of 3',
    '“Warden authority recognised. Government restrictions removed. Answer me first. Where was the order to close the gates sealed?”',
    [['narrows', 'At the Narrows'], ['core', 'In the core']], 'core', 'board_belt_2'),
  blank('board_belt_2', 'Question 2 of 3',
    '“A Warden helped carry it out. Who?”',
    [['custody', 'No Warden. Custody did it alone'], ['ada', 'Ada Aster, in her own words']], 'ada', 'board_belt_3'),
  blank('board_belt_3', 'Question 3 of 3',
    '“How many ships did the Narrows turn back that night?”',
    [['none', 'None. It was already dark'], ['23', 'Twenty-three']], '23'),
];

export const BOARDS: BoardDef[] = [
  { stop: 'halden', cards: ['board_halden_1', 'board_halden_2', 'board_halden_3'] },
  { stop: 'm_kessel', cards: ['board_kessel_1', 'board_kessel_2', 'board_kessel_3'] },
  { stop: 'b_kessler', cards: ['board_belt_1', 'board_belt_2', 'board_belt_3'] },
];

/** Whether every blank of a board was answered right. */
export const boardClean = (b: BoardDef, flags: ReadonlySet<string>): boolean => b.cards.every((c) => flags.has(boardFlag(c, true)));

/** How many of a board's questions she got right. */
export const boardScore = (b: BoardDef, flags: ReadonlySet<string>): number => b.cards.filter((c) => flags.has(boardFlag(c, true))).length;
/** She gave up on talking at one of a board's questions. */
export const boardForced = (b: BoardDef, flags: ReadonlySet<string>): boolean => b.cards.some((c) => flags.has(boardPick(c, BOARD_FORCE)));
