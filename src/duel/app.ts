import '../styles/duel.css';
import { ARMIES, ARMY_ORDER, BATTLE, briefFor, CELL_NAME, cleanSettings, DEFAULT_SETTINGS, duelShip, FILL_CHOICES, GATE, GOAL_CHOICES, GOAL_NAME, isArmy, MAX_PILOTS, SHIP_SLOTS, TRAITS, UNLOCK, type ArmyId, type BattleSettings, type DuelShipId } from '../content/duel';
import { FixedStepLoop } from '../core/loop';
import { touchFirst } from '../input/device';
import { Input } from '../input/input';
import { DuelView, ShipShowcase } from '../render/duel';
import { TIERS, tierIndex } from '../render/quality';
import { createRenderer, fitRenderer } from '../render/renderer';
import { flightControls, type FlightControls } from '../sim/controls';
import { botControls } from '../sim/duel/bot';
import { Rollback, type NetMsg } from '../sim/duel/rollback';
import { duelBuild, DuelWorld, gateX, type DuelEvent } from '../sim/duel/world';
import { t } from '../i18n';
import { ArenaLink, battleLink, battleList, battleStatus, linkedBattle, newBattleId, type BattleInfo, type LinkState, type RoomMsg } from './net';

// ── the Duel: two armies, one arena, up to eight pilots, each on their own device ─────────────
// `?duel` (the title's "Duel"): one card says what the battle is, shows the armies one at a time (each with its ladder
// of three ships) and goes in. The first pilot in starts a battle, alone if need be, with bots on both sides; others
// drop in and leave whenever they like. Each device runs the whole battle and only controls cross the wire
// (sim/duel/rollback.ts); the arena (worker/duel.ts) seats eight, four a side. There is no pause online, only a menu
// over the fight. Practice is the same battle offline, all bots. docs/DUEL.md.

/** The battles (the list), a new battle's settings, the army to fly for, then in. */
type Screen = 'arena' | 'setup' | 'pick' | 'entering' | 'fight' | 'over';
/** What the army card's button does: join a battle, create one, or practise offline. */
type Intent = { kind: 'join'; battle: BattleInfo } | { kind: 'create'; settings: BattleSettings } | { kind: 'practice'; settings: BattleSettings };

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
  /** The open battles as last asked (null: out of reach; undefined: not heard yet), and a shared link's battle. */
  let battles: BattleInfo[] | null | undefined;
  let linked: BattleInfo | null = null;
  const linkedId = linkedBattle();
  let statusAt = 0;
  const listEl = h('div', 'du-list');
  let intent: Intent = { kind: 'practice', settings: { ...DEFAULT_SETTINGS } };
  const SETTINGS_KEY = 'wayward.duel.settings';
  let settings: BattleSettings = cleanSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}'));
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

  const listSheet = sheet('du-pick du-left');
  const setupSheet = sheet('du-pick du-left');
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
  // the two sides: yours on top, then theirs; each its gate's name (sealed, shut or open), its pylons standing, its lives
  const gatesEl = h('div', 'du-gates');
  const gateRows = [0, 1].map(() => {
    const row = h('div', 'du-gate'), label = h('span'), lives = h('b', 'du-lives'), pips = h('span', 'du-pips'), meter = h('div', 'du-meter');
    meter.append(h('i'));
    pips.append(h('i'), h('i'));
    row.append(label, lives, pips, meter);
    return { row, label, lives, pips, bar: meter.firstElementChild as HTMLElement, key: '' };
  });
  const goalLine = h('span', 'du-goal', t('A kill takes a life · a run through their gate takes {n}', { n: GATE.runLives }));
  gatesEl.append(gateRows[0]!.row, gateRows[1]!.row, goalLine);
  const board = h('ol', 'du-board');
  const netLine = h('span', 'du-net');
  side.append(gatesEl, board, netLine);
  const markers = Array.from({ length: SHIP_SLOTS }, () => h('div', 'du-foe'));
  const gateMarks = [h('div', 'du-foe du-gm'), h('div', 'du-foe du-gm')];
  const cellMark = h('div', 'du-foe du-cm');
  const note = h('div', 'du-note');
  const note1 = h('b'), note2 = h('span');
  note.append(note1, note2);
  hud.append(score, bars, side, ...markers, ...gateMarks, cellMark, note);
  /** When your gate last told you it was under attack (seconds of the fight), so it doesn't say so every hit. */
  let alarmAt = -99;
  let noteT = 0;
  /** The ship the HUD last named (an unlock changes it). */
  let shownShip = '';
  /** The step the table was last drawn at (-1: draw it on the next frame). */
  let boardAt = -1;
  // a toast over the sheets (a copied link, a failed connection)
  const toast = h('div', 'du-toast');
  ui.append(hud, listSheet, setupSheet, pickSheet, enterSheet, fightMenu, overSheet, toast);
  let toastT = 0;

  function show(s: Screen): void {
    screen = s;
    listSheet.hidden = s !== 'arena';
    setupSheet.hidden = s !== 'setup';
    pickSheet.hidden = s !== 'pick';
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

  // ── the battles: the open ones to join, or a new one to create (or practise offline) ──
  const battleName = (b: BattleInfo): string => (b.armies ? t('{a} v {b}', { a: t(ARMIES[b.armies[0]].name), b: t(ARMIES[b.armies[1]].name) }) : t('Battle {id}', { id: b.id.toUpperCase() }));
  const settingsLine = (x: BattleSettings): string => t('{g} lives · {bots}', { g: x.goal, bots: x.fill ? t('bots fill sides to {n}', { n: x.fill }) : t('no bots') });
  const pilotsLine = (b: BattleInfo): string => (b.pilots === 1 ? t('1 pilot') : t('{n} pilots', { n: b.pilots }));

  function drawList(): void {
    const p = panel(t('Battle mode'), t('Battles'), '', 'panel du-pick-p');
    p.append(h('p', 'du-wait', t('Two armies, a jump gate each, up to four pilots a side, and lives for each side. A kill takes one; a run through their gate takes five. Shoot out a pylon to open their gate. Points open your army’s bigger ships.')));
    listEl.className = 'du-list';
    p.append(h('span', 'du-them-l', t('Open battles')), listEl);
    const acts = h('div', 'du-acts');
    acts.append(button(t('Create a battle'), 'ochre du-ready', () => openSetup()), button(t('Back'), 'dim', () => { location.search = ''; }));
    p.append(acts);
    listSheet.replaceChildren(p);
    drawRows();
  }

  /** The rows of open battles, a shared link's first. Changed in place, so the card doesn't play its entrance again. */
  function drawRows(): void {
    const rows: BattleInfo[] = [];
    if (linked) rows.push(linked);
    for (const b of battles ?? []) if (b.id !== linked?.id) rows.push(b);
    const key = JSON.stringify([linked?.id ?? null, battles === undefined ? 0 : battles === null ? 1 : 2, rows]);
    if (listEl.dataset.key === key && listEl.childElementCount) return;
    const focus = listSheet.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined;
    listEl.dataset.key = key;
    if (!rows.length) {
      listEl.replaceChildren(h('p', 'du-empty', battles === undefined ? t('Looking for battles…')
        : battles === null ? t('The battles can’t be reached just now')
        : t('No open battles right now. Create one, and share it so others can join.')));
      return;
    }
    listEl.replaceChildren(...rows.map((b) => {
      const full = b.pilots >= b.max;
      const row = h('div', `du-row${b.id === linked?.id ? ' shared' : ''}`);
      const words = h('div', 'du-rw');
      words.append(h('b', '', battleName(b)), h('span', '', [b.id === linked?.id ? t('Shared with you') : '', pilotsLine(b), settingsLine(b)].filter(Boolean).join(' · ')));
      const go = button(full ? t('Full') : t('Join'), 'du-join', () => openPick({ kind: 'join', battle: b }));
      go.disabled = full;
      go.dataset.id = b.id;
      row.append(words, go);
      return row;
    }));
    if (focus) (listEl.querySelector(`[data-id="${focus}"]`) as HTMLElement | null)?.focus();
  }

  /** Asks for the open battles (and a shared link's), now and every few seconds while the list is up. */
  function poll(): void {
    statusAt = 0;
    void battleList().then((l) => { battles = l; drawRows(); });
    if (linkedId) void battleStatus(linkedId).then((b) => { linked = b && b.pilots > 0 ? b : null; drawRows(); });
  }

  // ── a new battle: bots and gate strength ──
  function openSetup(): void {
    const p = panel(t('Battle mode'), t('Create a battle'), '', 'panel du-pick-p');
    const choice = <T extends number>(label: string, help: string, opts: readonly T[], now: T, name: (v: T) => string, pick: (v: T) => void): HTMLElement => {
      const g = h('div', 'du-opt');
      g.append(h('span', 'du-ml', label));
      const seg = h('div', 'du-seg');
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-label', label);
      for (const v of opts) {
        const b = button(name(v), v === now ? 'on' : '', () => { pick(v); localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); openSetup(); });
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(v === now));
        seg.append(b);
      }
      g.append(seg, h('span', 'du-help', help));
      return g;
    };
    p.append(
      choice(t('Bots'), settings.fill ? t('Bots keep each side at {n} ships and make way as pilots join', { n: settings.fill }) : t('Only pilots: you’ll wait for someone to join'),
        FILL_CHOICES, settings.fill as (typeof FILL_CHOICES)[number], (v) => (v ? t('{n} a side', { n: v }) : t('Off')), (v) => { settings = { ...settings, fill: v }; }),
      choice(t('Lives a side'), t('A kill takes one; a run through the enemy gate takes {n}', { n: GATE.runLives }),
        GOAL_CHOICES, settings.goal as (typeof GOAL_CHOICES)[number], (v) => t('{n} · {name}', { n: v, name: t(GOAL_NAME[v] ?? 'Standard') }), (v) => { settings = { ...settings, goal: v }; }),
    );
    const acts = h('div', 'du-acts');
    acts.append(
      button(t('Next: pick your army'), 'ochre du-ready', () => openPick({ kind: 'create', settings: { ...settings } })),
      button(t('Practise offline'), '', () => openPick({ kind: 'practice', settings: { ...settings } })),
      button(t('Back'), 'dim', () => backToArena()),
    );
    p.append(acts, h('p', 'du-keys', t('Anyone can join a battle you create: it shows on everyone’s list, and you can share its link')));
    const at = setupSheet.contains(document.activeElement) ? (document.activeElement as HTMLElement).textContent : null;
    setupSheet.replaceChildren(p);
    show('setup');
    if (at) ([...p.querySelectorAll('button')].find((b) => b.textContent === at) as HTMLElement | undefined)?.focus();
  }

  // ── the army card: the armies one at a time, each with its ladder; the ship on show turns on the canvas behind ──
  /** The armies to choose from: joining a battle that is on, only its two. */
  const choices = (): readonly ArmyId[] => (intent.kind === 'join' && intent.battle.armies ? intent.battle.armies : ARMY_ORDER);
  function openPick(next: Intent): void {
    intent = next;
    drawPick();
    show('pick');
  }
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
    const head = intent.kind === 'join' ? battleName(intent.battle) : intent.kind === 'create' ? t('Your new battle') : t('Practice');
    const p = panel(t('Pick your army'), head, '', 'panel du-pick-p');
    const line = h('p', 'du-them-l ok');
    if (intent.kind === 'join') {
      const b = intent.battle, on = b.armies, side = on ? on.indexOf(army) : -1;
      line.textContent = on && side >= 0 ? t('{a} {x} v {y} {b} pilots · {s}', { a: t(ARMIES[on[0]].name), b: t(ARMIES[on[1]].name), x: b.sides[0], y: b.sides[1], s: settingsLine(b) })
        : settingsLine(b);
      if (on && side >= 0 && b.sides[side]! >= b.sideMax) line.textContent = t('{a} is full · you’d fly for {b}', { a: t(A.name), b: t(ARMIES[on[1 - side]!].name) });
    } else line.textContent = settingsLine(intent.settings);
    p.append(line);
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
    const go = intent.kind === 'join' ? t('Join for {army}', { army: t(A.name) }) : intent.kind === 'create' ? t('Create and go in') : t('Start practice');
    acts.append(button(go, 'ochre du-ready', () => go_()), button(t('Back'), 'dim', () => (intent.kind === 'join' ? backToArena() : openSetup())));
    p.append(acts, h('p', 'du-keys', touch ? t('Swipe or tap the arrows to change army') : t('← → to change army')));
    // keep the keyboard's place across the redraw: the same arrow, or the way in
    const at = pickSheet.contains(document.activeElement) ? (document.activeElement as HTMLElement).getAttribute('aria-label') ?? 'ready' : '';
    pickSheet.replaceChildren(p);
    if (at) ((at === 'ready' ? p.querySelector('.du-ready') : p.querySelector(`[aria-label="${at}"]`)) as HTMLElement | null)?.focus();
  }

  /** The army card's button. */
  function go_(): void {
    if (intent.kind === 'join') enterBattle(intent.battle.id, null);
    else if (intent.kind === 'create') enterBattle(newBattleId(), intent.settings);
    else startPractice(intent.settings);
  }

  // swipe across the stage to change army (phones)
  let swipeX: number | null = null;
  pickSheet.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button')) swipeX = e.clientX; });
  pickSheet.addEventListener('pointerup', (e) => { if (swipeX !== null && Math.abs(e.clientX - swipeX) > 40) stepArmy(e.clientX < swipeX ? 1 : -1); swipeX = null; });
  // Tab held in a fight: the table of pilots (otherwise it shows only while you wait to respawn, and between battles)
  let tabHeld = false;
  window.addEventListener('keyup', (e) => { if (e.code === 'Tab') tabHeld = false; });
  window.addEventListener('blur', () => { tabHeld = false; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab' && screen === 'fight' && !menuOpen) { e.preventDefault(); tabHeld = true; return; }
    if (screen !== 'pick') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') stepArmy(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') stepArmy(1);
  });

  /** The battle this device is in or going into (online), and whether it made it. */
  let battleId = '';
  let created = false;
  function enterBattle(id: string, setup: BattleSettings | null): void {
    link?.leave();
    held = null;
    battleId = id;
    created = !!setup;
    link = new ArenaLink(id, army, setup, onRoom, onLink);
    history.replaceState(null, '', `?duel&b=${id}`);
    const p = panel(t('Battle mode'), setup ? t('Creating your battle') : t('Joining the battle'), '', 'panel du-pick-p');
    p.append(h('p', 'du-wait', t('Finding your place in the fight…')));
    const acts = h('div', 'du-acts');
    acts.append(button(t('Cancel'), 'dim', () => backToArena()));
    p.append(acts);
    enterSheet.replaceChildren(p);
    show('entering');
  }

  function backToArena(): void {
    link?.leave(); link = null; rb = null; practice = null; held = null;
    history.replaceState(null, '', linkedId ? `?duel&b=${linkedId}` : '?duel');
    drawList();
    show('arena');
    poll();
  }

  /** Shares the battle's link: the phone's share sheet where there is one, else the clipboard. */
  function share(): void {
    const url = battleLink(battleId);
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share && touch) { void nav.share({ title: t('Wayward · Battle'), text: t('Join my battle'), url }).catch(() => undefined); return; }
    void navigator.clipboard?.writeText(url).then(() => pop(t('Link copied')), () => pop(url));
  }

  function onLink(s: LinkState): void {
    if (screen === 'entering' && s === 'dead') { link = null; pop(t('Couldn’t reach the battle · try again in a moment')); backToArena(); return; }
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
      case 'full': link = null; pop(t('That battle is full · try another, or create one')); backToArena(); return;
      case 'start': startOnline(m.seed, m.ships as Array<DuelShipId | null>, cleanSettings(m)); return;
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

  function startOnline(seed: number, ships: Array<DuelShipId | null>, set: BattleSettings): void {
    if (!link || link.seat === null) return;
    practice = null; held = null;
    rb = new Rollback(seed, ships, link.seat, (m) => link?.send(m), { fill: set.fill, goal: set.goal });
    begin(rb.world, link.seat);
    if (created) pop(t('Battle {id} is open · share it from the menu', { id: battleId.toUpperCase() }));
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

  function startPractice(set: BattleSettings = settings): void {
    rb = null; link = null; battleId = '';
    // your army against one of the other two; with bots off, practice still has them (alone there's nobody to fight)
    const others = ARMY_ORDER.filter((a) => a !== army);
    const them = others[Math.floor(Math.random() * others.length)]!;
    lastPractice = set;
    practice = new DuelWorld((Math.random() * 2 ** 31) | 0, [ARMIES[army].ships[0], null, null, null, null, null, null, ARMIES[them].ships[0]], undefined, set.fill || DEFAULT_SETTINGS.fill, set.goal);
    // the opponents' placeholder pilot only set their army: bots fly that side
    practice.leave(7);
    begin(practice, 0);
  }
  let lastPractice: BattleSettings = settings;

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
    const p = panel(practice ? t('Practice') : t('Battle {id}', { id: battleId.toUpperCase() }), practice ? t('All stop') : t('Still flying'),
      practice ? '' : t('The fight goes on while this is open'));
    const ctl = h('div', 'du-ctl');
    for (const l of touch
      ? [t('Left thumb: steer and throttle'), t('Right thumb: fire · torpedo or mine · roll · reverse')]
      : [t('W A D or arrows: fly · S: break and turn'), t('Space: fire · F: torpedo or mine · Shift: roll'), t('Hold Tab: the pilots')]) ctl.append(h('span', '', l));
    const acts = h('div', 'du-acts');
    acts.append(button(t('Back to the fight'), 'ochre', () => openFightMenu(false)));
    if (!practice && battleId) acts.append(button(t('Share this battle'), '', () => share()));
    acts.append(button(t('Leave the battle'), 'red', () => quit()));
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
    if (practice) acts.append(button(t('Again'), 'ochre', () => startPractice(lastPractice)));
    if (!practice && battleId) { const id = battleId; acts.append(button(t('Back in'), 'ochre', () => { rb = null; enterBattle(id, null); })); }
    acts.append(button(t('Battle menu'), '', () => backToArena()), button(t('Back to the title'), 'dim', () => { location.search = ''; }));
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
        else if (e.by === me) say(t('Kill'), e.streak >= 3 ? t('{n} in a row', { n: e.streak }) : (mine?.kills ?? 0) === 1 ? t('{p} · your first', { p: pilotName(e.p) }) : t('{p} · {k} kills', { p: pilotName(e.p), k: mine?.kills ?? 0 }), 2.4, 'ochre');
      } else if (e.type === 'unlock' && e.p === me) say(t('{ship} unlocked', { ship: shipName(e.ship) }), t(TRAITS[duelShip(e.ship).trait].line), 3.4, 'ochre');
      else if (e.type === 'run') {
        const ours = e.side !== team;
        if (e.p === me) say(t('Through their gate'), t('{n} of their lives · back home through yours', { n: GATE.runLives }), 3, 'ochre');
        else if (ours) say(t('{p} ran their gate', { p: pilotName(e.p) }), t('{n} of their lives · it shuts a while', { n: GATE.runLives }), 2.6, 'teal');
        else say(t('A run through your gate'), t('{n} lives lost · stop them on the way in', { n: GATE.runLives }), 2.8, 'red');
      } else if (e.type === 'pylonDown') {
        const left = w.state.gates[e.side as 0 | 1].pylons.filter((p) => p.hp > 0).length;
        if (e.side !== team) say(t('Pylon down'), left ? t('Their gate is open · run it through the middle') : t('Both down · back in {s} seconds', { s: GATE.pylonRebuild }), 2.6, 'ochre');
        else say(t('A pylon of yours is down'), left ? t('Your gate is open to runs') : t('Both down · guard the gate'), 2.6, 'red');
      } else if (e.type === 'blade' && e.p === me) say(e.sealed ? t('Sealed') : t('Blade'), e.sealed ? t('Shoot out one of their pylons to open it') : t('Wait for the gap, then go through the middle'), 2.4, 'red');
      else if (e.type === 'turretDown' && e.by === me) say(t('Turret down'), t('Back in {s} seconds', { s: GATE.turretRebuild }), 2, 'ochre');
      else if (e.type === 'gateHit' && e.side === team && w.time - alarmAt > 14) { alarmAt = w.time; say(t('Your gate is under attack'), t('Get back and defend it'), 2.6, 'red'); }
      else if (e.type === 'won') say(e.side === team ? t('Victory') : t('Defeat'),
        t('{a} broke the gate · next battle in a moment', { a: armyName(e.side) }),
        BATTLE.breakFor - 0.5, e.side === team ? 'ochre' : 'red');
      else if (e.type === 'battle') { boardAt = -1; brief(w); }
      else if (e.type === 'cell') say(t(CELL_NAME[e.kind]), t('A pickup is out · follow the marker'), 3, 'teal');
      else if (e.type === 'cellTaken' && e.p === me) say(t(CELL_NAME[e.kind]), t('Yours'), 1.6, 'teal');
      else if (e.type === 'leave' && !practice && e.p !== me && !DuelWorld.isBot(e.p)) say(t('{p} left', { p: pilotName(e.p) }), '', 2, '');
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
    // the table only when there's time to read it: waiting to respawn, between battles, the first seconds, or Tab held
    board.classList.toggle('on', !mine.alive || st.won >= 0 || steps < 6 * 60 || tabHeld);
    hud.classList.toggle('low', mine.alive && mine.hull / d.hull < 0.34);
    if (!mine.alive) { note2.textContent = t('Back in {s}', { s: Math.max(1, Math.ceil(mine.respawn)) }); noteT = Math.max(noteT, 0.2); }
    if (st.won >= 0) { note2.textContent = t('{a} win · next battle in {s}', { a: armyName(st.won), s: Math.max(1, Math.ceil(st.breakT)) }); noteT = Math.max(noteT, 0.2); }
    noteT -= dt;
    if (noteT <= 0) note.classList.remove('on');
    // the gates: hull, shield pylons, shut, and the alarm on yours while enemies are near it or its pylons
    [team, foe].forEach((sd, k) => {
      const g = st.gates[sd as 0 | 1], row = gateRows[k]!;
      const alarm = sd === team && st.players.some((q) => q && q.alive && q.team !== team && Math.abs(q.s.x - gateX(sd)) + Math.abs(q.s.z) < GATE.alarmR);
      const up = g.pylons.map((p) => p.hp > 0);
      const state = up.every(Boolean) ? t('Sealed') : g.shut > 0 ? t('Shut') : t('Open');
      const key = `${st.armies[sd]}|${up.join()}|${state}|${alarm}|${g.lives}`;
      if (row.key !== key) {
        row.key = key;
        row.row.className = `du-gate ${sd === team ? 'mine' : 'theirs'}${alarm ? ' alarm' : ''}`;
        row.label.replaceChildren(sd === team ? t('Your gate') : t('{a} gate', { a: armyName(sd) }), ' · ', h('span', state === t('Open') ? 'du-open' : 'du-shut', state));
        row.lives.textContent = String(g.lives);
        [...row.pips.querySelectorAll('i')].forEach((p, n) => p.classList.toggle('on', !!up[n]));
      }
      row.bar.style.transform = `scaleX(${Math.max(0, g.lives) / Math.max(1, st.goal)})`;
    });
    // the two sides' points, then the table
    if (steps - boardAt >= 15 || boardAt < 0 || steps < boardAt) {
      boardAt = steps;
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
      if (i === me || !q || !q.alive || (!mine.alive && i !== mine.lastBy) || (q.ghost > 0 && q.team !== team)) { mk.className = 'du-foe'; return; }
      place(mk, q.team === team ? 'du-foe ally' : 'du-foe', q.s.x, q.s.z, q.team === team && Math.hypot(q.s.x - mine.s.x, q.s.z - mine.s.z) > 160);
    });
    // their gate always, when it's far; yours only while it's under attack and you're away from it
    [foe, team].forEach((sd, k) => {
      const gx = gateX(sd), far = mine.alive && Math.hypot(mine.s.x - gx, mine.s.z) > 70;
      const show = far && (sd === foe || gatesEl.querySelector('.du-gate.mine.alarm'));
      if (show) place(gateMarks[k]!, `du-foe du-gm ${sd === team ? 'mine' : 'theirs'}`, gx, 0); else gateMarks[k]!.className = 'du-foe du-gm';
    });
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
      if (screen === 'arena' && ++statusAt >= 4 * 60) poll();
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

  drawList();
  show('arena');
  poll();
  loop.start();
  if (import.meta.env.DEV) Object.assign(window, { __duel: { loop, world, view: () => view, rb: () => rb, startPractice, enterBattle, openSetup, openPick, showcase, battles: () => battles } });
  // ?duel&practice goes straight into a practice fight; ?duel&b=<id>&enter straight into that battle (made if need be)
  if (params.has('practice')) startPractice();
  else if (params.has('enter')) enterBattle(linkedId ?? 'devtest', { ...settings });
}
