import { LOG } from '../content/papers';
import { FEEL } from '../sim/budgets';
import { FOLLOW_AT, MOD_SLOT, PART_SYSTEM, WAY, bump, freeLevels, isWay, markId, markOfWay, waysOf, type PartSystem } from '../content/parts';
import { UPGRADE } from '../content/upgrades';
import { NODE, STOCK, TAB_ORDER, TABS, WEB, type Budget, type Tab, type WebNode } from '../content/web';
import { blockOf, budgets, cost, limitOf, maxLevel, nodeName, nodeText, quickPicks, roleOf, type Block, type PickRole } from '../sim/bay';
import type { Advice } from '../sim/advice';
import { felt, identity, upgradeFigures, type Fig } from '../sim/build';
import { becomes, closedBy, closes, fork, forkOf, forks, growth, milestones, pairsOf, type Milestone, type Slot } from '../sim/choices';
import { MARK_GLYPH, MARK_WORD, tabMark, worn, type Mark } from '../sim/papers';
import { profileOf } from '../sim/profile';
import { stepOf } from '../sim/tutor';
import { startHere } from '../sim/firstdock';
import { coach, uncoach } from './coach';
import type { World } from '../sim/world';
import { $, GUARD, h, keys, type PadEdges } from './dom';
import { icon, nodeIcon, paint } from './icons';
import { artImg, artUrl } from './art';
import { opsOf, opsText } from './ops';
import { tick } from './tick';
import { lifters, tradeoff } from '../sim/tradeoff';
import { num, t } from '../i18n';

// ── the refit bay ─────────────────────────────────────────────────────────
// Where the ship is built. Two ways in, for two kinds of player:
//
//   Suggested · the default: three modules that suit the ship as it is, as
//               big cards, one tap (or 1 2 3) to fit. Nothing to plan.
//   the tabs  · for whoever wants to build: each part of the ship as a small
//               web, left to right by tier (fitted amber, ready teal with its
//               price, the rest dimmed), and an inspector on the right.
//   a choice  · the Story's forks (sim/choices.ts): at level 2 and level 4
//               a system opens one mod of three or four. The tab's column says
//               so, and opens the mods side by side as cards: what each does,
//               what it grows into at level 5, what the ship becomes. Taking one
//               asks once more (it closes the others for the journey), then
//               the others close in front of you. A Mark shows the road ahead.
//
//   a way     · every level of a Mark is taken one of two or three ways
//               (content/parts.ts WAYS: "Harder hits", "Faster fire"): the
//               Mark opens them as cards, like a fork, but nothing closes.
//               The Arcade deals a way on its card instead.
//
// The player sees levels, never Mk or numerals, and no rows of figures on a
// card: a part's two lines say what it gives and takes (owner, 26 December
// 2026). The figures are in the inspector, for whoever wants them.
//
// In the Arcade mode only the suggestions are open ("Pick one"): the tabs are
// shown, locked, as what the Story mode has. Same screen, nothing to explore.
//
// Along the bottom, the ship's three budgets. The world waits while the bay
// is open. In the Story mode the yard's work (its modules, the frame, the
// core's last level) is fitted only at a port, for chits as well as Krail.
//
// Keys: Q E (or Tab) change view, arrows move, Enter fits, 1 2 3 fit a
// suggestion, Esc or B launches. A pad: bumpers, stick, A, B. Touch: tap.

type View = 'picks' | Tab;
/** What the Arcade's three cards are called: a gun, a defence, a part of the ship. */
const ROLE_NAME: Record<PickRole, string> = { weapons: 'Weapons', defence: 'Defence', ship: 'Ship' };

const TAB_ICON: Record<View, string> = {
  picks: 'tab_picks', guns: 'tab_guns', ordnance: 'tab_ordnance', drive: 'tab_drive', defence: 'tab_defence', hull: 'tab_hull', rig: 'tab_rig', signals: 'tab_signals',
};

/**
 * The ship in the bay is the painted Wayward of the title art (src/assets/wayward-menu-background.webp,
 * 1735 × 906): her middle and size in the picture, so the bay can fit her to the room it has,
 * and where each part of the ship is on her, for the rings. Signals is the mast, Defence the turrets.
 */
const ART = { w: 1735, h: 906, cx: 952, cy: 580, sw: 985, sh: 440 };
const ZONE_AT: Partial<Record<Tab, readonly [number, number]>> = {
  guns: [1415, 735], ordnance: [945, 622], drive: [737, 600], defence: [963, 433], hull: [1090, 615],
  rig: [1230, 560], signals: [777, 367],
};

/** Why a module cannot be fitted, in a few words. */
const WHY: Record<Block, string> = {
  full: 'Fully fitted',
  mode: 'Not in this mode',
  locked: 'Locked · unlock it between runs',
  tech: 'Destroy her capital ship first',
  path: 'Fit the one before it first',
  needs: 'Needs more of its system, or a rival is fitted',
  yard: 'Fitted only at a port',
  krail: 'Not enough Cyrite',
};
/** The three figures beside the Load gauge: what the ship feels, which the one load sets (sim/budgets.ts). */
type BarKey = 'mass' | 'power' | 'heat';
const BUDGET_WORD: Record<BarKey, string> = { power: 'Top speed', mass: 'Acceleration', heat: 'Cooldown' };
/** What running past the rating costs (sim/budgets.ts). */
const OVER_WORD = 'Past the Load rating: slower off the mark, at the top and to fire';
/** The felt stat a load sets, in `felt()` (sim/build.ts), and which way is better. */
const FELT: Record<BarKey, { key: 'accel' | 'speed' | 'cooldown'; lower: boolean; unit: string; abs: 'accelAbs' | 'speedAbs' | 'cooldownAbs'; dp: number }> = {
  mass: { key: 'accel', lower: false, unit: 'm/s²', abs: 'accelAbs', dp: 0 },
  power: { key: 'speed', lower: false, unit: 'm/s', abs: 'speedAbs', dp: 0 },
  heat: { key: 'cooldown', lower: true, unit: 's', abs: 'cooldownAbs', dp: 2 },
};

const nameOf = (id: string) => t(nodeName(id));
const textOf = (id: string, lv: number) => t(nodeText(id, lv));

/** The price of the next level, in Cyrite. */
const priceOf = (w: World, id: string): number => cost(id, (w.levels[id] ?? 0) + 1, !w.bk, w.levels);
/** A part's place in the web: a way stands where its Mark does. */
const nodeOf = (id: string): WebNode | undefined => NODE[id] ?? (isWay(id) ? NODE[markOfWay(id)] : undefined);
/** A Mark's ways as cards, each standing where the Mark does. */
const wayNodes = (sys: PartSystem): WebNode[] => waysOf(sys).map((y) => ({ ...NODE[markId(sys)]!, id: y.id }));
/** "harder hits, faster fire or longer reach": a Mark's ways in a line. */
const wayList = (sys: PartSystem): string => {
  const names = waysOf(sys).map((y) => t(y.name).toLowerCase());
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} ${t('or')} ${names[names.length - 1]}` : names.join('');
};
/** What a Mark's card says before its way is chosen. */
const howText = (sys: PartSystem): string => t('Choose how: {ways}.', { ways: wayList(sys) });
/** The ways a Mark's levels went, in a line ("Harder hits ×2 · Faster fire"), or null before any. */
function takenWays(w: World, sys: PartSystem): string | null {
  const parts = waysOf(sys).filter((y) => (w.levels[y.id] ?? 0) > 0).map((y) => `${t(y.name)}${(w.levels[y.id] ?? 0) > 1 ? ` ×${w.levels[y.id]}` : ''}`);
  const free = freeLevels(w.levels, sys);
  if (free) parts.push(`${t('All-round')}${free > 1 ? ` ×${free}` : ''}`);
  return parts.length ? parts.join(' · ') : null;
}

/** Does this node's ladder go on for ever here (the Story's stat upgrades and balance parts)? Its level reads "Level 7", with no top. */
const endlessIn = (w: World, id: string): boolean => limitOf(id, !w.bk) === Infinity;

/** A Mark of a system (content/parts.ts), not a mod: one ladder of levels. */
const isMark = (id: string): boolean => id.startsWith('mk_') && !!PART_SYSTEM[id];
/** A level as the bay writes it: "Level 2", "Level 2 of 3", or Not fitted. */
const levelWord = (w: World, id: string, lv: number): string =>
  !lv && isMark(id) ? t('Not fitted') : isMark(id) || endlessIn(w, id) ? t('Level {n}', { n: lv }) : t('Level {n} of {m}', { n: lv, m: maxLevel(id) });
/** A tab's nodes in this mode: the Story's tabs leave out the Arcade's own mods (and the Arcade shows no tabs). */
const tabNodes = (w: World, tab: Tab): WebNode[] => WEB.filter((n) => n.tab === tab && (isArcade(w) ? !n.story : !UPGRADE[n.id]?.arcade));

/** A mod (content/parts.ts): one of a fork's three or four, taken once, closing the others. */
const isMod = (id: string): boolean => !!MOD_SLOT[id];
/** A Mark's level inside a line: "level 2". */
const lvl = (n: number): string => t('level {n}', { n });
/** The same at the start of a line: "Level 2". */
const Lvl = (n: number): string => t('Level {n}', { n });
/** The marks beside a milestone: a choice, a pairing, a mod that grows. */
const STEP_GLYPH: Record<Milestone['kind'], string> = { choose: '◆', pair: '+', grow: '★' };

/** A choice still to make in the Story: taking this mod closes others, so it asks twice (sim/choices.ts). */
const asks = (w: World, id: string): boolean => !isArcade(w) && closes(id, w.levels, false).length > 0;

/** Why a part cannot be fitted, naming what it waits on where it can: the mod taken in its place, or the Mark it needs. */
function whyWord(w: World, id: string, why: Block): string {
  if (why === 'path' || why === 'needs') {
    const taken = closedBy(id, w.levels, isArcade(w));
    if (taken) return t('Closed · you chose {name}', { name: nameOf(taken) });
    const short = UPGRADE[id]?.requires?.find((r) => (w.levels[r.id] ?? 0) < (r.lv ?? 1));
    if (short) return isMark(short.id) ? t('Needs {name} {mk}', { name: nameOf(short.id), mk: lvl(short.lv ?? 1) }) : t('Needs {name}', { name: nameOf(short.id) });
  }
  return t(WHY[why]);
}

/** What the Fit button says: the price, how much Cyrite is missing, or why not. A choice says Choose, and once pressed asks to confirm. */
function fitWord(w: World, id: string, why: Block | null, armed = false): string {
  if (why === 'krail') return t('{n} more Cyrite', { n: num(Math.ceil(priceOf(w, id) - w.purse)) });
  if (why === 'full' && endlessIn(w, id)) return t('At its limit');
  if (why === 'full' && STOCK[id] && (w.levels[id] ?? 0) <= STOCK[id]!) return t('Fitted at launch');
  if (why) return whyWord(w, id, why);
  if (asks(w, id)) return armed ? t('Confirm · closes the other {n}', { n: closes(id, w.levels, false).length }) : `${t('Choose')} · ${num(priceOf(w, id))} ${t('Cyrite')}`;
  return `${t('Fit')} · ${num(priceOf(w, id))} ${t('Cyrite')}`;
}

/** A Mark's level written for its other half of a pairing: "Main drive level 3", or a mod's name. */
const halfName = (o: { id: string; lv?: number }): string => (isMark(o.id) ? `${nameOf(o.id)} ${lvl(o.lv ?? 1)}` : nameOf(o.id));

/**
 * What a system's ladder leads to next, in a line: the choice the next Mark opens, the pairing it makes, the mods it
 * grows. `now` when the very next Mark is the one. Null when nothing is ahead but numbers.
 */
function ahead(w: World, id: string): { kind: Milestone['kind']; text: string; now: boolean } | null {
  const sys = PART_SYSTEM[id];
  if (!sys || !isMark(id)) return null;
  const lv = w.levels[id] ?? 0;
  const next = milestones(sys, w.levels, isArcade(w)).find((m) => m.at > lv && !(m.kind === 'choose' && m.fork!.chosen) && !(m.kind === 'grow' && !m.grows!.length));
  if (!next) return null;
  const now = next.at === lv + 1, at = Lvl(next.at);
  if (next.kind === 'choose') return { kind: 'choose', now, text: now ? t('{mk} opens a choice: one of {n} mods', { mk: at, n: next.fork!.mods.length }) : t('{mk} opens a choice', { mk: at }) };
  if (next.kind === 'pair') { const p = next.pairs![0]!; return { kind: 'pair', now, text: t('{mk} pairs with {other}: {name}', { mk: at, other: halfName(p.other), name: t(p.pairing.name) }) }; }
  return { kind: 'grow', now, text: t('{mk}: your {name} grows', { mk: at, name: nameOf(next.grows![0]!) }) };
}

/** A Mark's road, levels 1 to 5: each step lit once fitted, the next one blinking, the steps that open a choice, pair or grow named. */
function road(w: World, id: string): HTMLElement {
  const sys = PART_SYSTEM[id]!, lv = w.levels[id] ?? 0, steps = milestones(sys, w.levels, isArcade(w));
  const el = h('span', 'bi-road');
  for (let k = 1; k <= 5; k++) {
    const m = steps.find((x) => x.at === k);
    const word = !m ? '' : m.kind === 'choose' ? (m.fork!.chosen ? 'Chosen' : 'Choice') : m.kind === 'pair' ? 'Pairs' : 'Grows';
    el.append(h('i', `${k <= lv ? 'on' : k === lv + 1 ? 'add' : ''}${m ? ` ${m.kind}` : ''}`, '', h('b', '', String(k)), h('small', '', '', ...(word ? [h('i', '', `${STEP_GLYPH[m!.kind]} `), document.createTextNode(t(word))] : []))));
  }
  return el;
}

/** The Arcade mode: three picks, no web (the Story mode has no bk of its own here, so `!w.bk` is the arcade, as for fee). */
/** The plain bay: one view of cards, no prices to read, closes on a pick. The Arcade's, and the training's one upgrade. */
const isArcade = (w: World) => !w.bk || stepOf(w) === 'bay';

/** The guided first visit's mark (sim/firstdock.ts): the one part to start with, in the Recommended tag's place. */
function startTag(): HTMLElement {
  const tag = h('span', 'pc-rec pc-start', '', h('b', '', `◆ ${t('Start here')}`));
  tag.title = t('A good first upgrade: it helps when the chase comes.');
  return tag;
}

/** The Recommended tag, up in the card's top row so the body text starts in the same place on every card; the reason is its tooltip. */
function recTag(adv: Advice): HTMLElement {
  const tag = h('span', 'pc-rec', '', h('b', '', `◆ ${t('Recommended')}`));
  tag.title = t(adv.text, adv.vars);
  return tag;
}

/** The views: the suggestions, then every tab with something for this mode (Signals is the Story mode's). */
const viewsOf = (w: World): View[] => ['picks', ...TAB_ORDER.filter((tab) => WEB.some((n) => n.tab === tab && blockOf(n.id, { ...w.bayCtx(), krail: Infinity }) !== 'mode'))];

/** A module's look: fitted (all, or some), ready to fit, in reach but short of Krail or power, not yet open, or closed by the mod taken in its place. */
function stateOf(world: World, id: string): 'max' | 'owned' | 'open' | 'short' | 'locked' | 'closed' {
  const lv = world.levels[id] ?? 0, b = blockOf(id, world.bayCtx());
  if (!lv && closedBy(id, world.levels, isArcade(world))) return 'closed';
  if (b === 'full') return 'max';
  if (b === null) return lv ? 'owned' : 'open';
  if (b === 'krail') return lv ? 'owned' : 'short';
  return lv ? 'owned' : 'locked';
}

/** A module's level as pips, the next one (if any) marked. Past the written top there is no pip to light: the label counts on. */
function pips(lv: number, max: number, next = false): HTMLElement {
  const p = h('span', 'bi-pips');
  for (let k = 1; k <= max; k++) p.append(h('i', k <= lv ? 'on' : next && k === lv + 1 ? 'add' : ''));
  return p;
}

export class BayPanel {
  private world: World | null = null;
  private onClose: (() => void) | null = null;
  private off: (() => void) | null = null;
  private opened = 0;
  /** An Arcade pick is made and the bay is about to shut, or is waiting on Fit another. */
  private closing = false;
  /** The Arcade's pick is made and there is Cyrite for another: Fit another or Return to flight. */
  private offerMore = false;
  private view: View = 'picks';
  private sel: string | null = null;
  /** The suggestion selected, in the Suggested view. */
  private pick = 0;
  /** The inspector's details (the paragraph, the advice, every figure, the note) are open. */
  private more = false;
  /** Rings over the ship: one per part, set on the art by percent (see ZONE_AT). */
  private rings = new Map<string, HTMLButtonElement>();
  /** The module just fitted and the budgets it moved: lit for a moment (see install). */
  private fresh: { id: string; moved: Set<string> } | null = null;
  /** The budget readouts as last drawn, so a fit can tick from what they said (see budgetBar). */
  private shown: Record<string, string> = {};
  /** The ship's answer to a fit, in the voice line, until this timer puts the voice back. */
  private logT = 0;
  /** The choice the ship link was last drawn for. */
  private linked = '';
  private linkTry = 0;
  /** The fork open as cards (the Story): a system's slot, its mods side by side (sim/choices.ts); or `way`, the ways its Mark's next level can go. */
  private fork: { sys: PartSystem; slot: Slot | 'way' } | null = null;
  /** A choice pressed once: the next press takes it. Forgotten after a few seconds or on a move. */
  private armed: string | null = null;
  private armT = 0;
  /** The mods a choice has just closed: they fall away once in the web. */
  private shut = new Set<string>();

  constructor() {
    $('bay-x').addEventListener('click', (e) => { e.stopPropagation(); if (this.open) this.launch(); });
    // a tap on the bay never reaches the flight controls behind it
    $('bay').addEventListener('pointerdown', (e) => e.stopPropagation());
    // the Arcade bay opens by itself, mid-flight: a tap in its first moments is still the fight's
    $('bay').addEventListener('click', (e) => { if (performance.now() - this.opened < GUARD) { e.stopPropagation(); e.preventDefault(); } }, true);
    addEventListener('resize', () => { if (this.open) { this.placeArt(); this.link(); } });
  }

  /** The view open, for the ship drawn behind (render/ships.ts lights its part). */
  get zone(): string {
    return this.view;
  }

  get open(): boolean {
    return !$('bay').hidden;
  }

  /** Open and opaque: not fading out on a pick, so the view behind it is not seen. */
  get covers(): boolean {
    const bay = $('bay');
    return !bay.hidden && !bay.classList.contains('leaving');
  }

  /** The screen is a row of cards: the suggestions, or a fork's mods. */
  private get deck(): boolean {
    return this.view === 'picks' || !!this.fork;
  }

  /** The cards on show: the fork's mods, or the suggestions. */
  private cards(): WebNode[] {
    const w = this.world;
    if (!w) return [];
    if (this.fork?.slot === 'way') return wayNodes(this.fork.sys);
    if (this.fork) return fork(this.fork.sys, this.fork.slot, w.levels, isArcade(w)).mods.map((id) => NODE[id]).filter((n): n is WebNode => !!n);
    return quickPicks(w.bayCtx());
  }

  /** Lay a fork's mods (or a Mark's ways) out side by side, the one asked about (or the first that can be taken) selected. */
  private openFork(sys: PartSystem, slot: Slot | 'way', id?: string): void {
    const w = this.world;
    if (!w || isArcade(w)) return;
    this.view = sys;
    this.fork = { sys, slot };
    this.disarm();
    const nodes = this.cards(), ctx = w.bayCtx();
    const at = id ? nodes.findIndex((n) => n.id === id) : nodes.findIndex((n) => (slot !== 'way' && (w.levels[n.id] ?? 0) > 0) || blockOf(n.id, ctx) === null);
    this.pick = Math.max(0, at);
    this.render();
  }

  /** A choice pressed once: its button asks to confirm for a few seconds. */
  private arm(id: string): void {
    this.armed = id;
    clearTimeout(this.armT);
    this.armT = window.setTimeout(() => { if (this.armed === id) { this.armed = null; if (this.open) this.render(); } }, 4000);
    this.render();
  }

  private disarm(): void {
    clearTimeout(this.armT);
    this.armed = null;
  }

  show(world: World, onClose: () => void): void {
    this.close();
    this.world = world;
    this.onClose = onClose;
    this.opened = performance.now();
    this.closing = false;
    this.offerMore = false;
    $('bay').classList.remove('chosen', 'leaving', 'warm');
    this.shown = {};
    this.linked = '';
    // the bay opens on the suggestions; the tabs are a step further in
    this.view = 'picks';
    this.fork = null;
    this.disarm();
    // the guided first visit opens on its Start here part (sim/firstdock.ts)
    const start = startHere(world);
    this.pick = Math.max(0, start ? quickPicks(world.bayCtx()).findIndex((n) => n.id === start) : 0);
    // at a port the bay closes back onto the dock; in flight it launches
    const x = $('bay-x');
    x.replaceChildren(h('kbd', 'only-desktop', 'B'), ` ${t(world.docked ? 'Back to the dock' : world.bk ? 'Launch' : 'Return to flight')}`);
    $('bay').hidden = false;
    this.render();
    // the type changes the room once the fonts arrive: the line finds its ring again
    document.fonts?.ready.then(() => this.open && this.link());
    for (const ms of [150, 500]) setTimeout(() => this.open && this.link(), ms);
    this.off = keys((e) => {
      const c = e.code;
      // in a fork, Esc steps back to its tab
      if (c === 'Escape' && this.fork) return this.go(this.view), true;
      if (c === 'Escape' || c === 'KeyB') return this.launch(), true;
      if (this.offerMore) {
        if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space' || c === 'Digit1' || c === 'KeyF') return this.another(), true;
        return true;
      }
      if (c === 'KeyQ' || (c === 'Tab' && e.shiftKey)) return this.step(-1), true;
      if (c === 'KeyE' || c === 'Tab') return this.step(1), true;
      const d = c === 'ArrowLeft' ? [-1, 0] : c === 'ArrowRight' ? [1, 0] : c === 'ArrowUp' || c === 'KeyW' ? [0, -1] : c === 'ArrowDown' || c === 'KeyS' ? [0, 1] : null;
      if (d) return this.move(d[0]!, d[1]!), true;
      if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') return this.fit(), true;
      const k = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(c);
      if (k >= 0 && this.deck) return this.fitPick(k), true;
      return ['KeyF', 'KeyR', 'KeyZ', 'KeyP', 'KeyD'].includes(c);
    }, ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
  }

  close(): void {
    uncoach();
    this.off?.();
    this.off = null;
    $('bay-pts').replaceChildren();
    $('bay').querySelectorAll<HTMLElement>('.bay-back i').forEach((l) => { l.classList.remove('on'); delete l.dataset.u; });
    this.rings.clear();
    $('bay').querySelector('.bay-link-pick')?.remove();
    for (const k of ['--ax', '--ay', '--aw']) $('bay').style.removeProperty(k);
    $('bay').classList.remove('chosen', 'leaving', 'warm');
    $('bay').hidden = true;
  }

  /** A gamepad: bumpers change view, the stick moves, A fits, B launches. */
  padInput(p: PadEdges): void {
    if (!this.world || performance.now() - this.opened < GUARD) return;
    if (p.lb) this.step(-1);
    else if (p.rb) this.step(1);
    else if (p.left || p.right || p.up || p.down) this.move(p.left ? -1 : p.right ? 1 : 0, p.up ? -1 : p.down ? 1 : 0);
    else if (p.a) { if (this.offerMore) this.another(); else this.fit(); }
    else if ((p.b || p.back) && this.fork) this.go(this.view);
    else if (p.b || p.back) this.launch();
  }

  private launch(): void {
    const done = this.onClose;
    this.close();
    done?.();
  }

  private go(view: View): void {
    // the Arcade's tabs are locked: they are there to be seen
    if (this.world && isArcade(this.world) && view !== 'picks') return;
    // back from a fork: its tab, with the mod taken (or the first of them) selected
    const from = this.fork, w = this.world;
    this.fork = null;
    this.disarm();
    this.view = view;
    this.pick = 0;
    if (from && w && view === from.sys && from.slot === 'way') { this.sel = markId(from.sys); return this.render(); }
    if (from && w && view === from.sys && from.slot !== 'way') {
      const f = fork(from.sys, from.slot, w.levels, isArcade(w));
      this.sel = f.chosen ?? f.mods[0] ?? this.first(view);
      return this.render();
    }
    this.sel = view === 'picks' ? null : this.first(view);
    this.render();
  }

  private step(d: number): void {
    const views = isArcade(this.world!) ? (['picks'] as View[]) : viewsOf(this.world!), i = views.indexOf(this.view);
    this.go(views[(i + d + views.length) % views.length]!);
  }

  /** The module to start on in a tab: the first ready to fit, else the first. */
  private first(tab: Tab): string | null {
    const nodes = WEB.filter((w) => w.tab === tab);
    const w = this.world;
    return (w && nodes.find((n) => stateOf(w, n.id) === 'open')?.id) ?? nodes[0]?.id ?? null;
  }

  /** Move: across the suggestions, or to the nearest module that way in the web. */
  private move(dx: number, dy: number): void {
    if (this.deck) {
      const n = this.cards().length;
      if (dx && n) this.choose((this.pick + dx + n) % n);
      return;
    }
    const cur = this.sel ? NODE[this.sel] : null;
    if (!cur) return;
    let best: WebNode | null = null, bestD = Infinity;
    for (const w of WEB) {
      if (w.tab !== cur.tab || w.id === cur.id) continue;
      const ex = w.tier - cur.tier, ey = w.row - cur.row;
      if ((dx && Math.sign(ex) !== dx) || (dy && Math.sign(ey) !== dy)) continue;
      const d = dx ? Math.abs(ex) * 10 + Math.abs(ey) : Math.abs(ey) * 10 + Math.abs(ex);
      if (d < bestD) { bestD = d; best = w; }
    }
    if (best) { this.sel = best.id; this.render(); }
  }

  private picks(): WebNode[] {
    return this.world ? quickPicks(this.world.bayCtx()) : [];
  }

  private fit(): void {
    if (this.deck) return this.fitPick(this.pick);
    if (this.sel) this.install(this.sel);
  }

  /** A Mark in the Story is fitted one of its ways: its button lays them out. True when it did. */
  private ways(id: string): boolean {
    const w = this.world, sys = PART_SYSTEM[id];
    if (!w || isArcade(w) || !sys || !isMark(id)) return false;
    this.openFork(sys, 'way');
    return true;
  }

  private fitPick(i: number): void {
    const p = this.cards()[i], w = this.world;
    if (!p || !w) return;
    // a suggested mod is one of a choice: its card opens the choice, so the others are seen before one closes them
    if (!this.fork && asks(w, p.id)) { const f = forkOf(p.id, w.levels, false)!; return this.openFork(f.sys, f.slot, p.id); }
    if (!this.fork && this.ways(p.id)) return;
    if (this.fork && i !== this.pick) { this.pick = i; this.disarm(); }
    this.install(p.id);
  }

  private install(id: string): void {
    const w = this.world;
    if (!w || this.closing) return;
    if (this.ways(id)) return;
    // a choice asks once more: taking it closes the others for the journey
    if (asks(w, id) && blockOf(id, w.bayCtx()) === null && this.armed !== id) return this.arm(id);
    this.disarm();
    const before = budgets(w.levels), feltBefore = felt(w.levels), krailBefore = Math.floor(w.purse);
    const closing = closes(id, w.levels, isArcade(w));
    let fitted = false;
    if (w.install(id) === null) {
      this.shut = new Set(closing);
      const after = budgets(w.levels), moved = new Set<string>(['krail']);
      for (const k of ['power', 'mass', 'heat'] as const) if (after.use.load !== before.use.load || after.cap.load !== before.cap.load || feltBefore[FELT[k].key] !== felt(w.levels)[FELT[k].key]) moved.add(k);
      this.fresh = { id, moved };
      fitted = true;
      // the web's panel flashes; in the suggestions it is see-through, so the flash would only draw a stray frame
      if (this.view !== 'picks') {
        const el = $('bay-main');
        el.classList.remove('done');
        void el.offsetWidth;
        el.classList.add('done');
      }
    }
    // the Arcade's cards stay as they are (the next three are not the point of this moment): the chosen one confirms, the rest step back
    if (fitted && isArcade(w) && this.view === 'picks') this.confirm(w, id);
    else this.render();
    if (fitted) { this.installFx(id, krailBefore, Math.floor(w.purse)); this.answer(id); }
    // a fork's choice made: the cards show it taken and the others closed, then the tab shows the web it leaves
    if (fitted && this.fork) this.chosen(w, id);
    this.fresh = null;
    this.shut.clear();
  }

  /** A fork's mod taken in its cards: a beat to see it chosen and the others closed, then back to the tab, the mod selected. */
  private chosen(w: World, id: string): void {
    const f = this.fork, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => {
      if (this.open && this.world === w && f && this.fork === f && w.levels[id]) this.go(f.sys);
    }, reduce ? 300 : 1400);
  }

  /**
   * The Arcade's pick, one clean beat: the chosen card says Fitted and lights solid, the other two
   * fall back, the ring on the ship answers (installFx), the bars tick; then the bay fades and shuts.
   */
  private confirm(w: World, id: string): void {
    this.closing = true;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, bay = $('bay');
    $('bay-krail').replaceChildren(paint('cyrite'), h('b', '', num(Math.floor(w.purse))), h('span', '', t('Cyrite')));
    this.budgetBar(w);
    [...$('bay-web').querySelectorAll('.pick-card')].forEach((c, k) => {
      const on = k === this.pick;
      c.classList.toggle('fitted', on);
      c.classList.toggle('gone', !on);
      if (on) { const go = c.querySelector('.pc-go') as HTMLButtonElement; go.disabled = true; go.textContent = `✓ ${t('Fitted')}`; }
    });
    bay.classList.add('chosen');
    // Cyrite for another refit: the player chooses to fit another or fly on; nothing more opens by itself
    if (w.canFitAnother()) return this.askMore(w);
    window.setTimeout(() => { if (this.open && this.world === w) bay.classList.add('leaving'); }, reduce ? 150 : 650);
    window.setTimeout(() => { if (this.open && this.world === w) this.launch(); }, reduce ? 300 : 950);
  }

  /** After an Arcade pick with Cyrite left: Fit another (how many more it pays for) or Return to flight. */
  private askMore(w: World): void {
    this.offerMore = true;
    const more = h('button', 'pn-more', '', h('kbd', 'only-desktop', '1'), document.createTextNode(` ${t('Fit another')} · ${t('{n} more', { n: w.refitsAffordable })}`)) as HTMLButtonElement;
    const fly = h('button', 'pn-fly', '', h('kbd', 'only-desktop', 'B'), document.createTextNode(` ${t('Return to flight')}`)) as HTMLButtonElement;
    more.type = fly.type = 'button';
    more.addEventListener('click', (e) => { e.stopPropagation(); this.another(); });
    fly.addEventListener('click', (e) => { e.stopPropagation(); this.launch(); });
    $('bay-web').append(h('div', 'pick-next', '', more, fly));
    setTimeout(() => this.open && this.offerMore && more.focus({ preventScroll: true }), 200);
  }

  /** Fit another: three fresh cards in the same visit. */
  private another(): void {
    const w = this.world;
    if (!w || !this.offerMore || !w.redeal()) return;
    this.offerMore = false;
    this.closing = false;
    this.pick = 0;
    $('bay').classList.remove('chosen', 'leaving', 'warm');
    this.render();
  }

  /** The ship answers a fit in the voice line for a few seconds. */
  private answer(_id: string): void {
    const el = $('bay-voice');
    el.textContent = t(LOG.accepted);
    el.classList.toggle('log', true);
    el.classList.toggle('off', false);
    clearTimeout(this.logT);
    this.logT = window.setTimeout(() => {
      el.classList.remove('log', 'off');
      if (this.world && this.open) el.textContent = t(this.world.voice());
    }, 3200);
  }

  /**
   * The install, felt (under 600 ms): Krail counts down, the module flashes (the fresh class),
   * the ring on the part it belongs to pings and the ship warms for a beat, the budgets bump.
   * None of it blocks a second install, and none of it with reduced motion.
   */
  private installFx(id: string, from: number, to: number): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.countKrail(from, to, 520);
    const bay = $('bay'), ring = this.rings.get(nodeOf(id)!.tab);
    bay.classList.remove('warm');
    void bay.offsetWidth;
    bay.classList.add('warm');
    setTimeout(() => bay.classList.remove('warm'), 600);
    if (ring) { ring.classList.remove('hit'); void ring.offsetWidth; ring.classList.add('hit'); setTimeout(() => ring.classList.remove('hit'), 700); }
  }

  /** Count the Krail readout from one value to another. */
  private countKrail(from: number, to: number, ms: number): void {
    const el = $('bay-krail').querySelector('b');
    if (!el) return;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      el.textContent = num(v);
      if (k < 1 && this.open) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /**
   * The ship's computer's picks: the modules ready to fit that have a reason
   * (sim/advice.ts), the three firmest across the whole bay. Recomputed per draw; cheap.
   */
  private advice(w: World): Map<string, Advice> {
    const picks: Array<[string, Advice]> = [];
    for (const n of WEB) {
      const st = stateOf(w, n.id);
      if (st !== 'open' && st !== 'owned') continue;
      if (blockOf(n.id, w.bayCtx())) continue;
      const a = w.advise(n.id);
      if (a) picks.push([n.id, a]);
    }
    return new Map(picks.sort((a, b) => a[1].rank - b[1].rank).slice(0, 3));
  }

  /** The part selected that could be fitted next (a card, or a node in the web), for the previews. */
  private selected(w: World): string | null {
    const n = this.deck ? this.cards()[this.pick] : this.sel ? NODE[this.sel] : null;
    const why = n ? blockOf(n.id, w.bayCtx()) : 'full';
    return n && (why === null || why === 'krail') ? n.id : null;
  }

  /**
   * The build's profile: its name (sim/build.ts identity, which the mods taken shape: "Swarm torpedo boat"), the
   * choices made, and how it leans (close, ordnance, range, defence). The part selected shows the name it would give.
   */
  private profile(w: World): HTMLElement {
    const p = profileOf(w.levels), WAY: Record<string, string> = { close: 'Close range', ordnance: 'Ordnance', range: 'Range', defence: 'Defence' };
    const bars = h('div', 'pf-bars');
    for (const [a, v] of Object.entries(p.axes)) {
      const i = h('i', 'pf-bar');
      i.style.setProperty('--v', v.toFixed(2));
      bars.append(h('span', 'pf-b', '', h('span', 'pf-l', t(WAY[a]!)), i));
    }
    const sel = this.selected(w), next = sel ? becomes(w.levels, sel) : null;
    // the choices made, one line each; before any, what the profile says of the build
    const taken = forks(w.levels, isArcade(w)).map((f) => f.chosen).filter((m): m is string => !!m);
    const lines = taken.length
      ? [...taken.slice(0, 4).map((m) => h('span', 'pf-pick', '', h('i', '', '◆'), h('span', '', nameOf(m)))), ...(taken.length > 4 ? [h('span', 'pf-line', t('and {n} more', { n: taken.length - 4 }))] : [])]
      : p.lines.map((l) => h('span', 'pf-line', t(l)));
    return h('div', 'bay-prof', '', h('span', 'bf-h', t('Profile')), h('b', 'pf-name', identity(w.levels).title),
      ...(next ? [h('span', 'pf-next', '', h('small', '', t('Becomes')), h('b', '', next))] : []), ...lines, bars);
  }

  /** Redraw the profile alone (a card selected in place). */
  private profileNow(w: World): void {
    $('bay-tabs').querySelector('.bay-prof')?.replaceWith(this.profile(w));
  }

  // ── drawing ─────────────────────────────────────────────────────────────

  /** The tab's painted backdrop fades in behind the ship; no picture, no layer. */
  private backdrop(): void {
    const layers = $('bay').querySelectorAll<HTMLElement>('.bay-back i');
    const url = artUrl('baybanner', this.view === 'picks' ? 'suggested' : this.view);
    const now = $('bay').querySelector<HTMLElement>('.bay-back i.on');
    if (url && now?.dataset.u === url) return;
    const next = [...layers].find((l) => l !== now);
    if (!next) return;
    now?.classList.remove('on');
    if (!url) return;
    next.dataset.u = url;
    next.style.backgroundImage = `url("${url}")`;
    next.classList.add('on');
  }

  private render(): void {
    this.backdrop();
    const w = this.world;
    if (!w) return;
    $('bay-voice').textContent = t(w.voice());
    const o = opsOf(w);
    $('bay-ops').className = `ops ${o}`;
    $('bay-ops').textContent = opsText(o);
    $('bay-krail').replaceChildren(paint('cyrite'), h('b', '', num(Math.floor(w.purse))), h('span', '', t('Cyrite')));
    $('bay').classList.toggle('picks', this.deck);
    $('bay').classList.toggle('fork', !!this.fork);
    $('bay').classList.toggle('arcade', isArcade(w));
    this.tabs(w);
    if (this.fork) { uncoach(); if (this.fork.slot === 'way') this.wayView(w); else this.forkView(w); }
    else if (this.view === 'picks') this.suggested(w);
    else { uncoach(); this.web(w, this.view); this.inspector(w); }
    // after layout: the line from the chosen card to its part of the ship
    requestAnimationFrame(() => this.link());
    this.budgetBar(w);
    this.ringsFor(w);
  }

  /**
   * The ship as the stage: a ring on each part of the ship that has modules,
   * in every view. Amber and pulsing where a suggestion is (in the Suggested
   * view a tap selects it), teal and still elsewhere; a tap opens that
   * part's tab. The open part's ring is the selected one.
   */
  private ringsFor(w: World): void {
    const layer = $('bay-pts');
    const picks = this.fork ? [] : this.picks(), live = new Set<string>(), views = viewsOf(w);
    for (const zone of Object.keys(ZONE_AT) as Tab[]) {
      // the Signals tab is the Story mode's
      if (!views.includes(zone)) continue;
      live.add(zone);
      const i = picks.findIndex((n) => n.tab === zone);
      let b = this.rings.get(zone);
      if (!b) {
        b = h('button', 'bay-ring') as HTMLButtonElement;
        b.type = 'button';
        b.append(h('i', 'br-o'), h('span', 'br-l'));
        const [x, y] = ZONE_AT[zone]!;
        b.style.left = `${(x / ART.w) * 100}%`;
        b.style.top = `${(y / ART.h) * 100}%`;
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.world && isArcade(this.world) && !this.picks().some((n) => n.tab === zone)) return;
          const k = this.picks().findIndex((n) => n.tab === zone);
          if (this.view === 'picks' && k >= 0) this.choose(k); else this.go(zone);
        });
        this.rings.set(zone, b);
        layer.append(b);
      }
      // in the Arcade only the suggested parts are live
      const still = isArcade(w) && i < 0;
      b.tabIndex = still ? -1 : 0;
      b.className = `bay-ring${still ? ' still' : ''}${i >= 0 ? ' sug' : ''}${(this.view === 'picks' ? i >= 0 && i === this.pick : zone === this.view) ? ' sel' : ''}${WEB.some((n) => n.tab === zone && (w.levels[n.id] ?? 0) > 0) ? ' fitted' : ''}`;
      const name = t(TABS[zone].name);
      b.setAttribute('aria-label', i >= 0 ? `${name} · ${nameOf(picks[i]!.id)}` : name);
      // the part's name beside its ring (on hover, focus and while it is the one open)
      b.lastElementChild!.textContent = i >= 0 && this.view === 'picks' ? nameOf(picks[i]!.id) : name;
    }
    for (const [zone, b] of this.rings) if (!live.has(zone)) { b.remove(); this.rings.delete(zone); }
    this.placeArt();
  }

  /**
   * Fit the ship to the room the screen leaves her: between the tabs and the
   * inspector, from under the header to the cards (or the web). The art and
   * the rings share one box, set as three custom properties on the bay.
   */
  private placeArt(): void {
    const bay = $('bay'), box = bay.getBoundingClientRect(), r = (id: string) => $(id).getBoundingClientRect();
    const nav = r('bay-tabs'), insp = r('bay-insp'), web = r('bay-main');
    // the tabs are a column on the left, or (a phone on its side) a row across the top
    const column = nav.width > 0 && nav.width < box.width * 0.6;
    const left = column ? nav.right + 12 : box.left + 12;
    // in the Suggested view the title of the view sits in the stage's top; in a tab it is part of the web's panel
    const top = column ? (this.deck ? r('bay-tab-h').bottom + 4 : (bay.querySelector('.bay-h') as HTMLElement).getBoundingClientRect().bottom + 8) : Math.max(nav.height ? nav.bottom : 0, (bay.querySelector('.bay-h') as HTMLElement).getBoundingClientRect().bottom) + 6;
    const right = insp.width > 10 ? insp.left - 12 : box.right - 12;
    const card = this.deck ? document.querySelector('.pick-card, .pick-none') : null;
    const bottom = (card ? card.getBoundingClientRect().top : web.top) - 8;
    const aw = right - left, ah = bottom - top;
    const art = bay.querySelector('.bay-art') as HTMLElement;
    // too little room (a phone's tab, with the web alone): no ship
    art.classList.toggle('none', ah < 80);
    $('bay-pts').classList.toggle('none', ah < 80);
    if (ah < 80) return;
    const W = Math.max(340, Math.min(aw * 0.94 / (ART.sw / ART.w), ah * 0.94 / (ART.sh / ART.w), 1300));
    const x = left + aw / 2 - (ART.cx / ART.w) * W - box.left, y = top + ah / 2 - (ART.cy / ART.w) * W - box.top;
    // the first placement snaps into place: she does not fly in from the corner when the bay opens
    if (!bay.style.getPropertyValue('--aw')) {
      bay.classList.add('snap');
      requestAnimationFrame(() => requestAnimationFrame(() => bay.classList.remove('snap')));
    }
    bay.style.setProperty('--ax', `${x.toFixed(1)}px`);
    bay.style.setProperty('--ay', `${y.toFixed(1)}px`);
    bay.style.setProperty('--aw', `${W.toFixed(1)}px`);
    // the ring has moved with her: the line to it follows
    requestAnimationFrame(() => this.link());
  }

  private tabs(w: World): void {
    const arcade = isArcade(w);
    // the Arcade shows its own picks and nothing of the Story's web: no locked tabs to explain
    $('bay-tabs').replaceChildren(...viewsOf(w).filter((v) => !arcade || v === 'picks').map((v) => {
      const locked = arcade && v !== 'picks';
      const name = v === 'picks' ? t(arcade ? 'Pick one' : 'Suggested') : t(TABS[v].name);
      // a locked tab (the Arcade's) shows a padlock where the others show their state mark
      const mark = v === 'picks' || locked ? 'none' : this.markOf(w, v);
      const b = h('button', `bay-tab${v === this.view ? ' on' : ''}${v === 'picks' ? ' sug' : ''}${locked ? ' locked' : ''}${mark !== 'none' ? ` m-${mark}` : ''}`, '', paint(TAB_ICON[v]), h('span', 'bt-n', name),
        locked ? paint('lock') : mark !== 'none' ? h('i', `bt-m ${mark}`, MARK_GLYPH[mark]) : null) as HTMLButtonElement;
      if (mark !== 'none') b.setAttribute('aria-description', t(MARK_WORD[mark]));
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(v === this.view));
      if (locked) { b.setAttribute('aria-disabled', 'true'); b.tabIndex = -1; b.title = t('Story mode: plan your own build'); }
      b.addEventListener('click', (e) => { e.stopPropagation(); this.go(v); });
      return b;
    }), this.profile(w));
  }

  /** A tab's state as one mark (sim/papers.ts): the list reads like a systems console. */
  private markOf(w: World, tab: Tab): Mark {
    const { use, cap } = budgets(w.levels), ctx = w.bayCtx();
    const nodes = tabNodes(w, tab);
    const blocks = nodes.map((n) => blockOf(n.id, ctx));
    return tabMark({
      over: use.load > cap.load && nodes.some((n) => (w.levels[n.id] ?? 0) > 0 && (n.draw.load ?? 0) > 0),
      damaged: tab === 'hull' && worn(w.plates, w.stats.maxPlates),
      ready: blocks.filter((b) => b === null).length,
      fitted: nodes.some((n) => (w.levels[n.id] ?? 0) > 0),
      reachable: blocks.some((b) => b === null || b === 'krail' || b === 'yard'),
    });
  }

  /**
   * What rides on a card, in one line: a mod's choice (the Story: one of three, the others close; the Arcade: what it
   * closes), or what the Mark leads to when the next one opens a choice, pairs or grows a mod.
   */
  private stakes(w: World, id: string, others: string[]): HTMLElement[] {
    if (others.length) {
      return [isArcade(w)
        ? h('span', 'pc-stake closes', '', h('b', '', t('Closes')), h('span', '', ` ${others.map(nameOf).join(' · ')}`))
        : h('span', 'pc-stake choose', '', h('i', '', STEP_GLYPH.choose), h('span', '', ` ${t('One of {n} · the others close', { n: others.length + 1 })}`))];
    }
    const a = ahead(w, isWay(id) ? markOfWay(id) : id);
    return a?.now ? [h('span', `pc-stake ${a.kind}`, '', h('i', '', STEP_GLYPH[a.kind]), h('span', '', ` ${a.text}`))] : [];
  }

  /** The suggestions: three cards, what each does in a line, the number that matters, and the price on the button. */
  private suggested(w: World): void {
    const picks = this.picks(), start = startHere(w), taught = !start && w.firstDock && w.firstDock.fitted > 0;
    this.pick = Math.min(this.pick, Math.max(0, picks.length - 1));
    const ctx = w.bayCtx();
    const cards = picks.map((n, i) => {
      // a way (the Arcade's card for a Mark) reads as its Mark's level; a Mark in the Story asks how
      const way = WAY[n.id], mk = way ? markOfWay(n.id) : n.id, how = !way && isMark(n.id) && !isArcade(w);
      const lv = w.levels[mk] ?? 0, max = maxLevel(mk), why = blockOf(n.id, ctx);
      const why1 = w.advise(n.id), first = n.id === start;
      const card = h('div', `pick-card${why ? ' short' : ' ready'}${first ? ' start' : ''}${i === this.pick ? ' sel' : ''}`);
      const go = h('button', 'pc-go', '') as HTMLButtonElement;
      go.type = 'button';
      go.disabled = !!why;
      // a mod that is one of a choice: its card opens the choice, so the others are seen before one closes them
      const choice = asks(w, n.id), others = closes(n.id, w.levels, isArcade(w));
      // the Arcade's cards say Fit and nothing else: the price gates when the bay opens, it is not part of the choice
      go.append(document.createTextNode(choice && (!why || why === 'krail') ? t('Compare all {n}', { n: others.length + 1 }) : isArcade(w) && (!why || why === 'krail') ? t('Fit') : how && !why ? `${t('Choose how')} · ${num(priceOf(w, n.id))} ${t('Cyrite')}` : fitWord(w, n.id, why)));
      if (choice) go.disabled = false;
      go.addEventListener('click', (e) => { e.stopPropagation(); this.pick = i; this.fitPick(i); });
      card.addEventListener('click', () => this.choose(i));
      card.append(
        artImg('spec', n.id, 'pc-pic') ?? this.shot(n.tab),
        h('span', 'pc-top', '', h('span', 'pc-oct', '', nodeIcon(n.id)), h('span', 'pc-tab', t(isArcade(w) ? ROLE_NAME[roleOf(n.id)] : TABS[n.tab].name)), ...(first ? [startTag()] : why1 ? [recTag(why1)] : []), h('kbd', 'only-desktop', String(i + 1))),
        h('span', 'pc-name', nameOf(n.id)),
        max > 1 ? h('span', 'pc-lvl', '', pips(lv, max, true), h('small', '', way ? `${nameOf(mk)} · ${lvl(lv + 1)}` : isMark(n.id) || endlessIn(w, n.id) ? t('Level {n}', { n: lv + 1 }) : t('Level {n} of {m}', { n: lv + 1, m: max }))) : h('span', 'pc-new', t(lv ? 'Fitted' : 'New')),
        h('span', 'pc-text', how ? howText(PART_SYSTEM[n.id]!) : textOf(n.id, Math.min(max, lv + 1))),
        ...this.stakes(w, n.id, others),
        ...this.overWarn(w, n.id, why),
        go,
      );
      return card;
    });
    const empty = h('p', 'pick-none', t(w.bk ? 'No upgrade available yet · collect salvage to earn Cyrite' : 'Nothing to fit yet · break rock for Cyrite'));
    const arcade = isArcade(w);
    $('bay-tab-h').replaceChildren(paint('tab_picks'), h('span', 'bw-n', t(arcade ? 'Pick one' : 'Suggested')), h('span', 'bw-s', t(w.bk && arcade ? 'Your first refit' : arcade ? 'Three refits for your ship' : start ? 'Your first upgrade · start with the marked part' : taught ? 'Fitted · back to the dock to cast off' : 'Picked for your ship')));
    $('bay-web').replaceChildren(h('div', 'pick-row', '', ...(cards.length ? cards : [empty])),
      ...(arcade ? [] : [h('p', 'pick-more', t('Want to plan your own build? Pick a part of the ship on the left.'))]));
    $('bay-insp').replaceChildren();
    // the guided first dock (sim/firstdock.ts): a tooltip on the Start here part's card (over the ship, or under the card on a phone), then on the way back to the dock
    const startCard = start ? $('bay-web').querySelector<HTMLElement>('.pick-card.start') : null;
    if (startCard) coach(startCard, t('Start here · fit this part'), t('A good first upgrade: it helps when the chase comes.'));
    else if (taught) coach($('bay-x'), t('Fitted · back to the dock'), t('Then cast off. Every dock sells supplies and fits upgrades.'), 'below');
    else uncoach();
  }

  /** A card's one caution: the part would take the ship past its Load rating (sim/tradeoff.ts). */
  private overWarn(w: World, id: string, why: Block | null): HTMLElement[] {
    if (why === 'full' || !tradeoff(w.levels, id, !w.bk).overBudget) return [];
    return [h('span', 'pc-warn', t('Past the Load rating'))];
  }

  /**
   * A fork as cards (the Story): the slot's mods side by side, each with what it does, what it grows into at level 5 and
   * the name it gives the ship. Choose asks once more; once one is taken the others close and the tab returns.
   */
  private forkView(w: World): void {
    const sys = this.fork!.sys, slot = this.fork!.slot as Slot, f = fork(sys, slot, w.levels, false), ctx = w.bayCtx(), recs = this.advice(w);
    const nodes = this.cards();
    this.pick = Math.min(this.pick, Math.max(0, nodes.length - 1));
    const back = h('button', 'bw-back', '', h('span', 'bw-ar', '‹'), h('span', '', t(TABS[sys].name))) as HTMLButtonElement;
    back.type = 'button';
    back.setAttribute('aria-label', t('Back to {tab}', { tab: t(TABS[sys].name) }));
    back.addEventListener('click', (e) => { e.stopPropagation(); this.go(sys); });
    const sub = f.chosen ? t('Chosen · the others are closed') : !f.open ? t('Opens at {mk}', { mk: lvl(f.at) }) : t('Choose one · the other {n} close', { n: f.mods.length - 1 });
    $('bay-tab-h').replaceChildren(back, paint(TAB_ICON[sys]), h('span', 'bw-n', `${nameOf(markId(sys))} · ${lvl(f.at)}`), h('span', `bw-s${f.open ? ' lit' : ''}`, sub));
    const cards = nodes.map((n, i) => {
      const id = n.id, why = blockOf(id, ctx), mine = f.chosen === id, shut = !!f.chosen && !mine, armed = this.armed === id;
      const card = h('div', `pick-card fork-card${mine ? ' fitted' : shut ? ' closed' : why ? ' short' : ' ready'}${i === this.pick ? ' sel' : ''}${armed ? ' armed' : ''}`);
      const go = h('button', 'pc-go', '') as HTMLButtonElement;
      go.type = 'button';
      go.disabled = !!why || mine;
      go.textContent = mine ? `✓ ${t('Chosen')}` : shut ? t('Closed') : fitWord(w, id, why, armed);
      go.addEventListener('click', (e) => { e.stopPropagation(); this.fitPick(i); });
      card.addEventListener('click', () => this.choose(i));
      const grow = growth(id), turns = !f.chosen && (!why || why === 'krail') ? becomes(w.levels, id) : null, adv = !f.chosen ? recs.get(id) : undefined;
      card.append(
        artImg('spec', id, 'pc-pic') ?? this.shot(n.tab),
        h('span', 'pc-top', '', h('span', 'pc-oct', '', nodeIcon(id)), h('span', 'pc-tab', t('{n} of {m}', { n: i + 1, m: nodes.length })), ...(adv ? [recTag(adv)] : []), h('kbd', 'only-desktop', String(i + 1))),
        h('span', 'pc-name', nameOf(id)),
        h('span', 'pc-text', textOf(id, 1)),
        ...(grow ? [h('span', 'pc-stake grow', '', h('i', '', STEP_GLYPH.grow), h('span', '', ` ${Lvl(FOLLOW_AT)}: ${t(grow)}`))] : []),
        ...(turns ? [h('span', 'pc-becomes', '', h('small', '', t('Ship becomes')), h('b', '', turns))] : []),
        ...(mine || shut ? [] : this.overWarn(w, id, why)),
        go,
      );
      return card;
    });
    const row = h('div', 'pick-row', '', ...cards);
    row.style.setProperty('--n', String(cards.length));
    $('bay-web').replaceChildren(row);
    $('bay-insp').replaceChildren();
  }

  /**
   * A Mark's ways as cards (the Story): the next level, taken one of two or three ways. Each says what it does and how
   * often it has been taken; nothing closes, so one tap fits it. Then the tab returns, the Mark selected.
   */
  private wayView(w: World): void {
    const sys = this.fork!.sys, mk = markId(sys), lv = w.levels[mk] ?? 0, ctx = w.bayCtx();
    const nodes = this.cards();
    this.pick = Math.min(this.pick, Math.max(0, nodes.length - 1));
    const back = h('button', 'bw-back', '', h('span', 'bw-ar', '‹'), h('span', '', t(TABS[sys].name))) as HTMLButtonElement;
    back.type = 'button';
    back.setAttribute('aria-label', t('Back to {tab}', { tab: t(TABS[sys].name) }));
    back.addEventListener('click', (e) => { e.stopPropagation(); this.go(sys); });
    // what rides on this level (a choice it opens, a pairing, a growth), else the ask itself
    const a = ahead(w, mk), sub = a?.now ? a.text : t('Choose how to take it');
    $('bay-tab-h').replaceChildren(back, paint(TAB_ICON[sys]), h('span', 'bw-n', `${nameOf(mk)} · ${lvl(lv + 1)}`), h('span', `bw-s lit${a?.now ? ` ${a.kind}` : ''}`, sub));
    const cards = nodes.map((n, i) => {
      const id = n.id, y = WAY[id]!, why = blockOf(id, ctx), had = w.levels[id] ?? 0;
      const card = h('div', `pick-card fork-card way-card${why === 'full' ? ' closed' : why ? ' short' : ' ready'}${i === this.pick ? ' sel' : ''}`);
      const go = h('button', 'pc-go', '') as HTMLButtonElement;
      go.type = 'button';
      go.disabled = !!why;
      go.textContent = why === 'full' ? t('As far as it goes') : fitWord(w, id, why);
      go.addEventListener('click', (e) => { e.stopPropagation(); this.fitPick(i); });
      card.addEventListener('click', () => this.choose(i));
      card.append(
        // the way's own glyph where a mod has its picture: the three cards would otherwise show the same part of the ship
        h('span', 'pc-glyph', '', nodeIcon(id)),
        h('span', 'pc-top', '', h('span', 'pc-oct', '', nodeIcon(id)), h('span', 'pc-tab', t('{n} of {m}', { n: i + 1, m: nodes.length })), h('kbd', 'only-desktop', String(i + 1))),
        h('span', 'pc-name', t(y.name)),
        h('span', 'pc-text', t(y.text)),
        h('span', `pc-had${had ? ' on' : ''}`, had ? (had > 1 ? t('Taken {n} times', { n: had }) : t('Taken once')) : t('Not taken yet')),
        ...(why === 'full' ? [] : this.overWarn(w, id, why)),
        go,
      );
      return card;
    });
    const row = h('div', 'pick-row', '', ...cards);
    row.style.setProperty('--n', String(cards.length));
    $('bay-web').replaceChildren(row);
    $('bay-insp').replaceChildren();
  }

  /** A window on the painted ship at the part a card is about: the card shows what it fits. */
  private shot(tab: Tab): HTMLElement {
    const [x, y] = ZONE_AT[tab] ?? [ART.cx, ART.cy], Z = 3, ASPECT = 0.4;
    // the picture is Z times the window's width, centred on the part: background-position in percent
    const pos = (f: number, win: number, size: number) => (((win / 2 - size * f) / (win - size)) * 100).toFixed(1);
    const el = h('span', 'pc-shot', '', h('i', 'pc-ring'));
    el.style.setProperty('--bx', `${pos(x / ART.w, 1, Z)}%`);
    el.style.setProperty('--by', `${pos(y / ART.h, ASPECT, Z * ART.h / ART.w)}%`);
    return el;
  }

  /**
   * CARD → HARDWARE → SHIP: a thin technical line from the chosen card up to the ring on its part
   * of the ship. It draws itself once when the choice changes (then the ring answers with a ping),
   * stays still on a redraw, and waits out the install's own line.
   */
  private link(): void {
    const bay = $('bay'), old = bay.querySelector('.bay-link-pick') as SVGSVGElement | null;
    const card = this.deck && this.open ? bay.querySelector('.pick-card.sel') as HTMLElement | null : null;
    const zone = card && this.cards()[this.pick]?.tab, ring = zone ? this.rings.get(zone) : undefined;
    if (!card || !ring) { old?.remove(); this.linked = ''; return; }
    // the ship is not on the stage yet: placeArt calls this again when she is
    if (!bay.style.getPropertyValue('--aw')) return;
    const o = bay.getBoundingClientRect(), c = card.getBoundingClientRect(), r = ring.getBoundingClientRect();
    // the ring is not where the ship will put it yet: look again in a moment
    if (r.width < 1 || r.left <= o.left || r.top <= o.top) { if (this.open && this.linkTry++ < 20) setTimeout(() => this.link(), 60); return; }
    this.linkTry = 0;
    const x0 = c.left + c.width / 2 - o.left, y0 = c.top - o.top, x1 = r.left + r.width / 2 - o.left, y1 = r.top + r.height - o.top - r.height * 0.1;
    if (y1 >= y0 - 6) { old?.remove(); this.linked = ''; return; }
    const key = `${zone}:${this.pick}`, fresh = key !== this.linked;
    this.linked = key;
    const ns = 'http://www.w3.org/2000/svg', my = y0 - Math.min(26, (y0 - y1) / 2);
    const svg = old ?? document.createElementNS(ns, 'svg');
    svg.setAttribute('class', `bay-link-pick${fresh ? ' draw' : ''}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<path d="M${x0} ${y0} V${my} H${x1} V${y1}" pathLength="1" vector-effect="non-scaling-stroke"/><circle cx="${x0}" cy="${y0}" r="3"/>`;
    if (!old) bay.append(svg);
    // the line arrives: the ring answers
    if (fresh && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTimeout(() => { if (this.open && ring.isConnected) { ring.classList.remove('hit'); void ring.offsetWidth; ring.classList.add('hit'); setTimeout(() => ring.classList.remove('hit'), 700); } }, 300);
    }
  }

  /** Choose a card (a tap, an arrow, its ring): the cards, the ring, the line and the bars answer in place, so nothing is rebuilt and the changes can move. */
  private choose(i: number): void {
    const w = this.world;
    if (!w || !this.deck) return;
    const cards = [...$('bay-web').querySelectorAll('.pick-card')];
    if (!cards[i] || i === this.pick) return;
    this.pick = i;
    // a choice half made on another card is let go: its button reads Choose again
    if (this.armed) { this.disarm(); return this.render(); }
    cards.forEach((c, k) => c.classList.toggle('sel', k === i));
    this.ringsFor(w);
    this.budgetBar(w);
    this.profileNow(w);
    requestAnimationFrame(() => this.link());
  }

  private web(w: World, tab: Tab): void {
    const nodes = tabNodes(w, tab);
    const tiers = Math.max(...nodes.map((n) => n.tier)), rows = Math.max(...nodes.map((n) => n.row)) + 1;
    // the web takes the rows it needs from the bottom of the screen, the ship what is left above (see the CSS)
    $('bay').style.setProperty('--rows', String(Math.max(rows, 3)));
    $('bay').classList.toggle('dense', rows >= 4);
    // a system's tab: the mod columns read as lists, each name beside its node, so the columns sit further left
    const lists = tab !== 'signals';
    const colX = (tier: number) => (lists ? ([0, 12, 41, 71][tier] ?? 71) : ((tier - 0.5) / Math.max(tiers, 3)) * 100);
    const X = (n: WebNode) => colX(n.tier);
    const Y = (n: WebNode) => ((n.row + 0.5) / Math.max(rows, 3)) * 100;
    const mark = this.markOf(w, tab);
    $('bay-tab-h').replaceChildren(paint(TAB_ICON[tab]), h('span', 'bw-n', t(TABS[tab].name)), h('span', 'bw-s', t(TABS[tab].sub)),
      ...(mark !== 'none' ? [h('span', `bw-m ${mark}`, '', h('i', '', MARK_GLYPH[mark]), h('span', '', t(MARK_WORD[mark])))] : []));

    // the links behind, as hardware: a bus a parent's children share (a fork, drawn as a junction),
    // a bus into a child with two parents (a join), conduits under the live wire, lit where both ends are fitted
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'bay-links');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    const kids = new Map<string, WebNode[]>();
    for (const n of nodes) for (const f of n.from ?? []) kids.set(f, [...(kids.get(f) ?? []), n]);
    /** Where a parent's children branch off (a fork), and where a child's parents come together (a join). */
    const forkX = (a: WebNode) => X(a) + 0.45 * Math.min(...kids.get(a.id)!.map((c) => X(c) - X(a)));
    const joinX = (n: WebNode) => X(n) - 0.45 * Math.min(...(n.from ?? []).map((f) => X(n) - X(NODE[f]!)));
    const junctions: Array<[number, number, string]> = [];
    for (const n of nodes) {
      const parents = (n.from ?? []).map((f) => NODE[f]!);
      if (parents.length > 1) junctions.push([joinX(n), Y(n), 'join']);
      for (const a of parents) {
        const mx = parents.length > 1 ? joinX(n) : kids.get(a.id)!.length > 1 ? forkX(a) : (X(a) + X(n)) / 2;
        if (parents.length === 1 && kids.get(a.id)!.length > 1 && !junctions.some((j) => j[0] === mx && j[1] === Y(a))) junctions.push([mx, Y(a), 'fork']);
        // a wire to a mod its fork has closed goes dark
        const d = `M${X(a)} ${Y(a)} H${mx} V${Y(n)} H${X(n)}`, st = stateOf(w, n.id) === 'closed' ? 'closed' : (w.levels[a.id] ?? 0) > 0 ? ((w.levels[n.id] ?? 0) > 0 ? 'lit' : 'open') : '';
        for (const cls of ['conduit', 'wire']) {
          const line = document.createElementNS(ns, 'path');
          line.setAttribute('d', d);
          line.setAttribute('class', `${cls} ${st}`);
          line.setAttribute('vector-effect', 'non-scaling-stroke');
          svg.append(line);
        }
      }
    }
    const recs = this.advice(w);
    const field = h('div', 'bay-nodes');
    // over each mod column, its choice: when it opens, that it is waiting (a tap lays the mods out side by side), or that it is made
    const sys = tab === 'signals' ? null : tab as PartSystem, arcade = isArcade(w);
    for (const [k, slot] of (sys ? (['a', 'b'] as const) : []).entries()) {
      const f = fork(sys!, slot, w.levels, arcade), state = f.chosen ? 'done' : f.open ? 'lit' : 'wait';
      // "Opens at level 4", "Level 2 · choose one", "Level 2 · chosen": a phone keeps the level alone, its colour saying which
      const word = f.chosen ? [null, t('{mk} · chosen', { mk: Lvl(f.at) })] : f.open ? [null, t('{mk} · choose one', { mk: Lvl(f.at) })] : [t('Opens at'), lvl(f.at)];
      const live = !arcade && state !== 'wait';
      const col = h(live ? 'button' : 'span', `bay-col ${state}`, '', h('i', 'bc-dot', STEP_GLYPH.choose),
        ...(word[0] ? [h('span', 'bc-pre', `${word[0]} `)] : []), h('span', 'bc-w', word[1]!), h('span', 'bc-mk', Lvl(f.at)), ...(live ? [h('span', 'bc-go', '›')] : []));
      col.setAttribute('aria-label', `${word[0] ? `${word[0]} ` : ''}${word[1]}`);
      col.style.left = `${colX(k + 2)}%`;
      if (live) {
        (col as HTMLButtonElement).type = 'button';
        col.title = t('See them side by side');
        col.addEventListener('click', (e) => { e.stopPropagation(); this.openFork(sys!, slot); });
      }
      field.append(col);
    }
    for (const [x, y, kind] of junctions) {
      const j = h('i', `bay-junc ${kind}`);
      j.style.left = `${x}%`;
      j.style.top = `${y}%`;
      field.append(j);
    }
    for (const n of nodes) {
      const st = stateOf(w, n.id), lv = w.levels[n.id] ?? 0, max = maxLevel(n.id);
      // a mod of a choice that is waiting glows; one its fork just closed falls away
      const waiting = isMod(n.id) && (st === 'open' || st === 'short') && !!forkOf(n.id, w.levels, arcade)?.open;
      const b = h('button', `bay-node ${st}${lists && isMod(n.id) ? ' side' : ''}${waiting ? ' fork' : ''}${this.shut.has(n.id) ? ' shut' : ''}${recs.has(n.id) ? ' rec' : ''}${n.id === this.sel ? ' sel' : ''}${n.id === this.fresh?.id ? ' fresh' : ''}`) as HTMLButtonElement;
      b.type = 'button';
      b.style.left = `${X(n)}%`;
      b.style.top = `${Y(n)}%`;
      b.setAttribute('aria-label', `${nameOf(n.id)} · ${isMod(n.id) ? t(lv ? 'Chosen' : st === 'closed' ? 'Closed' : 'Choice') : levelWord(w, n.id, lv)}`);
      // the price where it can be paid soon: fitted-or-ready modules say what the next level costs
      const price = st === 'open' || st === 'short' || st === 'owned' ? priceOf(w, n.id) : 0;
      // three levels: the name, then the level pips, then what it moves (the first figure's label)
      const first = st !== 'max' && st !== 'locked' && st !== 'closed' ? upgradeFigures(w.levels, n.id, !w.bk).find((f) => !f.cost)?.label : undefined;
      b.append(h('span', 'bn-oct', '', nodeIcon(n.id)), max > 1 ? pips(lv, max) : h('span', 'bi-pips'), h('span', 'bn-name', nameOf(n.id)),
        ...(first ? [h('span', 'bn-tag', t(first))] : []), ...(price ? [h('span', 'bn-cost', num(price))] : []));
      b.addEventListener('click', (e) => { e.stopPropagation(); if (this.sel !== n.id) this.disarm(); this.sel = n.id; this.render(); });
      field.append(b);
    }
    $('bay-web').replaceChildren(svg, field);
  }

  /**
   * The selected module: its name and level, what each figure changes, what it draws, and Fit with its price. A mod says
   * what it does first, then what rides on it: what it grows into at level 5, what it pairs with, what it closes, what the
   * ship becomes. A Mark shows its road and what the next one leads to. The paragraph, the advice and the note sit behind (i).
   */
  private inspector(w: World): void {
    const id = this.sel;
    const el = $('bay-insp');
    if (!id) { el.replaceChildren(); return; }
    const node = NODE[id]!;
    const lv = w.levels[id] ?? 0, max = maxLevel(id), next = Math.min(max, lv + 1);
    const why = blockOf(id, w.bayCtx()), more = why !== 'full';
    const arcade = isArcade(w), mod = isMod(id), mark = isMark(id);
    const f = mod ? forkOf(id, w.levels, arcade) : null, taken = mod ? closedBy(id, w.levels, arcade) : null;
    const info = h('button', `bi-i${this.more ? ' on' : ''}`, 'i') as HTMLButtonElement;
    info.type = 'button';
    info.title = t('Details');
    info.setAttribute('aria-label', t('Details'));
    info.setAttribute('aria-expanded', String(this.more));
    info.addEventListener('click', (e) => { e.stopPropagation(); this.more = !this.more; this.render(); });
    // the level: a mod's place in its choice, a Mark's numeral (its road follows), else the level and its pips
    const lvLine = f
      ? h('span', `bi-lv${lv ? ' mine' : taken ? ' shut' : ''}`, '', h('span', '', lv ? `✓ ${t('Chosen')}` : taken ? t('Closed') : t('Choice · one of {n}', { n: f.mods.length })))
      : h('span', 'bi-lv', '', h('span', '', levelWord(w, id, lv)), ...(mark ? [] : [pips(lv, max, more)]));
    const head = h('div', 'bi-h', '', h('span', 'bi-oct', '', nodeIcon(id)), h('div', 'bi-hd', '', h('span', 'bi-name', nameOf(id)), lvLine), info);
    const adv = more && !why ? this.advice(w).get(id) : undefined;
    // a specialisation or salvaged tech has a picture, above the name (desktop; a phone's inspector keeps to the words)
    const pic = artImg('spec', id, 'bi-pic');
    const out: HTMLElement[] = [...(pic ? [pic] : []), head, ...(mark ? [road(w, id)] : []), ...(adv ? [h('p', 'bi-rec', '', h('b', '', `◆ ${t('Recommended')}`))] : [])];
    // what it does, in words: what this level adds, or what a mod gives and takes (the figures wait behind Details);
    // a Mark in the Story asks how its next level goes, and says how the levels so far went
    const how = mark && !arcade;
    const went = how ? takenWays(w, PART_SYSTEM[id]!) : null;
    if (went) out.push(h('p', 'bi-ways', '', h('b', '', t('Your levels')), h('span', '', went)));
    out.push(h('p', 'bi-effect', how ? howText(PART_SYSTEM[id]!) : textOf(id, mod ? 1 : next)));
    // a Mark: what the next one leads to (a choice, a pairing, a mod that grows)
    const road1 = mark && more ? ahead(w, id) : null;
    if (road1) out.push(h('p', `bi-next ${road1.kind}${road1.now ? ' now' : ''}`, '', h('i', '', STEP_GLYPH[road1.kind]), h('span', '', road1.text)));
    if (mod) {
      const g = growth(id), grown = !!lv && (w.levels[markId(PART_SYSTEM[id]!)] ?? 0) >= FOLLOW_AT;
      if (g && !taken) out.push(h('p', 'bi-next grow', '', h('i', '', STEP_GLYPH.grow), h('span', '', grown ? t('Grown: {text}', { text: t(g) }) : `${Lvl(FOLLOW_AT)}: ${t(g)}`)));
      for (const p of taken ? [] : pairsOf(id)) out.push(h('p', 'bi-next pair', '', h('i', '', STEP_GLYPH.pair), h('span', '', t('With {other}: {name}', { other: halfName(p.other), name: t(p.pairing.name) }))));
    }
    // the name the ship would go by (sim/build.ts identity)
    const turns = more && (!why || why === 'krail') ? becomes(w.levels, id) : null;
    if (turns) out.push(h('p', 'bi-becomes', '', h('small', '', t('Ship becomes')), h('b', '', turns)));
    // what a choice closes, last before the button: the trade is read as it is made
    if (mod) {
      const shuts = lv ? [] : closes(id, w.levels, arcade);
      if (shuts.length) out.push(h('p', 'bi-closes', '', h('b', '', t('Closes')), h('span', '', shuts.map(nameOf).join(' · '))));
      if (taken) out.push(h('p', 'bi-closes shut', '', h('b', '', t('You chose')), h('span', '', nameOf(taken))));
    }
    if (more) {
      // past a rating the module says so; the bars along the bottom carry the numbers
      const { use, cap } = budgets(w.levels);
      const warn: string[] = [];
      if ((node.draw.load ?? 0) > 0 && use.load + node.draw.load! > cap.load) warn.push(t(OVER_WORD));
      out.push(...warn.map((x) => h('p', 'bi-warn', x)));
    }
    if (this.more) {
      const note = UPGRADE[id]?.note;
      // the figures, for whoever wants them: what the next level changes, from and to
      const figs = more && !how ? upgradeFigures(w.levels, id, !w.bk).filter((f) => !f.minor) : [];
      const line = (f: Fig) => h('p', `bi-fig ${f.cost ? 'cost' : 'gain'}`, '', h('span', 'bi-fl', t(f.label)), h('span', 'bi-fv', `${f.from} → ${f.to}`));
      out.push(h('div', 'bi-more', '',
        ...(adv ? [h('p', 'bi-why', t(adv.text, adv.vars))] : []),
        ...(figs.length ? [h('div', 'bi-figs', '', ...figs.slice(0, 6).map(line))] : []),
        ...(note && !mod ? [h('p', 'bi-note', t(note))] : [])));
    }
    const armed = this.armed === id;
    const btn = h('button', `bi-go${armed ? ' armed' : ''}`, '') as HTMLButtonElement;
    btn.type = 'button';
    btn.disabled = !!why;
    btn.textContent = mod && lv ? `✓ ${t('Chosen')}` : how && !why ? `${t('Choose how')} · ${num(priceOf(w, id))} ${t('Cyrite')}` : fitWord(w, id, why, armed);
    btn.addEventListener('click', (e) => { e.stopPropagation(); this.install(id); });
    // the climb: what the level after this one will cost, so a ladder that never ends still shows where it goes
    if (more && endlessIn(w, id)) out.push(h('p', 'bi-then', t('The next one costs {n} Cyrite', { n: num(cost(id, lv + 2, false, { ...w.levels, [id]: lv + 1 })) })));
    // the whole trade beside the button: what it gives, what it takes, what each jump will cost
    out.push(h('div', 'bi-buy', '', btn));
    el.replaceChildren(...out);
  }

  /**
   * Along the bottom: the one Load gauge (what the parts draw against the rating, sim/budgets.ts), then what the ship
   * feels from it, three figures. The selected part moves both before it is fitted.
   */
  private budgetBar(w: World): void {
    const { use, cap } = budgets(w.levels), now = felt(w.levels);
    const sel = this.deck ? this.cards()[this.pick] ?? null : this.sel ? NODE[this.sel] : null;
    const can = sel && blockOf(sel.id, w.bayCtx()) !== 'full';
    const nextLevels = can ? bump(w.levels, sel!.id) : null;
    // a Mark in the Story is taken one of its ways: its Load is known, what the ship feels waits for the way
    const how = !!sel && isMark(sel.id) && !isArcade(w);
    const next = nextLevels && !how ? felt(nextLevels) : null, useNext = nextLevels ? budgets(nextLevels).use.load : use.load;
    const capNext = nextLevels ? budgets(nextLevels).cap.load : cap.load;
    $('bay-budget').replaceChildren(this.loadGauge(use.load, cap.load, useNext, capNext), ...(['mass', 'power', 'heat'] as const).map((k) => {
      const { key, lower, unit, abs, dp } = FELT[k], fmt = (v: number) => `${v.toFixed(dp)}`;
      // a fit just moved this figure: it ticks from what it said to what it says now, with the old figure struck beside it
      const shownNow = fmt(now[abs]), was = this.shown[k], moved = !!this.fresh?.moved.has(k) && was !== undefined && was !== shownNow;
      this.shown[k] = shownNow;
      const fig = h('span', 'bb-n', shownNow);
      const val = h('b', `bb-v${moved ? ' bump' : ''}`, '', fig);
      const then = next ? fmt(next[abs]) : shownNow;
      if (moved) {
        tick(fig, was!, shownNow);
        val.prepend(h('s', 'bb-was', was!));
        setTimeout(() => this.open && this.world && this.budgetBar(this.world), 1500);
      } else if (then !== shownNow) val.append(h('em', '', ` → ${then}`));
      val.append(h('small', '', ` ${unit}`));
      // better (teal) or worse (gold): cooldown is better when lower
      if (then !== shownNow) val.classList.add((next![key] < now[key]) === lower ? 'better' : 'worse');
      const over = use.load > cap.load;
      const box = h('span', `bb felt ${k}${over ? ' over' : ''}`, '', h('span', 'bb-l', t(BUDGET_WORD[k]), val), this.liftPanel(w, k, key, over ? k : null));
      box.tabIndex = 0;
      return box;
    }));
  }

  /** The Load gauge: drawn against the rating, the free share marked, the selected part's draw blinking ahead of the fill. */
  private loadGauge(use: number, cap: number, useNext: number, capNext: number): HTMLElement {
    // the bar runs to a quarter past the rating, so running over shows; the rating sits at 80% along, the free share before it
    const top = Math.max(cap, capNext) * 1.25, at = (v: number) => Math.round(Math.min(1, Math.max(0, v / top)) * 1000) / 10;
    const share = use / cap, state = share > 1 ? 'over' : share >= FEEL.free ? 'warn' : '';
    const word = state === 'over' ? 'Overloaded' : state === 'warn' ? 'Near the rating' : '';
    const bar = h('i', `bb-bar${state ? ` ${state}` : ''}`, '', h('i', 'bb-fill'), h('i', 'bb-mark'), h('i', 'bb-mark free'));
    bar.style.setProperty('--at', `${at(use)}%`);
    bar.style.setProperty('--stock', `${at(capNext)}%`);
    bar.style.setProperty('--free', `${at(capNext * FEEL.free)}%`);
    if (useNext !== use) {
      const d = h('i', 'bb-delta worse');
      d.style.left = `${Math.min(at(use), at(useNext))}%`;
      d.style.width = `${Math.abs(at(useNext) - at(use))}%`;
      bar.append(d);
    }
    // the rating is part of the reading, so it stays on a phone too (a phone drops the units' <small>)
    const val = h('b', 'bb-v', '', h('span', 'bb-n', String(use)), h('span', 'bb-cap', `/ ${capNext}`));
    if (useNext !== use) { val.append(h('em', '', ` → ${useNext}`)); if (useNext > capNext) val.classList.add('worse'); }
    else if (capNext !== cap) { val.append(h('em', '', ` ${t('rating')} → ${capNext}`)); val.classList.add('better'); }
    const lift = h('span', 'bb-lift', '', h('span', 'bb-lh', t('Load')),
      h('span', 'bb-lw', t('Every part draws on the Load. Past three quarters of the rating the ship slows a little; past the rating it is Overloaded: slower off the mark, at the top and to fire. A Reactor in the Hull raises the rating.')));
    const box = h('span', `bb load${state ? ` ${state}` : ''}`, '', h('span', 'bb-l', t('Load'), ...(word ? [h('span', 'bb-w', '', h('i', '', '▲'), h('span', 'bb-wt', t(word)))] : []), val), bar, lift);
    box.tabIndex = 0;
    return box;
  }

  /** What would lift a stat, shown on hover, focus or tap of its bar: the parts to fit, best first, and why it is held back. */
  private liftPanel(w: World, load: BarKey, key: 'accel' | 'speed' | 'cooldown', over: BarKey | null): HTMLElement {
    const list = lifters(w.bayCtx(), key);
    const can = !isArcade(w);
    const rows = list.map((l) => {
      const row = h(can ? 'button' : 'span', 'bb-up', '', h('span', 'bb-un', nameOf(l.id)), h('b', '', `+${Math.round(l.gain * 100)}%`), ...(l.wait === 'path' && NODE[l.id]!.from?.length ? [h('small', '', t('Fit {name} first', { name: nameOf(NODE[l.id]!.from![0]!) }))] : l.wait ? [h('small', '', t(WHY.needs))] : []));
      if (can) row.addEventListener('click', (e) => { e.stopPropagation(); this.view = NODE[l.id]!.tab; this.sel = l.id; this.render(); });
      return row;
    });
    return h('span', 'bb-lift', '', h('span', 'bb-lh', t('To raise {stat}', { stat: t(BUDGET_WORD[load]) })),
      ...(over ? [h('span', 'bb-lw', t(OVER_WORD))] : []),
      ...(rows.length ? rows : [h('span', 'bb-lw', t('Nothing in reach lifts this yet'))]));
  }
}
