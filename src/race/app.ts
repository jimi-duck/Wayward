import '../styles/race.css';
import { ARMIES, DUEL_SHIPS, duelShip, type DuelShipId } from '../content/duel';
import { ITEM_IDS, ITEMS, RACE, raceBars, TRACKS, trackDef, type ItemId, type TrackId } from '../content/race';
import { FixedStepLoop } from '../core/loop';
import { touchFirst } from '../input/device';
import { Input } from '../input/input';
import { ShipShowcase } from '../render/duel';
import { TIERS, tierIndex } from '../render/quality';
import { RaceView } from '../render/race';
import { createRenderer, fitRenderer } from '../render/renderer';
import { t } from '../i18n';
import { stage, IDLE_RACE, type RaceControls } from '../sim/race/drive';
import { raceBot } from '../sim/race/bot';
import { RaceWorld, type Entry, type RaceEvent, type Racer } from '../sim/race/world';
import { itemIcon } from './icons';
import { RaceMap } from './map';

// ── Race: the app ──────────────────────────────────────────────────────────
// `?race`: a card to pick the track and the ship (the ship turns beside it), then the lights and three laps against five
// bots. The HUD says where you are (place and lap, top left), the track and everyone on it (the map, top right), the
// boost tank and a drift's charge (bottom right) and the moments (low in the middle: the lights, a lap, the last lap,
// wrong way). The finish card has the order and the laps, and Race again, Next track or Change ship. docs/RACE.md.

type Screen = 'menu' | 'race' | 'over';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const SHIP_KEY = 'wayward.race.ship';
const TRACK_KEY = 'wayward.race.track';
const BEST_KEY = 'wayward.race.best';
const shipName = (id: DuelShipId): string => t(duelShip(id).name);
const ord = (n: number): string => t(n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : '{n}th', { n });
/** Race time as m:ss.t */
export function clockText(s: number): string {
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`;
}

export function startRace(root: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  const touch = touchFirst();
  const tier = TIERS[Math.max(0, tierIndex(params.get('quality') ?? (touch ? 'phone' : 'high')))]!;
  const canvas = h('canvas', 'rc-view');
  const ui = h('div', 'rc-ui');
  const touchLayer = document.getElementById('touch');
  for (const sprite of root.querySelectorAll('svg')) if (sprite.querySelector('symbol')) document.body.append(sprite);
  root.replaceChildren(canvas, ...(touchLayer ? [touchLayer] : []), ui);
  root.classList.add('rc-app');
  const renderer = createRenderer(canvas, tier);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const showcase = new ShipShowcase(renderer, tier, 0x5eed + new Date().getDate());

  let screen: Screen = 'menu';
  const keptShip = localStorage.getItem(SHIP_KEY);
  let ship: DuelShipId = DUEL_SHIPS.find((x) => x.id === keptShip)?.id ?? 'g_striker';
  const keptTrack = localStorage.getItem(TRACK_KEY);
  let trackId: TrackId = TRACKS.find((x) => x.id === keptTrack)?.id ?? TRACKS[0]!.id;
  showcase.show(ship);
  let world: RaceWorld | null = null;
  let view: RaceView | null = null;
  let me = 0;
  let paused = false;
  let seed = 1 + Math.floor(Math.random() * 1e6);
  /** The race clock when this device's own finish came, for the card's delay. */
  let homeAt = -1;
  let overAt = -1;
  const bests = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, number>; } catch { return {}; } };

  const button = (text: string, cls: string, fn: () => void): HTMLButtonElement => {
    const b = h('button', `ng-n ${cls}`, text);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  };
  const sheet = (cls: string): HTMLDivElement => { const s = h('div', `sheet ${cls}`); s.hidden = true; return s; };
  const panel = (kick: string, title: string, sub = '', cls = 'panel'): HTMLDivElement => {
    const p = h('div', cls);
    const hd = h('header', 'ph');
    hd.append(h('span', 'kick', kick), h('h2', '', title), h('span', 'sub', sub));
    p.append(hd);
    return p;
  };
  const menuSheet = sheet('rc-pick rc-left');
  const overSheet = sheet('rc-over');
  const pauseSheet = sheet('rc-over');

  // ── the HUD ──
  const hud = h('div', 'rc-hud');
  hud.hidden = true;
  const stand = h('div', 'rc-stand');
  const placeEl = h('b', 'rc-place'), ofEl = h('span', 'rc-of');
  const placeRow = h('div', 'rc-prow');
  placeRow.append(placeEl, ofEl);
  const lapEl = h('span', 'rc-lap'), timeEl = h('span', 'rc-time');
  stand.append(placeRow, lapEl, timeEl);
  const mapEl = h('canvas', 'rc-map') as HTMLCanvasElement;
  const tank = h('div', 'rc-tank');
  const tankL = h('span', 'rc-ml', t('Boost')), tankM = h('div', 'rc-meter');
  tankM.append(h('i'));
  const driftEl = h('div', 'rc-drift');
  driftEl.append(h('i'), h('i'));
  tank.append(driftEl, tankL, tankM);
  const lights = h('div', 'rc-lights');
  for (let k = 0; k < 3; k++) lights.append(h('i'));
  const note = h('div', 'rc-note');
  const note1 = h('b'), note2 = h('span');
  note.append(note1, note2);
  const ahead = h('div', 'rc-ahead');
  // the item in hand: under the standings on a keyboard (Space uses it); on a phone its button sits over Drift
  const slot = h('div', 'rc-item');
  const slotIcon = h('span', 'rc-ii'), slotName = h('span', 'rc-in'), slotKey = h('span', 'rc-ik', t('Space'));
  slot.append(slotIcon, slotName, slotKey);
  stand.append(slot);
  const murk = h('div', 'rc-murk');
  hud.append(murk, stand, mapEl, tank, lights, note, ahead);
  ui.append(hud, menuSheet, overSheet, pauseSheet);
  const map = new RaceMap(mapEl);
  let noteT = 0;
  function say(big: string, small = '', secs = 2, tone = ''): void {
    note1.textContent = big; note2.textContent = small;
    note.className = `rc-note on ${tone}`;
    noteT = secs;
  }

  function show(s: Screen): void {
    screen = s;
    menuSheet.hidden = s !== 'menu';
    overSheet.hidden = s !== 'over';
    pauseSheet.hidden = true;
    paused = false;
    hud.hidden = s === 'menu';
    document.documentElement.classList.toggle('rc-flying', s === 'race');
    document.documentElement.classList.remove('prelaunch', 'paused', 'panel-open');
    if (s === 'menu') { view?.dispose(); view = null; world = null; fit(); }
    ((ui.querySelector('.sheet:not([hidden]) .rc-go:not([disabled])') ?? ui.querySelector('.sheet:not([hidden]) button:not([disabled])')) as HTMLElement | null)?.focus();
  }

  // ── the card: track and ship ──
  function stepShip(by: number): void {
    const i = DUEL_SHIPS.findIndex((x) => x.id === ship);
    ship = DUEL_SHIPS[(Math.max(0, i) + by + DUEL_SHIPS.length) % DUEL_SHIPS.length]!.id;
    localStorage.setItem(SHIP_KEY, ship);
    showcase.show(ship);
    drawMenu();
  }
  function stepTrack(by: number): void {
    const i = TRACKS.findIndex((x) => x.id === trackId);
    trackId = TRACKS[(Math.max(0, i) + by + TRACKS.length) % TRACKS.length]!.id;
    localStorage.setItem(TRACK_KEY, trackId);
    drawMenu();
  }
  function drawMenu(): void {
    const tr = trackDef(trackId), d = duelShip(ship), bars = raceBars(ship);
    const p = panel(t('Race'), t('Three laps, five bots'), '', 'panel rc-pick-p');
    p.append(h('p', 'rc-wait', t('Hold the line, drift the bends, boost out of them. Nobody gets hurt: a knock only spins you.')));
    // the track: one at a time between two arrows
    const trow = h('div', 'rc-car');
    const tp = button('‹', 'rc-arrow', () => stepTrack(-1)), tn = button('›', 'rc-arrow', () => stepTrack(1));
    tp.setAttribute('aria-label', t('Previous track')); tn.setAttribute('aria-label', t('Next track'));
    tp.disabled = tn.disabled = TRACKS.length < 2;
    const tc = h('div', 'rc-card');
    const best = bests()[trackId];
    tc.append(h('span', 'rc-ml', t('Track')), h('b', 'rc-name', t(tr.name)), h('span', 'rc-sub', [t(tr.where), best ? t('Best lap {t}', { t: clockText(best) }) : ''].filter(Boolean).join(' · ')), h('p', 'rc-line', t(tr.line)));
    trow.append(tp, tc, tn);
    // the ship: one at a time, its race numbers as bars
    const srow = h('div', 'rc-car');
    const sp = button('‹', 'rc-arrow', () => stepShip(-1)), sn = button('›', 'rc-arrow', () => stepShip(1));
    sp.setAttribute('aria-label', t('Previous ship')); sn.setAttribute('aria-label', t('Next ship'));
    const sc = h('div', 'rc-card');
    const barsEl = h('div', 'rc-bars');
    for (const [label, n] of [[t('Speed'), bars.speed], [t('Handling'), bars.handling], [t('Grip'), bars.grip], [t('Weight'), bars.weight]] as const) {
      const b = h('span', 'rc-bar');
      b.append(h('i', '', label));
      const pips = h('span', 'rc-pips');
      for (let j = 0; j < 5; j++) pips.append(h('u', j < n ? 'on' : ''));
      b.append(pips);
      barsEl.append(b);
    }
    sc.append(h('span', 'rc-ml', t('Ship')), h('b', 'rc-name', t(d.name)), h('span', 'rc-sub', t(ARMIES[d.army].name)), barsEl);
    srow.append(sp, sc, sn);
    p.append(trow, srow);
    const acts = h('div', 'rc-acts');
    acts.append(button(t('Race'), 'ochre rc-go', () => begin()), button(t('Back'), 'dim', () => { location.search = ''; }));
    p.append(acts, h('p', 'rc-keys', touch ? t('Stick to steer · hold Drift in a bend, let go to boost · Boost burns the tank') : t('A D to steer · S brakes · hold Shift in a bend, let go to boost · E burns the tank')));
    const at = menuSheet.contains(document.activeElement) ? (document.activeElement as HTMLElement).getAttribute('aria-label') ?? 'go' : 'go';
    menuSheet.replaceChildren(p);
    ((at === 'go' ? p.querySelector('.rc-go') : p.querySelector(`[aria-label="${at}"]`)) as HTMLElement | null)?.focus();
  }

  /** Five bots in five other ships, a different line-up each race. */
  function lineUp(): Entry[] {
    const others = DUEL_SHIPS.map((x) => x.id).filter((id) => id !== ship);
    let s = seed;
    const pick: DuelShipId[] = [];
    while (pick.length < RACE.seats - 1) {
      s = (s * 1103515245 + 12345) >>> 0;
      const id = others.splice(s % others.length, 1)[0]!;
      pick.push(id);
    }
    return [{ ship, bot: false }, ...pick.map((id) => ({ ship: id, bot: true }))];
  }

  function begin(): void {
    world = new RaceWorld(trackId, lineUp(), seed);
    me = 0;
    view?.dispose();
    view = new RaceView(renderer, tier, world, reduceMotion, me);
    map.setTrack(world.track);
    homeAt = -1; overAt = -1;
    lastPlace = 0; wrongT = 0;
    show('race');
    fit();
    view.render(0, 0); view.snap();
    input.reset();
  }

  // ── the race's events, as the HUD tells them ──
  let lastPlace = 0;
  let wrongT = 0;
  function hear(events: readonly RaceEvent[]): void {
    const w = world;
    if (!w) return;
    for (const e of events) {
      if (e.type === 'go') say(t('Go'), '', 1.2, 'teal');
      else if (e.type === 'startBoost' && e.p === me) say(t('Go'), t('Perfect start'), 1.4, 'teal');
      else if (e.type === 'stall' && e.p === me) say(t('Stalled'), t('Too early on the throttle'), 1.6, 'caution');
      else if (e.type === 'lap' && e.p === me) say(e.lap === RACE.laps ? t('Final lap') : t('Lap {n}', { n: e.lap }), t(e.best ? 'Last lap {t} · best' : 'Last lap {t}', { t: clockText(e.time) }), 2.4, e.lap === RACE.laps ? 'ochre' : '');
      else if (e.type === 'final' && e.p !== me && (w.state.racers[me]?.lap ?? 0) < RACE.laps) say(t('Final lap'), t('The leader is on it'), 2, 'ochre');
      else if (e.type === 'finish' && e.p === me) { homeAt = w.state.clock; say(ord(e.place), t('Finished · {t}', { t: clockText(e.time) }), 3, e.place === 1 ? 'ochre' : 'teal'); }
      else if (e.type === 'tow' && e.p === me) say(t('Marshal'), t('Towing you back to the lane'), 1.6, 'caution');
      else if (e.type === 'hit' && e.p === me) say(e.item === 'web' ? t('Webbed') : t('Spun out'), t(e.item === 'mine' ? 'You hit a mine' : e.item === 'seeker' ? 'A seeker caught you' : e.item === 'fence' ? 'The fence got you' : 'Caught in a web'), 1.6, 'caution');
      else if (e.type === 'hit' && e.by === me) say(t('Got them'), t('{ship} spun out', { ship: shipName(w.state.racers[e.p]!.ship) }), 1.3, 'teal');
      else if (e.type === 'blocked' && e.p === me) say(t('Shield'), t('It took the hit'), 1.4, 'teal');
      else if (e.type === 'use' && e.item === 'seeker' && e.p !== me && w.state.items.seekers.at(-1)?.to === me) say(t('Seeker'), t('Coming for you'), 1.6, 'caution');
    }
  }

  /** The item slot: empty, rolling through the items, or ready. */
  let shown = '', rollT = 0;
  function drawItem(mine: Racer, dt: number): void {
    const ready = mine.item !== '' && mine.roll === 0;
    let id: ItemId | '' = ready ? mine.item : '';
    if (mine.item && mine.roll > 0) {
      rollT -= dt;
      if (rollT <= 0 || !shown) { rollT = 0.08; id = ITEM_IDS[(ITEM_IDS.indexOf(shown as ItemId) + 1 + Math.floor(Math.random() * 3)) % ITEM_IDS.length]!; }
      else id = shown as ItemId;
    }
    const state = ready ? 'ready' : mine.item ? 'roll' : 'empty';
    slot.className = `rc-item ${state}`;
    boostB.parentElement?.classList.toggle('rc-has-item', ready);
    itemB.classList.toggle('on', ready);
    if (id !== shown) {
      shown = id;
      slotIcon.innerHTML = id ? itemIcon(id) : '';
      itemB.querySelector('.rc-ib')!.innerHTML = id && ready ? itemIcon(id) : '';
    }
    slotName.textContent = ready ? t(ITEMS[mine.item as ItemId].name) : '';
    itemB.setAttribute('aria-label', ready ? t(ITEMS[mine.item as ItemId].name) : t('Item'));
  }

  function drawHud(dt: number): void {
    const w = world, v = view;
    if (!w || !v) return;
    const st = w.state, mine = st.racers[me];
    if (!mine) return;
    const n = st.racers.filter(Boolean).length;
    placeEl.textContent = ord(mine.place);
    ofEl.textContent = t('of {n}', { n });
    if (mine.place !== lastPlace) { placeEl.classList.remove('up'); if (lastPlace && mine.place < lastPlace) { void placeEl.offsetWidth; placeEl.classList.add('up'); } lastPlace = mine.place; }
    const lap = Math.max(1, Math.min(RACE.laps, mine.lap));
    lapEl.textContent = mine.finish >= 0 ? t('Finished') : t('Lap {n} of {m}', { n: lap, m: RACE.laps });
    timeEl.textContent = clockText(mine.finish >= 0 ? mine.finish : st.clock);
    (tankM.firstElementChild as HTMLElement).style.transform = `scaleX(${mine.tank})`;
    tankM.classList.toggle('on', mine.boosting);
    tankM.classList.toggle('full', mine.tank > 0.99);
    const k = mine.drift !== 0 ? stage(mine.charge) : -1;
    driftEl.className = `rc-drift${k >= 0 ? ' on' : ''}${k >= 1 ? ' s1' : ''}${k >= 2 ? ' s2' : ''}`;
    // the lights: three gold, then all teal at the go
    const count = st.phase === 'count';
    lights.classList.toggle('on', count || st.clock < 0.8);
    const lit = count ? Math.min(3, Math.floor((RACE.count - st.t) / (RACE.count / 3.2))) : 3;
    lights.classList.toggle('go', !count);
    [...lights.children].forEach((el, j) => el.classList.toggle('lit', j < lit));
    // wrong way: the nose more than a quarter turn off the lane's way, at speed, for a moment
    const tr = w.track, i = mine.i;
    const hx = Math.cos(mine.s.heading), hz = -Math.sin(mine.s.heading);
    const dot = hx * tr.tx[i]! + hz * tr.tz[i]!;
    wrongT = st.phase === 'race' && mine.finish < 0 && mine.tow === 0 && mine.spin === 0 && dot < -0.2 ? wrongT + dt : 0;
    if (wrongT > 1.2 && noteT <= 0.3) say(t('Wrong way'), t('Turn round'), 0.6, 'caution');
    // the racer just ahead, when it is off the screen: a thin steel-blue mark at the edge
    const aheadSeat = mine.place > 1 ? st.order[mine.place - 2] : undefined;
    const q = aheadSeat !== undefined ? st.racers[aheadSeat] : null;
    if (q && mine.finish < 0) {
      const p = v.project(q.s.x, q.s.z), r = v.rect();
      const off = !p.ahead || p.x < 30 || p.x > r.w - 30 || p.y < 30 || p.y > r.h - 30;
      ahead.classList.toggle('on', off);
      if (off) {
        const cx = r.w / 2, cy = r.h / 2;
        let dx = p.x - cx, dy = p.y - cy;
        if (!p.ahead) { dx = -dx; dy = -dy; }
        const a = Math.atan2(dy, dx), m = Math.min((r.w / 2 - 40) / Math.max(1e-6, Math.abs(Math.cos(a))), (r.h / 2 - 40) / Math.max(1e-6, Math.abs(Math.sin(a))));
        ahead.style.transform = `translate(${cx + Math.cos(a) * m}px, ${cy + Math.sin(a) * m}px) rotate(${a}rad)`;
      }
    } else ahead.classList.remove('on');
    map.draw(w.state, me);
    drawItem(mine, dt);
    murk.classList.toggle('on', mine.murk > 0);
    if (noteT > 0) { noteT -= dt; if (noteT <= 0) note.classList.remove('on'); }
  }

  // ── the finish ──
  function drawOver(): void {
    const w = world;
    if (!w) return;
    const st = w.state, mine = st.racers[me]!;
    const name = (i: number, r: Racer): string => (i === me ? t('You') : shipName(r.ship));
    const won = mine.place === 1;
    const p = panel(t('{track} · three laps', { track: t(w.track.def.name) }), won ? t('You won') : t('{p} place', { p: ord(mine.place) }), '', 'panel rc-over-p');
    const list = h('ol', 'rc-final');
    const leader = st.racers[st.order[0]!]!;
    st.order.forEach((seat) => {
      const r = st.racers[seat]!;
      const li = h('li', seat === me ? 'me' : '');
      const gapText = r.finish >= 0 ? (r === leader ? clockText(r.finish) : `+${(r.finish - leader.finish).toFixed(1)}`) : t('Still racing');
      li.append(h('b', '', ord(r.place)), h('span', '', name(seat, r)), h('span', 'n', r.best ? t('Best {t}', { t: clockText(r.best) }) : ''), h('span', 'n', gapText));
      list.append(li);
    });
    p.append(list);
    // this device's best lap on this track
    const all = bests(), prev = all[w.track.def.id];
    if (mine.best && (!prev || mine.best < prev)) { all[w.track.def.id] = mine.best; localStorage.setItem(BEST_KEY, JSON.stringify(all)); }
    if (mine.best) p.append(h('p', 'rc-wait', !prev || mine.best < prev ? t('New best lap on this track: {t}', { t: clockText(mine.best) }) : t('Your best lap here is {t}', { t: clockText(prev) })));
    const acts = h('div', 'rc-acts');
    acts.append(
      button(t('Race again'), 'ochre rc-go', () => { seed++; begin(); }),
      button(t('Next track'), '', () => { stepTrack(1); seed++; begin(); }),
      button(t('Change ship'), 'dim', () => { drawMenu(); show('menu'); }),
    );
    p.append(acts);
    overSheet.replaceChildren(p);
    show('over');
    (overSheet.querySelector('.rc-go') as HTMLElement | null)?.focus();
  }

  function openPause(on: boolean): void {
    if (screen !== 'race') return;
    paused = on;
    loop.paused = on;
    pauseSheet.hidden = !on;
    if (!on) return;
    const p = panel(t('Race'), t('Paused'), '', 'panel rc-over-p');
    const acts = h('div', 'rc-acts');
    acts.append(
      button(t('Carry on'), 'ochre rc-go', () => openPause(false)),
      button(t('Restart'), '', () => { openPause(false); begin(); }),
      button(t('Leave the race'), 'dim', () => { openPause(false); loop.paused = false; drawMenu(); show('menu'); }),
    );
    p.append(acts);
    pauseSheet.replaceChildren(p);
    (pauseSheet.querySelector('.rc-go') as HTMLElement | null)?.focus();
  }

  // ── input ──
  const el = (id: string): HTMLElement => document.getElementById(id) ?? h('div');
  const input = new Input(
    { layer: el('touch'), stick: el('stick'), knob: el('knob'), fire: el('fire'), torpedo: el('torp'), brk: el('brk'), roll: el('roll'), goal: h('div') },
    () => { if (screen === 'race') openPause(!paused); },
  );
  el('pause-b').addEventListener('click', () => { if (screen === 'race') openPause(!paused); });
  // held keys the game's input reads only as presses: the drift (Shift), the brake (S, down) and the boost (E)
  const held = new Set<string>();
  window.addEventListener('keydown', (e) => { held.add(e.code); if (screen === 'menu') { if (e.code === 'ArrowLeft') stepShip(-1); else if (e.code === 'ArrowRight') stepShip(1); } });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => { held.clear(); touchDrift = false; touchBoost = false; touchItem = false; if (screen === 'race' && !paused) openPause(true); });
  // phones: the roll button is the drift and a boost button beside it, both held; no lasers, torpedo or reverse in a race
  let touchDrift = false, touchBoost = false;
  const rollB = el('roll');
  rollB.append(h('b', 'rc-bl', t('Drift')));
  const boostB = document.createElement('button');
  boostB.type = 'button'; boostB.id = 'boost'; boostB.tabIndex = -1; boostB.setAttribute('aria-label', t('Boost'));
  boostB.append(h('b', '', t('Boost')));
  el('touch').append(boostB);
  const holdOn = (b: HTMLElement, set: (v: boolean) => void): void => {
    let id = -1;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; set(true); }, { capture: true });
    for (const ev of ['pointerup', 'pointercancel'] as const) window.addEventListener(ev, (e) => { if (e.pointerId === id) { id = -1; set(false); } });
  };
  // the item: the torpedo button, shown only with an item ready, the item's own mark on it
  let touchItem = false;
  const itemB = el('torp');
  itemB.append(h('span', 'rc-ib'));
  holdOn(rollB, (v) => { touchDrift = v; });
  holdOn(boostB, (v) => { touchBoost = v; });
  holdOn(itemB, (v) => { touchItem = v; });
  el('touch').addEventListener('touchend', (e) => { if (e.touches.length === 0) { touchDrift = false; touchBoost = false; touchItem = false; } });

  // dev: ?race&bots drives your own ship with a bot (for screenshots and the online tests)
  const autopilot = import.meta.env.DEV && params.has('bots');
  function localControls(w: RaceWorld): RaceControls {
    const f = input.sample();
    if (paused) return IDLE_RACE;
    if (autopilot) return w.state.phase === 'count' ? { ...IDLE_RACE, thrust: w.state.t < 0.3 ? 1 : 0 } : raceBot(w.state, w.track, me);
    // the stick's push only matters for the lights (a start boost); in the race the throttle is always open, the brake held shuts it
    const brake = held.has('KeyS') || held.has('ArrowDown');
    const thrust = w.state.phase === 'count' ? (f.thrust > 0.3 || held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) : brake ? 0 : 1;
    return {
      turn: f.turn,
      thrust,
      drift: held.has('ShiftLeft') || held.has('ShiftRight') || touchDrift,
      boost: held.has('KeyE') || touchBoost,
      // used on the press (the race counts the moment it goes down): Space, F, or the item button
      item: held.has('Space') || held.has('KeyF') || held.has('KeyJ') || touchItem,
    };
  }

  const loop = new FixedStepLoop({
    step: () => stepOnce(),
    render: (alpha, frameDt) => {
      if (screen !== 'menu' && view) {
        view.render(paused ? 1 : alpha, paused ? 0 : frameDt);
        if (screen === 'race') drawHud(frameDt);
      } else showcase.render(frameDt);
    },
  });
  function stepOnce(): void {
    if (screen === 'menu' || !world || !view) return;
    const w = world;
    view.remember();
    const inputs = w.state.racers.map((r, i) => (r && i === me ? localControls(w) : null));
    w.step(inputs);
    if (w.events.length) { view.hear(w.events); hear(w.events); w.events.length = 0; }
    if (screen === 'race' && homeAt >= 0 && overAt < 0 && w.state.clock - homeAt >= RACE.overAfter) { overAt = w.state.clock; drawOver(); }
  }

  function fit(): void {
    fitRenderer(renderer, tier);
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    showcase.resize(w, hh);
    view?.resize(w, hh);
    showcase.offset = w / Math.max(1, hh) > 1.5 ? (hh <= 520 ? 0.26 : 0.2) : 0;
  }
  new ResizeObserver(fit).observe(canvas);

  drawMenu();
  show('menu');
  loop.start();
  if (import.meta.env.DEV) Object.assign(window, { __race: { loop, world: () => world, view: () => view, begin, showcase, drawOver, openPause, stepN: (n: number) => { for (let k = 0; k < n; k++) stepOnce(); view?.snap(); noteT = Math.min(noteT, 0.01); }, give: (id: ItemId) => { const r = world?.state.racers[me]; if (r) { r.item = id; r.roll = 0; } } } });
  // ?race&go starts a race at once (&track=, &ship= to choose)
  const want = params.get('track'), wantShip = params.get('ship');
  if (want && TRACKS.some((x) => x.id === want)) trackId = want as TrackId;
  if (wantShip && DUEL_SHIPS.some((x) => x.id === wantShip)) { ship = wantShip as DuelShipId; showcase.show(ship); }
  if (params.has('seed')) seed = Number(params.get('seed')) || seed;
  drawMenu();
  if (params.has('go')) begin();
}
