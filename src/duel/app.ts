import '../styles/duel.css';
import { ARENA_FILL, CELL_NAME, DUEL_SHIPS, duelShip, MAX_PILOTS, SHIP_SLOTS, type DuelShipId } from '../content/duel';
import { FixedStepLoop } from '../core/loop';
import { touchFirst } from '../input/device';
import { Input } from '../input/input';
import { DuelView, ShipShowcase } from '../render/duel';
import { TIERS, tierIndex } from '../render/quality';
import { createRenderer, fitRenderer } from '../render/renderer';
import { flightControls, type FlightControls } from '../sim/controls';
import { botControls } from '../sim/duel/bot';
import { Rollback, type NetMsg } from '../sim/duel/rollback';
import { DuelWorld, type DuelEvent } from '../sim/duel/world';
import { t } from '../i18n';
import { ArenaLink, arenaStatus, type LinkState, type RoomMsg } from './net';

// ── the Duel: one arena, up to eight pilots, each on their own device ─────────────────────
// `?duel` (the title's "Duel"): one card says what the arena is, shows the ships one at a time, and goes in. The first
// pilot in starts the fight, alone if need be; others drop in and leave whenever they like. Each device runs the whole
// fight and only controls cross the wire (sim/duel/rollback.ts); the arena (worker/duel.ts) seats eight. There is no
// pause online, only a menu over the fight. Practice against bots is the same arena offline. docs/DUEL.md.

type Screen = 'arena' | 'entering' | 'fight' | 'over';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const SHIP_KEY = 'wayward.duel.ship';
const IDLE: FlightControls = { turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false };
/** Bots in a practice fight. */
const PRACTICE_BOTS = 2;
const shipName = (id: string): string => t(duelShip(id as DuelShipId).name);

export function startDuel(root: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  const touch = touchFirst();
  const tier = TIERS[Math.max(0, tierIndex(params.get('quality') ?? (touch ? 'phone' : 'high')))]!;
  const canvas = h('canvas', 'du-view');
  const ui = h('div', 'du-ui');
  // the game's own touch controls come along (the stick, the trigger, roll, reverse, the pause button)
  const touchLayer = document.getElementById('touch');
  // the icon sprites those buttons draw from (<use href="#tb-laser">) live in the page too: keep them
  for (const sprite of root.querySelectorAll('svg')) if (sprite.querySelector('symbol')) document.body.append(sprite);
  root.replaceChildren(canvas, ...(touchLayer ? [touchLayer] : []), ui);
  root.classList.add('du-app');
  const renderer = createRenderer(canvas, tier);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const showcase = new ShipShowcase(renderer, tier, 0x5eed + new Date().getDate());

  let screen: Screen = 'arena';
  let ship = (localStorage.getItem(SHIP_KEY) as DuelShipId | null) ?? 'wayward';
  if (!DUEL_SHIPS.some((s) => s.id === ship)) ship = 'wayward';
  showcase.show(ship);
  let link: ArenaLink | null = null;
  let rb: Rollback | null = null;
  let practice: DuelWorld | null = null;
  let me = 0;
  let view: DuelView | null = null;
  let menuOpen = false;
  let paused = false;
  /** The arena as last asked: pilots in it and seats in all (null: not heard, or out of reach). */
  let status: { pilots: number; max: number } | null | undefined;
  let statusAt = 0;
  const countLine = h('p', 'du-them-l');
  let goBtn: HTMLButtonElement | null = null;
  /** Messages that arrive while this device is joining a fight, played to the rollback once it exists. */
  let held: NetMsg[] | null = null;
  let steps = 0;
  let quitting = false;
  const world = (): DuelWorld | null => rb?.world ?? practice;
  const pilotName = (seat: number): string => (seat === me ? t('You')
    : DuelWorld.isBot(seat) ? t('Bot {n}', { n: seat - MAX_PILOTS + 1 })
    : practice ? t('Bot {n}', { n: seat }) : t('Pilot {n}', { n: seat + 1 }));

  const button = (text: string, cls: string, fn: () => void): HTMLButtonElement => {
    const b = h('button', `ng-n ${cls}`, text);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  };
  const sheet = (cls: string): HTMLDivElement => { const s = h('div', `sheet ${cls}`); s.hidden = true; return s; };
  const panel = (kick: string, title: string, sub = '', cls = 'panel narrow'): HTMLDivElement => {
    const p = h('div', cls);
    const hd = h('header', 'ph');
    hd.append(h('span', 'kick', kick), h('h2', '', title), h('span', 'sub', sub));
    p.append(hd);
    return p;
  };

  const pickSheet = sheet('du-pick du-left');
  const enterSheet = sheet('du-enter du-left');
  const overSheet = sheet('du-over');
  const fightMenu = sheet('du-fmenu');

  // ── the HUD ──
  const hud = h('div', 'du-hud');
  hud.hidden = true;
  const score = h('div', 'du-score');
  const name = h('span', 'du-pn'), nums = h('b', 'du-nums');
  score.append(name, nums);
  const bars = h('div', 'du-hp');
  const hullM = h('div', 'du-meter hull'), shieldM = h('div', 'du-meter shield');
  hullM.append(h('i')); shieldM.append(h('i'));
  bars.append(h('span', 'du-ml', t('Shield')), shieldM, h('span', 'du-ml', t('Hull')), hullM);
  const side = h('div', 'du-side');
  const board = h('ol', 'du-board');
  const netLine = h('span', 'du-net');
  side.append(board, netLine);
  const markers = Array.from({ length: SHIP_SLOTS }, () => h('div', 'du-foe'));
  const note = h('div', 'du-note');
  const note1 = h('b'), note2 = h('span');
  note.append(note1, note2);
  hud.append(score, bars, side, ...markers, note);
  let noteT = 0;
  /** The step the table was last drawn at (-1: draw it on the next frame). */
  let boardAt = -1;
  // a toast over the sheets (a copied link, a failed connection)
  const toast = h('div', 'du-toast');
  ui.append(hud, pickSheet, enterSheet, fightMenu, overSheet, toast);
  let toastT = 0;

  function show(s: Screen): void {
    screen = s;
    pickSheet.hidden = s !== 'arena';
    enterSheet.hidden = s !== 'entering';
    overSheet.hidden = s !== 'over';
    hud.hidden = s !== 'fight';
    if (s !== 'fight') { fightMenu.hidden = true; menuOpen = false; }
    document.documentElement.classList.toggle('du-flying', s === 'fight');
    // the game's own page hides its HUD and touch controls until a run launches (main.css .prelaunch): the Duel never
    // launches a run, so it clears that, or a phone gets no stick, buttons or pause in the fight
    document.documentElement.classList.remove('prelaunch', 'paused', 'panel-open');
    // every Duel ship has a second weapon (torpedo or mine): its button shows
    document.documentElement.classList.toggle('has-torps', s === 'fight');
    if (s !== 'fight' && s !== 'over') { view?.dispose(); view = null; fit(); }
    ((ui.querySelector('.sheet:not([hidden]) .du-ready:not([disabled])') ?? ui.querySelector('.sheet:not([hidden]) button:not([disabled])')) as HTMLElement | null)?.focus();
  }

  // ── the picker: one ship at a time, turning on the canvas behind; online it is also the room's lobby ──
  function setShip(id: DuelShipId): void {
    ship = id;
    localStorage.setItem(SHIP_KEY, ship);
    showcase.show(ship);
    drawPick();
  }
  function stepShip(by: number): void {
    const i = DUEL_SHIPS.findIndex((s) => s.id === ship);
    setShip(DUEL_SHIPS[(i + by + DUEL_SHIPS.length) % DUEL_SHIPS.length]!.id);
  }

  // ── the arena card: what it is, who is in, the ships one at a time, and the way in ──
  function drawPick(): void {
    const s = duelShip(ship);
    const p = panel(t('Duel'), t('The arena'), '', 'panel du-pick-p');
    p.append(h('p', 'du-wait', t('One open arena for up to {n} pilots, everyone against everyone. Go in any time, leave any time. Bots fly with you while it’s quiet.', { n: MAX_PILOTS })));
    p.append(countLine);
    // the carousel: previous, the ship, next
    const car = h('div', 'du-car');
    const prev = button('‹', 'du-arrow', () => stepShip(-1));
    const next = button('›', 'du-arrow', () => stepShip(1));
    prev.setAttribute('aria-label', t('Previous ship'));
    next.setAttribute('aria-label', t('Next ship'));
    const mid = h('div', 'du-shipcard');
    const top = h('div', 'du-top');
    top.append(h('b', 'du-name', t(s.name)), h('span', 'du-maker', t(s.maker)));
    const barsEl = h('div', 'du-bars');
    for (const [label, n] of [[t('Speed'), s.bars.speed], [t('Handling'), s.bars.handling], [t('Armour'), s.bars.armour], [t('Firepower'), s.bars.firepower]] as const) {
      const b = h('span', 'du-bar');
      b.append(h('i', '', label));
      const pips = h('span', 'du-pips');
      for (let j = 0; j < 5; j++) pips.append(h('u', j < n ? 'on' : ''));
      b.append(pips);
      barsEl.append(b);
    }
    const dots = h('div', 'du-dots');
    for (const x of DUEL_SHIPS) dots.append(h('i', x.id === ship ? 'on' : ''));
    mid.append(top, h('p', 'du-line', t(s.line)), barsEl, dots);
    car.append(prev, mid, next);
    p.append(car);
    const acts = h('div', 'du-acts');
    goBtn = button(t('Enter the arena'), 'ochre du-ready', () => enterArena());
    acts.append(goBtn, button(t('Practise against bots'), '', () => startPractice()), button(t('Back'), 'dim', () => { location.search = ''; }));
    p.append(acts, h('p', 'du-keys', touch ? t('Swipe or tap the arrows to change ship') : t('← → to change ship')));
    // keep the keyboard's place across the redraw: the same arrow, or the way in
    const at = pickSheet.contains(document.activeElement) ? (document.activeElement as HTMLElement).getAttribute('aria-label') ?? 'ready' : '';
    pickSheet.replaceChildren(p);
    drawStatus();
    if (at) ((at === 'ready' ? p.querySelector('.du-ready') : p.querySelector(`[aria-label="${at}"]`)) as HTMLElement | null)?.focus();
  }

  /** The card's line on who is in, and the way in shut while the arena is full. Changed in place, so the card
   *  doesn't play its entrance again every few seconds. */
  function drawStatus(): void {
    const full = !!status && status.pilots >= status.max;
    countLine.classList.toggle('ok', !!status && status.pilots > 0 && !full);
    countLine.textContent = status === undefined ? t('Checking the arena…')
      : status === null ? t('The arena can’t be reached just now')
      : full ? t('The arena is full ({n} of {n}) · try again in a moment', { n: status.max })
      : status.pilots === 0 ? t('Nobody else is in · bots will fly with you till someone joins')
      : status.pilots === 1 ? t('1 pilot flying now') : t('{n} pilots flying now', { n: status.pilots });
    if (goBtn) goBtn.disabled = full;
  }

  /** Asks the arena how many are in, now and every few seconds while the card is up. */
  function poll(): void {
    statusAt = 0;
    void arenaStatus().then((st) => { status = st; drawStatus(); });
  }

  // swipe across the stage to change ship (phones)
  let swipeX: number | null = null;
  pickSheet.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button')) swipeX = e.clientX; });
  pickSheet.addEventListener('pointerup', (e) => { if (swipeX !== null && Math.abs(e.clientX - swipeX) > 40) stepShip(e.clientX < swipeX ? 1 : -1); swipeX = null; });
  window.addEventListener('keydown', (e) => {
    if (screen !== 'arena') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') stepShip(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') stepShip(1);
  });

  function enterArena(): void {
    link?.leave();
    held = null;
    link = new ArenaLink(ship, onRoom, onLink);
    const p = panel(t('Duel'), t('Entering the arena'), '', 'panel du-pick-p');
    p.append(h('p', 'du-wait', t('Finding your place in the fight…')));
    const acts = h('div', 'du-acts');
    acts.append(button(t('Cancel'), 'dim', () => backToArena()));
    p.append(acts);
    enterSheet.replaceChildren(p);
    show('entering');
  }

  function backToArena(): void {
    link?.leave(); link = null; rb = null; practice = null; held = null;
    history.replaceState(null, '', '?duel');
    drawPick();
    show('arena');
    poll();
  }

  function onLink(s: LinkState): void {
    if (screen === 'entering' && s === 'dead') { link = null; pop(t('Couldn’t reach the arena · try again in a moment')); backToArena(); return; }
    if (screen !== 'fight') return;
    if (s === 'lost') setNet(t('Connection lost · reconnecting'));
    else if (s === 'open') setNet('');
    else if (s === 'dead' && rb) finish(t('Connection lost'), t('The arena could not be reached again'));
  }

  function onRoom(m: RoomMsg): void {
    switch (m.t) {
      case 'in': case 'sum': case 'join':
        if (m.t === 'join' && m.seat === me && !rb) { held = []; return; }
        if (held) held.push(m as NetMsg); else rb?.receive(m as NetMsg);
        if (m.t === 'join' && m.seat !== me && screen === 'fight') say(t('A pilot joins'), shipName(m.ship), 2.4, 'teal');
        return;
      case 'seat': me = m.seat; return;
      case 'full': link = null; status = { pilots: m.max, max: m.max }; pop(t('The arena is full · try again in a moment')); backToArena(); return;
      case 'start': startOnline(m.seed, m.ships as Array<DuelShipId | null>); return;
      case 'snapreq': if (rb) link?.send({ t: 'snap', to: m.to, data: rb.handover() }); return;
      case 'snap': joinOnline(m.data); return;
      case 'dropped': if (screen === 'fight' && rb) { link = null; finish(t('Dropped from the arena'), t('Your device went quiet for a few seconds')); } return;
    }
  }

  // ── starting a fight ──
  function begin(w: DuelWorld, seat: number): void {
    me = seat;
    view?.dispose();
    view = new DuelView(renderer, tier, w, reduceMotion, seat);
    fit();
    steps = 0;
    boardAt = -1;
    paused = false;
    quitting = false;
    name.textContent = t('You · {ship}', { ship: shipName(w.state.players[seat]?.ship ?? ship) });
    setNet('');
    show('fight');
    say(t('Fight'), t('Everyone is fair game · rock stops fire'), 3);
    input.reset();
    loop.paused = false;
  }

  function startOnline(seed: number, ships: Array<DuelShipId | null>): void {
    if (!link || link.seat === null) return;
    practice = null; held = null;
    rb = new Rollback(seed, ships, link.seat, (m) => link?.send(m), { fill: ARENA_FILL });
    begin(rb.world, link.seat);
  }

  function joinOnline(data: string): void {
    if (!link || link.seat === null) return;
    practice = null;
    rb = new Rollback(0, [], link.seat, (m) => link?.send(m), {}, data);
    for (const m of held ?? []) rb.receive(m);
    held = null;
    rb.catchUp();
    begin(rb.world, link.seat);
  }

  function startPractice(): void {
    rb = null; link = null;
    const others = DUEL_SHIPS.filter((s) => s.id !== ship);
    const ships: DuelShipId[] = [ship];
    for (let k = 0; k < PRACTICE_BOTS; k++) ships.push(others[Math.floor(Math.random() * others.length)]!.id);
    practice = new DuelWorld((Math.random() * 2 ** 31) | 0, ships);
    begin(practice, 0);
  }

  // ── the menu over the fight (online it does not pause: the others are still flying) ──
  function openFightMenu(on: boolean): void {
    if (screen !== 'fight') return;
    menuOpen = on;
    fightMenu.hidden = !on;
    if (practice) { paused = on; loop.paused = on; }
    input.reset();
    if (!on) return;
    const p = panel(practice ? t('Practice') : t('Duel'), practice ? t('All stop') : t('Still flying'),
      practice ? '' : t('The fight goes on while this is open'));
    const ctl = h('div', 'du-ctl');
    for (const l of touch
      ? [t('Left thumb: steer and throttle'), t('Right thumb: fire · torpedo or mine · roll · reverse')]
      : [t('W A D or arrows: fly · S: break and turn'), t('Space: fire · F: torpedo or mine · Shift: roll')]) ctl.append(h('span', '', l));
    const acts = h('div', 'du-acts');
    acts.append(button(t('Back to the fight'), 'ochre', () => openFightMenu(false)), button(t('Leave the duel'), 'red', () => quit()));
    p.append(ctl, acts);
    fightMenu.replaceChildren(p);
    (acts.firstElementChild as HTMLElement).focus();
  }

  function quit(): void {
    // online: the last controls carry the quit, so everyone takes the ship out at the same step
    if (rb) { quitting = true; rb.tick(IDLE, true); rb.flush(); }
    finish(t('You left'), '');
  }

  /** The end of a fight: the table. */
  function finish(head: string, line: string): void {
    const w = world();
    loop.paused = true;
    link?.leave(); link = null;
    if (!w) { backToArena(); return; }
    const mine = w.state.players[me];
    const table = w.state.players.map((p, i) => ({ p, i })).filter((x) => x.p).sort((a, b) => b.p!.kills - a.p!.kills);
    const rank = table.findIndex((x) => x.i === me) + 1;
    const mins = Math.round(w.time / 60);
    const time = mins < 1 ? t('Under a minute in the arena') : mins === 1 ? t('A minute in the arena') : t('{m} minutes in the arena', { m: mins });
    const lead = !mine ? t('Out of the fight') : rank === 1 ? t('Top of the table') : t('{n} on the table', { n: ordinal(rank) });
    const p = panel(head, lead, [line, time].filter(Boolean).join(' · '));
    const list = h('ol', 'du-final');
    for (const { p: q, i } of table) {
      const li = h('li', i === me ? 'me' : '');
      li.append(h('b', '', pilotName(i)), h('span', '', shipName(q!.ship)), h('span', 'n', t('{k} kills · {d} lost', { k: q!.kills, d: q!.deaths })));
      list.append(li);
    }
    const acts = h('div', 'du-acts');
    if (practice) acts.append(button(t('Again'), 'ochre', () => startPractice()));
    if (!practice) acts.append(button(t('Back in'), 'ochre', () => { rb = null; enterArena(); }));
    acts.append(button(t('Duel menu'), '', () => backToArena()), button(t('Back to the title'), 'dim', () => { location.search = ''; }));
    p.append(list, acts);
    overSheet.replaceChildren(p);
    rb = null;
    show('over');
  }

  // ── notices ──
  function say(head: string, line: string, secs: number, tone = ''): void {
    note1.textContent = head; note2.textContent = line;
    note.className = `du-note on ${tone}`;
    noteT = secs;
  }
  function pop(text: string): void { toast.textContent = text; toast.classList.add('on'); toastT = 2.6; }
  function setNet(text: string): void { netLine.textContent = text; netLine.classList.toggle('on', !!text); }

  function hear(events: DuelEvent[]): void {
    const w = world();
    if (!w) return;
    for (const e of events) {
      if (e.type === 'kill') {
        const mine = w.state.players[me];
        if (e.p === me) say(t('Destroyed'), e.by !== null ? t('by {p} · back in a moment', { p: pilotName(e.by) }) : t('Back in a moment'), 3.6, 'red');
        else if (e.by === me) say(t('Kill'), e.streak >= 3 ? t('{n} in a row', { n: e.streak }) : t('{p} · {k} kills', { p: pilotName(e.p), k: mine?.kills ?? 0 }), 2.4, 'ochre');
      } else if (e.type === 'cell') say(t(CELL_NAME[e.kind]), t('Salvage cell in the middle of the field'), 3, 'teal');
      else if (e.type === 'cellTaken') say(t(CELL_NAME[e.kind]), e.p === me ? t('Yours') : t('{p} took it', { p: pilotName(e.p) }), 1.6, 'teal');
      else if (e.type === 'leave' && e.p !== me) say(t('{p} left', { p: pilotName(e.p) }), '', 2, '');
    }
  }

  function drawHud(dt: number): void {
    const w = world();
    if (!w || !view) return;
    const st = w.state, mine = st.players[me];
    if (rb && rb.desync !== null) { finish(t('Out of step'), t('The games stopped agreeing, so this duel cannot go on')); return; }
    if (!mine) return;
    const d = duelShip(mine.ship);
    const table = st.players.map((p, i) => ({ p, i })).filter((x) => x.p).sort((a, b) => b.p!.kills - a.p!.kills || a.i - b.i);
    const rank = table.findIndex((x) => x.i === me) + 1;
    nums.textContent = table.length > 1 ? t('{k} kills · {r}', { k: mine.kills, r: ordinal(rank) }) : t('{k} kills', { k: mine.kills });
    (hullM.firstElementChild as HTMLElement).style.transform = `scaleX(${mine.hull / d.hull})`;
    (shieldM.firstElementChild as HTMLElement).style.transform = `scaleX(${mine.shield / d.shield})`;
    hud.classList.toggle('dead', !mine.alive);
    hud.classList.toggle('low', mine.alive && mine.hull / d.hull < 0.34);
    if (!mine.alive) { note2.textContent = t('Back in {s}', { s: Math.max(1, Math.ceil(mine.respawn)) }); noteT = Math.max(noteT, 0.2); }
    noteT -= dt;
    if (noteT <= 0) note.classList.remove('on');
    // the table, top right: everyone's kills
    if (steps - boardAt >= 15 || boardAt < 0 || steps < boardAt) {
      boardAt = steps;
      board.replaceChildren(...table.map(({ p, i }) => {
        const li = h('li', i === me ? 'me' : p!.alive ? '' : 'out');
        li.append(h('span', '', pilotName(i)), h('b', '', String(p!.kills)));
        return li;
      }));
      if (!practice && !netLine.dataset.wait && link?.state !== 'lost') setNet(table.every(({ i }) => i === me || DuelWorld.isBot(i)) ? t('Bots only for now · pilots can drop in') : '');
    }
    // the others: a mark on each, or a chevron at the screen's edge pointing its way
    const r = view.rect(), m = 34;
    st.players.forEach((q, i) => {
      const mk = markers[i]!;
      if (i === me || !q || !q.alive || !mine.alive) { mk.className = 'du-foe'; return; }
      const at = view!.project(q.s.x, q.s.z);
      if (at.ahead && at.x > m && at.x < r.w - m && at.y > m && at.y < r.h - m) {
        mk.className = 'du-foe on';
        mk.style.transform = `translate(${at.x}px, ${at.y}px)`;
      } else {
        const cx = r.w / 2, cy = r.h / 2;
        let dx = at.x - cx, dy = at.y - cy;
        if (!at.ahead) { dx = -dx; dy = -dy; }
        const k = Math.min((r.w / 2 - m) / Math.max(1e-3, Math.abs(dx)), (r.h / 2 - m) / Math.max(1e-3, Math.abs(dy)));
        mk.className = 'du-foe on edge';
        mk.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) rotate(${Math.atan2(dy, dx)}rad)`;
      }
    });
  }

  // ── input and the loop ──
  const el = (id: string): HTMLElement => document.getElementById(id) ?? h('div');
  const input = new Input(
    { layer: el('touch'), stick: el('stick'), knob: el('knob'), fire: el('fire'), torpedo: el('torp'), brk: el('brk'), roll: el('roll'), goal: h('div') },
    () => { if (screen === 'fight') openFightMenu(!menuOpen); },
  );
  el('pause-b').addEventListener('click', () => { if (screen === 'fight') openFightMenu(!menuOpen); });
  const bots = params.has('bots');
  // dev only: draw nothing, so several tabs can share one software-rendered machine in the online tests
  const blind = import.meta.env.DEV && params.has('blind');
  let waited = 0;
  const loop = new FixedStepLoop({
    step: () => {
      if (toastT > 0) { toastT -= 1 / 60; if (toastT <= 0) toast.classList.remove('on'); }
      if (screen === 'arena' && ++statusAt >= 5 * 60) poll();
      if (screen !== 'fight' || !view || quitting) return;
      const w = world();
      if (!w) return;
      view.remember();
      steps++;
      if (rb) {
        // the clocks meet: the one ahead sits out a step now and then (never felt)
        const sitOut = (steps % 20 === 0 && rb.shouldWait) || rb.stalled;
        waited = rb.stalled ? waited + 1 : 0;
        if (waited === 90 && link?.state === 'open') { setNet(t('Waiting for the others')); netLine.dataset.wait = '1'; }
        if (waited === 0 && netLine.dataset.wait) { setNet(''); netLine.dataset.wait = ''; }
        if (sitOut) { rb.flush(); return; }
        const c = bots ? botControls(w.state, w.arena, me) : menuOpen ? IDLE : flightControls(input.sample());
        rb.tick(c);
        if (rb.events.length) { view.hear(rb.events); hear(rb.events); rb.events.length = 0; }
      } else {
        const inputs = w.state.players.map((p, i) => (!p ? null : i === me && !bots ? flightControls(input.sample()) : botControls(w.state, w.arena, i, { skill: 0.55 })));
        w.step(inputs);
        if (w.events.length) { view.hear(w.events); hear(w.events); w.events.length = 0; }
      }
    },
    render: (alpha, frameDt) => {
      if (blind) return;
      if (screen === 'fight' && view && !paused) { view.render(alpha, frameDt); drawHud(frameDt); }
      else if (screen !== 'fight' && screen !== 'over') showcase.render(frameDt);
    },
  });

  function fit(): void {
    fitRenderer(renderer, tier);
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    if (view) view.resize(w, hh); else showcase.resize(w, hh);
    // phones: the card covers the bottom, so the ship sits higher and in the middle; wide screens: right of the card
    showcase.offset = w / Math.max(1, hh) > 1.5 ? (hh <= 520 ? 0.26 : 0.2) : 0;
    if (view && paused) view.render(1, 1 / 60);
  }
  new ResizeObserver(fit).observe(canvas);
  window.addEventListener('blur', () => { if (screen === 'fight' && practice && !menuOpen) openFightMenu(true); });
  window.addEventListener('pagehide', () => { if (rb) { rb.tick(IDLE, true); rb.flush(); } link?.leave(); });

  drawPick();
  show('arena');
  poll();
  loop.start();
  if (import.meta.env.DEV) Object.assign(window, { __duel: { loop, world, view: () => view, rb: () => rb, startPractice, enterArena, showcase } });
  // ?duel&practice goes straight into a practice fight, ?duel&enter straight into the arena
  if (params.has('practice')) startPractice();
  else if (params.has('enter')) enterArena();
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${s}`;
}
