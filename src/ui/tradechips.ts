import { tradeoff, type TradeEntry, type Tradeoff } from '../sim/tradeoff';
import type { World } from '../sim/world';
import { h } from './dom';
import { paint } from './icons';
import { t } from '../i18n';

// The whole trade of a part as a row of chips beside its Fit button (sim/tradeoff.ts does the sums):
// steel blue for what it gives, gold for what it takes, red only where the next jump can no longer be paid.

type Tone = 'gain' | 'loss' | 'stop';
interface Chip { tone: Tone; text: string; fluid?: boolean }

/** How many chips show before the rest fold into "+N more": four beside the inspector's button, three on a Suggested card (two on a phone, main.css). */
const MAX_CHIPS = 4, MAX_SMALL = 3;


/** A change as a player reads it: a count by how many ("+1 Hull plates"), anything else by how much ("+25% Laser damage"). */
export const howMuch = (e: { change: number | null; delta: string }): string =>
  /^[+−]\d+$/.test(e.delta) || e.change === null || Math.abs(e.change) < 0.01 ? e.delta : `${e.change > 0 ? '+' : '−'}${Math.round(Math.abs(e.change) * 100)}%`;

const signed = (e: TradeEntry): string => `${howMuch(e)} ${t(e.label)}`;

/**
 * The chips in the order that matters when there is room for four: the main gain, the worst handling loss, the
 * jump fluid, the rating passed; then the rest of the handling, the cooldowns and the other gains.
 */
export function chipsOf(w: World, trade: Tradeoff): Chip[] {
  const gains = trade.gains.map((e): Chip => ({ tone: 'gain', text: signed(e) }));
  const feel = [...trade.handling, ...trade.cooldown].map((e): Chip => ({ tone: e.better ? 'gain' : 'loss', text: signed(e) }));
  const worst = feel.findIndex((c) => c.tone === 'loss');
  const first = worst >= 0 ? feel.splice(worst, 1) : [];
  const chips: Chip[] = [...gains.slice(0, 1), ...first];
  // (jump fluid is gone from play since 28 November 2026: a part's weight shows as handling only)
  if (false as boolean) {
    const stuck = trade.jumpFluid > 0 && w.fuel < trade.jumpFluid;
    const n = `${trade.jumpFluid > 0 ? '+' : '−'}${Math.abs(trade.jumpFluid)}`;
    chips.push({ tone: stuck ? 'stop' : trade.jumpFluid > 0 ? 'loss' : 'gain', fluid: true, text: stuck ? `${n} ${t('jump fluid')} · ${t("can't jump yet")}` : `${n} ${t('jump fluid')}` });
  }
  if (trade.overBudget) chips.push({ tone: 'loss', text: t('Over the power limit') });
  return [...chips, ...feel, ...gains.slice(1)];
}

/** The row for a part's next level, or null where it changes nothing worth a chip. `small` is the Suggested card's. */
export function tradeRow(w: World, id: string, small = false): HTMLElement | null {
  const chips = chipsOf(w, tradeoff(w.levels, id, !w.bk));
  if (!chips.length) return null;
  // a card shows the three that matter and nothing to unfold; the inspector folds the rest into "+N more"
  if (small) chips.splice(MAX_SMALL);
  const fold = chips.length > MAX_CHIPS, shown = fold ? MAX_CHIPS - 1 : chips.length;
  const el = (c: Chip, hidden = false) => h('span', `tr-chip ${c.tone}${hidden ? ' tr-hide' : ''}`, '', ...(c.fluid ? [paint('fluid')] : []), document.createTextNode(c.text));
  const row = h('div', `tr-row${small ? ' small' : ''}`, '', ...chips.slice(0, shown).map((c) => el(c)), ...chips.slice(shown).map((c) => el(c, true)));
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', t('What this changes'));
  if (fold) {
    const more = h('button', 'tr-more', t('+{n} more', { n: chips.length - shown })) as HTMLButtonElement;
    more.type = 'button';
    more.addEventListener('click', (e) => { e.stopPropagation(); row.classList.toggle('open'); });
    row.append(more);
  }
  return row;
}
