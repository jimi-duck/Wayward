// ── the game's words ──────────────────────────────────────────────────────
// The game speaks English only (owner, 4 December 2026: German dropped; keep the copy human, British and informal).
// Every line still goes through t(), which fills its {placeholders}: t('Bound for {dest}', { dest }). Keeping the
// call sites means a second language could come back as a dictionary without touching them.
//
// Names stay as they are: the Wayward, Krail, Calloway, the factions (the Custody, the Continuance, the Gutter,
// the Thren) and every system and port.

/** A line, with its {placeholders} filled from `vars`. */
export function t(en: string, vars?: Record<string, string | number>): string {
  return vars ? en.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : en;
}

/** Pick by count: plural(n, '{n} wreck', '{n} wrecks'), filled. */
export function plural(n: number, one: string, many: string, vars: Record<string, string | number> = {}): string {
  return t(n === 1 ? one : many, { n, ...vars });
}

/** A word moved into the middle of a phrase: lower case. */
export function midSentence(s: string): string {
  return s.toLowerCase();
}

/** A whole number with British grouping (12,345). */
export function num(n: number): string {
  return Math.round(n).toLocaleString('en-GB');
}
