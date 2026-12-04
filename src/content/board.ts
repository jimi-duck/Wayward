import type { CardDef } from '../sim/comms';
import { ADA } from './story';

// ── the Board: what Juno has worked out wakes the gate ────────────────────
// Story delivery plan, pillar 2 (owner, 4 December 2026: "try it out but yes"). A hub's dark Jump Gate has a relay, and the
// relay asks the Warden key for its reason before it wakes: the region's question, as two or three blanks. The answers are
// what the Wall already holds. Right, the relay wakes clean. Wrong, it still wakes (she is never locked out), but the Net hears
// it: Wanted jumps, and the Wall marks the blank. The question opens as she reaches the relay's ring, before the charge.

/** Wanted added by a wrong answer. */
export const BOARD_WRONG_HEAT = 0.2;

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

const HANDSHAKE = 'Relay handshake';

/** A blank of the board, as a card from ADA-1: three answers, `right` the true one (never first: the first is marked when the card opens). */
function blank(id: string, step: string, text: string, answers: Array<[id: string, label: string]>, right: string, after: { follow?: string; ok?: string; no?: string }): CardDef {
  return {
    id, kind: 'warning', caller: 'core', trigger: 'story', glass: 'ochre', status: step, quote: true,
    from: ADA, title: HANDSHAKE,
    text,
    cargo: 'The Wayward · her Warden key in the relay',
    choices: answers.map(([aid, label]) => {
      const ok = aid === right;
      return {
        id: aid, label, tone: 'help' as const, hint: '',
        win: {
          text: ok ? 'The relay takes it' : 'The relay wakes loud · the Net heard',
          flag: [boardFlag(id, ok), boardPick(id, aid)],
          ...(ok ? {} : { heat: BOARD_WRONG_HEAT }),
          ...(after.follow ? { follow: { card: after.follow, after: 0.4, quick: true } } : {}),
          ...(!after.follow ? { radio: { from: ADA, caller: 'core' as const, delay: 1, text: ok ? after.ok! : after.no! } } : {}),
        },
      };
    }),
  };
}

export const BOARD_CARDS: CardDef[] = [
  blank('board_halden_1', '1 of 2',
    '“The relay wants a Warden’s reason before it wakes, Juno. It asks what shut the gates. Tell it what we know. Get it wrong and it still wakes, but loudly, and the Net will hear.”',
    [['neglect', 'Neglect, as the record says'], ['order', 'An order, signed and given'], ['krail', 'The Krail ran out']], 'order', { follow: 'board_halden_2' }),
  blank('board_halden_2', '2 of 2',
    '“And who signed it?”',
    [['ada', 'Ada Aster'], ['ilse', 'Ilse Marrow'], ['lc', 'L. C.']], 'lc',
    { ok: '“It believes us, Juno. Hold here while it wakes.”', no: '“It took that, but it shouted. Hold here while it wakes.”' }),
];

export const BOARDS: BoardDef[] = [{ stop: 'halden', cards: ['board_halden_1', 'board_halden_2'] }];

/** Whether every blank of a board was answered right. */
export const boardClean = (b: BoardDef, flags: ReadonlySet<string>): boolean => b.cards.every((c) => flags.has(boardFlag(c, true)));
