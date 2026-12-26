import { newBattleId } from '../duel/link';
import { t } from '../i18n';
import { artUrl } from './art';

// ── the title's Online screen ─────────────────────────────────────────────
// Two cards, Duel and Race, each with a live count; a pick opens two ways in (owner, 26 December 2026): Play the computer
// (against bots, straight in) and Share a link (a match of your own that a friend joins from the link). The same for both modes. The Duel's own page (`?duel`, src/duel/app.ts) does the rest: these only
// build its address; Race's page (`?race`, src/race/app.ts) the same (docs/ONLINE.md).

export type OnlineMode = 'duel' | 'race';
/** Whether a mode can be played yet (its card does nothing until it can). */
export const ONLINE_READY: Record<OnlineMode, boolean> = { duel: true, race: true };

/** Pilots in Duels right now (bots not counted), or null when the arena can't be reached. */
export async function duelPilots(): Promise<number | null> {
  try {
    const r = await fetch('/api/duel/battles', { cache: 'no-store' });
    if (!r.ok) return null;
    const j = (await r.json()) as Array<{ pilots?: unknown; mode?: unknown }>;
    if (!Array.isArray(j)) return null;
    return j.reduce((n, b) => n + (b.mode === 'duel' && typeof b.pilots === 'number' ? b.pilots : 0), 0);
  } catch {
    return null;
  }
}

/** The count line on a card. */
export function pilotsLine(n: number | null | undefined): string {
  if (n === undefined) return t('Looking…');
  if (n === null) return t('Can’t reach the arena');
  if (n === 0) return t('Nobody in right now');
  return n === 1 ? t('1 pilot in') : t('{n} pilots in', { n });
}

/** The page a way in opens: Play now, or a duel of your own (its id made here, for the invite). The friend's link is the
 *  same page as yours, so it drops them straight into the duel rather than onto a list. */
export const duelPage = {
  quick: (): string => '?duel&quick&mode=duel',
  /** Play the computer: a duel against the bot, straight in. */
  bots: (): string => '?duel&practice&mode=duel',
  own: (id: string): string => `?duel&b=${id}&enter&mode=duel`,
};

/** Race's pages: Play now finds an open race (someone waiting, else an empty one); a room of your own has a link for
 *  the friend (`friend`, the plain room) and yours, which goes back to Online when you leave. */
export const racePage = {
  quick: (): string => '?race&quick&online',
  /** Play the computer: the race's own menu (track, ship, its controls), then three laps against bots. */
  bots: (): string => '?race&online',
  own: (id: string): string => `?race&r=${id}&online`,
  friend: (id: string): string => `?race&r=${id}`,
};

/**
 * An invite: a new duel's or race room's link goes out (the phone's share sheet, else the clipboard), then `go` takes
 * you into it to wait. The share is asked inside the press, where the browser still counts it as the player's. `said`
 * shows a line.
 */
export function invite(mode: OnlineMode, touch: boolean, go: (page: string) => void, said: (line: string) => void): void {
  const id = newBattleId();
  const page = mode === 'race' ? racePage.own(id) : duelPage.own(id);
  const url = `${location.origin}${location.pathname}${mode === 'race' ? racePage.friend(id) : page}`;
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share && touch) {
    // cancelled or sent, you go in either way: the duel's menu and the race's room share it again
    const say = mode === 'race' ? { title: t('Wayward · Race'), text: t('Race me') } : { title: t('Wayward · Duel'), text: t('Fly against me') };
    void nav.share({ ...say, url }).catch(() => undefined).finally(() => go(page));
    return;
  }
  const copied = navigator.clipboard?.writeText(url);
  if (!copied) { said(url); setTimeout(() => go(page), 2400); return; }
  void copied.then(() => said(t('Link copied')), () => said(url)).finally(() => setTimeout(() => go(page), 1100));
}

/** Puts each card's picture in place (`src/art/online/<mode>.webp`), and the screen's own backdrop; none: the plain look. */
export function placeOnlineArt(): void {
  for (const mode of ['duel', 'race'] as const) {
    const url = artUrl('online', mode);
    const pic = document.querySelector<HTMLElement>(`#o-${mode} .on-pic`);
    if (url && pic) pic.style.backgroundImage = `url("${url}")`;
  }
  const back = artUrl('online', 'backdrop');
  const start = document.getElementById('start');
  if (back && start) { start.style.setProperty('--online-art', `url("${back}")`); start.classList.add('on-art'); }
}
