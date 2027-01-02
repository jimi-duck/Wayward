import { postingArt } from '../content/postings';
import { num, plural, t } from '../i18n';
import type { Post } from '../sim/postings';
import type { World } from '../sim/world';
import { dhypot } from '../core/dmath';
import { artImg } from './art';
import { $, guarded, h } from './dom';
import { range } from './targeting';
import coin from '../assets/supply/ico-cyrite.webp?url';

// ── the job postings, at a dock ───────────────────────────────────────────
// Two things the dock screen (ui/port.ts) shows of the board (sim/postings.ts
// has its rules, content/postings.ts its notes): the line on its strip, and
// the board itself, which is a page of the same panel. Two notes at most, side
// by side: what it is, who pinned it up, what they wrote, how far it is, what
// it pays, and one button. Taking one goes straight back to the dock, where
// the way out is; handing one back stays here, to look at the other.

/** Where the eye goes in a job's picture, down it in percent: the slice of it on the strip (the rest take the middle). */
const SLICE: Readonly<Record<string, number>> = { one_filter: 92, heavy_tanker: 62, ransom_crew: 82, drift_cache: 34, tarik_bend: 62, missing_payroll: 20, kill_zone: 84, lose_prefect: 70, dead_drop: 70 };

/** How far a note's work is from where she is docked, as the map would say it. */
export const postAway = (w: World, p: Post): string => range(dhypot(p.x - (w.bk?.port?.x ?? w.ship.x), p.z - (w.bk?.port?.z ?? w.ship.z)));

/** The strip's line: the job she has, or how many are up. Null where there is no board. */
export function boardLine(w: World): { line: string; has: boolean; open: boolean; art: HTMLElement | null } | null {
  const here = w.jobBoard.here(w), mine = w.jobBoard.taken(w);
  if (!here) return null;
  const id = (mine ?? here[0])?.def.id ?? '', art = artImg('job', postingArt(id), 'jobs-pic');
  if (art) art.style.objectPosition = `50% ${SLICE[id] ?? 50}%`;
  return {
    line: mine ? t('Yours: {job}', { job: t(mine.def.scene.name) }) : here.length ? plural(here.length, '{n} job up', '{n} jobs up') : t('No more jobs here'),
    has: !!mine, open: here.length > 0, art,
  };
}

export class BoardPage {
  private posts: Post[] = [];
  /** What the keys are on: a note, or (-1) the way back. */
  private at = 0;
  private opened = 0;
  private world: World | null = null;
  private cards: HTMLElement[] = [];

  /** `back` returns to the dock, with the job she took if she took one; `keep` saves what changed. */
  constructor(private readonly back: (took: Post | null) => void, private readonly keep: () => void) {}

  show(w: World): void {
    this.world = w;
    this.opened = performance.now();
    this.at = 0;
    $('pj-k').textContent = w.bk?.port?.name ?? '';
    const x = $('pj-x');
    x.onclick = guarded(this.opened, () => this.back(null));
    x.onpointerdown = (e) => e.stopPropagation();
    this.render();
    // (the one she has is the one she came back to look at)
    this.at = Math.max(0, this.posts.indexOf(w.jobBoard.taken(w)!));
    this.mark();
  }

  /** Left and right along the notes, up to the way back and down again. */
  move(dx: number, dy: number): void {
    if (dy) this.at = dy < 0 ? -1 : Math.max(0, this.at);
    else if (this.at < 0) this.at = dx > 0 ? 0 : -1;
    else this.at = Math.max(0, Math.min(this.posts.length - 1, this.at + dx));
    this.mark();
  }

  /** The button of whatever the keys are on. */
  act(): void {
    const w = this.world, p = this.posts[this.at];
    if (!w) return;
    if (!p) return this.back(null);
    if (w.jobBoard.taken(w) === p) { if (w.jobBoard.handBack(w)) { this.keep(); this.opened = performance.now(); this.render(); this.mark(); } return; }
    if (w.jobBoard.take(w, p.def.id)) { this.keep(); this.back(p); }
  }

  private mark(): void {
    this.cards.forEach((c, i) => c.classList.toggle('sel', i === this.at));
    $('pj-x').classList.toggle('sel', this.at < 0);
  }

  private render(): void {
    const w = this.world!;
    this.posts = w.jobBoard.here(w) ?? [];
    this.cards = this.posts.map((p, i) => this.card(w, p, i));
    const list = $('pj-list');
    list.classList.toggle('one', this.posts.length === 1);
    list.replaceChildren(...this.cards);
  }

  private card(w: World, p: Post, i: number): HTMLElement {
    const d = p.def, mine = w.jobBoard.taken(w), yours = mine === p, pay = w.jobBoard.pay(w, p), needs = d.scene.goal.give?.supplies ?? 0, short = needs > w.supplies;
    const name = t(d.scene.name), verb = yours ? t('Hand it back') : mine ? t('Take this instead') : t('Take this job');
    const go = h('button', 'pl-go', verb) as HTMLButtonElement;
    go.type = 'button';
    go.setAttribute('aria-label', `${verb}: ${name}`);
    go.onclick = guarded(this.opened, () => { this.at = i; this.act(); });
    const ico = new Image();
    ico.src = coin; ico.alt = ''; ico.className = 'pj-coin'; ico.draggable = false;
    /** A number and what it is of. */
    const sum = (n: string, of: string): HTMLElement => h('span', 'pj-sum', '', h('b', '', n), h('span', '', of));
    const pays = h('p', 'pj-pay', '', ico, sum(num(pay.cyrite), t('Cyrite')), ...(pay.supplies ? [sum(`+${pay.supplies}`, t('supplies'))] : []),
      ...(needs ? [h('span', `pj-needs${short ? ' short' : ''}`, short ? t('Takes {n} supplies · you’ve got {m}', { n: needs, m: w.supplies }) : t('Takes {n} supplies', { n: needs }))] : []));
    const card = h('article', `pj-c${yours ? ' yours' : ''}`, '',
      artImg('job', postingArt(d.id), 'pj-pic'),
      h('div', 'pj-b', '',
        h('p', 'pj-tag', '', h('b', '', yours ? t('Yours') : t(d.tag)), h('span', '', t('{far} away', { far: postAway(w, p) }))),
        h('h3', 'pj-t', name), h('p', 'pj-who', t(d.who)), h('p', 'pj-note', t(d.note)), pays, go));
    card.setAttribute('aria-label', name);
    // a press anywhere on a note picks it; only its button takes it
    card.onpointerdown = (e) => { e.stopPropagation(); this.at = i; this.mark(); };
    return card;
  }
}
