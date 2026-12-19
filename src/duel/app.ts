import '../styles/duel.css';
import { CELL_NAME, DUEL_SHIPS, duelShip, MAX_PILOTS, type DuelShipId } from '../content/duel';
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
import { cleanCode, inviteCode, inviteLink, isCode, quickMatch, RoomLink, type LinkState, type RoomMsg, type SeatView } from './net';

// ── the Duel: up to six pilots, each on their own device ─────────────────────
// `?duel` (the title's "Duel"): invite friends by code or link, quick match with whoever is waiting, or practise
// against bots. Online, each device runs the whole duel and only controls cross the wire (sim/duel/rollback.ts); the
// room (worker/duel.ts) seats six, starts the fight, lets pilots drop in and out of it. Everyone fights everyone and it
// goes on until the last pilot leaves: there is no pause online, only a menu over the fight. docs/DUEL.md.

type Screen = 'menu' | 'join' | 'search' | 'pick' | 'fight' | 'over';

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
  root.replaceChildren(canvas, ...(touchLayer ? [touchLayer] : []), ui);
  root.classList.add('du-app');
  const renderer = createRenderer(canvas, tier);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const showcase = new ShipShowcase(renderer, tier, 0x5eed + new Date().getDate());

  let screen: Screen = 'menu';
  let ship = (localStorage.getItem(SHIP_KEY) as DuelShipId | null) ?? 'wayward';
  if (!DUEL_SHIPS.some((s) => s.id === ship)) ship = 'wayward';
  showcase.show(ship);
  let link: RoomLink | null = null;
  let stopSearch: (() => void) | null = null;
  let rb: Rollback | null = null;
  let practice: DuelWorld | null = null;
  let me = 0;
  let view: DuelView | null = null;
  let menuOpen = false;
  let paused = false;
  /** The room as last heard: every seat, whether a fight is on, and the countdown. */
  let seats: Array<SeatView | null> = [];
  let playing = false;
  let startIn = 0;
  let mineReady = false;
  /** Messages that arrive while this device is joining a fight, played to the rollback once it exists. */
  let held: NetMsg[] | null = null;
  let steps = 0;
  let quitting = false;
  const world = (): DuelWorld | null => rb?.world ?? practice;
  const pilotName = (seat: number): string => (seat === me ? t('You') : practice ? t('Bot {n}', { n: seat }) : t('Pilot {n}', { n: seat + 1 }));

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

  const menuSheet = sheet('du-menu du-left');
  const joinSheet = sheet('du-join du-left');
  const searchSheet = sheet('du-search du-left');
  const pickSheet = sheet('du-pick du-left');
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
  const markers = Array.from({ length: MAX_PILOTS }, () => h('div', 'du-foe'));
  const note = h('div', 'du-note');
  const note1 = h('b'), note2 = h('span');
  note.append(note1, note2);
  hud.append(score, bars, side, ...markers, note);
  let noteT = 0;
  // a toast over the sheets (a copied link, a failed connection)
  const toast = h('div', 'du-toast');
  ui.append(hud, menuSheet, joinSheet, searchSheet, pickSheet, fightMenu, overSheet, toast);
  let toastT = 0;

  function show(s: Screen): void {
    screen = s;
    menuSheet.hidden = s !== 'menu';
    joinSheet.hidden = s !== 'join';
    searchSheet.hidden = s !== 'search';
    pickSheet.hidden = s !== 'pick';
    overSheet.hidden = s !== 'over';
    hud.hidden = s !== 'fight';
    if (s !== 'fight') { fightMenu.hidden = true; menuOpen = false; }
    document.documentElement.classList.toggle('du-flying', s === 'fight');
    if (s !== 'fight' && s !== 'over') { view?.dispose(); view = null; fit(); }
    if (s !== 'join') ((ui.querySelector('.sheet:not([hidden]) .du-ready:not([disabled])') ?? ui.querySelector('.sheet:not([hidden]) button:not([disabled])')) as HTMLElement | null)?.focus();
  }

  // ── the menu ──
  function drawMenu(): void {
    const p = panel(t('Duel'), t('Everyone against everyone'), t('Up to six pilots in one arena, for as long as you like'));
    const acts = h('div', 'du-stack');
    acts.append(
      button(t('Invite friends'), 'ochre', () => enterRoom(inviteCode())),
      button(t('Join with a code'), '', () => { drawJoin(); show('join'); }),
      button(t('Quick match'), '', () => search()),
      button(t('Practise against bots'), '', () => { link = null; drawPick(); show('pick'); }),
      button(t('Back to the title'), 'dim', () => { location.search = ''; }),
    );
    p.append(acts);
    menuSheet.replaceChildren(p);
  }

  function drawJoin(): void {
    const p = panel(t('Duel'), t('Join with a code'), t('Five letters and numbers, from a friend'));
    const field = h('input', 'du-code');
    field.type = 'text';
    field.autocomplete = 'off';
    field.spellcheck = false;
    field.maxLength = 7;
    field.setAttribute('aria-label', t('Room code'));
    field.setAttribute('autocapitalize', 'characters');
    const go = button(t('Join'), 'ochre', () => { const c = cleanCode(field.value); if (isCode(c)) enterRoom(c); else field.focus(); });
    field.addEventListener('input', () => { field.value = cleanCode(field.value); go.disabled = !isCode(field.value); });
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); e.stopPropagation(); });
    go.disabled = true;
    const acts = h('div', 'du-acts');
    acts.append(go, button(t('Back'), 'dim', () => show('menu')));
    p.append(field, acts);
    joinSheet.replaceChildren(p);
    setTimeout(() => field.focus(), 0);
  }

  function search(): void {
    const p = panel(t('Quick match'), t('Looking for pilots'), t('Whoever is waiting next'));
    const acts = h('div', 'du-acts');
    acts.append(button(t('Stop looking'), 'dim', () => { stopSearch?.(); stopSearch = null; show('menu'); }));
    p.append(h('p', 'du-wait', t('This can take a while when few people are playing. Inviting friends is quicker.')), acts);
    searchSheet.replaceChildren(p);
    show('search');
    stopSearch = quickMatch((code) => { stopSearch = null; enterRoom(code); }, () => {
      if (screen === 'search') { stopSearch = null; pop(t('Could not reach the duel server')); show('menu'); }
    });
  }

  // ── the picker: one ship at a time, turning on the canvas behind; online it is also the room's lobby ──
  function setShip(id: DuelShipId): void {
    ship = id;
    localStorage.setItem(SHIP_KEY, ship);
    showcase.show(ship);
    link?.send({ t: 'ship', id: ship });
    drawPick();
  }
  function stepShip(by: number): void {
    if (mineReady) return;
    const i = DUEL_SHIPS.findIndex((s) => s.id === ship);
    setShip(DUEL_SHIPS[(i + by + DUEL_SHIPS.length) % DUEL_SHIPS.length]!.id);
  }

  function drawPick(): void {
    const online = !!link;
    const s = duelShip(ship);
    const p = online
      ? panel(t('Duel · room code'), link!.code, t('Send the code or the link to up to five friends'), 'panel du-pick-p')
      : panel(t('Practice'), t('Pick your ship'), t('Two bots, everyone against everyone'), 'panel du-pick-p');
    if (online) {
      p.querySelector('h2')!.classList.add('du-big-code');
      const share = h('div', 'du-acts du-share');
      share.append(button(t('Copy link'), '', () => { void navigator.clipboard?.writeText(inviteLink(link!.code)).then(() => pop(t('Link copied'))); }));
      if ('share' in navigator) share.append(button(t('Share'), '', () => { void navigator.share({ title: t('Duel me in Wayward'), url: inviteLink(link!.code) }).catch(() => {}); }));
      p.append(share);
    }
    // the carousel: previous, the ship, next
    const car = h('div', 'du-car');
    const prev = button('‹', 'du-arrow', () => stepShip(-1));
    const next = button('›', 'du-arrow', () => stepShip(1));
    prev.setAttribute('aria-label', t('Previous ship'));
    next.setAttribute('aria-label', t('Next ship'));
    prev.disabled = next.disabled = mineReady;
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
    if (online) {
      const list = h('ul', 'du-seats');
      seats.forEach((q, i) => {
        if (!q) return;
        const li = h('li', i === me ? 'me' : '');
        const where = q.state === 'in' ? t('flying') : q.state === 'joining' ? t('joining') : !q.here ? t('dropped out') : q.ready ? t('ready') : t('picking');
        li.append(h('b', '', pilotName(i)), h('span', '', `${shipName(q.ship)} · ${where}`));
        list.append(li);
      });
      const others = seats.filter((q, i) => q && i !== me).length;
      const status = h('p', 'du-them-l');
      status.textContent = link!.state === 'connecting' ? t('Connecting…')
        : link!.state === 'lost' ? t('Connection lost · trying again')
        : link!.state === 'dead' ? t('Could not reach the room')
        : playing ? t('A fight is on · jump in when you are ready')
        : startIn > 0 ? t('Starting in {s}', { s: Math.ceil(startIn / 1000) })
        : others === 0 ? t('Waiting for someone to join')
        : t('Starts when two pilots are ready');
      status.classList.toggle('ok', playing || startIn > 0);
      p.append(list, status);
      const go = button(mineReady ? t('Ready · waiting') : playing ? t('Jump in') : t('Ready'), `ochre du-ready${mineReady ? ' on' : ''}`, () => {
        mineReady = !mineReady; link?.send({ t: 'ready', on: mineReady }); drawPick();
      });
      go.disabled = link!.state !== 'open';
      acts.append(go, button(t('Leave the room'), 'dim', () => leaveRoom()));
    } else {
      acts.append(button(t('Fly'), 'ochre du-ready', () => startPractice()), button(t('Back'), 'dim', () => show('menu')));
    }
    p.append(acts, h('p', 'du-keys', touch ? t('Swipe or tap the arrows to change ship') : t('← → to change ship')));
    // keep the keyboard's place across the redraw: the same arrow, or the ready button
    const at = pickSheet.contains(document.activeElement) ? (document.activeElement as HTMLElement).getAttribute('aria-label') ?? 'ready' : '';
    pickSheet.replaceChildren(p);
    if (at) ((at === 'ready' ? p.querySelector('.du-ready') : p.querySelector(`[aria-label="${at}"]`)) as HTMLElement | null)?.focus();
  }

  // swipe across the stage to change ship (phones)
  let swipeX: number | null = null;
  pickSheet.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button')) swipeX = e.clientX; });
  pickSheet.addEventListener('pointerup', (e) => { if (swipeX !== null && Math.abs(e.clientX - swipeX) > 40) stepShip(e.clientX < swipeX ? 1 : -1); swipeX = null; });
  window.addEventListener('keydown', (e) => {
    if (screen !== 'pick' || (e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') stepShip(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') stepShip(1);
  });

  function enterRoom(code: string): void {
    mineReady = false; seats = []; playing = false; startIn = 0;
    history.replaceState(null, '', `?duel=${code}`);
    link = new RoomLink(code, ship, onRoom, onLink);
    drawPick();
    show('pick');
  }

  function leaveRoom(): void {
    link?.leave(); link = null;
    history.replaceState(null, '', '?duel');
    show('menu');
  }

  function onLink(s: LinkState): void {
    if (screen === 'pick') drawPick();
    if (screen !== 'fight') return;
    if (s === 'lost') setNet(t('Connection lost · reconnecting'));
    else if (s === 'open') setNet('');
    else if (s === 'dead') finish(t('Connection lost'), t('The room could not be reached again'));
  }

  function onRoom(m: RoomMsg): void {
    switch (m.t) {
      case 'in': case 'sum': case 'join':
        if (m.t === 'join' && m.seat === me && !rb) { held = []; return; }
        if (held) held.push(m as NetMsg); else rb?.receive(m as NetMsg);
        if (m.t === 'join' && m.seat !== me && screen === 'fight') say(t('A pilot joins'), shipName(m.ship), 2.4, 'teal');
        return;
      case 'seat': me = m.seat; if (screen === 'pick') drawPick(); return;
      case 'full': pop(t('That room already has six pilots')); link = null; history.replaceState(null, '', '?duel'); show('menu'); return;
      case 'lobby':
        seats = m.seats; playing = m.playing; startIn = m.startIn;
        mineReady = !!seats[me]?.ready;
        if (screen === 'pick') drawPick();
        return;
      case 'start': startOnline(m.seed, m.ships as Array<DuelShipId | null>); return;
      case 'snapreq': if (rb) link?.send({ t: 'snap', to: m.to, data: rb.handover() }); return;
      case 'snap': joinOnline(m.data); return;
      case 'dropped': if (screen === 'fight' && rb) finish(t('Dropped from the fight'), t('Your device went quiet for a few seconds'), true); return;
    }
  }

  // ── starting a fight ──
  function begin(w: DuelWorld, seat: number): void {
    me = seat;
    view?.dispose();
    view = new DuelView(renderer, tier, w, reduceMotion, seat);
    fit();
    steps = 0;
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
    rb = new Rollback(seed, ships, link.seat, (m) => link?.send(m));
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
    if (link) ctl.append(h('span', 'du-dim', t('Room code {c} · friends can still jump in', { c: link.code })));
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

  /** The end of a fight: the table. `stay` keeps the seat in the room (dropped for going quiet), so one tap puts the pilot back. */
  function finish(head: string, line: string, stay = false): void {
    const w = world();
    loop.paused = true;
    if (!stay) { link?.leave(); link = null; }
    if (!w) { show('menu'); return; }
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
    if (stay && link) acts.append(button(t('Back to the room'), 'ochre', () => { rb = null; mineReady = false; drawPick(); show('pick'); }));
    acts.append(button(t('Duel menu'), practice || stay ? '' : 'ochre', () => { link?.leave(); link = null; rb = null; practice = null; history.replaceState(null, '', '?duel'); show('menu'); }),
      button(t('Back to the title'), 'dim', () => { location.search = ''; }));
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
    if (steps % 15 === 0) {
      board.replaceChildren(...table.map(({ p, i }) => {
        const li = h('li', i === me ? 'me' : p!.alive ? '' : 'out');
        li.append(h('span', '', pilotName(i)), h('b', '', String(p!.kills)));
        return li;
      }));
      if (table.length === 1 && !practice) setNet(rb?.company ? '' : t('Alone in the arena · share code {c}', { c: link?.code ?? '' }));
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
      if (startIn > 0 && screen === 'pick') { const before = Math.ceil(startIn / 1000); startIn = Math.max(0, startIn - 1000 / 60); if (Math.ceil(startIn / 1000) !== before) drawPick(); }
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

  drawMenu();
  show('menu');
  loop.start();
  if (import.meta.env.DEV) Object.assign(window, { __duel: { loop, world, view: () => view, rb: () => rb, startPractice, enterRoom, showcase } });
  // ?duel=CODE (an invite link) goes straight into the room; ?duel&practice into a practice fight
  const code = cleanCode(params.get('duel') ?? '');
  if (isCode(code)) enterRoom(code);
  else if (params.has('practice')) startPractice();
  else if (params.has('pick')) { drawPick(); show('pick'); }
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${s}`;
}
