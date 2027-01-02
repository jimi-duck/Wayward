import { h } from './dom';
import { t } from '../i18n';
import { wholeOf, type MemoryDef } from '../content/memories';

/**
 * One of Ada's notes, whole, folded behind one line. The page between two systems (ui/close.ts) shows sixty-odd words of it; the rest
 * is here for anyone who wants it: under its row in the evidence file (ui/chart.ts), and on the pause card's Story so far (ui/sofar.ts).
 */
export const wholeNote = (m: MemoryDef, label: string): HTMLElement =>
  h('details', 'note', '', h('summary', '', label), ...wholeOf(m).map((l) => h('p', '', t(l))));
