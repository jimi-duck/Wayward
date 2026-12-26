import '../styles/duel.css';
import { CtlCard, ctlList, duelControls } from '../ui/ctlcard';
import { ARMIES, ARMY_ORDER, BATTLE, briefFor, CELL_NAME, cleanSettings, DEFAULT_SETTINGS, DUEL_SHIPS, duelShip, FILL_CHOICES, GATE, GOAL_CHOICES, GOAL_NAME, isArmy, MATCH, MAX_PILOTS, duelMap, pickCode, RADAR, SHIP_SLOTS, SPECIALS, TRAITS, UNLOCK, type ArmyId, type BattleSettings, type DuelShipId } from '../content/duel';
import { FixedStepLoop } from '../core/loop';
import { touchFirst } from '../input/device';
import { Input } from '../input/input';
import { DuelView, ShipShowcase } from '../render/duel';
import { TIERS, tierIndex } from '../render/quality';
import { createRenderer, fitRenderer } from '../render/renderer';
import { flightControls, type FlightControls } from '../sim/controls';
import { botControls } from '../sim/duel/bot';
import { Rollback, type NetMsg } from '../sim/duel/rollback';
import { topSpeed } from '../sim/ship';
import { duelBuild, DuelWorld, fenceOf, gateX, runLives, type DuelControls, type DuelEvent, type DuelPlayer, type DuelState, type MatchPhase } from '../sim/duel/world';
import { t } from '../i18n';
import type { Stats } from '../sim/stats';
import { DuelSize } from './size';
import { setLeanGeometry } from '../render/lean';
import { DuelScope } from './scope';
import { ArenaLink, battleLink, battleList, battleStatus, linkedBattle, newBattleId, type BattleInfo, type LinkState, type RoomMsg } from './net';

// ── the Duel: two armies, one arena, up to eight pilots, each on their own device ─────────────
// `?duel` (the title's Online screen opens it; Back returns there with `?online`): one card says what the battle is, shows the armies one at a time (each with its ladder
// of three ships) and goes in. The first pilot in starts a battle, alone if need be, with bots on both sides; others
// drop in and leave whenever they like. Each device runs the whole battle and only controls cross the wire
// (sim/duel/rollback.ts); the arena (worker/duel.ts) seats eight, four a side. There is no pause online, only a menu
// over the fight. Practice is the same battle offline, all bots. docs/DUEL.md.

/** The battles (the list), a new battle's settings (or a Duel's card), the army to fly for, then in. */
type Screen = 'arena' | 'setup' | 'duel' | 'pick' | 'entering' | 'fight' | 'over';
/** What the army card's button does: join a battle, create one, or practise offline. */
type Intent = { kind: 'join'; battle: BattleInfo } | { kind: 'create'; settings: BattleSettings } | { kind: 'practice'; settings: BattleSettings };

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const ARMY_KEY = 'wayward.duel.army';
/** The ship last picked for a Duel: the pick starts on it. */
const SHIP_KEY = 'wayward.duel.ship';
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
  // a phone's meshes are built lean (render/lean.ts), as the game's own are: about half the rock triangles, outline kept.
  // Decided once, before anything is built (the Duel opens from its own page load)
  setLeanGeometry(touch || tier.name === 'low' || tier.name === 'phone');
  const renderer = createRenderer(canvas, tier);
  // the drawing size steps down when a round's frames run slow (a pinned ?quality leaves it alone); kept for next time
  const sizeKey = 'wayward.duel.size';
  const judging = !params.has('quality');
  const size = new DuelSize(judging ? Number(localStorage.getItem(sizeKey)) : 0);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const showcase = new ShipShowcase(renderer, tier, 0x5eed + new Date().getDate());
  // A phone can take the GPU back (memory, a call, the page asleep). Without preventDefault the canvas stays black for
  // good; with it three.js comes back on restore, and the field is built again (its sky and atlases are baked on the GPU).
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (screen === 'fight' && !menuOpen) openFightMenu(true); });
  canvas.addEventListener('webglcontextrestored', () => { const w = world(); if (view && w) build(w, me); fit(); });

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
    : DuelWorld.isBot(seat) ? (world()?.duel ? t('Bot') : t('Bot {n}', { n: seat - MAX_PILOTS + 1 }))
    : t('Pilot {n}', { n: seat + 1 }));
  // ── a Duel's own state on this device: the ship on show in the pick, and whether it is locked in; another match wanted
  const keptShip = localStorage.getItem(SHIP_KEY);
  let onShow: DuelShipId = DUEL_SHIPS.find((x) => x.id === keptShip)?.id ?? DUEL_SHIPS[0]!.id;
  let lockedIn = false;
  let wantAgain = false;
  let duelKey = '';
  const duelPhase = (): MatchPhase | null => world()?.state.match?.phase ?? null;
  /** This device's corner in a Duel, the other pilot's seat (or the bot's place), and what to call them. */
  const myCorner = (): number => world()?.state.players[me]?.team ?? 0;
  const themSeat = (): number => world()?.corners()[1 - myCorner()] ?? -1;
  const themName = (): string => { const i = themSeat(); return i < 0 ? t('Them') : pilotName(i); };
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
  const duelSheet = sheet('du-pick du-left');
  // in a Duel: the pick before each round (over the ship turning), and the match's result
  const duelPickSheet = sheet('du-pick du-left');
  const matchSheet = sheet('du-over');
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
  // a Duel's boost tank, under the bars
  const boostL = h('span', 'du-ml', t('Boost')), boostM = h('div', 'du-meter boost');
  boostM.append(h('i'));
  // a Duel's sight: whether the other pilot can see you now
  const sightEl = h('span', 'du-sight');
  // a Duel's special: its name and key, and a bar that fills as it comes ready
  const specL = h('span', 'du-ml du-spec'), specM = h('div', 'du-meter spec');
  specM.append(h('i'));
  bars.append(h('span', 'du-ml', t('Shield')), shieldM, h('span', 'du-ml', t('Hull')), hullM, rackL, rackEl, boostL, boostM, specL, specM, sightEl);
  let foeLost = false, meHid = 0;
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
  gatesEl.append(gateRows[0]!.row, gateRows[1]!.row);
  // a Duel instead: you and them, each with the rounds won as pips; the round's clock under them
  const duelEl = h('div', 'du-gates du-duel');
  const duelRows = [0, 1].map(() => {
    const row = h('div', 'du-gate'), label = h('span'), pips = h('span', 'du-pips');
    for (let k = 0; k < MATCH.toWin; k++) pips.append(h('i'));
    row.append(label, pips);
    return { row, label, pips, key: '' };
  });
  const clockEl = h('span', 'du-clock');
  duelEl.append(duelRows[0]!.row, duelRows[1]!.row, clockEl);
  duelEl.hidden = true;
  const board = h('ol', 'du-board');
  const netLine = h('span', 'du-net');
  side.append(gatesEl, duelEl, board, netLine);
  const markers = Array.from({ length: SHIP_SLOTS }, () => h('div', 'du-foe'));
  const gateMarks = [h('div', 'du-foe du-gm'), h('div', 'du-foe du-gm')];
  const cellMark = h('div', 'du-foe du-cm');
  const note = h('div', 'du-note');
  const note1 = h('b'), note2 = h('span');
  note.append(note1, note2);
  // a Duel's instruments, after the game's own: the scope, where to aim, where a hit came from
  const scopeEl = h('canvas', 'du-scope') as HTMLCanvasElement;
  const scope = new DuelScope(scopeEl);
  const leadEl = h('div', 'du-lead');
  const hitDir = h('div', 'du-hitdir');
  hitDir.append(h('i'));
  let hitT = 0, hitFrom = -1;
  hud.append(score, bars, side, ...markers, ...gateMarks, cellMark, scopeEl, leadEl, hitDir, note);
  /** When your gate last told you it was under attack (seconds of the fight), so it doesn't say so every hit. */
  let alarmAt = -99;
  let noteT = 0;
  /** The ship the HUD last named (an unlock changes it). */
  let shownShip = '';
  /** The step the table was last drawn at (-1: draw it on the next frame). */
  let boardAt = -1;
  // a toast over the sheets (a copied link, a failed connection)
  const toast = h('div', 'du-toast');
  // the loading cover: up while a new field's shaders compile (DuelView.warm), so a round never starts on a stutter
  const loading = h('div', 'du-loading');
  loading.append(h('b', '', t('Getting the field ready')));
  loading.hidden = true;
  /** The view's shaders are all compiled (false while `warm` runs). */
  let warmed = true;
  // the controls, in a corner while a ship is picked and the round counts in (ui/ctlcard.ts)
  const ctlCard = new CtlCard();
  ui.append(hud, listSheet, setupSheet, duelSheet, pickSheet, enterSheet, duelPickSheet, matchSheet, fightMenu, overSheet, toast, loading, ctlCard.el);
  let toastT = 0;

  function show(s: Screen): void {
    screen = s;
    if (s !== 'fight') ctlCard.show(null);
    listSheet.hidden = s !== 'arena';
    setupSheet.hidden = s !== 'setup';
    duelSheet.hidden = s !== 'duel';
    duelPickSheet.hidden = true;
    matchSheet.hidden = true;
    duelKey = '';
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
    p.append(h('p', 'du-wait', t('Duel: one against one, first to three rounds. Battle: two armies, a gate each.')));
    listEl.className = 'du-list';
    p.append(h('span', 'du-them-l', t('Open battles')), listEl);
    const acts = h('div', 'du-acts');
    acts.append(button(t('Start a duel'), 'ochre du-ready', () => openDuel()), button(t('Create a battle'), '', () => openSetup()), button(t('Back'), 'dim', () => { location.search = '?online'; }));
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
      const full = b.pilots >= b.max, duel = b.mode === 'duel';
      const row = h('div', `du-row${b.id === linked?.id ? ' shared' : ''}`);
      const words = h('div', 'du-rw');
      const shared = b.id === linked?.id ? t('Shared with you') : '';
      words.append(h('b', '', duel ? t('Duel') : battleName(b)), h('span', '', (duel ? [shared, full ? t('Two pilots in') : t('Waiting for an opponent')] : [shared, pilotsLine(b), settingsLine(b)]).filter(Boolean).join(' · ')));
      // a Duel has no army to pick: the ship is picked inside, before each round
      const go = button(full ? t('Full') : t('Join'), 'du-join', () => (duel ? enterBattle(b.id, null, true) : openPick({ kind: 'join', battle: b })));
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
      choice(t('Lives a side'), t('A kill takes one; a gate run takes a fifth'),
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

  // ── a Duel: one against one, in rounds; created and shared, or practised against the bot ──
  function openDuel(): void {
    const p = panel(t('Battle mode'), t('Duel'), '', 'panel du-pick-p');
    p.append(h('p', 'du-wait', t('One against one. One life a round; first to three rounds wins. Whoever loses a round picks second, and sees the winner’s ship.')));
    const acts = h('div', 'du-acts');
    acts.append(
      button(t('Create and share'), 'ochre du-ready', () => enterBattle(newBattleId(), { ...DEFAULT_SETTINGS, mode: 'duel' }, true)),
      button(t('Practise against the bot'), '', () => startPractice({ ...settings, mode: 'duel' })),
      button(t('Back'), 'dim', () => backToArena()),
    );
    p.append(acts, h('p', 'du-keys', t('Until someone joins, you fly against the bot')));
    duelSheet.replaceChildren(p);
    show('duel');
  }

  /** The ship on show in a Duel's pick: the next or previous on the roster. */
  function stepShip(by: number): void {
    const i = DUEL_SHIPS.findIndex((x) => x.id === onShow);
    onShow = DUEL_SHIPS[(Math.max(0, i) + by + DUEL_SHIPS.length) % DUEL_SHIPS.length]!.id;
    localStorage.setItem(SHIP_KEY, onShow);
    showcase.show(onShow);
    pickKey = '';
  }
  /** Locks the ship on show in, when it is this pilot's turn. */
  function lockIn(): void {
    const w = world(), m = w?.state.match;
    if (!m || m.phase !== 'pick') return;
    const c = myCorner();
    if (m.first >= 0 && (m.stage === 0) !== (m.first === c)) return;
    lockedIn = true;
    localStorage.setItem(SHIP_KEY, onShow);
    pickKey = '';
  }

  /** The pick before a round: the roster one ship at a time, whose turn it is, the clock, Lock in. Redrawn when any of it
   *  changes; the clock ticks in place. */
  let pickKey = '';
  const pickTimer = h('span', 'du-timer');
  function drawDuelPick(): void {
    const w = world(), m = w?.state.match, mine = w?.state.players[me];
    if (!w || !m || !mine) return;
    const c = mine.team as 0 | 1, o = (1 - c) as 0 | 1, them = themName();
    const myTurn = m.first < 0 || (m.stage === 0) === (m.first === c);
    const locked = m.locked[c] || lockedIn;
    pickTimer.textContent = t('{s} s', { s: Math.max(0, Math.ceil(m.t)) });
    const key = [m.round, m.stage, m.first, locked, onShow, m.first === o && m.stage === 1 ? m.picks[o] : '', them, m.wins.join(), m.map].join('|');
    if (key === pickKey) return;
    pickKey = key;
    const d = duelShip(onShow);
    // the score rides in the kicker: a phone hides the line under the title
    const p = panel(t('{map} · round {n} · you {a} · {p} {b}', { map: t(duelMap(m.map).name), n: m.round, a: m.wins[c], b: m.wins[o], p: them }), t('Pick your ship'), '', 'panel du-pick-p');
    let status: string;
    if (m.first < 0) status = locked ? t('Locked in · waiting for {p}', { p: them }) : t('{p} can’t see your pick', { p: them });
    else if (m.first === c) status = m.stage === 0 ? t('You won the round: pick first · {p} sees it', { p: them }) : t('Locked in · {p} is picking', { p: them });
    else status = m.stage === 0 ? t('{p} won the round and picks first', { p: them }) : t('{p} took the {s} · your pick', { p: them, s: shipName(m.picks[o]) });
    const line = h('p', `du-them-l${myTurn && !locked ? ' ok' : ''}`);
    line.append(h('span', '', status), pickTimer);
    p.append(line);
    const car = h('div', 'du-car');
    const prev = button('‹', 'du-arrow', () => stepShip(-1));
    const next = button('›', 'du-arrow', () => stepShip(1));
    prev.setAttribute('aria-label', t('Previous ship'));
    next.setAttribute('aria-label', t('Next ship'));
    const mid = h('div', 'du-shipcard');
    const top = h('div', 'du-top');
    top.append(h('b', 'du-name', t(d.name)), h('span', 'du-maker', t(ARMIES[d.army].name)));
    // a Duel's ship card names its special
    const trait = h('p', 'du-line');
    trait.append(h('b', '', t(SPECIALS[d.special].name)), document.createTextNode(` · ${t(SPECIALS[d.special].line)}`));
    const barsEl = h('div', 'du-bars');
    for (const [label, n] of [[t('Speed'), d.bars.speed], [t('Handling'), d.bars.handling], [t('Armour'), d.bars.armour], [t('Firepower'), d.bars.firepower]] as const) {
      const b = h('span', 'du-bar');
      b.append(h('i', '', label));
      const pips = h('span', 'du-pips');
      for (let j = 0; j < 5; j++) pips.append(h('u', j < n ? 'on' : ''));
      b.append(pips);
      barsEl.append(b);
    }
    const dots = h('div', 'du-dots');
    for (const x of DUEL_SHIPS) dots.append(h('i', x.id === onShow ? 'on' : ''));
    mid.append(top, trait, barsEl, dots);
    car.append(prev, mid, next);
    p.append(car);
    const acts = h('div', 'du-acts');
    const go = button(locked ? t('Locked in') : myTurn ? t('Lock in') : t('Their pick first'), 'ochre du-ready', () => lockIn());
    go.disabled = locked || !myTurn;
    acts.append(go, button(t('Leave'), 'dim', () => quit()));
    p.append(acts, h('p', 'du-keys', touch ? t('Swipe or tap the arrows to change ship') : t('← → to change ship · Enter to lock in')));
    const at = duelPickSheet.contains(document.activeElement) ? (document.activeElement as HTMLElement).getAttribute('aria-label') ?? 'ready' : 'ready';
    duelPickSheet.replaceChildren(p);
    ((at === 'ready' ? p.querySelector('.du-ready:not([disabled])') ?? p.querySelector('.du-arrow') : p.querySelector(`[aria-label="${at}"]`)) as HTMLElement | null)?.focus();
  }

  /** The match's result: who won, the rounds and the series, another match or leave. */
  let matchKey = '';
  function drawMatch(): void {
    const w = world(), m = w?.state.match, mine = w?.state.players[me];
    if (!w || !m || !mine) return;
    const c = mine.team as 0 | 1, o = (1 - c) as 0 | 1, them = themName();
    const key = [m.matchWon, wantAgain, m.again[o], them].join('|');
    if (key === matchKey) return;
    matchKey = key;
    const won = m.matchWon === c;
    // the rounds ride in the kicker and the matches in a line of their own: a phone hides the line under the title
    const p = panel(t('Match over · {a}–{b}', { a: m.wins[c], b: m.wins[o] }), won ? t('You win the match') : t('{p} wins the match', { p: them }));
    p.append(h('p', 'du-wait', t('Matches won: you {x} · {p} {y}', { x: m.series[c], y: m.series[o], p: them })));
    if (m.again[o] && !wantAgain) p.append(h('p', 'du-them-l ok', t('{p} wants another', { p: them })));
    p.append(h('p', 'du-wait', t('Next map: {map}', { map: t(duelMap(m.map + 1).name) })));
    const acts = h('div', 'du-acts');
    const again = button(wantAgain ? t('Waiting for {p}', { p: them }) : t('Rematch'), 'ochre du-ready', () => { wantAgain = true; matchKey = ''; });
    again.disabled = wantAgain;
    acts.append(again, button(t('Leave'), 'dim', () => quit()));
    p.append(acts);
    matchSheet.replaceChildren(p);
    (p.querySelector('.du-ready:not([disabled])') as HTMLElement | null)?.focus();
  }

  /** Step by step, with the world: a new pick starts unlocked, and a finished match hasn't asked for another yet, so a lock
   *  from the last pick never carries into the next. */
  function trackDuel(w: DuelWorld): void {
    const m = w.state.match;
    if (!m) return;
    const key = `${m.corner.join()}|${m.series.join()}|${m.round}|${m.phase}`;
    if (key === duelKey) return;
    duelKey = key;
    lockedIn = false;
    wantAgain = false;
    pickKey = ''; matchKey = '';
    if (m.phase === 'pick') showcase.show(onShow);
  }

  /** Every frame in a Duel: the pick or the match's result over the fight, the count, the touch controls only in the fight. */
  function drawDuel(): void {
    const w = world(), m = w?.state.match;
    if (!w || !m) return;
    const ph = m.phase;
    const picking = ph === 'pick';
    duelPickSheet.hidden = !picking || menuOpen;
    matchSheet.hidden = ph !== 'done' || menuOpen;
    hud.hidden = picking;
    document.documentElement.classList.toggle('du-flying', !picking && ph !== 'done');
    // the controls while there is time to read them: the pick and the count, for the ship picked (its special on Shift)
    const mine = picking ? onShow : m.picks[myCorner() as 0 | 1] ?? onShow;
    ctlCard.show((picking || ph === 'count') && !menuOpen ? duelControls(touch, t(SPECIALS[duelShip(mine).special].name)) : null);
    if (picking) drawDuelPick();
    else if (ph === 'done') drawMatch();
    if (ph === 'count') {
      note1.textContent = String(Math.max(1, Math.ceil(m.t)));
      // the first round of a match: the map and what's special about it (the very first, the keys)
      const mp = duelMap(m.map);
      note2.textContent = m.round === 1 && m.series[0] + m.series[1] > 0 ? `${t(mp.name)} · ${t(mp.line)}`
        : m.round === 1
        ? (touch ? t('Round {n} · hold Boost to get away', { n: m.round }) : t('Round {n} · hold E to boost, Shift for {s}', { n: m.round, s: t(SPECIALS[duelShip(m.picks[myCorner() as 0 | 1] ?? 'c_patrol').special].name) }))
        : t('Round {n} · {map}', { n: m.round, map: t(mp.name) });
      note.className = 'du-note on teal';
      noteT = Math.max(noteT, 0.2);
    }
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
  duelPickSheet.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button')) swipeX = e.clientX; });
  duelPickSheet.addEventListener('pointerup', (e) => { if (swipeX !== null && Math.abs(e.clientX - swipeX) > 40) stepShip(e.clientX < swipeX ? 1 : -1); swipeX = null; });
  // Tab held in a fight: the table of pilots (otherwise it shows only while you wait to respawn, and between battles)
  let tabHeld = false;
  window.addEventListener('keyup', (e) => { if (e.code === 'Tab') tabHeld = false; });
  window.addEventListener('blur', () => { tabHeld = false; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab' && screen === 'fight' && !menuOpen) { e.preventDefault(); tabHeld = true; return; }
    if (screen === 'fight' && !menuOpen && duelPhase() === 'pick') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') stepShip(-1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') stepShip(1);
      else if (e.code === 'Enter' && !(e.target as HTMLElement).closest?.('button')) lockIn();
      return;
    }
    if (screen !== 'pick') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') stepArmy(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') stepArmy(1);
  });

  /** The battle this device is in or going into (online), and whether it made it. */
  let battleId = '';
  let created = false;
  let enteringDuel = false;
  function enterBattle(id: string, setup: BattleSettings | null, duel = false): void {
    enteringDuel = duel;
    link?.leave();
    held = null;
    battleId = id;
    created = !!setup;
    link = new ArenaLink(id, army, setup, onRoom, onLink);
    history.replaceState(null, '', `?duel&b=${id}`);
    const p = panel(t('Battle mode'), duel ? (setup ? t('Creating your duel') : t('Joining the duel')) : setup ? t('Creating your battle') : t('Joining the battle'), '', 'panel du-pick-p');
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
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    const duel = !!world()?.duel;
    // a Duel's link drops the friend straight into it, as the title's invite does
    const url = duel ? `${battleLink(battleId)}&enter&mode=duel` : battleLink(battleId);
    if (nav.share && touch) { void nav.share({ title: duel ? t('Wayward · Duel') : t('Wayward · Battle'), text: duel ? t('Fly against me') : t('Join my battle'), url }).catch(() => undefined); return; }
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
        if (m.t === 'join' && m.seat !== me && screen === 'fight') say(t('A pilot joins'), world()?.duel ? '' : t(ARMIES[duelShip(m.ship).army].name), 2.4, 'teal');
        return;
      case 'seat': me = m.seat; return;
      case 'full': link = null; pop(enteringDuel ? t('That duel is full · start your own') : t('That battle is full · try another, or create one')); backToArena(); return;
      case 'start': startOnline(m.seed, m.ships as Array<DuelShipId | null>, cleanSettings(m)); return;
      case 'snapreq': if (rb) link?.send({ t: 'snap', to: m.to, data: rb.handover() }); return;
      case 'snap': joinOnline(m.data); return;
      case 'dropped': if (screen === 'fight' && rb) { link = null; finish(t('Dropped from the arena'), t('Your device went quiet for a few seconds')); } return;
    }
  }

  // ── starting a fight ──
  /** A new view for this field, its shaders compiling behind the cover. */
  /** Which build is current: a newer one makes an older one's late callbacks do nothing. */
  let buildNo = 0;
  function build(w: DuelWorld, seat: number): void {
    view?.dispose();
    view = null;
    warmed = false;
    const no = ++buildNo;
    const ready = () => { if (buildNo === no) warmed = true; };
    const warm = (v: DuelView) => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (buildNo !== no) return;
      // the first draw after the links finish uploads the textures too; a failed warm only costs the stutter it was for
      v.warm().then(ready, ready);
      // and never a cover that stays: a link that never reports in is drawn anyway after a few seconds
      setTimeout(ready, 8000);
    }));
    const make = () => {
      if (buildNo !== no) return;
      const v = view = new DuelView(renderer, tier, w, reduceMotion, seat);
      fit();
      warm(v);
    };
    // Outside a Duel's pick, the cover goes up and is painted before the field is built and its links start: both
    // block the page for a moment on a phone, and it should wait on the cover, not on a frozen last frame. Under the
    // pick card the field is built at once (the card is what's seen).
    const cover = duelPhase() !== 'pick';
    loading.hidden = !cover;
    if (cover) requestAnimationFrame(() => requestAnimationFrame(make));
    else make();
  }

  function begin(w: DuelWorld, seat: number): void {
    me = seat;
    build(w, seat);
    steps = 0;
    boardAt = -1;
    paused = false;
    quitting = false;
    shownShip = '';
    setNet('');
    show('fight');
    if (!w.duel) brief(w);
    input.reset();
    loop.paused = false;
  }

  function startOnline(seed: number, ships: Array<DuelShipId | null>, set: BattleSettings): void {
    if (!link || link.seat === null) return;
    practice = null; held = null;
    rb = new Rollback(seed, ships, link.seat, (m) => link?.send(m), { fill: set.fill, goal: set.goal, mode: set.mode });
    begin(rb.world, link.seat);
    if (created && !fromOnline) pop(set.mode === 'duel' ? t('Duel {id} is open · share it from the menu', { id: battleId.toUpperCase() }) : t('Battle {id} is open · share it from the menu', { id: battleId.toUpperCase() }));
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
    if (set.mode === 'duel') {
      // a Duel against the bot: it takes the other corner
      lastPractice = set;
      practice = new DuelWorld((Math.random() * 2 ** 31) | 0, [onShow], undefined, 1, set.goal, 'duel');
      begin(practice, 0);
      return;
    }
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
    say(t('{a} v {b}', { a: t(ARMIES[a].name), b: t(ARMIES[b].name) }), '', 3, 'teal');
  }

  // ── the menu over the fight (online it does not pause: the others are still flying) ──
  function openFightMenu(on: boolean): void {
    if (screen !== 'fight') return;
    menuOpen = on;
    fightMenu.hidden = !on;
    if (practice) { paused = on; loop.paused = on; }
    input.reset();
    if (!on) return;
    const duel = !!world()?.duel;
    const p = panel(practice ? t('Practice') : duel ? t('Duel {id}', { id: battleId.toUpperCase() }) : t('Battle {id}', { id: battleId.toUpperCase() }), practice ? t('All stop') : t('Still flying'),
      practice ? '' : t('The fight goes on while this is open'));
    const mineNow = duel ? world()?.state.match?.picks[myCorner() as 0 | 1] : undefined;
    const ctl = duel ? ctlList(duelControls(touch, t(SPECIALS[duelShip(mineNow ?? onShow).special].name))) : h('div', 'du-ctl');
    if (!duel) for (const l of touch
      ? [t('Left thumb: steer and throttle'), t('Right thumb: fire · torpedo or mine · roll · reverse')]
      : [t('W A D or arrows: fly · S: break and turn'), t('Space: fire · F: torpedo or mine · Shift: roll'), t('Hold Tab: the pilots')]) ctl.append(h('span', '', l));
    const acts = h('div', 'du-acts');
    acts.append(button(t('Back to the fight'), 'ochre', () => openFightMenu(false)));
    if (!practice && battleId) acts.append(button(duel ? t('Share this duel') : t('Share this battle'), '', () => share()));
    acts.append(button(duel ? t('Leave the duel') : t('Leave the battle'), 'red', () => quit()));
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
    const m = w.state.match;
    // a Duel: the matches won each way; Gate War: the two sides' kills and the table
    const lead = m ? t('Matches: you {x} · {p} {y}', { x: m.series[team as 0 | 1], y: m.series[(1 - team) as 0 | 1], p: themName() })
      : t('{a} {x} · {b} {y}', { a: armyName(team), x: sc[team as 0 | 1], b: armyName(1 - team), y: sc[(1 - team) as 0 | 1] });
    const p = panel(head, lead, [line, time].filter(Boolean).join(' · '));
    const list = h('ol', 'du-final');
    for (const { p: q, i } of m ? [] : table) {
      const li = h('li', `${i === me ? 'me ' : ''}${q!.team === team ? 'ally' : 'foe'}`);
      li.append(h('b', '', pilotName(i)), h('span', '', shipName(q!.ship)), h('span', 'n', t('{k} kills · {d} lost', { k: q!.kills, d: q!.deaths })));
      list.append(li);
    }
    const acts = h('div', 'du-acts');
    if (practice) acts.append(button(t('Again'), 'ochre', () => startPractice(lastPractice)));
    if (!practice && battleId) { const id = battleId, duel = !!m; acts.append(button(t('Back in'), 'ochre', () => { rb = null; enterBattle(id, null, duel); })); }
    acts.append(button(t('Battle menu'), '', () => backToArena()), button(t('Back to the title'), 'dim', () => { location.search = '?online'; }));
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
    if (w.duel) { hearDuel(w, events); return; }
    for (const e of events) {
      if (e.type === 'kill') {
        const mine = w.state.players[me];
        if (e.p === me) say(t('Destroyed'), e.by !== null ? pilotName(e.by) : '', 3.6, 'red');
        else if (e.by === me) say(t('Kill'), e.streak >= 3 ? t('{n} in a row', { n: e.streak }) : '', 1.6, 'ochre');
        void mine;
      } else if (e.type === 'unlock' && e.p === me) say(shipName(e.ship), t(TRAITS[duelShip(e.ship).trait].name), 2.6, 'ochre');
      else if (e.type === 'run') {
        const ours = e.side !== team;
        const n = runLives(w.state.goal);
        if (e.p === me) say(t('Gate run'), `−${n}`, 2.4, 'ochre');
        else if (ours) say(t('Gate run'), `−${n}`, 2, 'teal');
        else say(t('Your gate was run'), `−${n}`, 2.4, 'red');
      } else if (e.type === 'pylonDown') {
        const left = w.state.gates[e.side as 0 | 1].pylons.filter((p) => p.hp > 0).length;
        if (e.side !== team) say(left ? t('Their gate is open') : t('Both pylons down'), '', 2, 'ochre');
        else say(left ? t('Your gate is open') : t('Both your pylons down'), '', 2, 'red');
      } else if (e.type === 'blade' && e.p === me) say(e.sealed ? t('Sealed') : t('Blade'), e.sealed ? t('Break a pylon') : '', 1.8, 'red');
      else if (e.type === 'turretDown' && e.by === me) say(t('Turret down'), '', 1.4, 'ochre');
      else if (e.type === 'gateHit' && e.side === team && w.time - alarmAt > 14) { alarmAt = w.time; say(t('Gate under attack'), '', 2, 'red'); }
      else if (e.type === 'won') say(e.side === team ? t('Victory') : t('Defeat'),
        t('{a} win', { a: armyName(e.side) }),
        BATTLE.breakFor - 0.5, e.side === team ? 'ochre' : 'red');
      else if (e.type === 'battle') { boardAt = -1; brief(w); }
      else if (e.type === 'cell') say(t(CELL_NAME[e.kind]), '', 2, 'teal');
      else if (e.type === 'cellTaken' && e.p === me) say(t(CELL_NAME[e.kind]), '', 1.4, 'teal');
      else if (e.type === 'leave' && !practice && e.p !== me && !DuelWorld.isBot(e.p)) say(t('{p} left', { p: pilotName(e.p) }), '', 2, '');
    }
  }

  /** A Duel's notices: the fight starts, the fence closes, a round's result, a new opponent. */
  function hearDuel(w: DuelWorld, events: DuelEvent[]): void {
    const m = w.state.match!, c = myCorner();
    for (const e of events) {
      if (e.type === 'hit' && e.p === me && e.from >= 0 && e.from !== me) { hitT = 0.9; hitFrom = e.from; }
      if (e.type === 'go') say(t('Fight'), '', 1.2, 'ochre');
      else if (e.type === 'scanHit' && e.p === me) say(t('Scanned'), t('They can see you for a while'), 2, 'caution');
      else if (e.type === 'webbed' && e.p === me) say(t('Webbed'), t('Crawling, and no boost'), 2, 'caution');
      else if (e.type === 'cell') say(t('Supply drop'), t('{k} · on the scope', { k: t(CELL_NAME[e.kind]) }), 2.2, 'teal');
      else if (e.type === 'cellTaken') say(e.p === me ? t(CELL_NAME[e.kind]) : t('They took the drop'), e.p === me ? t('They heard that') : '', 1.8, e.p === me ? 'teal' : 'caution');
      else if (e.type === 'webbed' && e.by === me) say(t('Caught them'), '', 1.4, 'teal');
      else if (e.type === 'closing') say(t('The fence is closing'), '', 2.6, 'ochre');
      else if (e.type === 'roundOver') {
        const score = t('{a}–{b}', { a: m.wins[c as 0 | 1], b: m.wins[(1 - c) as 0 | 1] });
        const line = e.how === 'time' ? t('Time · more ship left · {s}', { s: score }) : score;
        if (e.corner < 0) say(t('Draw'), line, MATCH.endFor - 0.4, '');
        else if (e.corner === c) say(t('Round to you'), line, MATCH.endFor - 0.4, 'ochre');
        else say(t('Round to {p}', { p: themName() }), line, MATCH.endFor - 0.4, 'red');
      } else if (e.type === 'match' && !e.again && w.state.tick > 2) say(t('New match'), t('vs {p}', { p: themName() }), 2.6, 'teal');
      else if (e.type === 'leave' && !practice && e.p !== me && !DuelWorld.isBot(e.p)) say(t('{p} left', { p: pilotName(e.p) }), t('The bot takes their place'), 2.6, '');
    }
  }

  /** A Duel's scope, the aim mark on the other ship and the arc toward where a hit came from. */
  function instruments(st: DuelState, mine: DuelPlayer, stats: Stats, dt: number): void {
    const w = world()!, m = st.match;
    const on = !!m && (m.phase === 'fight' || m.phase === 'count') && mine.alive;
    scopeEl.hidden = !on;
    const other = on ? st.players.find((q, j) => q && j !== me) ?? null : null;
    if (on) scope.draw(mine, other, w.arena, fenceOf(st, w.arena), stats.laserSpeed * stats.laserLife, st.match?.sweep ?? 0, st.cell);
    // where to aim: the other ship's lead point, while it's seen and near enough to hit
    let lead = false;
    if (on && other && other.alive && other.hidden === 0 && m!.phase === 'fight') {
      const dx = other.s.x - mine.s.x, dz = other.s.z - mine.s.z, d = Math.hypot(dx, dz);
      if (d < stats.laserSpeed * stats.laserLife * 1.3) {
        const tt = d / stats.laserSpeed;
        const at = view!.project(other.s.x + (other.s.vx - mine.s.vx) * tt, other.s.z + (other.s.vz - mine.s.vz) * tt);
        if (at.ahead) { leadEl.style.transform = `translate(${at.x}px, ${at.y}px)`; lead = true; }
      }
    }
    leadEl.classList.toggle('on', lead);
    // a hit: a red arc on the edge, toward the one who fired
    hitT = Math.max(0, hitT - dt);
    const q = hitFrom >= 0 ? st.players[hitFrom] : null;
    if (hitT > 0 && q && on) {
      const at = view!.project(q.s.x, q.s.z), me2 = view!.project(mine.s.x, mine.s.z);
      let dx = at.x - me2.x, dy = at.y - me2.y;
      if (!at.ahead) { dx = -dx; dy = -dy; }
      const a = Math.atan2(dy, dx);
      hitDir.style.transform = `translate(${me2.x}px, ${me2.y}px) rotate(${a + Math.PI / 2}rad)`;
      hitDir.style.opacity = String(Math.min(1, hitT / 0.4));
      hitDir.classList.add('on');
    } else hitDir.classList.remove('on');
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
      name.textContent = shipName(mine.ship);
    }
    const m = st.match;
    if (m) {
      // a Duel: the round, and the ship you're up against
      nums.textContent = t('Round {n}', { n: m.round });
      const them = st.players[themSeat()];
      nextLine.textContent = them ? t('vs {s}', { s: shipName(them.ship) }) : '';
    } else {
      nums.textContent = mine.kills === 1 ? t('1 kill') : t('{k} kills', { k: mine.kills });
      // the next ship on the ladder: points towards it, as a share
      const nt = d.tier < 2 ? UNLOCK[(d.tier + 1) as 1 | 2] : 0;
      nextLine.textContent = d.tier < 2 ? t('Next ship {p}/{n}', { p: mine.points, n: nt }) : '';
    }
    (hullM.firstElementChild as HTMLElement).style.transform = `scaleX(${mine.hull / d.hull})`;
    (shieldM.firstElementChild as HTMLElement).style.transform = `scaleX(${mine.shield / d.shield})`;
    boostL.hidden = boostM.hidden = !st.match;
    specL.hidden = specM.hidden = !st.match;
    if (st.match) {
      const sp = SPECIALS[d.special], k = 1 - mine.specCd / sp.cooldown;
      const label = touch ? t(sp.name) : t('{s} · Shift', { s: t(sp.name) });
      if (specL.textContent !== label) specL.textContent = label;
      (specM.firstElementChild as HTMLElement).style.transform = `scaleX(${k})`;
      const ready = mine.specCd === 0;
      specM.classList.toggle('ready', ready);
      specM.classList.toggle('on', mine.specT > 0);
      // the phone's roll button is the special in a Duel
      rollB.style.setProperty('--k', String(k));
      rollB.classList.toggle('ready', ready);
      if (rollLabel.textContent !== t(sp.name)) rollLabel.textContent = t(sp.name);
    }
    instruments(st, mine, stats, dt);
    // a Duel's sight, and word when it changes: lost them, or they've found you
    const fighting = !!m && m.phase === 'fight' && mine.alive;
    const other = fighting ? st.players.find((q, j) => q && j !== me && q.alive) : undefined;
    sightEl.hidden = !fighting;
    if (fighting) {
      // out of sight, whether the radar would hear you: fast, boosting or loud, out in the open
      const loud = (Math.hypot(mine.s.vx, mine.s.vz) > topSpeed(duelBuild(mine.ship).hull) * RADAR.quiet || mine.boosting || mine.loud > 0) && !w.inDust(mine.s.x, mine.s.z);
      sightEl.textContent = mine.hidden === 0 ? t('Seen') : mine.ping > 0 ? t('On their radar') : loud ? t('Out of sight · loud') : t('Out of sight · quiet');
      sightEl.className = mine.hidden > 0 && mine.ping === 0 ? 'du-sight hid' : 'du-sight';
      const lost = !!other && other.hidden > 0;
      if (lost && !foeLost && noteT <= 0) say(t('Lost them'), t('Last seen marked'), 1.8, 'teal');
      if (mine.hidden === 0 && meHid > 3 && noteT <= 0) say(t('Spotted'), t('They can see you'), 1.8, 'caution');
      foeLost = lost; meHid = mine.hidden;
    } else { foeLost = false; meHid = 0; }
    if (st.match) {
      (boostM.firstElementChild as HTMLElement).style.transform = `scaleX(${mine.boost})`;
      boostM.classList.toggle('on', mine.boosting);
      boostB.classList.toggle('on', mine.boosting);
    }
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
    // the table only when there's time to read it: waiting to respawn, between battles, or Tab held (a Duel has none)
    board.classList.toggle('on', !m && (!mine.alive || st.won >= 0 || tabHeld));
    hud.classList.toggle('low', mine.alive && mine.hull / d.hull < 0.34);
    if (!m && !mine.alive) { note2.textContent = t('Back in {s}', { s: Math.max(1, Math.ceil(mine.respawn)) }); noteT = Math.max(noteT, 0.2); }
    if (st.won >= 0) { note2.textContent = t('Next in {s}', { s: Math.max(1, Math.ceil(st.breakT)) }); noteT = Math.max(noteT, 0.2); }
    noteT -= dt;
    if (noteT <= 0) note.classList.remove('on');
    gatesEl.hidden = !!m;
    duelEl.hidden = !m;
    if (m) {
      // you and them: the rounds each has won; under them the round's clock, and the fence closing
      [team, foe].forEach((c, k) => {
        const row = duelRows[k]!, name = k === 0 ? t('You') : themName();
        const key = `${name}|${m.wins[c as 0 | 1]}`;
        if (row.key === key) return;
        row.key = key;
        row.row.className = `du-gate ${k === 0 ? 'mine' : 'theirs'}`;
        row.label.textContent = name;
        [...row.pips.querySelectorAll('i')].forEach((p, n) => p.classList.toggle('on', n < m.wins[c as 0 | 1]));
      });
      const secs = Math.floor(m.clock), clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      clockEl.textContent = m.phase === 'fight' ? (m.fence < 1 ? t('{c} · fence closing', { c: clock }) : clock) : '';
      clockEl.classList.toggle('closing', m.fence < 1);
    }
    // the gates: hull, shield pylons, shut, and the alarm on yours while enemies are near it or its pylons
    if (!m) [team, foe].forEach((sd, k) => {
      const g = st.gates[sd as 0 | 1], row = gateRows[k]!;
      const alarm = sd === team && st.players.some((q) => q && q.alive && q.team !== team && Math.abs(q.s.x - gateX(sd)) + Math.abs(q.s.z) < GATE.alarmR);
      const up = g.pylons.map((p) => p.hp > 0);
      // only 'Open' is said: a sealed or shut gate is the usual case
      const open = !up.every(Boolean) && g.shut <= 0;
      const key = `${st.armies[sd]}|${up.join()}|${open}|${alarm}|${g.lives}`;
      if (row.key !== key) {
        row.key = key;
        row.row.className = `du-gate ${sd === team ? 'mine' : 'theirs'}${alarm ? ' alarm' : ''}`;
        row.label.replaceChildren(armyName(sd));
        if (open) row.label.append(' · ', h('span', 'du-open', t('Open')));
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
      if (!practice && !netLine.dataset.wait && link?.state !== 'lost') setNet(table.every(({ i }) => i === me || DuelWorld.isBot(i)) ? (m ? (fromOnline ? t('Waiting for your opponent · the bot fills in') : t('Against the bot until someone joins · share from the menu')) : t('Bots only for now · pilots can drop in')) : '');
    }
    // the others: enemies a red bracket (or a chevron at the edge), friends a small steel-blue mark, a ghosted enemy nothing
    st.players.forEach((q, i) => {
      const mk = markers[i]!;
      if (i === me || !q || !q.alive || (!mine.alive && i !== mine.lastBy) || (q.ghost > 0 && q.team !== team)) { mk.className = 'du-foe'; return; }
      // a Duel's other ship out of sight: a faint bracket where it was last seen
      if (m && q.hidden > 0 && mine.alive) { mk.dataset.l = q.ping > 0 ? t('Contact') : t('Last seen'); place(mk, 'du-foe lost', q.lastX, q.lastZ); return; }
      place(mk, q.team === team ? 'du-foe ally' : 'du-foe', q.s.x, q.s.z, q.team === team && Math.hypot(q.s.x - mine.s.x, q.s.z - mine.s.z) > 160);
    });
    // their gate always, when it's far; yours only while it's under attack and you're away from it (a Duel has none)
    [foe, team].forEach((sd, k) => {
      const gx = gateX(sd), far = mine.alive && Math.hypot(mine.s.x - gx, mine.s.z) > 70;
      const show = !m && far && (sd === foe || gatesEl.querySelector('.du-gate.mine.alarm'));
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
  // came in from the title's Online screen (Play now, or an invite: yours or a friend's): no ids, no menus to share from
  const fromOnline = params.get('mode') === 'duel' && (params.has('quick') || params.has('enter') || params.has('practice'));
  // a Duel's boost: E held, or the phone's boost button (added to the game's touch controls, shown only in a Duel)
  let boostKey = false, boostTouch = false;
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyE') boostKey = true; });
  window.addEventListener('keyup', (e) => { if (e.code === 'KeyE') boostKey = false; });
  window.addEventListener('blur', () => { boostKey = false; boostTouch = false; });
  // in a Duel the roll button is the ship's special (and there is no quick turn): its name on it, filling as it comes ready
  const rollB = el('roll'), rollLabel = h('b', 'du-rl');
  rollB.append(rollLabel);
  const boostB = document.createElement('button');
  boostB.type = 'button'; boostB.id = 'boost'; boostB.tabIndex = -1; boostB.setAttribute('aria-label', t('Boost'));
  boostB.append(h('b', '', t('Boost')));
  el('touch').append(boostB);
  // its own finger: kept from the touch layer (which would take it for the stick or a roll), let go wherever it lifts
  let boostId = -1;
  boostB.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); boostId = e.pointerId; boostTouch = true; });
  for (const ev of ['pointerup', 'pointercancel'] as const) window.addEventListener(ev, (e) => { if (e.pointerId === boostId) { boostId = -1; boostTouch = false; } });
  el('touch').addEventListener('touchend', (e) => { if (e.touches.length === 0) boostTouch = false; });
  // dev only: draw nothing, so several tabs can share one software-rendered machine in the online tests
  const blind = import.meta.env.DEV && params.has('blind');
  let waited = 0;
  let drawnPhase: MatchPhase | null = null;
  /** This device's controls for a step: flying, or in a Duel's pick the ship on show and the lock, after a match whether
   *  another is wanted. */
  function localControls(w: DuelWorld): DuelControls {
    trackDuel(w);
    const m = w.state.match;
    if (m?.phase === 'pick') return { ...IDLE, pick: pickCode(onShow), ready: lockedIn || bots };
    if (m?.phase === 'done') return { ...IDLE, ready: wantAgain || bots };
    if (m?.phase === 'count') return IDLE;
    if (bots) return botControls(w.state, w.arena, me, { skill: 0.55 });
    if (menuOpen) return IDLE;
    return m ? { ...flightControls(input.sample()), boost: boostKey || boostTouch } : flightControls(input.sample());
  }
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
        rb.tick(localControls(w));
        if (rb.events.length) { view.hear(rb.events); hear(rb.events); rb.events.length = 0; }
      } else {
        // practice waits for the cover to lift (an online round can't: the cover lifts as soon as it can)
        if (!warmed && duelPhase() !== 'pick') return;
        const inputs = w.state.players.map((p, i) => (!p ? null : i === me ? localControls(w) : botControls(w.state, w.arena, i, { skill: 0.55 })));
        w.step(inputs);
        if (w.events.length) { view.hear(w.events); hear(w.events); w.events.length = 0; }
      }
    },
    render: (alpha, frameDt) => {
      if (blind) return;
      loading.hidden = !(screen === 'fight' && !warmed && duelPhase() !== 'pick');
      if (screen === 'fight' && !loading.hidden) { size.rest(); return; }
      if (screen === 'fight' && view && !paused) {
        // a Duel's pick shows the ship on show turning, as the army card does; after it, the camera starts behind the
        // ship at its end, not where the last round ended
        const ph = duelPhase();
        // a Duel's next match is on another map: a view for it (while the pick shows, so it's never seen)
        const w = world();
        if (w && view.arena !== w.arena) build(w, me);
        if (judging && (ph === 'fight' || ph === null) && !menuOpen) {
          if (size.frame(frameDt)) { fit(); try { localStorage.setItem(sizeKey, String(size.step)); } catch { /* private mode */ } }
        } else size.rest();
        if (ph === 'pick') showcase.render(frameDt);
        else {
          if (ph === 'count' && drawnPhase !== 'count') { view.render(alpha, 0); view.snap(); }
          view.render(alpha, frameDt);
        }
        drawnPhase = ph;
        drawDuel();
        drawHud(frameDt);
      }
      else if (screen !== 'fight' && screen !== 'over') showcase.render(frameDt);
    },
  });

  function fit(): void {
    fitRenderer(renderer, tier, size.scale);
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    showcase.resize(w, hh);
    view?.resize(w, hh);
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
  if (import.meta.env.DEV) Object.assign(window, { __duel: { loop, world, renderer, view: () => view, rb: () => rb, startPractice, enterBattle, openSetup, openPick, openDuel, showcase, battles: () => battles } });
  // ?duel&practice goes straight into a practice fight; ?duel&b=<id>&enter straight into that battle (made if need be);
  // &mode=duel makes either a Duel
  const asDuel = fromOnline || params.get('mode') === 'duel';
  const start: BattleSettings = { ...settings, mode: asDuel ? 'duel' : settings.mode };
  if (params.has('practice')) startPractice(start);
  else if (params.has('enter')) enterBattle(linkedId ?? 'devtest', start, asDuel);
  // ?duel&quick&mode=duel (the title's Quick match): a duel someone is waiting in, else a new one
  // to wait in (against the bot until someone joins)
  else if (params.has('quick') && asDuel) {
    void battleList().then((l) => {
      const open = (l ?? []).find((b) => b.mode === 'duel' && b.pilots > 0 && b.pilots < b.max);
      enterBattle(open ? open.id : newBattleId(), open ? null : { ...DEFAULT_SETTINGS, mode: 'duel' }, true);
    });
  }
}
