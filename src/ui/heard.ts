import { $, h } from './dom';
import { t } from '../i18n';

// ── what was said: the line log ───────────────────────────────────────────
// The last radio lines and story notices, newest first, on the pause card's log face (L in flight, or the log button on
// the card). A line read too late, or missed in a fight, can be read again here (owner, 22 November 2026).

interface Heard { from: string; text: string; ink: string; /** Never said on the radio: the story moved on first (sim/floor.ts unheard). */ missed?: boolean }

/** How many lines the log keeps. */
export const KEEP = 12;
const lines: Heard[] = [];

/** A line was said: `from` is the speaker ('' for a notice), `ink` the speaker's colour. Already translated. */
export function heard(from: string, text: string, ink: string, missed = false): void {
  if (lines[0]?.text === text) return;
  lines.unshift({ from, text, ink, ...(missed ? { missed } : {}) });
  lines.length = Math.min(lines.length, KEEP);
  // a story line the radio never got to say: a small dot on the log until it is opened (owner, 14 December 2026: no pop-up, no nagging)
  if (missed) unread(true);
}

/** Mark the log as holding a line not yet read, or clear the mark. */
function unread(on: boolean): void {
  for (const id of ['p-log', 'pause-b']) document.getElementById(id)?.classList.toggle('unread', on);
}

/** Forget them: a new run. */
export function forget(): void { lines.length = 0; unread(false); }

/** The lines, newest first. */
export function heardLines(): readonly Heard[] { return lines; }

/** Fill the pause card's log. */
export function showHeard(): void {
  unread(false);
  const list = $('heard');
  if (!lines.length) { list.replaceChildren(h('li', 'hd-none', t('Nothing on the radio yet.'))); return; }
  list.replaceChildren(...lines.map((l) => {
    const who = h('b', 'hd-from', l.from || t('Notice'));
    if (l.ink) who.style.color = l.ink;
    // (a line the radio never said is marked under its speaker: it is here, not lost)
    if (l.missed) who.append(h('span', 'hd-tag', t('Missed')));
    return h('li', [l.from ? '' : 'hd-note', l.missed ? 'hd-missed' : ''].filter(Boolean).join(' '), '', who, h('span', 'hd-text', l.text));
  }));
}
