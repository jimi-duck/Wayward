import '../styles/duel.css';
import { ARENA_FILL, ARMIES, ARMY_ORDER, BATTLE, briefFor, CELL_NAME, duelShip, isArmy, MAX_PILOTS, SHIP_SLOTS, TRAITS, UNLOCK, type ArmyId, type DuelShipId } from '../content/duel';
import { FixedStepLoop } from '../core/loop';
import { touchFirst } from '../input/device';
import { Input } from '../input/input';
import { DuelView, ShipShowcase } from '../render/duel';
import { TIERS, tierIndex } from '../render/quality';
import { createRenderer, fitRenderer } from '../render/renderer';
import { flightControls, type FlightControls } from '../sim/controls';
import { botControls } from '../sim/duel/bot';
import { Rollback, type NetMsg } from '../sim/duel/rollback';
import { duelBuild, DuelWorld, type DuelEvent } from '../sim/duel/world';
import { t } from '../i18n';
import { ArenaLink, arenaStatus, type ArenaStatus, type LinkState, type RoomMsg } from './net';

// ── the Duel: two armies, one arena, up to eight pilots, each on their own device ─────────────
// `?duel` (the title's "Duel"): one card says what the battle is, shows the armies one at a time (each with its ladder
// of three ships) and goes in. The first pilot in starts a battle, alone if need be, with bots on both sides; others
// drop in and leave whenever they like. Each device runs the whole battle and only controls cross the wire
// (sim/duel/rollback.ts); the arena (worker/duel.ts) seats eight, four a side. There is no pause online, only a menu
// over the fight. Practice is the same battle offline, all bots. docs/DUEL.md.

type Screen = 'arena' | 'entering' | 'fight' | 'over';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const ARMY_KEY = 'wayward.duel.army';
const IDLE: FlightControls = { turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false };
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
  const kept = localStorage.getItem(ARMY_KEY);
  let army: ArmyId = isArmy(kept) ? kept : 'custody';
  /** The ship of the army's ladder on show (0 to 2). */
  let rung = 0;
  showcase.show(ARMIES[army].ships[0]);
  let link: ArenaLink | null = null;
  let rb: Rollback | null = null;
  let practice: DuelWorld | null = null;
  let me = 0;
  let view: DuelView | null = null;
  let menuOpen = false;
  let paused = false;
  /** The arena as last asked: pilots in it and seats in all (null: not heard, or out of reach). */
  let status: ArenaStatus | null | undefined;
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
    : t('Pilot {n}', { n: seat + 1 }));
  const armyName = (side: number): string => { const w = world(); return w ? t(ARMIES[w.state.armies[side]!].name) : ''; };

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
  // the phone's torpedo button shows the rack too
  const touchRack = document.getElementById('t-rack') ?? h('span');
  const hud = h('div', 'du-hud');
  hud.hidden = true;
  const score = h('div', 'du-score');
  const name = h('span', 'du-pn'), nums = h('b', 'du-nums');
  score.append(name, nums);
  const bars = h('div', 'du-hp');
  const hullM = h('div', 'du-meter hull'), shieldM = h('div', 'du-meter shield');
  hullM.append(h('i')); shieldM.append(h('i'));
  const rackL = h('span', 'du-ml'), rackEl = h('span', 'du-rack');
  bars.append(h('span', 'du-ml', t('Shield')), shieldM, h('span', 'du-ml', t('Hull')), hullM, rackL, rackEl);
  const nextLine = h('span', 'du-next');
  score.append(nextLine);
  const side = h('div', 'du-side');
  const teams = h('div', 'du-teams');
  const relayLine = h('div', 'du-relay');
  const relayT = h('span'), relayM = h('div', 'du-meter relay');
  relayM.append(h('i'));
  relayLine.append(relayT, relayM);
  const board = h('ol', 'du-board');
  const netLine = h('span', 'du-net');
  side.append(teams, relayLine, board, netLine);
  const markers = Array.from({ length: SHIP_SLOTS }, () => h('div', 'du-foe'));
  const relayMark = h('div', 'du-foe du-rm');
  const cellMark = h('div', 'du-foe du-cm');
  const note = h('div', 'du-note');
  const note1 = h('b'), note2 = h('span');
  note.append(note1, note2);
  hud.append(score, bars, side, ...markers, relayMark, cellMark, note);
  let noteT = 0;
  /** The ship the HUD last named (an unlock changes it). */
  let shownShip = '';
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

  // ── the arena card: the armies one at a time, each with its ladder; the ship on show turns on the canvas behind ──
  /** The armies to choose from: while a battle is on, only its two. */
  const choices = (): readonly ArmyId[] => (status?.armies ?? ARMY_ORDER);
  function setArmy(id: ArmyId, shipTier = 0): void {
    army = id;
    rung = shipTier;
    localStorage.setItem(ARMY_KEY, army);
    showcase.show(ARMIES[army].ships[rung]!);
    drawPick();
  }
  function stepArmy(by: number): void {
    const list = choices(), i = list.indexOf(army);
    setArmy(list[(Math.max(0, i) + by + list.length) % list.length]!);
  }

  function drawPick(): void {
    const list = choices();
    if (!list.includes(army)) { army = list[0]!; rung = 0; showcase.show(ARMIES[army].ships[0]); }
    const A = ARMIES[army], s = duelShip(A.ships[rung]!);
    const p = panel(t('Duel'), t('Two armies, one battle'), '', 'panel du-pick-p');
    p.append(h('p', 'du-wait', t('Up to {n} pilots a side; bots fill the gaps. First side to {g} points wins: every kill is a point, and holding the relay in the middle earns more. Points open your army’s bigger ships.', { n: 4, g: BATTLE.goal })));
    p.append(countLine);
    // the carousel: previous army, the army and its ladder, next
    const car = h('div', 'du-car');
    const prev = button('‹', 'du-arrow', () => stepArmy(-1));
    const next = button('›', 'du-arrow', () => stepArmy(1));
    prev.setAttribute('aria-label', t('Previous army'));
    next.setAttribute('aria-label', t('Next army'));
    const mid = h('div', 'du-shipcard');
    const top = h('div', 'du-top');
    top.append(h('b', 'du-name', t(A.name)), h('span', 'du-maker', t(A.line)));
    // the ladder: three ships, the one on show picked out; tap one to see it
    const ladder = h('div', 'du-ladder');
    A.ships.forEach((id, k) => {
      const d = duelShip(id);
      const row = button('', `du-rung${k === rung ? ' on' : ''}`, () => setArmy(army, k));
      row.append(h('b', '', t(d.name)), h('span', '', k === 0 ? t('Start') : t('{n} points', { n: UNLOCK[k as 0 | 1 | 2] })));
      row.setAttribute('aria-pressed', String(k === rung));
      ladder.append(row);
    });
    const trait = h('p', 'du-line');
    trait.append(h('b', '', t(TRAITS[s.trait].name)), document.createTextNode(` · ${t(TRAITS[s.trait].line)}`));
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
    for (const x of list) dots.append(h('i', x === army ? 'on' : ''));
    mid.append(top, ladder, trait, barsEl, dots);
    car.append(prev, mid, next);
    p.append(car);
    const acts = h('div', 'du-acts');
    goBtn = button(t('Join {army}', { army: t(A.name) }), 'ochre du-ready', () => enterArena());
    acts.append(goBtn, button(t('Practise against bots'), '', () => startPractice()), button(t('Back'), 'dim', () => { location.search = ''; }));
    p.append(acts, h('p', 'du-keys', touch ? t('Swipe or tap the arrows to change army') : t('← → to change army')));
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
    const on = status?.armies;
    const sideFull = !!on && !!status && status.sides[on.indexOf(army)]! >= status.sideMax;
    countLine.textContent = status === undefined ? t('Checking the arena…')
      : status === null ? t('The arena can’t be reached just now')
      : full ? t('The arena is full ({n} of {n}) · try again in a moment', { n: status.max })
      : !on || status.pilots === 0 ? t('Nobody else is in · bots fly both sides')
      : sideFull ? t('{a} is full · you’d fly for {b}', { a: t(ARMIES[army].name), b: t(ARMIES[on.find((x) => x !== army)!].name) })
      : t('Battle on: {a} {x} v {y} {b} pilots', { a: t(ARMIES[on[0]].name), b: t(ARMIES[on[1]].name), x: status.sides[0], y: status.sides[1] });
    if (goBtn) goBtn.disabled = full;
    // a battle started or ended since the card was drawn: the armies on offer change
    const list = choices().join();
    if (pickSheet.dataset.list !== list) { pickSheet.dataset.list = list; if (!pickSheet.hidden) drawPick(); }
  }

  /** Asks the arena how many are in, now and every few seconds while the card is up. */
  function poll(): void {
    statusAt = 0;
    void arenaStatus().then((st) => { status = st; drawStatus(); });
  }

  // swipe across the stage to change ship (phones)
  let swipeX: number | null = null;
  pickSheet.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button')) swipeX = e.clientX; });
  pickSheet.addEventListener('pointerup', (e) => { if (swipeX !== null && Math.abs(e.clientX - swipeX) > 40) stepArmy(e.clientX < swipeX ? 1 : -1); swipeX = null; });
  window.addEventListener('keydown', (e) => {
    if (screen !== 'arena') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') stepArmy(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') stepArmy(1);
  });

  function enterArena(): void {
    link?.leave();
    held = null;
    link = new ArenaLink(army, onRoom, onLink);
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
        if (m.t === 'join' && m.seat !== me && screen === 'fight') say(t('A pilot joins'), t(ARMIES[duelShip(m.ship).army].name), 2.4, 'teal');
        return;
      case 'seat': me = m.seat; return;
      case 'full': link = null; status = { pilots: m.max, max: m.max, armies: status?.armies ?? null, sides: status?.sides ?? [0, 0], sideMax: status?.sideMax ?? 4 }; pop(t('The arena is full · try again in a moment')); backToArena(); return;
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
    shownShip = '';
    setNet('');
    show('fight');
    brief(w);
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
    // your army against one of the other two, bots on both sides
    const others = ARMY_ORDER.filter((a) => a !== army);
    const them = others[Math.floor(Math.random() * others.length)]!;
    practice = new DuelWorld((Math.random() * 2 ** 31) | 0, [ARMIES[army].ships[0], null, null, null, null, null, null, ARMIES[them].ships[0]], undefined, ARENA_FILL);
    // the opponents' placeholder pilot only set their army: bots fly that side
    practice.leave(7);
    begin(practice, 0);
  }

  /** The battle's opening words: who against whom, and why. */
  function brief(w: DuelWorld): void {
    const [a, b] = w.state.armies;
    say(t('{a} v {b}', { a: t(ARMIES[a].name), b: t(ARMIES[b].name) }), t(briefFor(a, b)), 5.5, 'teal');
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
    const team = mine?.team ?? 0, sc = w.state.score;
    const table = w.state.players.map((p, i) => ({ p, i })).filter((x) => x.p).sort((a, b) => (a.p!.team === team ? 0 : 1) - (b.p!.team === team ? 0 : 1) || b.p!.kills - a.p!.kills);
    const mins = Math.round(w.time / 60);
    const time = mins < 1 ? t('Under a minute in the arena') : mins === 1 ? t('A minute in the arena') : t('{m} minutes in the arena', { m: mins });
    const lead = t('{a} {x} · {b} {y}', { a: armyName(team), x: sc[team as 0 | 1], b: armyName(1 - team), y: sc[(1 - team) as 0 | 1] });
    const p = panel(head, lead, [line, time].filter(Boolean).join(' · '));
    const list = h('ol', 'du-final');
    for (const { p: q, i } of table) {
      const li = h('li', `${i === me ? 'me ' : ''}${q!.team === team ? 'ally' : 'foe'}`);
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
    const team = w.state.players[me]?.team ?? 0;
    for (const e of events) {
      if (e.type === 'kill') {
        const mine = w.state.players[me];
        if (e.p === me) say(t('Destroyed'), e.by !== null ? t('by {p} · back in a moment', { p: pilotName(e.by) }) : t('Back in a moment'), 3.6, 'red');
        else if (e.by === me) say(t('Kill'), e.streak >= 3 ? t('{n} in a row', { n: e.streak }) : t('{p} · {k} kills', { p: pilotName(e.p), k: mine?.kills ?? 0 }), 2.4, 'ochre');
      } else if (e.type === 'unlock' && e.p === me) say(t('{ship} unlocked', { ship: shipName(e.ship) }), t(TRAITS[duelShip(e.ship).trait].line), 3.4, 'ochre');
      else if (e.type === 'relay') say(e.side === team ? t('Relay taken') : t('Relay lost'), e.side === team ? t('A point every {s} seconds while you hold it', { s: BATTLE.every }) : t('{a} hold it · take it back', { a: armyName(e.side) }), 3, e.side === team ? 'teal' : 'red');
      else if (e.type === 'won') say(e.side === team ? t('Victory') : t('Defeat'), t('{a} win · next battle in a moment', { a: armyName(e.side) }), BATTLE.breakFor - 0.5, e.side === team ? 'ochre' : 'red');
      else if (e.type === 'battle') { boardAt = -1; brief(w); }
      else if (e.type === 'cell') say(t(CELL_NAME[e.kind]), t('Salvage cell dropped · follow the marker'), 3, 'teal');
      else if (e.type === 'cellTaken' && e.p === me) say(t(CELL_NAME[e.kind]), t('Yours'), 1.6, 'teal');
      else if (e.type === 'leave' && e.p !== me && !DuelWorld.isBot(e.p)) say(t('{p} left', { p: pilotName(e.p) }), '', 2, '');
    }
  }

  /** Points to the edge marker: on screen a bracket, off it a chevron at the screen's edge pointing its way. */
  function place(mk: HTMLElement, cls: string, x: number, z: number, edgeOnly = false): void {
    const r = view!.rect(), m = 34;
    const at = view!.project(x, z);
    if (at.ahead && at.x > m && at.x < r.w - m && at.y > m && at.y < r.h - m) {
      mk.className = edgeOnly ? `${cls}` : `${cls} on`;
      mk.style.transform = `translate(${at.x}px, ${at.y}px)`;
      return;
    }
    const cx = r.w / 2, cy = r.h / 2;
    let dx = at.x - cx, dy = at.y - cy;
    if (!at.ahead) { dx = -dx; dy = -dy; }
    const k = Math.min((r.w / 2 - m) / Math.max(1e-3, Math.abs(dx)), (r.h / 2 - m) / Math.max(1e-3, Math.abs(dy)));
    mk.className = `${cls} on edge`;
    mk.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) rotate(${Math.atan2(dy, dx)}rad)`;
  }

  function drawHud(dt: number): void {
    const w = world();
    if (!w || !view) return;
    const st = w.state, mine = st.players[me];
    if (rb && rb.desync !== null) { finish(t('Out of step'), t('The games stopped agreeing, so this battle cannot go on')); return; }
    if (!mine) return;
    const d = duelShip(mine.ship), { stats } = duelBuild(mine.ship), team = mine.team, foe = 1 - team;
    if (shownShip !== mine.ship) {
      shownShip = mine.ship;
      name.textContent = t('{army} · {ship}', { army: t(ARMIES[st.armies[team]!].name), ship: shipName(mine.ship) });
    }
    nums.textContent = `${mine.kills === 1 ? t('1 kill') : t('{k} kills', { k: mine.kills })} · ${mine.points === 1 ? t('1 point') : t('{p} points', { p: mine.points })}`;
    // the next ship on the ladder
    const nt = d.tier < 2 ? UNLOCK[(d.tier + 1) as 1 | 2] : 0;
    nextLine.textContent = d.tier < 2 ? t('{ship} at {n} points', { ship: shipName(ARMIES[st.armies[team]!].ships[d.tier + 1]!), n: nt }) : t('Top of the ladder');
    (hullM.firstElementChild as HTMLElement).style.transform = `scaleX(${mine.hull / d.hull})`;
    (shieldM.firstElementChild as HTMLElement).style.transform = `scaleX(${mine.shield / d.shield})`;
    // the second button's rack: torpedoes racked (the next one filling as it reloads), or mines left to lay
    const mines = d.second === 'mine';
    const cap = mines ? stats.mineMax : stats.torpRack;
    const have = mines ? stats.mineMax - mine.sys.mines.length : mine.arms.rack;
    const fill = !mines && have < cap ? Math.max(0, Math.min(1, 1 - mine.arms.reload / stats.torpReload)) : 0;
    rackL.textContent = mines ? t('Mines') : t('Torpedoes');
    for (const host of [rackEl, touchRack]) {
      if (host.children.length !== cap) host.replaceChildren(...Array.from({ length: cap }, () => h('i')));
      [...host.children].forEach((pip, k) => { pip.classList.toggle('on', k < have); (pip as HTMLElement).style.setProperty('--p', k === have ? fill.toFixed(2) : '0'); });
    }
    hud.classList.toggle('dead', !mine.alive);
    hud.classList.toggle('low', mine.alive && mine.hull / d.hull < 0.34);
    if (!mine.alive) { note2.textContent = t('Back in {s}', { s: Math.max(1, Math.ceil(mine.respawn)) }); noteT = Math.max(noteT, 0.2); }
    if (st.won >= 0) { note2.textContent = t('{a} win · next battle in {s}', { a: armyName(st.won), s: Math.max(1, Math.ceil(st.breakT)) }); noteT = Math.max(noteT, 0.2); }
    noteT -= dt;
    if (noteT <= 0) note.classList.remove('on');
    // the relay: whose, and how far it leans your way
    const r = st.relay, toMe = team === 0 ? -r.bal : r.bal;
    relayT.textContent = r.in === 2 ? t('Relay contested') : r.owner === team ? t('Relay yours') : r.owner === foe ? t('Relay theirs') : t('Relay open');
    relayLine.className = `du-relay ${r.in === 2 ? 'both' : r.owner === team ? 'mine' : r.owner === foe ? 'theirs' : ''}`;
    const rm = relayM.firstElementChild as HTMLElement;
    rm.style.transform = `scaleX(${Math.abs(toMe)})`;
    rm.className = toMe >= 0 ? 'mine' : 'theirs';
    // the two sides' points, then the table
    if (steps - boardAt >= 15 || boardAt < 0 || steps < boardAt) {
      boardAt = steps;
      const row = (sd: number): HTMLElement => {
        const li = h('div', `du-team ${sd === team ? 'mine' : 'theirs'}`);
        li.append(h('span', '', armyName(sd)), h('b', '', String(st.score[sd as 0 | 1])));
        return li;
      };
      teams.replaceChildren(row(team), row(foe), h('span', 'du-goal', t('First to {g}', { g: BATTLE.goal })));
      const table = st.players.map((p, i) => ({ p, i })).filter((x) => x.p).sort((a, b) => (a.p!.team === team ? 0 : 1) - (b.p!.team === team ? 0 : 1) || b.p!.kills - a.p!.kills || a.i - b.i);
      board.replaceChildren(...table.map(({ p, i }) => {
        const li = h('li', `${i === me ? 'me ' : ''}${p!.team === team ? 'ally' : 'foe'}${p!.alive ? '' : ' out'}`);
        li.append(h('span', '', `${pilotName(i)} · ${shipName(p!.ship)}`), h('b', '', String(p!.kills)));
        return li;
      }));
      if (!practice && !netLine.dataset.wait && link?.state !== 'lost') setNet(table.every(({ i }) => i === me || DuelWorld.isBot(i)) ? t('Bots only for now · pilots can drop in') : '');
    }
    // the others: enemies a red bracket (or a chevron at the edge), friends a small steel-blue mark, a ghosted enemy nothing
    st.players.forEach((q, i) => {
      const mk = markers[i]!;
      if (i === me || !q || !q.alive || !mine.alive || (q.ghost > 0 && q.team !== team)) { mk.className = 'du-foe'; return; }
      place(mk, q.team === team ? 'du-foe ally' : 'du-foe', q.s.x, q.s.z, q.team === team && Math.hypot(q.s.x - mine.s.x, q.s.z - mine.s.z) > 160);
    });
    // the relay, and a cell while one is out, when they're far: a chevron at the edge
    const far = mine.alive && Math.hypot(mine.s.x, mine.s.z) > 60;
    if (far) place(relayMark, `du-foe du-rm ${r.owner === team ? 'mine' : r.owner === foe ? 'theirs' : ''}`, 0, 0); else relayMark.className = 'du-foe du-rm';
    if (st.cell && mine.alive) place(cellMark, 'du-foe du-cm', st.cell.x, st.cell.z); else cellMark.className = 'du-foe du-cm';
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
