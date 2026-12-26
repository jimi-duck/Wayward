import { t } from '../i18n';
import type { WallItem } from '../content/wall';

// ── Ask ADA ───────────────────────────────────────────────────────────────
// The player asks the ship (Q in flight, or a tap on the objective) and ADA-1
// answers in one line made from what is already on screen and on the Wall:
// where to go now, then what the file still lacks. No new facts: the line only
// ever says what the objective and the Wall already hold (story delivery plan,
// 4 December 2026, "a story fact is never only spoken").

export interface AskFrom {
  /** The objective's line (World.storyGoal), if any. */
  goal?: string;
  /** The region's question, in a hub system (content/hubs.ts). */
  question?: string;
  /** The piece of the file still missing (WallView.open). */
  open?: WallItem | null;
  /** The newest piece found (WallView.latest): its lead, when nothing is missing. */
  latest?: WallItem | null;
  /** A hub's next named clock, while Wanted is climbing (content/hubs.ts HubClock): said in place of the question. */
  clock?: string | null;
}

/** A question as she says it mid-sentence: "Who signed it?" reads "who signed it?". */
const low = (s: string): string => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
/** An objective as a sentence: its parts joined by commas, a full stop at the end. */
const sentence = (s: string): string => { const x = s.replace(/\s+·\s+/g, ', ').trim(); return /[.?!]$/.test(x) ? x : `${x}.`; };

/** ADA-1's answer: at most two short sentences, already translated. */
export function askLine(a: AskFrom): string {
  const parts: string[] = [];
  if (a.goal) parts.push(sentence(a.goal));
  if (a.clock) parts.push(t('Your wanted level is rising. Next: {c}.', { c: t(a.clock) }));
  else if (a.question) parts.push(t('We need to find out: {q}', { q: low(t(a.question)) }));
  else if (a.open) parts.push(t('We still don’t know: {q}', { q: low(t(a.open.ask)) }));
  else if (a.latest && a.latest.lead !== 'None yet.') parts.push(sentence(t(a.latest.lead)));
  if (!parts.length) parts.push(t('Nothing new, Juno. Keep flying. I’m listening.'));
  return `“${parts.join(' ')}”`;
}
