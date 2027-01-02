import { artImg } from './art';
import { EXPANSE_KINDS, placeOfPort, planetOf } from '../content/art';
import { affordable, cheapest } from '../sim/bay';
import { needsTorpedoFit } from '../sim/tutor';
import { GIFT_LINE, guideStep, MEET_COPY, STEP_COPY, type GuideStep } from '../sim/firstdock';
import type { World } from '../sim/world';
import type { Post } from '../sim/postings';
import { coach, uncoach } from './coach';
import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { BoardPage, boardLine, postAway } from './jobboard';
import { num, plural, t } from '../i18n';
import { hostName } from '../content/berths';
import supplyBackdrop from '../assets/wayward-supply-background.webp?url';

// The pictures (icons, item art, the hangar) come from src/assets/supply.
const PICS = import.meta.glob('../assets/supply/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** Fetch and decode the port's pictures now, in a quiet moment, so the first dock does not pay for them. */
export function preloadPort(): void {
  for (const url of [supplyBackdrop, ...Object.values(PICS)]) {
    const img = new Image();
    img.src = url;
    void img.decode?.().catch(() => undefined);
  }
}

function pic(name: string, cls: string): HTMLImageElement {
  const img = new Image();
  img.src = PICS[`../assets/supply/${name}.webp`] ?? '';
  img.alt = '';
  img.className = cls;
  img.draggable = false;
  img.addEventListener('error', () => img.remove(), { once: true });
  return img;
}

// ── the port ──────────────────────────────────────────────────────────────
// Docked: the world waits while you trade. Top to bottom: what the ship holds
// (Cyrite to spend, then jump fluid and supplies, each with its one Fill
// button), the refit bay (free to enter; it prices its own modules), the job
// postings where there is a board (a page of this same panel, ui/jobboard.ts)
// and the departure: where she is off to, and the way out. That is Cast off,
// or, where somebody here has a word for her first (content/berths.ts), the
// talk with them, which casts off itself (main.ts).
// The yard mends the hull for nothing, so there is no hull to buy. Every port
// sets its own prices, and the Net marks them up. The panel is redrawn after
// every trade, so every price and every "can't" is live. Entries sit in rows
// (supplies · bay · jobs · cast off, as they are on screen); the arrows move
// between them, Space or a click uses one, Enter casts off. The lane is chosen
// on the chart, not here.
// The yard's modules are in the refit bay, fitted only while docked.

/** One thing to press: a service, the stop or Cast off. */
type Entry = { key: 'bay' | 'fuel' | 'supplies' | 'jobs' | 'cast'; ok: boolean; go: () => void; el?: HTMLElement };
type Buyable = 'fuel' | 'supplies';

/** The rows the arrows walk, top to bottom as they are on screen (keys of the entries, left to right). */
// no jump fluid on sale (owner, 28 November 2026: a jump takes none)
const ROWS: Entry['key'][][] = [['supplies'], ['bay'], ['jobs'], ['cast']];

/** The lane out of here, for the departure line (the lane itself is plotted on the chart). */
export interface Course {
  lanes: () => Array<{ id: string; name: string; cyrite: number; days: number; note: string }>;
  current: () => string | null;
}

/** The entry each step of the guided first visit selects. */
const SEL_OF: Record<GuideStep, Entry['key']> = { supplies: 'supplies', refit: 'bay', launch: 'cast' };

/** What a port says of the ship's state, and what to do about it (World.warnings). */
const PORT_WARN = {
  empty: 'Out of supplies · handling is reduced. Buy more here.',
  low: 'Supplies low · only a few jumps remain before performance drops. Buy more here.',
  overloaded: 'Overloaded · slower to turn, run and fire. Fit a bigger Reactor at the bay to fix this.',
} as const;

export class PortPanel {
  private off: (() => void) | null = null;
  private sel: Entry['key'] = 'bay';
  private opened = 0;
  private entries: Entry[] = [];
  private world: World | null = null;
  private onLeave: (() => void) | null = null;
  private onBay: (() => void) | null = null;
  private course: Course | null = null;
  /** Saves what she took off the board, or put back up on it. */
  private keep: () => void = () => undefined;
  /** The line under the services: what the last press did. */
  private msg = '';
  /** The job postings are up in place of the dock. */
  private onBoard = false;
  private readonly board = new BoardPage((took) => this.offBoard(took), () => this.keep());

  get open(): boolean {
    return !$('port').hidden;
  }

  /** Open on the world's dock. `onBay` opens the refit bay; the dock comes back when it closes. `keep` saves as a job is taken or handed back. */
  show(world: World, onLeave: () => void, onBay: () => void, course: Course | null = null, keep: () => void = () => undefined): void {
    this.close();
    this.keep = keep;
    this.world = world;
    this.course = course;
    this.onLeave = onLeave;
    this.onBay = onBay;
    this.opened = performance.now();
    // the guided first visit starts on its step (sim/firstdock.ts); else on the bay
    this.sel = SEL_OF[guideStep(world) ?? 'refit'];
    // the yard mends the hull while the ship is docked
    // arriving hurt (half the plates or fewer, before the yard mends them) shows the limping scene in place of the place's banner
    const hurt = world.plates * 2 <= world.stats.maxPlates;
    const mended = world.mendAtDock();
    this.msg = mended ? t('Hull mended at the dock · {n} plates', { n: mended }) : '';
    $('port-t').textContent = world.bk?.port?.name ?? t('Port');
    // a banner of the place, where the build has one for who holds it
    // an Expanse hub shows its own kind of place (supply hub, hidden haven, free market), by where it stands on the lane
    const hubAt = world.bk?.port ? world.bk.def.expanse?.hubs.findIndex((x) => x.name === world.bk!.port!.name) ?? -1 : -1;
    const own = hubAt >= 0 && EXPANSE_KINDS[hubAt] ? artImg('expanse', EXPANSE_KINDS[hubAt]!, 'port-pic') : null;
    const banner = world.bk?.port ? (hurt && artImg('debrief', 'limping', 'port-pic')) || own || artImg('place', placeOfPort(world.bk.port.name, !!world.bk.def.netted), 'port-pic') : null;
    $('port-art').hidden = !banner;
    // and, in its corner, the planet this system hangs over
    const planet = banner && world.bk?.def.name ? artImg('planet', planetOf(world.bk.def.name), 'port-planet') : null;
    $('port-art').replaceChildren(...(banner ? [banner] : []), ...(planet ? [planet] : []));
    // where this is (the system) and what the port asks of the crew
    $('port-s').textContent = [world.bk?.def.name ? t(world.bk.def.name) : '', t(world.bk?.def.netted ? 'Custody checks IDs here' : 'Nobody checks your ID')].filter(Boolean).join(' · ');
    const x = $('port-x');
    // (the guard is read as it is pressed: coming back from the board starts it again)
    x.onclick = (e) => guarded(this.opened, () => this.leave())(e);
    x.onpointerdown = (e) => e.stopPropagation();
    // the header's words are shortcuts: Trade walks to the stores, Refit opens the bay, Jobs the board where there is one
    const jump: Record<string, () => void> = { trade: () => this.pick('supplies'), refit: () => this.act('bay'), jobs: () => this.act('jobs') };
    for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('#port .dk-nav button'))) {
      b.onclick = (e) => guarded(this.opened, () => jump[b.dataset.go ?? '']?.())(e);
      b.onpointerdown = (e) => e.stopPropagation();
      if (b.dataset.go === 'jobs') b.hidden = !boardLine(world)?.open;
    }
    this.render();
    $('port').hidden = false;
    this.off = keys((e) => {
      // (a press that opened the board, or came back from it, never answers what is under it too)
      if (performance.now() - this.opened < GUARD) return true;
      if (this.onBoard) {
        if (e.code === 'Escape' || e.code === 'Backspace') this.offBoard(null);
        else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') this.board.act();
        else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') this.board.move(0, e.code === 'ArrowUp' ? -1 : 1);
        else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') this.board.move(e.code === 'ArrowLeft' ? -1 : 1, 0);
        else return e.code === 'Tab';
        return true;
      }
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape') return this.leave(), true;
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { this.move(0, e.code === 'ArrowUp' ? -1 : 1); return true; }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { this.move(e.code === 'ArrowLeft' ? -1 : 1, 0); return true; }
      if (e.code === 'Space') return this.act(this.sel), true;
      return e.code.startsWith('Arrow') || e.code === 'Tab';
    }, ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  }

  close(): void {
    uncoach();
    this.off?.();
    this.off = null;
    this.face(false);
    $('port').hidden = true;
  }

  /** The dock, or the job postings in its place (the picture of the place stays). */
  private face(board: boolean): void {
    this.onBoard = board;
    $('port-jobs').hidden = !board;
    $('port-jobs').parentElement!.classList.toggle('on-jobs', board);
    $('port').setAttribute('aria-labelledby', board ? 'pj-h' : 'port-t');
    $('port').scrollTop = 0;
  }

  private toBoard(): void {
    uncoach();
    this.opened = performance.now();
    this.face(true);
    this.board.show(this.world!);
  }

  /** Back at the dock: with a job just taken, the way out is next. */
  private offBoard(took: Post | null): void {
    this.opened = performance.now();
    this.face(false);
    this.sel = took ? 'cast' : 'jobs';
    this.msg = took ? t('{job} is yours · you’re off there next', { job: t(took.def.scene.name) }) : '';
    this.render();
  }

  padInput(p: PadEdges): void {
    if (!this.open || performance.now() - this.opened < GUARD) return;
    if (this.onBoard) {
      if (p.up || p.down) this.board.move(0, p.up ? -1 : 1);
      else if (p.left || p.right) this.board.move(p.left ? -1 : 1, 0);
      else if (p.a) this.board.act();
      else if (p.b) this.offBoard(null);
      return;
    }
    if (p.up) this.move(0, -1);
    else if (p.down) this.move(0, 1);
    else if (p.left) this.move(-1, 0);
    else if (p.right) this.move(1, 0);
    else if (p.a) this.act(this.sel);
    else if (p.b) this.leave();
  }

  /** Walk the rows: sideways within one, up or down to the nearest pressable entry of the next row that has one. */
  private move(dx: number, dy: number): void {
    const live = (k: Entry['key']) => !!this.entries.find((e) => e.key === k)?.ok;
    let r = ROWS.findIndex((row) => row.includes(this.sel)), c = ROWS[r]!.indexOf(this.sel);
    if (dx) {
      const row = ROWS[r]!.filter(live), at = row.indexOf(this.sel);
      const next = row[at + dx];
      if (next) this.sel = next;
    } else {
      for (let n = r + dy; n >= 0 && n < ROWS.length; n += dy) {
        const row = ROWS[n]!.filter(live);
        if (!row.length) continue;
        // keep the column where the row is as wide, else the nearest
        const want = Math.min(c, ROWS[n]!.length - 1);
        this.sel = row.reduce((a, b) => (Math.abs(ROWS[n]!.indexOf(b) - want) < Math.abs(ROWS[n]!.indexOf(a) - want) ? b : a));
        break;
      }
    }
    this.mark();
  }

  private act(key: Entry['key']): void {
    const w = this.world, e = this.entries.find((x) => x.key === key);
    if (!w || !e || !e.ok) return;
    this.sel = key;
    e.go();
  }

  /** Out: cast off, or to whoever waits to talk to her here, whose talk is the way out (World.berthSeen). */
  private leave(): void {
    const w = this.world;
    this.close();
    this.world = null;
    if (!w?.berthDue()) w?.undock();
    this.onLeave?.();
  }

  /** The selection highlight, moved without redrawing. */
  private pick(key: Entry['key']): void {
    if (!this.entries.find((e) => e.key === key)?.ok) return;
    this.sel = key;
    this.mark();
  }

  private mark(): void {
    for (const e of this.entries) e.el?.classList.toggle('sel', e.key === this.sel);
  }

  /** The most one press can buy now: what there is room for, as far as the Cyrite reaches. */
  private most(w: World, key: Buyable): number {
    const price = key === 'fuel' ? w.fluidPrice : w.prices[key];
    const room = key === 'fuel' ? Math.floor(w.tankCap - w.fuel) : w.supplyMax - w.supplies;
    return Math.max(0, Math.min(room, Math.floor(w.cyrite / price)));
  }

  private render(): void {
    const w = this.world!;
    // keep the selection on something that still works (a trade can use up the last of what it was on)
    const p = this.plan(w);
    this.entries = p.entries;
    if (!this.entries.find((e) => e.key === this.sel)?.ok) this.sel = this.entries.find((e) => e.ok)?.key ?? 'cast';
    // what the ship holds: Cyrite, then the two things bought here, each with its one button
    const cell = (ico: string, k: string, v: string, sub?: string, cls = '', act?: HTMLElement) => h('span', `ps-c ${cls}`, '', pic(ico, 'ps-pic'), h('span', 'ps-t', '', h('span', 'k', k), h('b', '', v), ...(sub ? [h('span', 'ps-sub', sub)] : [])), ...(act ? [act] : []));
    const gift = w.firstDock?.gift ?? 0;
    $('port-stock').replaceChildren(
      cell('ico-cyrite', t('Cyrite'), num(Math.floor(w.cyrite)), gift ? t('+{n} from Sam', { n: num(gift) }) : undefined, gift ? 'ok' : ''),
      cell('ico-supplies', t('Supplies'), `${w.supplies}/${w.supplyMax}`, p.sub.supplies, 'buyc', p.act.supplies),
    );
    // the ship's trouble and where it is mended: the stores here, the weight in the bay
    const warn = w.warnings.map((k) => t(PORT_WARN[k], { n: w.weightFuel }));
    const el = $('port-warn');
    el.hidden = !warn.length;
    el.replaceChildren(...warn.map((l) => h('span', '', l)));
    // the services
    $('port-bay').replaceChildren(...p.bay);
    $('port-msg').textContent = this.msg;
    this.departure(w);
    this.guide(w);
    this.mark();
  }

  /**
   * The guided first visit (sim/firstdock.ts): three steps in a strip, the one in hand lit, one line on what to do and
   * why, and Sam's top-up if he sent one. Nothing here locks: the strip only says the order.
   */
  private guide(w: World): void {
    const el = $('port-guide'), step = guideStep(w);
    el.hidden = !step;
    // the lead glow moves to the step's own control
    $('port-x').classList.toggle('lead', step === 'launch');
    if (!step) { el.replaceChildren(); uncoach(); return; }
    const order: GuideStep[] = ['supplies', 'refit', 'launch'], at = order.indexOf(step);
    // (the last step is the way out, or whoever has a word for her on it)
    const b = w.berthDue(), copy = (k: GuideStep) => (k === 'launch' && b ? MEET_COPY : STEP_COPY[k]), vars = { who: b ? t(hostName(b)) : '' };
    const steps = h('ol', 'pg-steps', '', ...order.map((k, i) => h('li', i < at ? 'done' : i === at ? 'now' : '', '', h('b', '', i < at ? '✓' : String(i + 1)), h('span', '', t(copy(k).name, vars)))));
    const gift = w.firstDock?.gift ?? 0;
    el.replaceChildren(steps, ...(gift ? [h('p', 'pg-gift', t(GIFT_LINE, { n: num(gift) }))] : []));
    el.setAttribute('aria-label', `${t(copy(step).line, vars)}. ${t(copy(step).why, vars)}`);
    // the step itself is a tooltip that points at the control to press (ui/coach.ts)
    const target = step === 'supplies' ? $('port-stock').querySelector<HTMLElement>('.pl-go') : step === 'refit' ? $('port-bay').querySelector<HTMLElement>('.port-l.bay .pl-go') : $('port-x');
    if (target) coach(target, t(copy(step).line, vars), t(copy(step).why, vars), step === 'launch' ? 'above' : 'below');
  }

  /** The departure block: the job she has just taken on, else where the lane goes. */
  private departure(w: World): void {
    const c = this.course, lanes = c?.lanes() ?? [];
    const now = c ? lanes.find((x) => x.id === c.current()) ?? lanes[0] : undefined;
    const dest = now?.name ?? (w.bk ? t(w.bk.def.dest) : ''), job = w.jobBoard.led ? w.jobBoard.waiting(w) : null;
    $('port-dest').textContent = job ? t(job.def.scene.name) : dest ? t('Bound for {dest}', { dest }) : t('Out of the system');
    const meta = job ? [t('{far} away', { far: postAway(w, job) }), dest ? t('then on to {dest}', { dest }) : ''] : [now ? plural(now.days, '{n} day', '{n} days') : '', now?.note];
    $('port-dmeta').textContent = meta.filter(Boolean).join(' · ');
    const st = $('port-dstat');
    st.className = 'pd-stat ok';
    st.replaceChildren(document.createTextNode(job ? t('Course set') : t('Ready to jump')));
    $('port-pin').replaceChildren(pic('act-pin', 'pinico'));
    const b = w.berthDue();
    $('port-x').textContent = b ? t('Talk to {who}', { who: t(hostName(b)) }) : t('Cast off');
    this.entries.find((x) => x.key === 'cast')!.el = $('port-x');
  }

  /** The port's entries and the rows that show them. */
  private plan(w: World): { entries: Entry[]; bay: HTMLElement[]; act: Partial<Record<Buyable, HTMLElement>>; sub: Partial<Record<Buyable, string>> } {
    const P = w.prices;
    // the first visit of the training: only the bay is open, and it says to start there (sim/tutor.ts)
    const first = needsTorpedoFit(w);
    const entries: Entry[] = [];
    const remember = (key: Entry['key'], ok: boolean, el: HTMLElement, go: () => void) => { entries.push({ key, ok, go, el }); };
    // the bay: free to enter; the count is what the bay itself would let you fit now
    const ctx = w.bayCtx(), can = affordable(ctx), next = can ? null : cheapest(ctx);
    const bayName = t('Refit bay'), bayText = t('Browse weapons, systems and ship upgrades.');
    const bayState = first ? t('Start here · fit your torpedoes') : can ? plural(can, '{n} upgrade you can afford', '{n} upgrades you can afford') : next ? t('Cheapest part: {n} Cyrite', { n: num(next.cost) }) : t('No upgrades you can afford yet');
    const step = guideStep(w);
    const bay = h('button', `port-l bay${first || step === 'refit' ? ' lead' : ''}`, '',
      h('span', 'pl-id', '', pic('act-repair', 'pl-art bayico'), h('span', 'pl-m', '', h('span', 'pl-t', bayName), h('span', 'pl-d', bayText), h('span', `pl-badge ${can || first ? 'ok' : 'none'}`, bayState))),
      pic('bay-hero', 'bay-hero'),
      h('span', 'pl-go', t('Open refit bay')),
    ) as HTMLButtonElement;
    bay.type = 'button';
    bay.setAttribute('aria-label', `${bayName}. ${bayText} ${bayState}`);
    bay.onclick = guarded(this.opened, () => this.act('bay'));
    bay.onpointerdown = (e) => e.stopPropagation();
    remember('bay', true, bay, () => { this.close(); this.onBay?.(); });
    // a purchase: one Fill button that tops the store up as far as the Cyrite reaches; the line under the count says what it costs
    const act: Partial<Record<Buyable, HTMLElement>> = {}, sub: Partial<Record<Buyable, string>> = {};
    const buy = (key: Buyable, price: number, done: boolean, did: (n: number, c: number) => string) => {
      const most = this.most(w, key);
      const ok = !first && w.canBuy(key);
      const need = Math.max(0, Math.ceil(price - w.cyrite));
      sub[key] = first ? t('Locked · use the bay first') : done ? t('Full') : need ? t('Need {n} more Cyrite', { n: num(need) }) : t('{n} for {c} Cyrite', { n: most, c: num(most * price) });
      const go = h('button', `pl-go${step === key ? ' lead' : ''}`, ok ? `${t('Fill')} +${most}` : t('Fill')) as HTMLButtonElement;
      go.type = 'button';
      go.disabled = !ok;
      go.onclick = guarded(this.opened, () => this.act(key));
      go.onpointerdown = (e) => { e.stopPropagation(); this.sel = key; this.mark(); };
      act[key] = go;
      remember(key, ok, go, () => {
        let got = 0;
        for (let i = 0; i < most && w.buy(key); i++) got++;
        this.msg = got ? did(got, got * price) : '';
        this.render();
      });
    };
    buy('supplies', P.supplies, w.supplies >= w.supplyMax, (n, c) => t('Bought {n} supplies · −{c} Cyrite', { n, c: num(c) }));
    // the job postings, where there is a board: a strip under the bay
    const b = boardLine(w), rows = [bay];
    if (b) {
      const name = t('Job postings'), ok = b.open && !first;
      const strip = h('button', 'port-l jobs', '',
        h('span', 'pl-id', '', pic('act-jobs', 'pl-art bayico'), h('span', 'pl-m', '', h('span', 'pl-t', name), h('span', `pl-badge ${b.open || b.has ? 'ok' : 'none'}${b.has ? ' yours' : ''}`, b.line))),
        b.art, ...(b.open ? [h('span', 'pl-go', t('See the jobs'))] : [])) as HTMLButtonElement;
      strip.type = 'button';
      strip.disabled = !ok;
      strip.setAttribute('aria-label', `${name}. ${b.line}`);
      strip.onclick = guarded(this.opened, () => this.act('jobs'));
      strip.onpointerdown = (e) => e.stopPropagation();
      remember('jobs', ok, strip, () => this.toBoard());
      rows.push(strip);
    }
    entries.push({ key: 'cast', ok: true, go: () => this.leave() });
    return { entries, bay: rows, act, sub };
  }
}
