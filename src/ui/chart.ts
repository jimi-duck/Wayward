import { paint } from './icons';
import type { SystemKind } from '../content/systems';
import { overloaded, weightFuel } from '../sim/budgets';
import { expects, fileLines } from '../sim/calloway';
import { QUESTIONS, WHYS } from '../content/situations';
import { longIndex } from '../sim/situations';
import { lanesFrom, netted, regionCount, regionDef, regionSystems, sysById, viewOf, type StarSystem } from '../sim/chart';
import { LOW_SUPPLIES } from '../sim/breakout';
import { forks, gateProgress, goalOf, type Fork } from '../sim/forks';
import { behind } from '../sim/hunt';
import type { Stance } from '../sim/lanes';
import { fleetAt, raided, threnAt, THREN_ABOUT } from '../sim/scatter';
import { survivalOf } from '../content/survival';
import { here, type Chip, type Journey, type Outcome } from '../sim/journey';
import { readout, type NoticeLine } from '../sim/notice';
import { act, actLine, fileCount } from '../sim/story';
import { wallRegion, wallView } from '../sim/wall';
import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { INK } from './palette';
import { num, plural, t } from '../i18n';
import { regionSlug } from '../content/art';
import { artImg, artUrl } from './art';
import { wholeNote } from './note';
import { memoryOfRow } from '../content/memories';

// ── the chart ─────────────────────────────────────────────────────────────
// Between systems the drive cools and the chart comes up. It answers a few
// questions and no more: where you are, how far the gate is, which lanes lead
// on, what each costs (jump fluid, supplies, days) and what it offers, and
// which one you are about to take. Header: the system, the gate with the jumps
// left, the stores. Map: the region as the simulation has it, the lanes out
// of here lit and the rest quiet. List: the real lanes out, each with its
// facts (sim/forks.ts). Strip: the one lane selected and the one button that
// takes it. A tap, a click, the arrows or the pad only select; Enter, the pad's
// A or the button jumps. What else the chart knows (what the last system
// changed, the story's questions, the file, Calloway's trail, the Net, each
// faction's notice) sits behind Intel. The same panel tells you when you are
// adrift after a wreck, and how the journey ended.

export const NS = 'http://www.w3.org/2000/svg';
/** The map is drawn in screen pixels: its box is measured when it is drawn. */
const FALLBACK = { w: 640, h: 320 };
export const KIND_WORD: Record<SystemKind, string> = {
  home: 'Home', port: 'Port', mining: 'Mining', contested: 'Contested', transit: 'Open space', gate: 'Gate', edge: 'The last gate',
};
/** A lane's style, in words (sim/lanes.ts). */
const STANCE_WORD: Record<Stance, string> = { quiet: 'Quiet', watched: 'Watched', hostile: 'Hostile' };
/** How the Custody's heat goes on a lane (sim/forks.ts heatAt). */
const HEAT_WORD = ['Wanted ↓', 'Wanted low', 'Wanted ↑', 'Wanted ↑↑'];
const KEY_DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];

const ANOMALY = INK.anomaly;
/** A steady hash of a string, 0 to 1: the same lane bends the same way every time it is drawn. */
export function hash01(s: string): number {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return ((x >>> 0) % 1000) / 1000;
}
/** A lane as a bent line between two systems; its middle is where a label can sit. */
function curve(ax: number, ay: number, bx: number, by: number, id: string, amp: number) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, k = hash01(id);
  const off = (k < 0.5 ? -1 : 1) * (0.35 + 0.65 * Math.abs(k - 0.5) * 2) * amp * len;
  const cx = (ax + bx) / 2 - (dy / len) * off, cy = (ay + by) / 2 + (dx / len) * off;
  return { d: `M${ax} ${ay}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${bx} ${by}`, mx: 0.25 * ax + 0.5 * cx + 0.25 * bx, my: 0.25 * ay + 0.5 * cy + 0.25 * by };
}
const days = (n: number) => plural(n, '{n} day', '{n} days');
const CHIP_WORD: Record<Exclude<Chip['key'], 'day'>, string> = { fuel: 'Jump fluid', cyrite: 'Cyrite', plates: 'Plates', supplies: 'Supplies' };
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
/** The region's name, when the chart has more than one. */
export const regionName = (c: Journey['chart'], at: string) => (regionCount(c) > 1 ? t(regionDef(c, viewOf(c, at))?.name ?? '') : '');

/** The two things the region you are heading into asks: one about the people, one about what is not. */
function regionAsks(c: Journey['chart'], at: string): HTMLElement[] {
  const q = QUESTIONS[longIndex(c, viewOf(c, at))];
  return q ? [h('p', 'ch-asks', `${t('The region asks')} · ${t(q.human)} ${t(q.unknown)}`)] : [];
}

/** A faction's notice in a line: its tier, how far to the next, standing, and its captain. */
function noticeText(l: NoticeLine, day: number): string {
  const name = t(l.name.replace(/^the /, ''));
  const parts = [`${name} · ${t(l.tier)}`, l.next ? t('{n}/{at} to {tier}', { n: Math.floor(l.notice), at: l.next.at, tier: t(l.next.tier) }) : t('{n} notice', { n: Math.floor(l.notice) })];
  if (l.standing !== null) parts.push(`${t('standing')} ${signed(l.standing)}`);
  if (l.captain) parts.push(`${l.captain.name}, ${l.captain.rest > day + 1e-9 ? t('resting until day {n}', { n: Math.floor(l.captain.rest) + 1 }) : t('hunting you')}`);
  return parts.join(' · ');
}

export function svg(tag: string, attrs: Record<string, string | number>, text = ''): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text) e.textContent = text;
  return e;
}

/** Small line glyphs on a 16 unit grid: a kind of system, and the four things a lane costs. */
const GLYPH: Record<string, string> = {
  // places: each its own silhouette, one outline weight (the map marks use the same paths)
  port: 'M3 3h10v10H3zM6 8h4M8 6v4',
  mining: 'M8 1.5l5.5 3.2v6.6L8 14.5l-5.5-3.2V4.7zM8 5.8l2.4 1.4v1.6L8 10.2 5.6 8.8V7.2z',
  transit: 'M8 2.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM8 7a1 1 0 100 2 1 1 0 000-2z',
  contested: 'M8 1.5l6.5 6.5L8 14.5 1.5 8zM8 5v3.5M8 10.4v.6',
  gate: 'M8 1l7 7-7 7-7-7zM8 4.6L11.4 8 8 11.4 4.6 8z',
  edge: 'M8 1l7 7-7 7-7-7zM8 4.6L11.4 8 8 11.4 4.6 8z',
  home: 'M8 2.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM8 6a2 2 0 100 4 2 2 0 000-4z',
  // what a lane costs and what the ship carries: the same size and weight
  clock: 'M8 2.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM8 5v3.4l2.2 1.4',
  drop: 'M8 2s4.5 4.8 4.5 8A4.5 4.5 0 013.5 10C3.5 6.8 8 2 8 2z',
  gem: 'M5 2.5h6l3 4L8 14 2 6.5zM2 6.5h12M5.6 6.5L8 14l2.4-7.5',
  box: 'M2.5 5L8 2.5 13.5 5v6L8 13.5 2.5 11zM2.5 5L8 7.5 13.5 5M8 7.5v6',
  hull: 'M2.5 2.5h11v6L8 14 2.5 8.5zM5.5 6h5',
  arrow: 'M2 8h11M9 4l4 4-4 4',
};
/** A picture of the kind of system (a port, a mining system, a contested one, a transit), where the build has one: desktop only. */
function kindPic(kind: string): HTMLImageElement | null {
  return matchMedia('(max-height: 520px), (max-width: 600px)').matches ? null : artImg('kind', kind, 'ch-kpic');
}

const PAINTED = new Set(['fluid', 'cyrite', 'supplies']);
function painted(id: string): Element { const el = paint(id); el.classList.add('cg'); return el; }
/** The painted glyph of a system kind (a mask, sized like the line glyphs), else the line glyph. */
function kindIcon(kind: string): Element {
  if (!['port', 'mining', 'contested', 'transit'].includes(kind)) return glyph(kind);
  const el = paint(`kind_${kind}`);
  el.classList.add('cg');
  return el;
}
export function glyph(name: string): SVGElement {
  const e = svg('svg', { viewBox: '0 0 16 16', class: 'cg', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  e.append(svg('path', { d: GLYPH[name] ?? GLYPH.transit! }));
  return e;
}

/** The ship's trouble that is not about the choice: load that costs jump fluid, and a ship run over its rating (it flies on, worse). */
function shipTrouble(j: Journey): string[] {
  const out: string[] = [];
  const fuel = weightFuel(j.carry.levels);
  if (fuel) out.push(t('Heavy · each jump burns {n} more jump fluid', { n: fuel }));
  if (overloaded(j.carry.levels)) out.push(t('Overloaded · slower to turn, run and fire'));
  return out;
}

/** The Wall (what the journey has proved and what is still open) into a details block's three parts: the chart's, and the Course screen's. */
export function fillWall(j: Journey, to: { s: HTMLElement; lead: HTMLElement; list: HTMLElement }): void {
  const set = j.chart.regionSet ?? 'three';
  const v = wallView(j.carry.flags, wallRegion(j.trail.length, viewOf(j.chart, j.at), set), set);
  to.s.textContent = `${t('Evidence')} · ${v.file.found}/${v.file.of}`;
  to.lead.textContent = v.lead;
  to.list.replaceChildren(...v.rows.map(({ item: w, found }) => found
    ? h('li', 'found', '', h('b', '', t(w.name)), h('span', 'tag', t(w.certainty === 'fact' ? 'Fact' : 'Best guess')),
        h('p', '', `${t('What it proves')} · ${t(w.proves)}`), h('p', '', `${t('What it doesn’t')} · ${t(w.not)}`),
        ...(w.says ? [h('p', 'says', `${t('The official line')} · ${t(w.says)}`)] : []),
        ...(v.ties[w.flag]?.length ? [h('p', 'ties', `${t('Goes with')} · ${v.ties[w.flag]!.map((n) => t(n)).join(', ')}`)] : []),
        ...((m) => (m ? [wholeNote(m, t(m.spoken ? 'Read what she said' : 'Read her whole note'))] : []))(memoryOfRow(w.flag)))
    : h('li', 'open', '', h('b', '', t(w.name)), h('p', '', `${t('Still open')} · ${t(w.ask)}`))));
}

/** The stores, one slim row: what the jumps burn, what buys, what the trip eats, what keeps the hull. Low is caution gold, critical red. */
export function storeCells(j: Journey, short: boolean): HTMLElement[] {
  const c = j.carry;
  const cell = (ic: string, k: string, v: string, cls = '', why = '') => { const e = h('span', cls, '', h('span', 'k', '', (PAINTED.has(ic) ? painted(ic) : glyph(ic)), h('span', 'kt', k)), h('b', '', v)); if (why) e.title = why; return e; };
  const tank = short ? (c.fuel < 1 ? 'crit' : 'low') : '';
  const food = c.supplies <= 0 ? 'crit' : c.supplies <= LOW_SUPPLIES ? 'low' : '';
  const hull = c.plates <= 1 ? 'crit' : c.plates <= 2 ? 'low' : '';
  return [
    cell('fluid', t('Jump fluid'), String(Math.floor(c.fuel)), tank, t('Jump fluid: the drive burns it to jump. The ship refines what you mine into the tank first.')),
    cell('cyrite', t('Cyrite'), num(c.cyrite), '', t('Cyrite is your money, for upgrades and ports. What the tank cannot hold stays Cyrite.')),
    cell('supplies', t('Supplies'), String(c.supplies), food, t('Supplies get used up on every jump, for food and repairs. Run out, and a jump costs you a hull plate.')),
    cell('hull', t('Hull'), String(c.plates), hull, t('Hull plates: each is one hit the Wayward can take.')),
  ];
}

export class ChartPanel {
  private off: (() => void) | null = null;
  private sel = 0;
  private opened = 0;
  private fs: Fork[] = [];
  private j: Journey | null = null;
  private onPick: ((id: string) => void) | null = null;
  private onGo: (() => void) | null = null;
  private chips: Chip[] = [];
  /** The stops her read of your route expects (sim/calloway.ts expects). */
  private expected = new Set<string>();
  private watch: ResizeObserver | null = null;

  get open(): boolean {
    return !$('chart').hidden;
  }

  /** What the last system changed, for the strip over the next chart or notice. */
  debrief(chips: Chip[]): void {
    this.chips = chips;
  }

  /** The chart, to plot the next jump. `lines`: what happened on the way here. */
  plot(j: Journey, lines: string[], onPick: (id: string) => void): void {
    this.begin(j, false);
    const s = here(j);
    this.j = j;
    $('ch-k').textContent = [regionName(j.chart, j.at), t('day {n}', { n: Math.floor(j.day) + 1 })].filter(Boolean).join(' · ');
    $('ch-t').textContent = s.name;
    $('ch-s').textContent = s.quiet && !netted(j.chart, s.id) ? t('Quiet') : '';
    $('ch-lh').textContent = t('Choose your next jump');
    this.onPick = onPick;
    this.onGo = null;
    $('ch-go').hidden = true;
    // nearest the gate first: Enter alone keeps the journey moving
    this.fs = forks(j).sort((a, b) => (a.gateAfter ?? 1e9) - (b.gateAfter ?? 1e9) || a.fuel - b.fuel || a.to.y - b.to.y);
    this.sel = 0;
    this.expected = new Set(this.fs.filter((f) => expects(j.chart, j.at, f.to.id, j.hunt.hunch)).map((f) => f.to.id));
    this.renderHead(j);
    ($('ch-alerts') as HTMLElement).replaceChildren(...this.alerts(j).map((a) => h('li', a.hot ? 'hot' : '', a.text)));
    this.renderList();
    this.renderStrip();
    this.draw();
    this.renderIntel(j, lines);
    // opened, Intel comes into view above the strip
    const intel = $('ch-intel') as HTMLDetailsElement;
    intel.ontoggle = () => { if (intel.open) intel.scrollIntoView({ block: 'nearest' }); };
    const jump = $('ch-jump');
    jump.onclick = guarded(this.opened, () => this.pick());
    jump.onpointerdown = (e) => e.stopPropagation();
    this.off = keys((e) => {
      const n = this.fs.length;
      const i = KEY_DIGITS.indexOf(e.code) >= 0 ? KEY_DIGITS.indexOf(e.code) : ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6'].indexOf(e.code);
      if (i >= 0 && i < n) return this.select(i), true;
      if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') { this.move(-1); return true; }
      if (e.code === 'ArrowDown' || e.code === 'ArrowRight' || e.code === 'Tab') { this.move(1); return true; }
      // the keyboard's Enter on the list or the button is the jump; on the Intel summary it opens it
      if (e.code === 'KeyI') { this.intel(); return true; }
      if (e.code === 'KeyW') { const w = $('ch-wall') as HTMLDetailsElement; w.open = !w.open; if (w.open) w.scrollIntoView({ block: 'nearest' }); return true; }
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return (document.activeElement as HTMLElement | null)?.closest('summary') ? false : (this.pick(), true);
      if (e.code === 'Escape') { this.intel(false); return true; }
      return ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyF'].includes(e.code);
    }, ['ArrowUp', 'ArrowDown']);
  }

  /** A notice with one way on: adrift after a wreck, a region lost, or a journey's end. */
  notice(j: Journey, out: Outcome, onGo: () => void): void {
    this.begin(j, true);
    this.j = j;
    const s = here(j);
    const end = out.kind === 'through' || out.kind === 'captured' || out.kind === 'wrecked';
    const rn = regionName(j.chart, j.at);
    $('chart').classList.toggle('alert', out.kind !== 'through');
    $('ch-k').textContent = end ? `${t('Journey ended')} · ${t('day {n}', { n: Math.floor(j.day) + 1 })}`
      : out.kind === 'lost' ? [t('Total loss'), rn].filter(Boolean).join(' · ')
      : [t('Wreck {n} of {of}', { n: j.lost, of: survivalOf(j.survival).voyage.wrecks }), rn].filter(Boolean).join(' · ');
    $('ch-t').textContent = out.kind === 'through' ? t('Through the last gate') : out.kind === 'captured' ? t('Taken by Calloway') : out.kind === 'wrecked' ? t('The Wayward is lost') : out.kind === 'lost' ? t('The region starts again') : `${t('Adrift')} · ${s.name}`;
    const legs = j.legs.filter((l) => l.ended === 'jumped').length;
    $('ch-s').textContent = end
      ? [plural(legs, '{n} jump', '{n} jumps'), days(Math.round(j.day)), plural(j.wrecks, '{n} wreck', '{n} wrecks'), plural(j.hunt.caught, 'Calloway caught you once', 'Calloway caught you {n} times'), `${t('score')} ${num(j.score)}`].join(' · ')
      : out.kind === 'lost' ? t('Too many wrecks in this region · restart the region')
      : t('She flies again from here, a day later. A share of the stores gone.');
    this.onPick = null;
    this.onGo = onGo;
    this.fs = [];
    const go = $('ch-go');
    go.hidden = false;
    go.textContent = t(end ? 'New journey' : out.kind === 'lost' ? 'Restart this region' : 'Fly on');
    go.onclick = guarded(this.opened, () => this.go());
    go.onpointerdown = (e) => e.stopPropagation();
    $('ch-gate').hidden = true;
    $('ch-back').hidden = true;
    ($('ch-alerts') as HTMLElement).replaceChildren();
    $('ch-res').replaceChildren(...this.resCells(j));
    this.renderIntel(j, out.lines);
    ($('ch-intel') as HTMLDetailsElement).open = true;
    if (end) {
      // the journey, system by system
      $('ch-list').replaceChildren(...j.legs.map((l, i) => h('div', `ch-leg${l.ended === 'destroyed' ? ' wreck' : ''}`, '',
        h('span', 'k', String(i + 1).padStart(2, '0')), h('b', '', l.name),
        h('span', 'pl-note', `${t(l.ended === 'destroyed' ? 'Wrecked' : 'Jumped')} · ${Math.floor(l.time / 60)}:${String(l.time % 60).padStart(2, '0')} · ${l.fuelIn === undefined ? `Cyrite ${l.cyriteIn}→${l.cyriteOut}` : `${t('Jump fluid')} ${Math.floor(l.fuelIn)}→${Math.floor(l.fuelOut ?? 0)}`}${l.calloway ? ' · Calloway' : ''}`))));
    } else if (out.kind === 'adrift') {
      // the rule, where the player is looking: the last wreck here is a total loss
      const left = survivalOf(j.survival).voyage.wrecks - j.lost;
      $('ch-list').replaceChildren(h('p', 'ch-rule', left > 1 ? t('Wrecks left in this region · {n}', { n: left }) : t('The next wreck in this region will end the journey · restart the region to continue')));
    } else $('ch-list').replaceChildren();
    this.draw();
    this.off = keys((e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return this.go(), true;
      return ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Escape'].includes(e.code);
    });
  }

  close(): void {
    this.off?.();
    this.off = null;
    this.watch?.disconnect();
    this.watch = null;
    $('chart').hidden = true;
    $('chart').classList.remove('alert');
    $('chart').querySelector('.chartp')?.classList.remove('notice');
  }

  padInput(p: PadEdges): void {
    if (!this.open || performance.now() - this.opened < GUARD) return;
    if (this.onGo) { if (p.a) this.go(); return; }
    if (p.up || p.left) this.move(-1);
    else if (p.down || p.right) this.move(1);
    else if (p.a) this.pick();
    else if (p.b) this.intel(false);
    else if (p.x) this.intel();
  }

  private begin(j: Journey, notice: boolean): void {
    this.close();
    this.opened = performance.now();
    $('chart').querySelector('.chartp')?.classList.toggle('notice', notice);
    ($('ch-intel') as HTMLDetailsElement).open = false;
    $('chart').hidden = false;
    // the map is drawn in pixels: draw again when its box changes (a phone turning, a window resized)
    const map = $('ch-map');
    if (typeof ResizeObserver !== 'undefined') {
      let first = true;
      this.watch = new ResizeObserver(() => { if (first) { first = false; return; } if (this.j) this.draw(); });
      this.watch.observe(map);
    }
    this.j = j;
  }

  private go(): void {
    const fn = this.onGo;
    this.close();
    fn?.();
  }

  /** Take the selected lane. */
  private pick(): void {
    const f = this.fs[this.sel], fn = this.onPick;
    if (!f || !fn) return;
    this.close();
    fn(f.to.id);
  }

  /** Preview a lane: the list, the map and the strip follow; nothing is committed. */
  private select(i: number): void {
    if (i < 0 || i >= this.fs.length) return;
    this.sel = i;
    this.syncList();
    this.renderStrip();
    this.draw();
  }

  private move(d: number): void {
    const n = this.fs.length;
    if (n) this.select((this.sel + d + n) % n);
  }

  private intel(open?: boolean): void {
    const d = $('ch-intel') as HTMLDetailsElement;
    d.open = open ?? !d.open;
  }

  private syncList(): void {
    $('ch-list').querySelectorAll<HTMLElement>('.ch-opt').forEach((b, i) => {
      b.classList.toggle('sel', i === this.sel);
      b.setAttribute('aria-checked', String(i === this.sel));
      b.tabIndex = i === this.sel ? 0 : -1;
    });
  }

  /** The stores, one slim row (see `storeCells`). The tank is short when even the cheapest lane shown costs more than it holds. */
  private resCells(j: Journey): HTMLElement[] {
    return storeCells(j, this.fs.length ? Math.min(...this.fs.map((f) => f.short)) > 0 : false);
  }

  private renderHead(j: Journey): void {
    $('ch-res').replaceChildren(...this.resCells(j));
    // the region's painted banner, faint behind the header, and its gate beside the goal
    const slug = regionSlug(regionDef(j.chart, viewOf(j.chart, j.at))?.name ?? ''), back = $('ch-back'), banner = artUrl('region', slug);
    back.hidden = !banner;
    back.style.backgroundImage = banner ? `url("${banner}")` : '';
    const g = gateProgress(j), el = $('ch-gate');
    if (g.left === null || g.left <= 0) { el.hidden = true; return; }
    el.hidden = false;
    const total = g.total ?? g.left, done = Math.max(0, Math.min(1, 1 - g.left / Math.max(1, total)));
    const bar = h('div', 'ch-bar', '', h('i'));
    (bar.firstElementChild as HTMLElement).style.width = `${(done * 100).toFixed(1)}%`;
    bar.style.setProperty('--step', `${100 / Math.max(1, total)}%`);
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', String(total));
    bar.setAttribute('aria-valuenow', String(Math.max(0, total - g.left)));
    // the story line is for the way in to a region; later charts are about the choice
    const why = done === 0 ? WHYS[longIndex(j.chart, viewOf(j.chart, j.at))] : undefined;
    el.replaceChildren(...[artImg('gate', slug, 'ch-gpic')].filter((x): x is HTMLImageElement => !!x), h('span', 'k', `${t('Goal')} · ${g.gate.name}`), bar, h('b', 'n', plural(g.left, '{n} jump', '{n} jumps')), ...(why ? [h('p', 'ch-quest', t(why))] : []));
  }

  /**
   * What needs the eye beside the stores: only a threat, in a few words. Supplies, fluid and hull show in the stores
   * strip, so they are not said twice.
   */
  private alerts(j: Journey): Array<{ text: string; hot?: boolean }> {
    const out: Array<{ text: string; hot?: boolean }> = [];
    if (netted(j.chart, j.at)) out.push({ text: t('Custody holds this system'), hot: true });
    const gap = behind(j.hunt, j.trail);
    if (j.trail.length > 1 && gap <= 1) out.push({ text: gap === 0 ? t('Calloway is here') : t('Calloway one jump behind'), hot: true });
    return out.slice(0, 2);
  }

  private renderList(): void {
    const list = $('ch-list');
    // heat is shown where it tells the lanes apart; where it is the same on all of them it says nothing
    const heatTells = new Set(this.fs.map((f) => f.heat)).size > 1;
    list.replaceChildren(...this.fs.map((f, i) => {
      const s = f.to;
      const left = f.atGate ? t('The gate') : f.gateAfter === null ? '' : plural(f.gateAfter, '{n} jump to goal', '{n} jumps to goal');
      // one stats line: days, fluid (gold when the tank is short), the way to the goal, and where the Wanted level goes
      const stat = (cls: string, text: string) => h('span', cls, text);
      const b = h('button', `ch-opt ${f.stance}${i === this.sel ? ' sel' : ''}`, '',
        h('div', 'ch-o1', '', h('kbd', '', String(i + 1)), kindPic(s.kind) ?? kindIcon(s.kind), h('b', '', s.name), h('span', `chip d${f.danger}`, t(STANCE_WORD[f.stance])), ...(this.expected.has(s.id) ? [h('span', 'chip her', t('Calloway may expect this'))] : [])),
        h('div', 'ch-o2', '',
          stat('', days(f.days)),
          stat(f.short ? 'short' : '', `${f.fuel} ${t('fluid')}`),
          ...(f.thin ? [stat('short', `${f.supplies} ${t('supplies')}`)] : []),
          ...(left ? [stat('', left)] : []),
          ...(heatTells && f.heat >= 2 ? [stat('heat', t(HEAT_WORD[f.heat]!))] : [])),
        h('p', `ch-say${f.danger === 2 || f.netted || f.shadow ? ' hot' : ''}`, f.say),
      ) as HTMLButtonElement;
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(i === this.sel));
      b.tabIndex = i === this.sel ? 0 : -1;
      b.onclick = guarded(this.opened, () => this.select(i));
      b.onpointerdown = (e) => e.stopPropagation();
      return b;
    }));
  }

  /**
   * The strip: the selected lane, what it takes, and the one action. A shortage of jump fluid is said here once, with
   * the amount: the course can still be plotted (the jump itself waits at the Jump Gate for a full tank, so the fluid
   * is mined and refined on the way), and the button says so rather than looking like a jump now.
   */
  private renderStrip(): void {
    const f = this.fs[this.sel], jump = $('ch-jump') as HTMLButtonElement, sum = $('ch-sum'), why = $('ch-why');
    if (!f) { sum.replaceChildren(); jump.disabled = true; why.hidden = true; return; }
    // the selected lane, by name; what it takes is on its card and in the button
    sum.replaceChildren(h('div', 'nm', '', h('span', 'k', `${t(KIND_WORD[f.to.kind])} · ${t(STANCE_WORD[f.stance])}`), h('b', '', f.to.name)));
    jump.disabled = false;
    jump.classList.toggle('short', f.short > 0);
    jump.textContent = f.short > 0 ? t('Plot course to {name}', { name: f.to.name }) : t('Jump to {name}', { name: f.to.name });
    why.hidden = f.short <= 0;
    why.textContent = f.short > 0 ? t('Needs {n} more fluid', { n: f.short }) : '';
  }

  /** The Wall: what the file holds, what each piece proves and does not, and the lead. */
  private renderWall(j: Journey): void {
    fillWall(j, { s: $('ch-wall-s'), lead: $('ch-wall-lead'), list: $('ch-wall-l') });
  }

  /** Intel: the rest of what the chart knows. */
  private renderIntel(j: Journey, lines: string[]): void {
    const c = j.carry, ago = Math.max(0, Math.floor(j.day - j.hunt.seenDay));
    const seen = j.trail[j.hunt.seenIdx];
    const gap = Math.max(0, j.trail.length - 1 - j.hunt.seenIdx);
    const netN = j.chart.seenNet.length;
    // what the last system changed as chips, then the first two lines; the rest sit behind a tap
    const evidence = lines[0]?.startsWith(t('Evidence')) ? 3 : 2;
    const shown = lines.slice(0, evidence), rest = lines.slice(evidence);
    $('ch-news').replaceChildren(...shown.map((l) => h('li', '', t(l))));
    $('ch-more').hidden = !rest.length;
    ($('ch-more') as HTMLDetailsElement).open = false;
    $('ch-more-s').textContent = plural(rest.length, '{n} more line', '{n} more lines');
    $('ch-more-l').replaceChildren(...rest.map((l) => h('li', '', t(l))));
    $('ch-chips').replaceChildren(...this.chips.map((ch) => {
      const label = ch.key === 'day' ? days(Math.abs(ch.d)) : `${t(CHIP_WORD[ch.key])} ${num(Math.abs(ch.d))}`;
      return h('span', `ch-chip ${ch.key === 'day' ? 'day' : ch.d > 0 ? 'up' : 'down'}`, '', ch.key === 'day' ? null : h('i', '', ch.d > 0 ? '▲' : '▼'), h('b', '', label));
    }));
    const notes = this.chips.length + lines.length;
    $('ch-intel-s').textContent = notes ? `${t('Intel')} · ${plural(notes, '{n} note', '{n} notes')}` : t('Intel');
    this.chips = [];
    const file = fileCount(c.flags, j.chart.regionSet ?? 'three');
    this.renderWall(j);
    // the factions on the move, by name, for the systems this region shows
    const view = viewOf(j.chart, j.at), moving = regionSystems(j.chart, view).flatMap((s) => [
      fleetAt(j.chart, s.id) ? `${t('Drift fleet')} · ${s.name}` : '', threnAt(j.chart, s.id) >= THREN_ABOUT ? `Thren · ${s.name}` : '', raided(j.chart, s.id) ? `${t('raided')} · ${s.name}` : '',
    ]).filter(Boolean);
    $('ch-stat').replaceChildren(
      h('p', 'ch-act', actLine(act(j)), h('span', 'ch-filec', t('Evidence {n}/{of}', { n: file.found, of: file.of }))),
      ...regionAsks(j.chart, j.at),
      ...shipTrouble(j).map((l) => h('p', 'ch-warn', l)),
      h('p', 'ch-goal', `${t('Goal')} · ${t('Reach {name}', { name: goalOf(j.chart, j.at).name })}`),
      h('p', 'ch-hunt', j.trail.length < 2
        ? `Calloway · ${t('Not on your trail yet')}`
        : `Calloway · ${t('last seen {where}', { where: seen ? sysById(j.chart, seen).name : t('unknown') })}, ${ago ? plural(ago, '{n} day ago', '{n} days ago') : t('today')} · ${gap === 0 ? t('in this system') : plural(gap, 'About {n} jump behind', 'About {n} jumps behind')}`),
      ...fileLines(j.calloway, j.hunt.hunch).map((l) => h('p', 'ch-file', t(l))),
      h('p', 'ch-netl', `${t('Custody')} · ${plural(netN, '{n} system', '{n} systems')} · ${t('as of day {n}', { n: Math.floor(j.chart.seenDay) + 1 })}`),
      ...(moving.length ? [h('p', 'ch-netl', moving.join(' · '))] : []),
      ...readout(j.notice, c.standing).map((l) => h('p', `ch-notice t-${l.tier}`, noticeText(l, j.day))),
    );
  }

  /**
   * The map: the region ahead as it really is. Columns run left to right from here to the gate, each system where the
   * simulation has it, and the lanes between them are the real ones, so the way on reads as a connected net you
   * cross. The lanes out of here carry the weight (coloured by how hard their far end is, the selected one solid);
   * the systems you could reach by taking that lane are drawn a little brighter than the rest.
   */
  private draw(): void {
    const j = this.j;
    if (!j) return;
    const map = $('ch-map') as unknown as SVGSVGElement;
    const box = map.getBoundingClientRect();
    const W = Math.round(box.width) || FALLBACK.w, H = Math.round(box.height) || FALLBACK.h;
    map.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const c = j.chart, at = j.at, me = sysById(c, at), goal = goalOf(c, at);
    const fs = this.fs, sel = this.fs[this.sel];
    const kids: SVGElement[] = [];
    // the backdrop: a fine grid, faint dust
    for (let x = 60; x < W; x += 60) kids.push(svg('line', { x1: x, y1: 0, x2: x, y2: H, class: 'ch-grid' }));
    for (let y = 60; y < H; y += 60) kids.push(svg('line', { x1: 0, y1: y, x2: W, y2: y, class: 'ch-grid' }));
    for (let i = 0; i < 46; i++) kids.push(svg('circle', { cx: (hash01(`${at}x${i}`) * W).toFixed(1), cy: (hash01(`${at}y${i}`) * H).toFixed(1), r: (0.5 + hash01(`${at}r${i}`) * 0.9).toFixed(2), class: 'ch-dust', opacity: (0.15 + hash01(`${at}o${i}`) * 0.35).toFixed(2) }));
    const rn = regionName(c, at);
    if (rn && H >= 260) kids.push(svg('text', { x: W / 2, y: H - 14, 'text-anchor': 'middle', class: 'ch-region' }, rn));
    // the systems ahead: forward along the lanes from here, up to the gate
    const ahead = new Set<string>([at]);
    for (let frontier = [at]; frontier.length;) {
      const next: string[] = [];
      for (const id of frontier) {
        const from = sysById(c, id);
        for (const { to } of lanesFrom(c, id)) if (to.col > from.col && to.col <= goal.col && !ahead.has(to.id)) { ahead.add(to.id); next.push(to.id); }
      }
      frontier = next;
    }
    const nodes = [...ahead].map((id) => sysById(c, id));
    // from a system, the ones reached by going on from it (for the selected lane's share of the net)
    const reach = new Set<string>();
    if (sel) {
      reach.add(sel.to.id);
      for (let frontier = [sel.to.id]; frontier.length;) {
        const next: string[] = [];
        for (const id of frontier) for (const { to } of lanesFrom(c, id)) if (ahead.has(to.id) && to.col > sysById(c, id).col && !reach.has(to.id)) { reach.add(to.id); next.push(to.id); }
        frontier = next;
      }
    }
    // columns: the first step is the widest, the rest share what is left
    const cols = [...new Set(nodes.map((n) => n.col))].sort((a, b) => a - b);
    const padX = 40, padTop = 34, padBot = 40;
    const weights = cols.slice(1).map((_, i) => (i === 0 ? (W < 520 ? 2.4 : 1.7) : 1));
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    const xs = new Map<number, number>();
    let acc = 0;
    cols.forEach((col, i) => { xs.set(col, padX + ((W - padX * 2) * acc) / total); if (i < weights.length) acc += weights[i]!; });
    const px = (n: StarSystem) => xs.get(n.col)!;
    // the network fills the box: the heights the simulation gives are stretched to the lowest and highest system drawn
    const mid = nodes.filter((n) => n.id !== at && n.id !== goal.id).map((n) => n.y);
    const lo = Math.min(...mid), span = Math.max(...mid) - lo;
    const yn = (n: StarSystem) => (span > 0.08 ? (n.y - lo) / span : 0.5);
    // the lanes out are the choice: keep their systems apart so their names never sit on each other
    const yOf = new Map<string, number>();
    const outs = fs.map((f) => f.to).filter((n) => n.id !== goal.id).sort((a, b) => a.y - b.y);
    const gap = Math.min(56, (H - padTop - padBot) / Math.max(1, outs.length));
    outs.forEach((n, i) => { const y0 = padTop + yn(n) * (H - padTop - padBot); yOf.set(n.id, i && y0 < yOf.get(outs[i - 1]!.id)! + gap ? yOf.get(outs[i - 1]!.id)! + gap : y0); });
    const over = Math.max(0, Math.max(0, ...[...yOf.values()]) - (H - padBot));
    if (over) for (const [id, y] of yOf) yOf.set(id, y - over);
    const py = (n: StarSystem) => (n.id === at || n.id === goal.id ? H / 2 : yOf.get(n.id) ?? padTop + yn(n) * (H - padTop - padBot));
    const danger = ['teal', 'caution', 'red'] as const;
    const live = new Map(fs.map((f, i) => [f.to.id, i]));
    // the lanes: the net faint, the selected lane's share a little brighter, the lanes out of here lit
    const lanes = c.routes.filter((r) => ahead.has(r.a) && ahead.has(r.b)).map((r) => {
      let a = sysById(c, r.a), b = sysById(c, r.b);
      if (a.col > b.col) [a, b] = [b, a];
      return { a, b };
    }).filter(({ a, b }) => a.col < b.col);
    const rank = ({ a, b }: { a: StarSystem; b: StarSystem }) => (a.id === at ? 2 : reach.has(a.id) && reach.has(b.id) ? 1 : 0);
    let pill: { x: number; y: number; n: number; short: boolean } | null = null;
    for (const l of lanes.sort((x, y) => rank(x) - rank(y))) {
      const f = l.a.id === at ? fs[live.get(l.b.id) ?? -1] : undefined, out = !!f;
      const isSel = !!f && f === sel;
      const cv = curve(px(l.a), py(l.a), px(l.b), py(l.b), l.a.id + l.b.id, out ? 0.14 : 0.2);
      const cls = out ? `ch-lane ${f ? danger[f.danger] : 'teal'}${isSel ? ' sel' : ''}${f && f.short > 0 ? ' short' : ''}` : `ch-net-lane${reach.has(l.a.id) && reach.has(l.b.id) ? ' on' : ''}`;
      if (isSel) kids.push(svg('path', { d: cv.d, class: `ch-lane-under ${f ? danger[f.danger] : 'teal'}` }));
      kids.push(svg('path', { d: cv.d, class: cls }));
      if (isSel && f) pill = { x: cv.mx, y: cv.my, n: f.fuel, short: f.short > 0 };
    }
    if (pill) {
      const txt = String(pill.n), w = txt.length * 8 + 16;
      kids.push(svg('g', { class: `ch-cost sel${pill.short ? ' short' : ''}` }, ''));
      const g = kids[kids.length - 1]!;
      g.append(svg('rect', { x: pill.x - w / 2, y: pill.y - 10, width: w, height: 20, rx: 10 }), svg('text', { x: pill.x, y: pill.y + 4, 'text-anchor': 'middle' }, txt));
    }
    // the systems: one outline weight for every marker; the kind is the shape, the danger is the colour
    const solids: Array<{ x: number; y: number; r: number }> = [];
    const labels: Array<{ g: SVGElement; x: number; y: number; r: number; up: boolean }> = [];
    const mark = (n: StarSystem, role: 'here' | 'gate' | 'out' | 'net', idx?: number) => {
      const f = idx === undefined ? undefined : fs[idx], isSel = !!f && f === sel, x = px(n), y = py(n);
      const g = svg('g', { class: `ch-s${role === 'out' ? ' out' : ''}${isSel ? ' sel' : ''}${role === 'here' ? ' here' : ''}${role === 'gate' ? ' gate' : ''}${c.seenNet.includes(n.id) ? ' net' : ''}` });
      const r = role === 'net' ? 3.2 : role === 'out' ? 10 : 11;
      const calm = (n.kind === 'contested' || n.kind === 'edge') && !f?.danger;
      const col = role === 'here' ? INK.white : role === 'gate' ? INK.teal : role === 'out' ? (calm ? ANOMALY : INK[danger[f?.danger ?? 0]]) : c.seenNet.includes(n.id) ? INK.red : INK.dust;
      solids.push({ x, y, r: r + 3 });
      if (role !== 'net' && f?.netted) g.append(svg('circle', { cx: x, cy: y, r: r + 9, class: 'ch-net' }));
      if (role === 'net' && c.seenNet.includes(n.id)) g.append(svg('circle', { cx: x, cy: y, r: 7, class: 'ch-net' }));
      if (f && f.to.quiet && !f.netted) g.append(svg('circle', { cx: x, cy: y, r: r + 7, class: 'ch-quiet' }));
      if (role === 'net') g.append(svg('circle', { cx: x, cy: y, r, class: `ch-node small${reach.has(n.id) ? ' on' : ''}`, stroke: col, fill: `${col}22` }));
      else {
        const shape = role === 'here' ? 'home' : role === 'gate' ? 'gate' : n.kind;
        const s = ((role === 'gate' ? r + 3 : r) * 2 + 4) / 16;
        g.append(svg('path', { d: GLYPH[shape] ?? GLYPH.transit!, transform: `translate(${x - 8 * s} ${y - 8 * s}) scale(${s})`, class: 'ch-node', stroke: col, fill: `${col}26`, 'vector-effect': 'non-scaling-stroke' }));
      }
      if (f?.danger === 2) g.append(svg('path', { d: `M${x - r - 7} ${y - r - 13}l6 10.5h-12z`, class: 'ch-hostile' }));
      if (f?.shadow) g.append(svg('path', { d: `M${x + r + 6} ${y + r - 3}l5 5l-5 5l-5-5z`, class: 'ch-cal' }));
      // the number is the one on the card and on the key, always at the node's top right
      if (idx !== undefined && role !== 'net') {
        g.append(svg('circle', { cx: x + r + 3, cy: y - r - 3, r: 7.5, class: 'ch-num' }), svg('text', { x: x + r + 3, y: y - r + 0.6, 'text-anchor': 'middle', class: 'ch-numt' }, String(idx + 1)));
        solids.push({ x: x + r + 3, y: y - r - 3, r: 9 });
      }
      if (isSel) g.append(svg('circle', { cx: x, cy: y, r: r + 7, class: 'ch-ring' }));
      if (role === 'here') g.append(svg('circle', { cx: x, cy: y, r: r + 6, class: 'ch-ring here' }));
      if (role !== 'net') {
        const tag = role === 'here' ? t('Here') : role === 'gate' ? t(n.kind === 'edge' ? 'The last gate' : 'Goal') : '';
        // a name, with the tag under it; the days only for the lane that is selected. It is placed (and kept inside the
        // box and clear of every node) once it is in the page and can be measured.
        const lab = svg('g', { class: 'ch-lab' });
        lab.append(svg('text', { x: 0, y: 0, 'text-anchor': 'middle', class: 'ch-name' }, n.name));
        if (tag) {
          const tw = tag.length * 7 + 8;
          lab.append(svg('rect', { x: -tw / 2, y: 5, width: tw, height: 12, rx: 1.5, class: `ch-tagb ${role}` }), svg('text', { x: 0, y: 14, 'text-anchor': 'middle', class: 'ch-tagm' }, tag));
        } else if (f && isSel) lab.append(svg('text', { x: 0, y: 14, 'text-anchor': 'middle', class: 'ch-sub' }, days(f.days)));
        g.append(lab);
        // a lane out above the middle names itself above, so the names of the lanes do not sit on each other
        labels.push({ g: lab, x, y, r, up: role === 'out' && y < H / 2 - 4 });
      }
      if (idx !== undefined && this.onPick) {
        g.append(svg('circle', { cx: x, cy: y, r: 24, fill: 'transparent' }));
        g.addEventListener('click', guarded(this.opened, () => this.select(idx)) as EventListener);
        g.addEventListener('pointerdown', (e) => e.stopPropagation());
      }
      kids.push(g);
    };
    for (const n of nodes) if (n.id !== at && n.id !== goal.id && !live.has(n.id)) mark(n, 'net');
    for (const n of nodes) { const i = live.get(n.id); if (i !== undefined && n.id !== goal.id) mark(n, 'out', i); }
    if (goal.id !== at) mark(goal, 'gate', live.get(goal.id));
    mark(me, 'here');
    map.replaceChildren(...kids);
    placeLabels(labels, solids, W, H);
  }
}

/** Put each name on the side of its node that is free: inside the box (12px margin) and clear of every node and of the other names. */
export function placeLabels(labels: Array<{ g: SVGElement; x: number; y: number; r: number; up: boolean }>, solids: Array<{ x: number; y: number; r: number }>, W: number, H: number): void {
  const M = 12, taken: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  const hits = (b: { x0: number; y0: number; x1: number; y1: number }) =>
    solids.some((s) => s.x > b.x0 - s.r && s.x < b.x1 + s.r && s.y > b.y0 - s.r && s.y < b.y1 + s.r) || taken.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  for (const l of labels) {
    const bb = (l.g as unknown as SVGGraphicsElement).getBBox();
    const w = bb.width, top = bb.y, bot = bb.y + bb.height;
    const x = Math.max(M + w / 2, Math.min(W - M - w / 2, l.x));
    // the own node is a solid too: the name starts just clear of it
    const down = l.y + l.r + 6 - top, up = l.y - l.r - 10 - bot;
    const tries = l.up ? [up, down] : [down, up];
    let ty = tries[0]!;
    const box = (v: number) => ({ x0: x - w / 2, x1: x + w / 2, y0: v + top, y1: v + bot });
    for (const v of tries) if (v + top >= 4 && v + bot <= H - 4 && !hits(box(v))) { ty = v; break; }
    ty = Math.max(4 - top, Math.min(H - 4 - bot, ty));
    taken.push(box(ty));
    l.g.setAttribute('transform', `translate(${x.toFixed(1)} ${ty.toFixed(1)})`);
  }
}
