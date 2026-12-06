import type { CardDef } from '../sim/comms';
import { ADA } from './story';

// ── the Board: what Juno has worked out wakes the gate ────────────────────
// Story delivery plan, pillar 2 (owner, 4 December 2026: "try it out but yes"). A hub's dark Jump Gate has a relay, and the
// relay asks the Warden key for its reason before it wakes: the region's question, as two or three blanks. The answers are
// what the Wall already holds. Wrong costs Wanted, and the Wall marks the blank; she is never locked out. Since 6 December 2026
// (owner: connect, convince, unlock) the Board is the first half of the Sentinel's hearing: it opens once her link is made, and
// each right answer is one more record the Sentinel weighs before it decides to open the gate or refuse her (sim/hearing.ts).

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

const HANDSHAKE = 'Sentinel handshake';

/** A blank of the board, as a card from ADA-1: three answers, `right` the true one (never first: the first is marked when the card opens). */
function blank(id: string, step: string, text: string, answers: Array<[id: string, label: string]>, right: string, after: { follow?: string; ok?: string; no?: string }): CardDef {
  return {
    id, kind: 'warning', caller: 'core', trigger: 'story', glass: 'ochre', status: step, quote: true,
    from: ADA, title: HANDSHAKE,
    text,
    cargo: 'The Wayward · her Warden key in the Sentinel',
    choices: answers.map(([aid, label]) => {
      const ok = aid === right;
      return {
        id: aid, label, tone: 'help' as const, hint: '',
        win: {
          text: ok ? 'The Sentinel accepts the answer' : 'The Sentinel gives way with a loud signal · Custody hears it',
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
    '“The Sentinel won’t lift its rule until it believes us, Juno. It wants to know what shut the gates. Tell it what we know. Get it wrong and it still gives way, but Custody will hear it.”',
    [['neglect', 'Neglect, as the record says'], ['order', 'An order, signed and given'], ['krail', 'The Krail ran out']], 'order', { follow: 'board_halden_2' }),
  blank('board_halden_2', '2 of 2',
    '“And who signed it?”',
    [['ada', 'Ada Aster'], ['ilse', 'Ilse Marrow'], ['lc', 'L. C.']], 'lc',
    { ok: '“It believes that much, Juno. Now it wants to hear it from you.”', no: '“It took the answer, but sent out a loud signal. Now it wants to hear it from you.”' }),
  // the Marches: Kessel lost kin that night and was told nothing. Ilse's lie, Ma Saffi's count and the order already say it
  blank('board_kessel_1', '1 of 2',
    '“Kessel’s Sentinel needs an answer too, Juno. What happened to the ships that were turned away when the gates closed?”',
    [['lost', 'Lost in the dark'], ['turned', 'Turned away on purpose'], ['raiders', 'Taken by raiders']], 'turned', { follow: 'board_kessel_2' }),
  blank('board_kessel_2', '2 of 2',
    '“Who ordered it?”',
    [['moot', 'Kessel’s own council'], ['lc', 'The order L. C. signed'], ['ada', 'Ada Aster’s']], 'lc',
    { ok: '“It recognises the order. Now it wants to hear it from you.”', no: '“It sent out a loud signal. Now it wants to hear it from you.”' }),
  // the Salvage Belt: Ada's own recording, cut free of her cutter, says where the order was signed and who helped
  blank('board_belt_1', '1 of 2',
    '“The Belt’s Sentinel wants an answer too, Juno. Where was the order to close the gates signed?”',
    [['narrows', 'At the Narrows'], ['core', 'In the core'], ['kellern', 'In Kellern’s offices']], 'core', { follow: 'board_belt_2' }),
  blank('board_belt_2', '2 of 2',
    '“And who helped them do it?”',
    [['custody', 'Custody, on its own'], ['kellern', 'Kellern’s crews'], ['ada', 'Ada Aster, in her own words']], 'ada',
    { ok: '“It believes us. I wish it hadn’t. Now it wants to hear it from you.”', no: '“It sent out a loud signal. Now it wants to hear it from you.”' }),
];

export const BOARDS: BoardDef[] = [
  { stop: 'halden', cards: ['board_halden_1', 'board_halden_2'] },
  { stop: 'm_kessel', cards: ['board_kessel_1', 'board_kessel_2'] },
  { stop: 'b_kessler', cards: ['board_belt_1', 'board_belt_2'] },
];

/** Whether every blank of a board was answered right. */
export const boardClean = (b: BoardDef, flags: ReadonlySet<string>): boolean => b.cards.every((c) => flags.has(boardFlag(c, true)));
