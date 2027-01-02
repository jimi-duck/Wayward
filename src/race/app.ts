import '../styles/race.css';
import { CtlCard, ctlList, raceControls } from '../ui/ctlcard';
import { ARMIES, DUEL_SHIPS, duelShip, type DuelShipId } from '../content/duel';
import { BENCH_TRACKS, CLASS_IDS, CLASSES, CUPS, cupDef, ITEM_IDS, ITEMS, KIT_IDS, PAINTS, RACE, RACE_SHIPS, raceBars, rivalDef, RIVALS, ROOM, START_SHIPS, TRACKS, trackDef, TROPHY_NAME, type Build, type ClassId, type CupId, type ItemId, type PaintId, type RivalDef, type TrackId } from '../content/race';
import { FixedStepLoop } from '../core/loop';
import { newBattleId } from '../duel/link';
import { isTablet, touchFirst } from '../input/device';
import { setLeanGeometry } from '../render/lean';
import { Input } from '../input/input';
import { ShipShowcase } from '../render/duel';
import { TIERS, tabletRatio, tierIndex } from '../render/quality';
import { RaceView } from '../render/race';
import { createRenderer, fitRenderer, matchTier } from '../render/renderer';
import type { PerfLayer } from '../render/sector';
import { PerfReadout, RACE_LAYERS } from '../ui/perf';
import { Telemetry } from '../ui/telemetry';
import { t } from '../i18n';
import { Rollback, type NetMsg } from '../sim/duel/rollback';
import type { DuelControls } from '../sim/duel/world';
import { stage, IDLE_RACE, type RaceControls } from '../sim/race/drive';
import { assist } from '../sim/race/assist';
import { raceBot } from '../sim/race/bot';
import { lobbyControls, raceToDuel, RaceRoom, ROOM_SEATS, type RoomEvent, type RoomState } from '../sim/race/room';
import { RACE_STEP, RaceWorld, type Entry, type RaceEvent, type Racer } from '../sim/race/world';
import { decodeGhost, encodeGhost, Ghost, goldRun, medalFor, medalTimes, trialControls, trialWorld, type MedalId, type TrialRun } from '../sim/race/ghost';
import { addRace, beatRival, cupOver, cupTracks, newCup, nextTrack, placesOf, standing, standings, trophyFor, type CupState } from '../sim/race/cup';
import { howToOpen, isOpen, medalPoints, openNew, openTrack, type UnlockId } from '../sim/race/unlocks';
import { itemIcon } from './icons';
import { readRacePad } from './pad';
import { PadNav } from '../ui/dom';
import { artImg } from '../ui/art';
import { RaceMap } from './map';
import { RaceQuality, RESUME_GRACE } from './quality';
import { linkedRoom, RaceLink, roomLink, type LinkState, type RoomMsg } from './net';
import { CAM_CHOICES, CAM_REACH, HUD_CHOICES, loadRaceSave, MOTION_CHOICES, noteCup, noteRecord, noteTrial, QUALITY_CHOICES, recordKey, SOUND_CHOICES, storeRaceSave, type QualityChoice } from './save';
import { RaceSound } from './sound';
import { freshKeys, heldAny, KEY_ACTIONS, KEY_LABEL, keyName, rebind, type KeyAction } from './keys';

/** A ship's build on its card. */
const BUILD_NAME: Record<Build, string> = { light: 'Light', medium: 'Medium', heavy: 'Heavy' };

// ── Race: the app ──────────────────────────────────────────────────────────
// `?race`: a card to pick the track and the ship (the ship turns beside it), then the lights and three laps against five
// bots. The HUD says where you are (place and lap, top left), the track and everyone on it (the map, top right), the
// boost tank and a drift's charge (bottom right) and the moments (low in the middle: the lights, a lap, the last lap,
// wrong way). The finish card has the order and the laps, and Race again, Next track or Change ship. docs/RACE.md.
// Race a friend (`?race&r=<id>`): a room for two online (sim/race/room.ts), a lobby to pick ships and ready up, then the
// same race over the Duel's rollback, race after race.

type Screen = 'menu' | 'lobby' | 'race' | 'over';
/** The front door's pages, all on the menu screen: the Race title, a quick race's card, settings and records. */
type Page = 'title' | 'quick' | 'cup' | 'trial' | 'garage' | 'settings' | 'records';
/** Room events the race view has no use for. */
const ROOM_ONLY = new Set(['join', 'leave', 'start', 'lobby']);
/** How far past a phone button's edge a thumb still presses it, in CSS pixels (the game's is 18: input/touch.ts). */
const THUMB_SLACK = 18;

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const shipName = (id: DuelShipId): string => t(duelShip(id).name);
const ord = (n: number): string => t(n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : '{n}th', { n });
/** Race time as m:ss.t */
export function clockText(s: number): string {
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`;
}

/** Performance reports from the owner's devices (ui/telemetry.ts; on in Settings, kept per device): made first so it times the start. */
const telemetry = new Telemetry();

export function startRace(root: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  /** The bench's `&kit=`: any track in any cup's kit (content/race.ts KIT_IDS). */
  const benchKit = KIT_IDS.find((k) => k === params.get('kit'));
  const touch = touchFirst();
  const canvas = h('canvas', 'rc-view');
  const ui = h('div', 'rc-ui');
  const padUi = (): boolean => document.documentElement.classList.contains('pad-ui');
  // Race's own save (race/save.ts): settings, keys, records, and the last track, ship and class
  const save = loadRaceSave(localStorage);
  const keep = (): void => storeRaceSave(localStorage, save);
  const S = save.settings;
  // the sound (race/sound.ts): made on the first press or tap, as browsers ask
  const sound = new RaceSound();
  sound.set(S.sound, S.music);
  const wake = (): void => sound.wake();
  for (const ev of ['keydown', 'pointerdown', 'pointerup', 'touchend', 'mousedown'] as const) window.addEventListener(ev, wake, { capture: true, passive: true });
  // what is opened (sim/race/unlocks.ts): a save from before unlocks opens what its trophies and medals already earn
  if (openNew(save).length) keep();
  const open = (id: UnlockId): boolean => isOpen(save, id);
  /** How something locked opens, as a line. */
  const howLine = (id: UnlockId): string => { const w = howToOpen(id); return t(w.text, w.vars); };
  let cls: ClassId = save.cls in CLASSES && open(`class:${save.cls as ClassId}`) ? save.cls as ClassId : 'pilot';
  /** Steering help: as the pilot set it, or on at Cadet until they do. */
  const steerHelp = (): boolean => (S.help === null ? cls === 'cadet' : S.help);
  /** Reduced motion: as the device asks, unless Settings says otherwise (read as each race is built). */
  const calm = (): boolean => (S.motion === 'system' ? matchMedia('(prefers-reduced-motion: reduce)').matches : S.motion === 'on');
  /** The keys as keycaps for the controls card. */
  const caps = () => {
    const k = save.keys, cap = (a: KeyAction): string => keyName(k[a][0] ?? '');
    return { steer: [cap('left'), cap('right')], brake: cap('brake'), drift: cap('drift'), boost: cap('boost'), item: cap('item'), accel: cap('accel'), behind: cap('behind') };
  };
  /** The controls for what is being played with: keys, a pad, or the phone's buttons. */
  const ctls = (): ReturnType<typeof raceControls> => raceControls(touch && !padUi(), padUi(), S.hold, caps());
  /** ?quality= pins a tier for this visit; otherwise Settings' choice, where Auto lets Race's governor find one (race/quality.ts). */
  const pinnedBy = (q: QualityChoice): number => tierIndex(params.get('quality') ?? (q === 'auto' ? null : q));
  const quality = new RaceQuality({
    pinned: pinnedBy(S.quality), touch, screen: () => window.devicePixelRatio || 1,
    tablet: isTablet() ? () => tabletRatio(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight) : null,
  });
  // the lean meshes on every device (render/lean.ts): a race flies past its rocks at speed, and the frame budget is
  // triangles as much as pixels (docs/RACE.md "Performance"); ?lean=0 builds the full ones to compare
  setLeanGeometry(params.get('lean') !== '0');
  /** The tier the views were built or last moved to. */
  let tier = quality.tier;
  /** What the `?perf` readout has taken out of the picture, shared by every race's view. */
  const perfOff = new Set<PerfLayer>();
  const touchLayer = document.getElementById('touch');
  const debugEl = document.getElementById('debug');
  for (const sprite of root.querySelectorAll('svg')) if (sprite.querySelector('symbol')) document.body.append(sprite);
  root.replaceChildren(canvas, ...(touchLayer ? [touchLayer] : []), ui, ...(debugEl ? [debugEl] : []));
  root.classList.add('rc-app');
  const renderer = createRenderer(canvas, tier);
  const showcase = new ShipShowcase(renderer, tier, 0x5eed + new Date().getDate());

  let screen: Screen = 'menu';
  let page: Page = 'title';
  /** A card that picks a ship (the ship turns beside it, the arrows step it). */
  const picking = (): boolean => page === 'quick' || page === 'cup' || page === 'trial' || page === 'garage';
  // the ship you fly (a locked one from an older save falls back to a starter)
  let ship: DuelShipId = DUEL_SHIPS.find((x) => x.id === save.ship && open(`ship:${x.id}`))?.id ?? START_SHIPS[1] ?? 'g_striker';
  let trackId: TrackId = TRACKS.find((x) => x.id === save.track && open(`track:${x.id}`))?.id ?? TRACKS[0]!.id;
  /** A ship's paint, when it has one and the paint is open; null: its own colours. */
  const paintOf = (id: DuelShipId): readonly [number, number, number] | null => {
    const pt = PAINTS.find((x) => x.id === save.paints[id]);
    return pt && open(`paint:${pt.id}`) ? pt.tint : null;
  };
  showcase.show(ship, paintOf(ship));
  let world: RaceWorld | null = null;
  let view: RaceView | null = null;
  let me = 0;
  let paused = false;
  let seed = 1 + Math.floor(Math.random() * 1e6);
  /** The race clock when this device's own finish came, for the card's delay. */
  let homeAt = -1;
  /** Steps since then (the race clock stops once the race is over, so the card counts its own), -1 before. */
  let sinceHome = -1;
  let overAt = -1;
  /** Your best times on a track at the class chosen. */
  const recordOf = (id: TrackId, c: ClassId = cls) => save.records[recordKey(id, c)] ?? {};

  const button = (text: string, cls: string, fn: () => void): HTMLButtonElement => {
    const b = h('button', `ng-n ${cls}`, text);
    b.type = 'button';
    b.addEventListener('click', () => { sound.ui(/\brc-go\b/.test(cls) ? 'go' : 'tick'); fn(); });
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
  const lobbySheet = sheet('rc-pick rc-left');
  const overSheet = sheet('rc-over');
  const pauseSheet = sheet('rc-over');

  // ── pictures (docs/RACE.md "Pictures"): the Lovable set in src/art/race; a missing file leaves the plain look ──
  const pic = (id: string, cls: string): HTMLImageElement | null => artImg('race', id, cls);
  /** The full-screen picture behind a card: the title's key art, the results hall, a cup's loading picture. While it
   *  is up nothing 3D is drawn behind it. */
  const back = h('div', 'rc-back');
  back.hidden = true;
  let backId = '';
  function setBack(id: string): void {
    if (id === backId) return;
    backId = id;
    const img = id ? pic(id, 'rc-back-i') : null;
    back.replaceChildren(...(img ? [img] : []));
    back.hidden = !img;
    overSheet.classList.toggle('rc-left', id === 'results');
  }
  const backed = (): boolean => !back.hidden;
  /** A race being built (a few seconds on a slow machine): its cup's picture, the track and what it is. */
  const loadEl = h('div', 'rc-load');
  loadEl.hidden = true;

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
  // under the ship, where the eye already is: a drift's three stages over the boost tank
  const tank = h('div', 'rc-tank');
  const tankM = h('div', 'rc-meter');
  tankM.append(h('i'));
  const driftEl = h('div', 'rc-drift');
  driftEl.append(h('i'), h('i'), h('i'));
  // a seeker locked on: a warning under the tank while it comes (red: a threat), so there is time for a shield or a mine
  const lockEl = h('div', 'rc-lock');
  lockEl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 13l6-6 6 6M6 19l6-6 6 6"/></svg>';
  lockEl.append(h('span', '', t('Seeker')));
  tank.append(driftEl, tankM, lockEl);
  const behindEl = h('div', 'rc-behind', t('Looking behind'));
  // the cup rival: their name and a small mark over their ship while it is in sight
  const rivalEl = h('div', 'rc-rival'), rivalName = h('span');
  rivalEl.append(rivalName, h('i'));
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
  // online: the connection when it falters, and who you're watching when you came in during a race
  const netEl = h('span', 'rc-net'), watchEl = h('span', 'rc-watch');
  stand.append(slot, watchEl, netEl);
  const murk = h('div', 'rc-murk');
  hud.append(murk, stand, mapEl, tank, rivalEl, lights, note, ahead, behindEl);
  const toast = h('div', 'rc-toast');
  // the controls, in a corner on the menu, in the room and on the lights (ui/ctlcard.ts)
  const ctlCard = new CtlCard();
  ui.append(back, hud, loadEl, menuSheet, lobbySheet, overSheet, pauseSheet, toast, ctlCard.el);
  let toastT = 0;
  function pop(text: string, secs = 2.6): void { toast.textContent = text; toast.classList.add('on'); toastT = secs; }
  function setNet(text: string): void { netEl.textContent = text; }
  const map = new RaceMap(mapEl);
  let noteT = 0;
  function say(big: string, small = '', secs = 2, tone = ''): void {
    note1.textContent = big; note2.textContent = small;
    note.className = `rc-note on ${tone}`;
    noteT = secs;
  }

  function show(s: Screen): void {
    screen = s;
    sound.enter(s === 'race');
    sound.pause(false);
    // a phone has no room beside the menu or the room: there the controls sit in the card itself (drawMenu, drawLobby)
    ctlCard.show(!touch && ((s === 'menu' && picking()) || s === 'lobby') ? ctls() : null);
    menuSheet.hidden = s !== 'menu';
    lobbySheet.hidden = s !== 'lobby';
    overSheet.hidden = s !== 'over';
    pauseSheet.hidden = true;
    paused = false;
    loadEl.hidden = true;
    if (s !== 'menu') setBack('');
    hud.hidden = s === 'menu' || s === 'lobby';
    document.documentElement.classList.toggle('rc-flying', s === 'race');
    if (s !== 'race') document.documentElement.classList.remove('rc-watch');
    document.documentElement.classList.remove('prelaunch', 'paused', 'panel-open');
    if (s === 'menu' || s === 'lobby') { view?.dispose(); view = null; world = null; fit(); }
    if (!touch) ((ui.querySelector('.sheet:not([hidden]) .rc-go:not([disabled])') ?? ui.querySelector('.sheet:not([hidden]) button:not([disabled])')) as HTMLElement | null)?.focus();
  }

  // ── the card: track and ship ──
  function stepShip(by: number): void {
    const i = DUEL_SHIPS.findIndex((x) => x.id === ship);
    ship = DUEL_SHIPS[(Math.max(0, i) + by + DUEL_SHIPS.length) % DUEL_SHIPS.length]!.id;
    if (open(`ship:${ship}`)) { save.ship = ship; keep(); }
    showcase.show(ship, paintOf(ship));
    if (screen === 'lobby') drawLobby(); else drawMenu();
  }
  function stepClass(by: number): void {
    const i = CLASS_IDS.indexOf(cls);
    cls = CLASS_IDS[(Math.max(0, i) + by + CLASS_IDS.length) % CLASS_IDS.length]!;
    if (open(`class:${cls}`)) { save.cls = cls; keep(); }
    drawMenu();
  }
  function stepTrack(by: number): void {
    const i = TRACKS.findIndex((x) => x.id === trackId);
    trackId = TRACKS[(Math.max(0, i) + by + TRACKS.length) % TRACKS.length]!.id;
    if (open(`track:${trackId}`)) { save.track = trackId; keep(); }
    drawMenu();
  }
  /** A carousel row: one thing at a time between two arrows. */
  function carousel(what: string, step: (by: number) => void, card: HTMLElement, one = false, cls = ''): HTMLDivElement {
    const row = h('div', `rc-car ${cls}`);
    const a = button('‹', 'rc-arrow', () => step(-1)), b = button('›', 'rc-arrow', () => step(1));
    a.setAttribute('aria-label', t('Previous {what}', { what })); b.setAttribute('aria-label', t('Next {what}', { what }));
    a.disabled = b.disabled = one;
    row.append(a, card, b);
    return row;
  }
  /** A card for something locked: dimmed, a lock on its label, and its line says how it opens. */
  function lockCard(card: HTMLElement, id: UnlockId): void {
    if (open(id)) return;
    card.classList.add('rc-locked');
    card.querySelector('.rc-ml')?.append(h('span', 'rc-lk', t('Locked')));
    card.append(h('span', 'rc-how', howLine(id)));
  }
  /** What a card has picked that is still locked (the go button waits for none). */
  const shut = (...ids: UnlockId[]): boolean => ids.some((id) => !open(id));
  function trackRow(): HTMLDivElement {
    const tr = trackDef(trackId), tc = h('div', 'rc-card'), best = recordOf(trackId).lap;
    tc.append(h('span', 'rc-ml', t('Track')), h('b', 'rc-name', t(tr.name)), h('span', 'rc-sub', [t(tr.where), best ? t('Best lap {t}', { t: clockText(best) }) : ''].filter(Boolean).join(' · ')), h('p', 'rc-line', t(tr.line)));
    trackPic(tc, trackId);
    lockCard(tc, `track:${trackId}`);
    return carousel(t('track'), stepTrack, tc, TRACKS.length < 2);
  }
  /** A track's picture across the right of its card, fading in from behind the words. */
  function trackPic(card: HTMLElement, id: TrackId): void {
    const img = pic(`track-${id}`, 'rc-card-pic');
    if (img) { card.classList.add('rc-card-p'); card.prepend(img); }
  }
  /** The ship: its race numbers as bars. */
  function shipRow(): HTMLDivElement {
    const d = duelShip(ship), bars = raceBars(ship), sc = h('div', 'rc-card'), barsEl = h('div', 'rc-bars');
    for (const [label, n] of [[t('Speed'), bars.speed], [t('Pickup'), bars.accel], [t('Handling'), bars.handling], [t('Drift'), bars.drift], [t('Weight'), bars.weight]] as const) {
      const b = h('span', 'rc-bar');
      b.append(h('i', '', label));
      const pips = h('span', 'rc-pips');
      for (let j = 0; j < 5; j++) pips.append(h('u', j < n ? 'on' : ''));
      b.append(pips);
      barsEl.append(b);
    }
    const paint = PAINTS.find((x) => x.id === save.paints[ship] && open(`paint:${x.id}`));
    sc.append(h('span', 'rc-ml', t('Ship')), h('b', 'rc-name', t(d.name)), h('span', 'rc-sub', [t(ARMIES[d.army].name), t(BUILD_NAME[RACE_SHIPS[ship].build]), paint ? t('{p} paint', { p: t(paint.name) }) : ''].filter(Boolean).join(' · ')), barsEl);
    lockCard(sc, `ship:${ship}`);
    return carousel(t('ship'), stepShip, sc);
  }
  /** The class: how fast, and how sharp the rivals. */
  function classRow(): HTMLDivElement {
    const cc = h('div', 'rc-card'), C = CLASSES[cls];
    cc.append(h('span', 'rc-ml', t('Class')), h('b', 'rc-name', t(C.name)), h('span', 'rc-sub', t('{n}% speed', { n: Math.round(C.speed * 100) })), h('p', 'rc-line', t(C.line)));
    // Mirror wears its own emblem
    const em = C.mirror ? pic('cup-mirror', 'rc-cup-em') : null;
    if (em) { cc.classList.add('rc-card-em'); cc.prepend(em); }
    lockCard(cc, `class:${cls}`);
    return carousel(t('class'), stepClass, cc, false, 'rc-cls');
  }
  /** Puts the focus back where it was after a card is drawn again (on the same arrow), or on its main button. */
  function refocus(sheet: HTMLElement, p: HTMLElement, at: string): void {
    if (!touch) ((at === 'go' ? p.querySelector('.rc-go') : p.querySelector(`[aria-label="${at}"]`)) as HTMLElement | null)?.focus();
  }
  const focusKey = (sheet: HTMLElement): string => (sheet.contains(document.activeElement) ? (document.activeElement as HTMLElement).getAttribute('aria-label') ?? 'go' : 'go');
  function drawQuick(): void {
    const p = panel(t('Quick race'), t('Three laps, seven rivals'), '', 'panel rc-pick-p');
    p.append(touch ? ctlList(ctls(), t('Controls'), true) : h('p', 'rc-wait', t('Hold the line, drift the bends, boost out of them. Nobody gets hurt: a knock only spins you.')));
    p.append(trackRow(), shipRow(), classRow());
    const acts = h('div', 'rc-acts');
    // from the title's Online screen, a friend's race is that screen's other way in (Share a link): here only the race itself
    const go = button(t('Race'), 'ochre rc-go', () => { cup = null; trial = false; launch(); });
    go.disabled = shut(`track:${trackId}`, `ship:${ship}`, `class:${cls}`);
    acts.append(go, button(t('Back'), 'dim', () => { if (fromOnline) location.search = '?online'; else goPage('title'); }));
    p.append(acts);
    const at = focusKey(menuSheet);
    menuSheet.replaceChildren(p);
    refocus(menuSheet, p, at);
  }

  // ── Grand Prix: a cup of four races against the same seven rivals (sim/race/cup.ts, docs/RACE.md "Grand Prix") ──
  let cup: CupState | null = null;
  let cupId: CupId = CUPS[0]!.id;
  const cupName = (id: CupId): string => t(cupDef(id)?.name ?? '');
  function stepCup(by: number): void {
    const i = CUPS.findIndex((c) => c.id === cupId);
    cupId = CUPS[(Math.max(0, i) + by + CUPS.length) % CUPS.length]!.id;
    drawMenu();
  }
  /** Your best in a cup at the class chosen: a trophy, and a star for beating your rival. */
  const cupBest = (id: CupId): string => {
    const r = save.cups[recordKey(id, cls)];
    return r ? `${t(TROPHY_NAME[r.trophy])}${r.star ? ' ★' : ''}` : '';
  };
  function drawCupCard(): void {
    const c = cupDef(cupId)!;
    const p = panel(t('Grand Prix'), t('Four races, one trophy'), '', 'panel rc-pick-p');
    const cc = h('div', 'rc-card');
    const list = h('ol', 'rc-cup-tracks');
    c.tracks.forEach((id) => list.append(h('li', '', t(trackDef(id).name))));
    cc.append(h('span', 'rc-ml', t('Cup')), h('b', 'rc-name', t(c.name)), h('span', 'rc-sub', [t(c.line), cupBest(cupId) ? t('Best: {b}', { b: cupBest(cupId) }) : ''].filter(Boolean).join(' · ')), list);
    const em = pic(`cup-${c.id}`, 'rc-cup-em');
    if (em) { cc.classList.add('rc-card-em'); cc.prepend(em); }
    lockCard(cc, `cup:${c.id}`);
    p.append(carousel(t('cup'), stepCup, cc, CUPS.length < 2), shipRow(), classRow());
    const acts = h('div', 'rc-acts');
    const go = button(t('Start the cup'), 'ochre rc-go', () => startCup());
    go.disabled = shut(`cup:${c.id}`, `ship:${ship}`, `class:${cls}`);
    acts.append(go, button(t('Back'), 'dim', () => goPage('title')));
    p.append(acts);
    const at = focusKey(menuSheet);
    menuSheet.replaceChildren(p);
    refocus(menuSheet, p, at);
  }
  function startCup(): void {
    seed = 1 + Math.floor(Math.random() * 1e6);
    const up = lineUp();
    cup = newCup(cupId, cls, up.entries, up.rival, seed);
    cupNew = null;
    trial = false;
    launch();
  }

  // ── Time trial: alone, no pods, three laps against the clock and a ghost (sim/race/ghost.ts, docs/RACE.md "Time trial") ──
  type GhostPick = 'best' | 'gold' | 'none';
  const GHOST_PICKS: readonly GhostPick[] = ['best', 'gold', 'none'];
  let trial = false;
  let ghostPick: GhostPick = 'best';
  let ghost: Ghost | null = null;
  /** The ghost's lap times and whose it is (to say how you stand at each line), the presses of this run, its end. */
  let ghostLaps: number[] = [];
  let ghostTime = 0;
  let ghostWho = '';
  let tape: RaceControls[] = [];
  let trialTape: RaceControls[] = [];
  let trialKept = false, trialNew = false;
  /** What the run just opened (a paint, at every fourth medal). */
  let trialOpened: UnlockId[] = [];
  /** The gold ghost on each track, flown once a visit (a tenth of a second or so). */
  const golds = new Map<TrackId, TrialRun>();
  const goldOf = (id: TrackId): TrialRun => { let g = golds.get(id); if (!g) { g = goldRun(id); golds.set(id, g); } return g; };
  const MEDAL_NAME: Record<MedalId, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
  const trialBest = (id: TrackId) => save.trials[id];
  /** The track as the trial card has it: your best and its medal, and the three medal times. */
  function trialTrackRow(): HTMLDivElement {
    const tr = trackDef(trackId), tc = h('div', 'rc-card'), best = trialBest(trackId), m = best ? medalFor(trackId, best.time) : null, mt = medalTimes(trackId);
    tc.append(h('span', 'rc-ml', t('Track')), h('b', 'rc-name', t(tr.name)),
      h('span', 'rc-sub', best ? t('Best {t}', { t: clockText(best.time) }) + (m ? ` · ${t('{m} medal', { m: t(MEDAL_NAME[m]) })}` : '') : t(tr.where)),
      h('p', 'rc-line rc-medals', t('Gold {g} · Silver {s} · Bronze {b}', { g: clockText(mt.gold), s: clockText(mt.silver), b: clockText(mt.bronze) })));
    trackPic(tc, trackId);
    lockCard(tc, `track:${trackId}`);
    return carousel(t('track'), stepTrack, tc, TRACKS.length < 2);
  }
  function drawTrialCard(): void {
    const p = panel(t('Time trial'), t('Just you and the clock'), '', 'panel rc-pick-p');
    p.append(trialTrackRow(), shipRow());
    const has = !!trialBest(trackId);
    const names: Record<GhostPick, string> = { best: has ? t('Your best') : t('Gold, till you set one'), gold: t('Gold'), none: t('None') };
    const gc = h('div', 'rc-opts');
    gc.append(choice(t('Ghost'), t('A faint copy of a run to race'), GHOST_PICKS, names, () => ghostPick, (v) => { ghostPick = v; }, drawMenu));
    p.append(gc);
    const acts = h('div', 'rc-acts');
    const go = button(t('Start'), 'ochre rc-go', () => startTrial());
    go.disabled = shut(`track:${trackId}`, `ship:${ship}`);
    acts.append(go, button(t('Back'), 'dim', () => goPage('title')));
    p.append(acts);
    const at = focusKey(menuSheet);
    menuSheet.replaceChildren(p);
    refocus(menuSheet, p, at);
  }
  // ── the garage: all twelve ships, how to open the rest, and the paints time trial medals earn (docs/RACE.md) ──
  /** A paint's swatch: a mid grey hull in that paint, as the ship wears it. */
  const swatch = (tint: readonly [number, number, number] | null): string => {
    const [r, g, b] = (tint ?? [1, 1, 1]).map((k) => Math.round(Math.min(1, 0.5 * k) * 255));
    return `rgb(${r}, ${g}, ${b})`;
  };
  function drawGarage(): void {
    const openShips = DUEL_SHIPS.filter((x) => open(`ship:${x.id}`)).length, medals = medalPoints(save);
    const p = panel(t('Garage'), t('{n} of {m} ships open', { n: openShips, m: DUEL_SHIPS.length }), '', 'panel rc-pick-p rc-garage-p');
    // the hangar: every ship, a tap to look at it
    const hangar = h('div', 'rc-hangar');
    for (const d of DUEL_SHIPS) {
      const b = button('', `rc-bay${d.id === ship ? ' on' : ''}${open(`ship:${d.id}`) ? '' : ' shut'}`, () => {
        ship = d.id;
        if (open(`ship:${ship}`)) { save.ship = ship; keep(); }
        showcase.show(ship, paintOf(ship));
        drawMenu();
        (menuSheet.querySelector(`[data-bay="${d.id}"]`) as HTMLElement | null)?.focus();
      });
      b.dataset.bay = d.id;
      b.append(h('span', 'rc-bay-a', t(ARMIES[d.army].name)), h('b', '', t(d.name)));
      b.setAttribute('aria-label', open(`ship:${d.id}`) ? t(d.name) : t('{s}, locked', { s: t(d.name) }));
      hangar.append(b);
    }
    p.append(hangar, shipRow());
    // the paints: the ship's own colours, then one for every four time trial medals
    const paints = h('div', 'rc-paints'), shipOpen = open(`ship:${ship}`), now = save.paints[ship] ?? '';
    paints.append(h('span', 'rc-ml', t('Paint')));
    const chips = h('div', 'rc-chips');
    const chip = (id: PaintId | '', name: string, tint: readonly [number, number, number] | null, locked: string): void => {
      const c = button('', `rc-chip${now === id ? ' on' : ''}`, () => {
        if (id) save.paints[ship] = id; else delete save.paints[ship];
        keep();
        showcase.show(ship, paintOf(ship));
        drawMenu();
        (menuSheet.querySelector(`[data-paint="${id || 'own'}"]`) as HTMLElement | null)?.focus();
      });
      c.dataset.paint = id || 'own';
      const sw = h('i', 'rc-sw');
      sw.style.background = swatch(tint);
      c.append(sw, h('b', '', name), ...(locked ? [h('span', '', locked)] : []));
      c.disabled = !shipOpen || !!locked;
      chips.append(c);
    };
    chip('', t('Own colours'), null, '');
    for (const pt of PAINTS) chip(pt.id, t(pt.name), pt.tint, open(`paint:${pt.id}`) ? '' : t('{n} medals', { n: pt.medals }));
    paints.append(chips, h('span', 'rc-how', t('Time trial medals: {n}. Bronze counts one, silver two, gold three.', { n: medals })));
    p.append(paints);
    const acts = h('div', 'rc-acts');
    acts.append(button(t('Back'), 'ochre rc-go', () => goPage('title')));
    p.append(acts);
    const at = focusKey(menuSheet);
    menuSheet.replaceChildren(p);
    refocus(menuSheet, p, at);
  }

  function startTrial(): void {
    cup = null; trial = true;
    launch();
  }
  /** The ghost to race: your best on the track, or the gold ghost (also when you have no best yet), or none. */
  function pickGhost(): Ghost | null {
    ghostLaps = []; ghostTime = 0; ghostWho = '';
    if (ghostPick === 'none') return null;
    const best = ghostPick === 'best' ? trialBest(trackId) : undefined;
    if (best) {
      const tp = decodeGhost(best.ghost), sh = DUEL_SHIPS.find((x) => x.id === best.ship)?.id;
      if (tp.length && sh) { ghostLaps = best.laps.slice(); ghostTime = best.time; ghostWho = t('your best'); return new Ghost(trackId, sh, tp); }
    }
    const g = goldOf(trackId);
    ghostLaps = g.laps.slice(); ghostTime = g.time; ghostWho = t('gold');
    return new Ghost(trackId, g.ship, g.tape);
  }
  /** The clock when a run finished lap `k` (its laps start at the line, its clock at the go, on the grid behind it). */
  const clockAt = (finish: number, laps: readonly number[], k: number): number => finish - laps.slice(k).reduce((a, b) => a + b, 0);
  /** How you stand on the ghost with `laps` laps done, your clock then `mine`: "0.4 ahead of your best". */
  function onGhost(laps: number, mine: number): string {
    if (!ghostWho || ghostLaps.length < RACE.laps || laps < 1) return '';
    const d = mine - clockAt(ghostTime, ghostLaps, laps);
    if (Math.abs(d) < 0.05) return t('level with {who}', { who: ghostWho });
    return d < 0 ? t('{d} ahead of {who}', { d: (-d).toFixed(1), who: ghostWho }) : t('{d} behind {who}', { d: d.toFixed(1), who: ghostWho });
  }

  // ── the front door: the Race title, settings and records (docs/RACE.md "Front door") ──
  /** Online stays off the live site for now (owner, 26 December 2026): previews, local builds and ?online show it. */
  const onlineShown = (): boolean => location.hostname !== 'wayward.jimi-duck.workers.dev' || fromOnline;
  function goPage(p: Page): void {
    page = p; listening = null;
    drawMenu();
    show('menu');
  }
  function drawMenu(): void {
    document.documentElement.classList.toggle('rc-front', !picking());
    setBack(picking() ? '' : 'title');
    if (page === 'title') drawTitle();
    else if (page === 'settings') drawSettings();
    else if (page === 'records') drawRecords();
    else if (page === 'cup') drawCupCard();
    else if (page === 'trial') drawTrialCard();
    else if (page === 'garage') drawGarage();
    else drawQuick();
  }
  /** A row on the title: a name and what it does, the whole row the button. */
  const row = (name: string, line: string, fn: () => void, cls = '', picture = ''): HTMLButtonElement => {
    const b = button('', `rc-row ${cls}`, fn);
    b.append(h('b', '', name), ...(line ? [h('span', '', line)] : []));
    const img = picture ? pic(picture, 'rc-row-pic') : null;
    if (img) { b.classList.add('rc-row-p'); b.prepend(img); }
    return b;
  };
  function drawTitle(): void {
    const p = h('div', 'panel rc-title-p');
    const hd = h('header', 'rc-mark');
    hd.append(h('span', 'kick', t('Wayward')), h('h1', '', t('Race')), h('span', 'sub', t('Eight ships, three laps, and nobody gets hurt')));
    const list = h('nav', 'rc-rows');
    list.setAttribute('aria-label', t('Wayward Race'));
    list.append(
      row(t('Grand Prix'), t('Four races, points, a trophy'), () => goPage('cup'), 'rc-go', 'mode-grandprix'),
      row(t('Quick race'), t('Pick a track, a ship and a class'), () => goPage('quick'), '', 'mode-quick'),
      row(t('Time trial'), t('Alone against the clock and a ghost'), () => goPage('trial'), '', 'mode-timetrial'),
      row(t('Garage'), t('Twelve ships, and paints to earn'), () => goPage('garage'), '', 'mode-garage'),
      ...(onlineShown() ? [row(t('Race a friend'), t('Send a link and race the same track'), () => enterRoom(newBattleId()))] : []),
      row(t('Records'), t('Your best times on every track'), () => goPage('records')),
      row(t('Settings'), touch ? t('Quality, camera, steering help') : t('Quality, camera, steering help, keys'), () => goPage('settings')),
      row(t('Back to Wayward'), '', () => { location.href = new URL('./', location.origin + location.pathname.replace(/race\/?$/, '')).href; }, 'dim'),
    );
    p.append(hd, list);
    menuSheet.replaceChildren(p);
    if (!touch) (p.querySelector('.rc-go') as HTMLElement | null)?.focus();
  }

  /** A setting that steps through its choices on each press: what it is, a line on what it does, and where it stands. */
  function choice<T extends string>(label: string, note: string, list: readonly T[], names: Record<T, string>, get: () => T, set: (v: T) => void, redraw: () => void): HTMLButtonElement {
    const b = button('', 'rc-opt', () => { set(list[(list.indexOf(get()) + 1) % list.length]!); keep(); redraw(); (b.parentElement?.querySelector(`[data-opt="${label}"]`) as HTMLElement | null)?.focus(); });
    b.dataset.opt = label;
    b.append(h('span', 'rc-opt-l', label), h('span', 'rc-opt-n', note), h('b', 'rc-opt-v', names[get()]));
    b.setAttribute('aria-label', `${label}: ${names[get()]}`);
    return b;
  }
  const ON_OFF = { on: t('On'), off: t('Off') } as const;
  const SOUND_NAMES = (): Record<'on' | 'quiet' | 'off', string> => ({ on: t('On'), quiet: t('Quiet'), off: t('Off') });
  const onOff = (v: boolean): 'on' | 'off' => (v ? 'on' : 'off');
  /** Settings that apply at once: quality moves the governor, the HUD its size. */
  function applySettings(): void {
    quality.setPinned(pinnedBy(S.quality));
    applyQuality();
    document.documentElement.classList.toggle('rc-hud-big', S.hud === 'large');
    input.bindKeys(save.keys.left, save.keys.right, save.keys.accel);
    sound.set(S.sound, S.music);
  }
  /** The key being changed: the next key pressed becomes its first (Esc leaves it as it was). */
  let listening: KeyAction | null = null;
  function drawSettings(): void {
    const p = panel(t('Wayward Race'), t('Settings'), '', 'panel rc-set-p');
    const redraw = (): void => { applySettings(); drawSettings(); };
    const box = h('div', 'rc-opts');
    box.append(
      choice(t('Quality'), t('Auto finds what this device holds at a steady pace'), QUALITY_CHOICES, { auto: t('Auto'), high: t('High'), medium: t('Medium'), phone: t('Lighter'), low: t('Low') }, () => S.quality, (v) => { S.quality = v; }, redraw),
      choice(t('Camera'), t('How far behind your ship it sits'), CAM_CHOICES, { near: t('Close'), normal: t('Normal'), far: t('Far') }, () => S.cam, (v) => { S.cam = v; }, redraw),
      choice(t('Steering help'), t('Keeps you off the rails'), ['on', 'off'] as const, ON_OFF, () => onOff(steerHelp()), (v) => { S.help = v === 'on'; }, redraw),
      choice(t('Hold to accelerate'), touch ? t('Push the stick to go') : t('{key} or RT to go', { key: caps().accel }), ['off', 'on'] as const, ON_OFF, () => onOff(S.hold), (v) => { S.hold = v === 'on'; }, redraw),
      choice(t('Reduced motion'), t('No shake, no speed kick, calmer fireworks'), MOTION_CHOICES, { system: t('As device'), on: t('On'), off: t('Off') }, () => S.motion, (v) => { S.motion = v; }, redraw),
      choice(t('HUD size'), t('Place, lap, time and the map'), HUD_CHOICES, { normal: t('Normal'), large: t('Large') }, () => S.hud, (v) => { S.hud = v; }, redraw),
      choice(t('Sound'), t('Engines, boosts and items'), SOUND_CHOICES, SOUND_NAMES(), () => S.sound, (v) => { S.sound = v; }, redraw),
      choice(t('Music'), t('The race theme'), SOUND_CHOICES, SOUND_NAMES(), () => S.music, (v) => { S.music = v; }, redraw),
    );
    p.append(box);
    if (!touch) {
      // the keys: press a row, then the key you want; Esc and P always pause
      const keys = h('div', 'rc-binds');
      keys.append(h('span', 'rc-ml', t('Keys')));
      for (const a of KEY_ACTIONS) {
        const b = button('', `rc-bind${listening === a ? ' on' : ''}`, () => { listening = listening === a ? null : a; drawSettings(); (menuSheet.querySelector(`[data-key="${a}"]`) as HTMLElement | null)?.focus(); });
        b.dataset.key = a;
        const chips = h('span', 'rc-caps');
        if (listening === a) chips.append(h('i', 'rc-press', t('Press a key')));
        else for (const c of save.keys[a]) chips.append(h('kbd', '', keyName(c)));
        b.append(h('span', 'rc-opt-l', t(KEY_LABEL[a])), chips);
        keys.append(b);
      }
      keys.append(h('p', 'rc-wait', listening ? t('Press the key you want · Esc to leave it') : t('Press an action, then its new key. Esc and P always pause.')));
      p.append(keys);
    }
    const acts = h('div', 'rc-acts');
    if (!touch) acts.append(button(t('Reset keys'), '', () => { save.keys = freshKeys(); keep(); listening = null; applySettings(); drawSettings(); }));
    acts.append(button(t('Back'), 'dim rc-go', () => goPage('title')));
    p.append(acts);
    const at = (document.activeElement as HTMLElement | null)?.dataset;
    menuSheet.replaceChildren(p);
    if (!touch && !at?.opt && !at?.key) (p.querySelector('.rc-opt') as HTMLElement | null)?.focus();
  }
  function takeKey(e: KeyboardEvent): boolean {
    if (!listening || screen !== 'menu' || page !== 'settings') return false;
    e.preventDefault(); e.stopImmediatePropagation();
    const a = listening;
    listening = null;
    if (e.code !== 'Escape') { save.keys = rebind(save.keys, a, e.code); keep(); applySettings(); }
    drawSettings();
    (menuSheet.querySelector(`[data-key="${a}"]`) as HTMLElement | null)?.focus();
    return true;
  }

  function drawRecords(): void {
    const p = panel(t('Wayward Race'), t('Records'), t('Your best race and best lap on each track, and your time trials'), 'panel rc-rec-p');
    const table = h('table', 'rc-rec');
    const head = h('tr');
    // Mirror's column once it is open (a phone has room for five)
    const classes = CLASS_IDS.filter((c) => c !== 'mirror' || open('class:mirror'));
    head.append(h('th', '', t('Track')), ...classes.map((c) => h('th', '', t(CLASSES[c].name))), h('th', '', t('Time trial')));
    table.append(head);
    let any = false;
    for (const tr of TRACKS) {
      const r = h('tr');
      r.append(h('th', '', t(tr.name)));
      for (const c of classes) {
        const rec = recordOf(tr.id, c), td = h('td');
        if (rec.race || rec.lap) {
          any = true;
          td.append(h('b', '', rec.race ? clockText(rec.race) : '–'), h('span', '', rec.lap ? t('lap {t}', { t: clockText(rec.lap) }) : ''));
        } else td.append(h('span', 'none', '–'));
        r.append(td);
      }
      // the time trial: your best and its medal
      const tt = trialBest(tr.id), td = h('td'), m = tt ? medalFor(tr.id, tt.time) : null;
      if (tt) { any = true; td.append(h('b', '', clockText(tt.time)), h('span', '', m ? t('{m} medal', { m: t(MEDAL_NAME[m]) }) : '')); }
      else td.append(h('span', 'none', '–'));
      r.append(td);
      table.append(r);
    }
    p.append(table);
    if (!any) p.append(h('p', 'rc-wait', t('Nothing yet. Finish a race and your times land here.')));
    const acts = h('div', 'rc-acts');
    acts.append(button(t('Back'), 'dim rc-go', () => goPage('title')));
    p.append(acts);
    menuSheet.replaceChildren(p);
    if (!touch) (p.querySelector('.rc-go') as HTMLElement | null)?.focus();
  }

  /** Seven rivals (The Nine only at Ace, and always there), a different field each race. Their skills spread over the
   *  class's range, weakest at the front of the grid; the cup rival lines up last, beside you, and is the sharpest. */
  function lineUp(): { entries: Entry[]; rival: number } {
    const C = CLASSES[cls], n = RACE.seats - 1;
    let s = seed;
    const next = (k: number): number => { s = (s * 1103515245 + 12345) >>> 0; return s % k; };
    const pool = RIVALS.filter((x) => !x.ace);
    const pick: RivalDef[] = cls === 'ace' || cls === 'mirror' ? RIVALS.filter((x) => x.ace) : [];
    while (pick.length < n && pool.length) pick.push(pool.splice(next(pool.length), 1)[0]!);
    const cup = pick.splice(next(pick.length), 1)[0]!;
    const field = pick.map((x, k) => ({ ship: x.ship, bot: true, skill: C.skills[0] + (C.skills[1] - C.skills[0]) * (k / Math.max(1, n - 1)), rival: x.id }));
    const entries: Entry[] = [{ ship, bot: false }, ...field, { ship: cup.ship, bot: true, skill: C.skills[1], rival: cup.id }];
    return { entries, rival: entries.length - 1 };
  }

  /** The way into a race from a card: the loading picture first, then the race is built behind it (two frames on, so
   *  the picture is on screen while the build holds the page). */
  function launch(): void {
    const id = cup ? nextTrack(cup) ?? trackId : trackId;
    const cupOf = CUPS.find((c) => c.tracks.includes(id))?.id ?? 'dock';
    menuSheet.hidden = overSheet.hidden = pauseSheet.hidden = true;
    ctlCard.show(null);
    setBack(`load-${cupOf}`);
    const kick = cup ? t('{cup} · race {n} of {of}', { cup: cupName(cup.cup), n: cup.done + 1, of: cupTracks(cup).length }) : trial ? t('Time trial') : t('Quick race');
    loadEl.replaceChildren(h('span', 'kick', kick), h('b', '', t(trackDef(id).name)), h('span', 'sub', t('Getting the engines warm…')));
    loadEl.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => begin()));
  }

  function begin(): void {
    telemetry.mark('launch');
    // in a cup: its field and rival every race, on its next track
    if (cup) { trackId = nextTrack(cup) ?? trackId; seed = cup.seed + cup.done; }
    const up = cup ? { entries: cup.entries, rival: cup.rival } : lineUp();
    world = trial ? trialWorld(trackId, ship) : new RaceWorld(trackId, up.entries, seed, undefined, undefined, { cls: cup ? cup.cls : cls, rival: up.rival, hunt: 0 });
    me = 0;
    view?.dispose();
    view = newView(world);
    view.paint(me, paintOf(ship));
    sound.restart(); sound.ship(ship);
    ghost = trial ? pickGhost() : null;
    view.setGhost(ghost?.world ?? null);
    tape = []; trialTape = []; trialKept = false; trialNew = false;
    document.documentElement.classList.toggle('rc-trial', trial);
    map.setTrack(world.track);
    homeAt = -1; sinceHome = -1; overAt = -1;
    lastPlace = 0; wrongT = 0;
    recorded = false; overRec = ''; cupGot = [];
    show('race');
    fit();
    view.render(0, 0); view.snap();
    // the rest of the race's shaders link behind the lights, not mid-race
    view.warm().catch(() => {});
    telemetry.mark('ready');
    input.reset();
    const sub = cup ? t('Race {n} of {of} · {cup}', { n: cup.done + 1, of: cupTracks(cup).length, cup: cupName(cup.cup) })
      : trial ? (ghost ? t('Time trial · against {who}', { who: ghostWho }) : t('Time trial')) : t('Three laps');
    say(t(world.track.def.name), sub, RACE.count - 0.6);
  }


  // ── online: a room for two (sim/race/room.ts) over the Duel's rollback and rooms ──
  let link: RaceLink | null = null;
  let rb: Rollback<RaceRoom> | null = null;
  let roomId = '';
  /** Messages that come before the hand-over: played into the rollback once it's here. */
  let early: NetMsg[] | null = null;
  let mySeat = 0;
  /** This pilot's lobby: ready, and (the host) the track and bots asked for (undefined: as the room has them). */
  let lobbyReady = false;
  let wantTrack: TrackId | undefined;
  let wantBots: number | undefined;
  /** The room's race this device shows: a new one is noticed from the state (a rewind can take a start back). */
  let shownRace = -1;
  let steps = 0, waited = 0;
  /** The race on screen: the room's online, else the one on this device. */
  const cur = (): RaceWorld | null => (rb ? rb.world.race : world);
  const racingHere = (): boolean => !rb || !!rb.world.state.seats[mySeat]?.racing;
  /** Who a racer is, on the cards: you, your friend (the other pilot online), or their ship. */
  const who = (i: number, r: Racer): string => (i === me && racingHere() ? t('You') : rb && i < ROOM_SEATS && !r.bot ? (i === mySeat ? t('You') : pal()) : r.rival ? t(rivalDef(r.rival)?.name ?? '') : shipName(r.ship));
  /** A Play now room (quick1 to quick8) holds whoever else pressed Play now: a rival, not a friend. */
  const quick = (): boolean => /^quick\d+$/.test(roomId);
  const pal = (): string => (quick() ? t('Your rival') : t('Your friend'));
  const palLow = (): string => (quick() ? t('your rival') : t('your friend'));
  /** Came in from the title's Online screen: leaving goes back there. */
  const fromOnline = params.has('online');
  /** Play now: looking for a room someone is waiting in. */
  let finding = false;

  /** Lets go of the room's link (its own 'dead' is not a lost connection). */
  function dropLink(): void { const l = link; link = null; l?.leave(); }

  function enterRoom(id: string): void {
    dropLink();
    rb = null; early = null; roomId = id;
    lobbyReady = false; wantTrack = undefined; wantBots = undefined; shownRace = -1;
    history.replaceState(null, '', `?race&r=${id}${fromOnline ? '&online' : ''}`);
    link = new RaceLink(id, onRoom, onLink);
    drawLobby();
    show('lobby');
  }

  function leaveRoom(): void {
    dropLink();
    rb = null; early = null; roomId = '';
    loop.paused = false;
    setNet('');
    if (fromOnline) { location.search = '?online'; return; }
    history.replaceState(null, '', '?race');
    drawMenu();
    show('menu');
  }

  /** Play now: the Play now room someone is waiting in, else an empty one, else a room of your own. Each room says how
   *  many are in it (a plain GET); they hold two each. */
  async function findRace(): Promise<void> {
    finding = true; roomId = '';
    drawLobby();
    show('lobby');
    const ids = Array.from({ length: ROOM.quick }, (_, k) => `quick${k + 1}`);
    const inside = await Promise.all(ids.map(async (id) => {
      try {
        const r = await fetch(`/api/race/room/${id}`, { cache: 'no-store' });
        const j = (await r.json()) as { pilots?: unknown };
        return r.ok && typeof j.pilots === 'number' ? j.pilots : ROOM_SEATS;
      } catch { return ROOM_SEATS; }
    }));
    finding = false;
    if (screen !== 'lobby' || roomId) return;
    const waiting = inside.indexOf(1), empty = inside.indexOf(0);
    enterRoom(waiting >= 0 ? ids[waiting]! : empty >= 0 ? ids[empty]! : newBattleId());
  }

  function onLink(s: LinkState): void {
    if (s === 'dead' && link) {
      const wasIn = !!rb;
      link = null;
      leaveRoom();
      pop(wasIn ? t('Connection lost · the room couldn’t be reached again') : t('Couldn’t reach the room · try again in a moment'), 4);
      return;
    }
    setNet(s === 'lost' ? t('Connection lost · reconnecting') : '');
  }

  function onRoom(m: RoomMsg): void {
    if (import.meta.env.DEV && m.t !== 'in' && m.t !== 'sum') console.info('[room]', m.t, JSON.stringify(m).slice(0, 120));
    switch (m.t) {
      case 'in': case 'sum': case 'join':
        if (m.t === 'join' && m.seat === mySeat && !rb) { early = []; return; }
        if (early) early.push(m as NetMsg); else rb?.receive(m as NetMsg);
        return;
      case 'seat':
        mySeat = m.seat;
        // back in a seat this tab held before it reloaded: its race is gone from here, so come in afresh
        if (m.state === 'in' && !rb && link) { const old = link; link = null; old.leave(); link = new RaceLink(old.id, onRoom, onLink); }
        return;
      case 'full': link = null; leaveRoom(); pop(t('That room is full · start your own'), 4); return;
      case 'start': startRoom(m.seed, m.ships as Array<DuelShipId | null>); return;
      case 'snapreq': if (rb) link?.send({ t: 'snap', to: m.to, data: rb.handover() }); return;
      case 'snap': joinRoom(m.data); return;
      case 'dropped': link = null; leaveRoom(); pop(t('Dropped from the room · your device went quiet for a few seconds'), 4); return;
    }
  }

  /** The room this device plays: the host's track to begin with and four bots. */
  const roomOf = (sd: number, ships: ReadonlyArray<DuelShipId | null>, state?: RoomState): RaceRoom => new RaceRoom(sd, ships, state, { track: trackId, bots: ROOM.botsAtFirst });

  /** The first one in: a fresh room, in the lobby. */
  function startRoom(sd: number, ships: Array<DuelShipId | null>): void {
    if (!link || link.seat === null) return;
    mySeat = link.seat; early = null;
    rb = new Rollback<RaceRoom>(sd, ships, mySeat, (m) => link?.send(m), { world: roomOf });
    steps = 0; waited = 0;
    drawLobby();
  }

  /** The second one in: handed the room by the first, wherever it is (a race under way is watched). */
  function joinRoom(data: string): void {
    if (!link || link.seat === null) return;
    mySeat = link.seat;
    rb = new Rollback<RaceRoom>(0, [], mySeat, (m) => link?.send(m), { world: roomOf }, data);
    for (const m of early ?? []) rb.receive(m);
    early = null;
    rb.catchUp();
    steps = 0; waited = 0;
    drawLobby();
    sync();
  }

  /** Shares the room's link: the phone's share sheet where there is one, else the clipboard. */
  function share(): void {
    const url = roomLink(roomId);
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share && touch) { void nav.share({ title: t('Wayward · Race'), text: t('Race me'), url }).catch(() => undefined); return; }
    void navigator.clipboard?.writeText(url).then(() => pop(t('Link copied · send it to a friend')), () => pop(url, 6));
  }

  /** In a race you're watching: the other pilot, or whoever leads. */
  function watched(room: RaceRoom): number {
    const race = room.race!.state;
    const other = room.state.seats.findIndex((x, i) => i !== mySeat && x?.racing);
    return other >= 0 && race.racers[other] ? other : race.order[0] ?? 0;
  }

  /** The screen follows the room's state: a race starting (or taken back by a rewind), whose ship to follow, the lobby. */
  function sync(): void {
    const room = rb?.world;
    if (!room) return;
    const st = room.state;
    if (st.phase === 'race' && room.race) {
      if (shownRace !== st.races || !view) beginOnline(room);
      const follow = st.seats[mySeat]?.racing ? mySeat : watched(room);
      view!.world = room.race;
      if (follow !== me) { me = follow; view!.me = follow; view!.snap(); }
    } else if (st.phase === 'lobby' && screen !== 'lobby' && screen !== 'menu') {
      shownRace = -1;
      lobbyReady = false; wantTrack = undefined; wantBots = undefined;
      drawLobby();
      show('lobby');
    } else if (screen === 'lobby' && lobbyKey() !== lobbySig) drawLobby();
  }

  function beginOnline(room: RaceRoom): void {
    const w = room.race!, t0 = performance.now();
    shownRace = room.state.races;
    lobbyReady = false; wantTrack = undefined; wantBots = undefined;
    me = room.state.seats[mySeat]?.racing ? mySeat : watched(room);
    telemetry.mark('launch');
    view?.dispose();
    view = newView(w);
    map.setTrack(w.track);
    homeAt = -1; sinceHome = -1; overAt = -1;
    lastPlace = 0; wrongT = 0;
    toastT = 0; toast.classList.remove('on');
    show('race');
    fit();
    view.render(0, 0); view.snap();
    // the rest of the race's shaders link behind the lights, not mid-race
    view.warm().catch(() => {});
    telemetry.mark('ready');
    input.reset();
    say(t(w.track.def.name), room.state.seats[mySeat]?.racing ? t('Three laps') : t('Watching · you race the next one'), RACE.count - 0.6);
    if (import.meta.env.DEV) console.info('[room] race view built in', Math.round(performance.now() - t0), 'ms');
  }

  function onlineControls(): DuelControls {
    const room = rb!.world, st = room.state, host = room.host === mySeat;
    if (st.phase === 'lobby') return lobbyControls(ship, lobbyReady || autopilot, host ? wantTrack : undefined, host ? wantBots : undefined);
    const w = room.race;
    if (!w || !st.seats[mySeat]?.racing) return raceToDuel(IDLE_RACE);
    return raceToDuel(localControls(w));
  }

  function stepOnline(): void {
    const r = rb!;
    steps++;
    // the clocks meet: the one ahead sits out a step now and then (never felt)
    const sitOut = (steps % 20 === 0 && r.shouldWait) || r.stalled;
    waited = r.stalled ? waited + 1 : 0;
    if (waited === 90 && link?.state === 'open') setNet(t('Waiting for {who}’s connection', { who: palLow() }));
    if (waited === 0 && netEl.textContent && link?.state === 'open') setNet('');
    if (sitOut) { r.flush(); return; }
    view?.remember();
    r.tick(onlineControls());
    sync();
    if (r.events.length) {
      const evs = r.events.slice();
      r.events.length = 0;
      if (view) view.hear(evs.filter((e): e is RaceEvent => !ROOM_ONLY.has(e.type)));
      hear(evs);
    }
  }

  // ── the lobby ──
  let lobbySig = '';
  /** Whether the card last drawn had the room in it (the one before only says it is opening). */
  let lobbyHadRoom = false;
  function lobbyKey(): string {
    const st = rb?.world.state;
    return JSON.stringify([!!rb, link?.state, st?.seats, st?.track, st?.bots, st && st.t >= 0 ? Math.ceil(st.t) : -1, st?.races, ship, lobbyReady, wantTrack, wantBots, mySeat]);
  }
  function stepRoomTrack(by: number): void {
    const st = rb?.world.state;
    if (!st) return;
    const i = TRACKS.findIndex((x) => x.id === (wantTrack ?? st.track));
    wantTrack = TRACKS[(Math.max(0, i) + by + TRACKS.length) % TRACKS.length]!.id;
    drawLobby();
  }
  function stepBots(by: number): void {
    const st = rb?.world.state;
    if (!st) return;
    const list = ROOM.bots as readonly number[], i = list.indexOf(wantBots ?? st.bots);
    wantBots = list[(Math.max(0, i) + by + list.length) % list.length]!;
    drawLobby();
  }
  function drawLobby(): void {
    lobbySig = lobbyKey();
    const room = rb?.world, st = room?.state;
    const p = panel(quick() || finding ? t('Play now') : t('Race a friend'), finding ? t('Looking for a race') : quick() ? t('Open race {n}', { n: roomId.slice(5) }) : t('Room {id}', { id: roomId.toUpperCase() }), '', 'panel rc-pick-p rc-lobby');
    const acts = h('div', 'rc-acts');
    if (!room || !st) {
      lobbyHadRoom = false;
      p.append(h('p', 'rc-wait', finding ? t('Looking for someone to race…') : link?.seat !== null && link?.seat !== undefined ? t('Joining the race…') : t('Opening the room…')));
      acts.append(button(t('Leave'), 'dim', () => leaveRoom()));
      p.append(acts);
      lobbySheet.replaceChildren(p);
      return;
    }
    const host = room.host === mySeat, mine = st.seats[mySeat];
    const otherAt = st.seats.findIndex((x, i) => x && i !== mySeat), other = otherAt >= 0 ? st.seats[otherAt]! : null;
    // who's here, and the score between you
    const pilots = h('div', 'rc-who');
    const row = (name: string, line: string, cls: string): HTMLDivElement => { const r = h('div', `rc-pilot ${cls}`); r.append(h('b', '', name), h('span', '', line)); return r; };
    pilots.append(row(t('You'), `${shipName(ship)} · ${lobbyReady ? t('Ready') : t('Picking a ship')}`, `me${lobbyReady ? ' ready' : ''}`));
    pilots.append(other ? row(pal(), `${shipName(other.ship)} · ${other.ready ? t('Ready') : t('Picking a ship')}`, `them${other.ready ? ' ready' : ''}`) : row(pal(), quick() ? t('Nobody yet · anyone who picks Play now joins you') : t('Not here yet · send them the link'), 'empty'));
    p.append(pilots);
    if (mine && other && st.races > 0) p.append(h('p', 'rc-score', t('Races won · you {a}, {who} {b}', { a: mine.won, b: other.won, who: palLow() })));
    // the last race, short
    if (st.last) {
      const list = h('ol', 'rc-final rc-last');
      const lead = st.last.rows[0];
      const short = matchMedia('(max-height: 520px)').matches;
      for (const r of st.last.rows) {
        if (short && r !== lead && (r.bot || r.seat >= ROOM_SEATS)) continue;
        const me2 = r.seat === mySeat && !r.bot;
        const name = !r.bot && r.seat < ROOM_SEATS ? (r.seat === mySeat ? t('You') : pal()) : shipName(r.ship);
        const li = h('li', me2 ? 'me' : '');
        li.append(h('b', '', ord(r.place)), h('span', '', name), h('span', 'n', ''), h('span', 'n', r.time >= 0 && lead && lead.time >= 0 ? (r === lead ? clockText(r.time) : `+${(r.time - lead.time).toFixed(1)}`) : t('Out of time')));
        list.append(li);
      }
      p.append(h('span', 'rc-ml', t('Last race · {track}', { track: t(trackDef(st.last.track).name) })), list);
    }
    // the track and the bots: the host's to choose
    const free = host && !lobbyReady;
    const tr = trackDef(host ? wantTrack ?? st.track : st.track);
    const trow = h('div', 'rc-car');
    const tp = button('‹', 'rc-arrow', () => stepRoomTrack(-1)), tn = button('›', 'rc-arrow', () => stepRoomTrack(1));
    tp.setAttribute('aria-label', t('Previous track')); tn.setAttribute('aria-label', t('Next track'));
    tp.disabled = tn.disabled = !free;
    const bots = host ? wantBots ?? st.bots : st.bots;
    const tc = h('div', 'rc-card');
    tc.append(h('span', 'rc-ml', host ? t('Track · you choose') : t('Track · {who} chooses', { who: palLow() })), h('b', 'rc-name', t(tr.name)), h('span', 'rc-sub', host ? t(tr.where) : [t(tr.where), bots ? t('{n} bots', { n: bots }) : t('No bots')].join(' · ')));
    trow.append(tp, tc, tn);
    const brow = h('div', 'rc-car rc-small');
    const bp = button('‹', 'rc-arrow', () => stepBots(-1)), bn = button('›', 'rc-arrow', () => stepBots(1));
    bp.setAttribute('aria-label', t('Fewer bots')); bn.setAttribute('aria-label', t('More bots'));
    bp.disabled = bn.disabled = !free;
    const bc = h('div', 'rc-card');
    bc.append(h('span', 'rc-ml', t('Bots')), h('b', 'rc-name', bots ? t('{n} bots', { n: bots }) : t('Just you two')));
    brow.append(bp, bc, bn);
    // your ship
    const d = duelShip(ship);
    const srow = h('div', 'rc-car');
    const sp = button('‹', 'rc-arrow', () => stepShip(-1)), sn = button('›', 'rc-arrow', () => stepShip(1));
    sp.setAttribute('aria-label', t('Previous ship')); sn.setAttribute('aria-label', t('Next ship'));
    sp.disabled = sn.disabled = lobbyReady;
    const sc = h('div', 'rc-card');
    sc.append(h('span', 'rc-ml', t('Your ship')), h('b', 'rc-name', t(d.name)), h('span', 'rc-sub', t(ARMIES[d.army].name)));
    srow.append(sp, sc, sn);
    if (host) p.append(trow, brow, srow); else p.append(trow, srow);
    // what happens next
    const left = st.t >= 0 ? Math.ceil(st.t) : 0;
    p.append(h('p', 'rc-wait', !other ? (quick() ? t('Race now, or wait for a rival. Anyone who joins races the next one.') : t('Send your friend the link. Race now and they join the next race.'))
      : lobbyReady && !other.ready ? t('Waiting for {who} · starting in {n} s', { n: left, who: palLow() })
      : !lobbyReady && other.ready ? t('{who} is ready · starting in {n} s', { n: left, who: pal() })
      : t('The race starts when you’re both ready.')));
    acts.append(
      button(!other ? t('Race now') : lobbyReady ? t('Not ready') : t('Ready'), `${lobbyReady ? '' : 'ochre '}rc-go`, () => { lobbyReady = !lobbyReady; drawLobby(); }),
      button(t('Share link'), '', () => share()),
      button(t('Leave'), 'dim', () => leaveRoom()),
    );
    p.append(acts);
    if (touch) p.append(ctlList(ctls(), t('Controls'), true));
    const at = lobbyHadRoom && lobbySheet.contains(document.activeElement) ? (document.activeElement as HTMLElement).getAttribute('aria-label') ?? (document.activeElement as HTMLElement).textContent : 'go';
    lobbyHadRoom = true;
    lobbySheet.replaceChildren(p);
    const back = [...p.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === at || (!b.getAttribute('aria-label') && b.textContent === at));
    if (!touch) ((back && !back.disabled ? back : p.querySelector('.rc-go')) as HTMLElement | null)?.focus();
  }

  // ── the race's events, as the HUD tells them ──
  let lastPlace = 0;
  let wrongT = 0;
  function hear(events: readonly RoomEvent[]): void {
    const w = cur();
    if (w && screen === 'race' && racingHere()) sound.hear(events, w.state, me);
    for (const e of events) {
      if (e.type === 'join' && e.p !== mySeat) { pop(quick() ? t('A rival is here') : t('Your friend is here')); continue; }
      if (e.type === 'leave' && e.p !== mySeat) { pop(screen === 'lobby' ? t('{who} left the room', { who: pal() }) : t('{who} left · a bot flies their ship', { who: pal() }), 3.2); continue; }
      if (!w || e.type === 'start' || e.type === 'lobby') continue;
      if (e.type === 'go') say(t('Go'), '', 1.2, 'teal');
      else if (e.type === 'startBoost' && e.p === me) say(t('Go'), t('Perfect start'), 1.4, 'teal');
      else if (e.type === 'stall' && e.p === me) say(t('Stalled'), t('Too early on the throttle'), 1.6, 'caution');
      else if (e.type === 'lap' && e.p === me) {
        const lapLine = t(e.best ? 'Last lap {t} · best' : 'Last lap {t}', { t: clockText(e.time) }), vs = trial ? onGhost(e.lap - 1, w.state.clock) : '';
        say(e.lap === RACE.laps ? t('Final lap') : t('Lap {n}', { n: e.lap }), vs ? `${lapLine} · ${vs}` : lapLine, e.lap === RACE.laps ? 3 : 2.4, e.lap === RACE.laps ? 'ochre banner' : '');
      }
      else if (e.type === 'final' && e.p !== me && (w.state.racers[me]?.lap ?? 0) < RACE.laps) say(t('Final lap'), t('The leader is on it'), 2, 'ochre');
      else if (!racingHere()) continue;
      else if (e.type === 'finish' && e.p === me) home(e.place, e.time);
      else if (e.type === 'tow' && e.p === me) say(t('Marshal'), t('Towing you back to the lane'), 1.6, 'caution');
      else if (e.type === 'hit' && e.p === me) say(e.item === 'web' ? t('Webbed') : t('Spun out'), t(e.item === 'mine' ? 'You hit a mine' : e.item === 'seeker' ? 'A seeker caught you' : e.item === 'bolt' ? 'A bolt caught you' : e.item === 'fence' ? 'The fence got you' : e.item === 'door' ? 'A door shut on you' : e.item === 'freighter' ? 'A freighter clipped you' : e.item === 'blast' ? 'A blast caught you' : 'Caught in a web'), 1.6, 'caution');
      else if (e.type === 'hit' && e.by === me) say(t('Got them'), t('{ship} spun out', { ship: who(e.p, w.state.racers[e.p]!) }), 1.3, 'teal');
      else if (e.type === 'blocked' && e.p === me) say(t('Shield'), t('It took the hit'), 1.4, 'teal');
      else if (e.type === 'guard' && e.p === me) say(t('Mine'), t('It took the seeker'), 1.4, 'teal');
      else if (e.type === 'lock' && e.p === me) say(t('Seeker'), t('Coming for you'), 1.6, 'caution');
      else if (e.type === 'use' && e.item === 'overdrive' && e.p === me) say(t('Overdrive'), t('Nothing can touch you'), 1.4, 'teal');
    }
  }

  /** This pilot is home: the note now, the card a moment later. Online it is read from the state too, as a rewind can
   *  bring the finish in a step played again (whose events aren't shown twice). */
  function home(place: number, time: number): void {
    if (homeAt >= 0) return;
    homeAt = time;
    sinceHome = 0;
    // where the governor settled is kept for the next race, and this race's frames go to the reports as they are
    quality.keep();
    telemetry.cut();
    if (trial) {
      // the presses up to the line are the run's ghost
      trialTape = tape.slice();
      const vs = onGhost(RACE.laps, time);
      say(clockText(time), vs ? `${t('Finished')} · ${vs}` : t('Finished'), 3, 'teal');
      return;
    }
    say(ord(place), t('Finished · {t}', { t: clockText(time) }), 3, place === 1 ? 'ochre' : 'teal');
  }

  /** One step of the wait between this pilot's finish and the card: true when the card is due. */
  function overClock(): boolean {
    if (sinceHome < 0 || overAt >= 0 || ++sinceHome < RACE.overAfter / RACE_STEP) return false;
    overAt = homeAt;
    return true;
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
    // a phone's item button: on show from the pod on, ticking through the items, lit and tappable once it lands
    itemReady = ready;
    touchEl.classList.toggle('rc-has-item', state !== 'empty');
    touchEl.classList.toggle('rc-item-ready', ready);
    itemB.classList.toggle('on', ready);
    if (!ready && touchItem) press(thumbs[0]!, false);
    if (id !== shown) {
      shown = id;
      slotIcon.innerHTML = id ? itemIcon(id) : '';
      itemB.querySelector('.rc-ib')!.innerHTML = id ? itemIcon(id) : '';
    }
    // a boost cell in threes says how many are left
    const more = ready && mine.uses > 1 ? ` ×${mine.uses}` : '';
    const name = ready ? t(ITEMS[mine.item as ItemId].name) : '';
    slotName.textContent = name ? name + more : '';
    itemName.textContent = name ? name + more : '';
    itemB.setAttribute('aria-label', name || t('Item'));
  }

  function drawHud(dt: number): void {
    const w = cur(), v = view;
    if (!w || !v) return;
    const st = w.state, mine = st.racers[me];
    if (!mine) return;
    const watching = !racingHere();
    hud.classList.toggle('rc-watching', watching);
    document.documentElement.classList.toggle('rc-watch', watching);
    watchEl.textContent = watching ? t('Watching {who} · you race the next one', { who: who(me, mine) }) : '';
    const n = st.racers.filter(Boolean).length;
    placeEl.textContent = ord(mine.place);
    ofEl.textContent = t('of {n}', { n });
    if (mine.place !== lastPlace) { placeEl.classList.remove('up'); if (lastPlace && mine.place < lastPlace) { void placeEl.offsetWidth; placeEl.classList.add('up'); } lastPlace = mine.place; }
    const lap = Math.max(1, Math.min(RACE.laps, mine.lap));
    lapEl.textContent = mine.finish >= 0 ? t('Finished') : lap === RACE.laps && mine.lap > 0 ? t('Final lap') : t('Lap {n} of {m}', { n: lap, m: RACE.laps });
    lapEl.classList.toggle('final', mine.finish < 0 && lap === RACE.laps && mine.lap > 0);
    slotKey.textContent = padUi() ? 'X' : t('Space');
    timeEl.textContent = clockText(mine.finish >= 0 ? mine.finish : st.clock);
    (tankM.firstElementChild as HTMLElement).style.transform = `scaleX(${mine.tank})`;
    tankM.classList.toggle('on', mine.boosting);
    tankM.classList.toggle('full', mine.tank > 0.99);
    // the tank rides under the ship: her middle on screen, down by her size there
    const dr = duelShip(mine.ship).r, at = v.project(mine.s.x, mine.s.z, 0, mine.i);
    const side = v.project(mine.s.x + Math.sin(mine.s.heading) * dr, mine.s.z + Math.cos(mine.s.heading) * dr, 0, mine.i);
    const px = Math.hypot(side.x - at.x, side.y - at.y);
    tank.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y + px * 1.2 + 10)}px)`;
    tank.classList.toggle('off', !at.ahead || v.behind);
    lockEl.classList.toggle('on', st.items.seekers.some((k) => k.to === me));
    behindEl.classList.toggle('on', v.behind);
    const rv = st.rival >= 0 && st.rival !== me ? st.racers[st.rival] : null;
    let seen = false;
    if (rv && !watching && rv.finish < 0) {
      const rr = duelShip(rv.ship).r, rp = v.project(rv.s.x, rv.s.z, rr + 0.5, rv.i), R = v.rect();
      seen = rp.ahead && Math.hypot(rv.s.x - mine.s.x, rv.s.z - mine.s.z) < 260 && rp.x > 40 && rp.x < R.w - 40 && rp.y > 40 && rp.y < R.h - 40;
      if (seen) rivalEl.style.transform = `translate(${Math.round(rp.x)}px, ${Math.round(rp.y)}px)`;
      rivalName.textContent = rv.rival ? t(rivalDef(rv.rival)?.name ?? '') : '';
    }
    rivalEl.classList.toggle('on', seen);
    const k = mine.drift !== 0 ? stage(mine.charge) : -1;
    driftEl.className = `rc-drift${k >= 0 ? ' on' : ''}${k >= 1 ? ' s1' : ''}${k >= 2 ? ' s2' : ''}${k >= 3 ? ' s3' : ''}`;
    // the lights: three gold, then all teal at the go
    const count = st.phase === 'count';
    lights.classList.toggle('on', count || st.clock < 0.8);
    const lit = count ? Math.min(3, Math.floor((RACE.count - st.t) / (RACE.count / 3.2))) : 3;
    lights.classList.toggle('go', !count);
    // the controls stay up on the lights, and go as the race does
    if (screen === 'race') ctlCard.show(count && !watching ? ctls() : null);
    [...lights.children].forEach((el, j) => el.classList.toggle('lit', j < lit));
    // wrong way: the nose more than a quarter turn off the lane's way, at speed, for a moment
    const tr = w.track, i = mine.i;
    const hx = Math.cos(mine.s.heading), hz = -Math.sin(mine.s.heading);
    const dot = hx * tr.tx[i]! + hz * tr.tz[i]!;
    wrongT = !watching && st.phase === 'race' && mine.finish < 0 && mine.tow === 0 && mine.spin === 0 && dot < -0.2 ? wrongT + dt : 0;
    if (wrongT > 1.2 && noteT <= 0.3) say(t('Wrong way'), t('Turn round'), 0.6, 'caution');
    // the racer just ahead, when it is off the screen: a thin steel-blue mark at the edge
    const aheadSeat = mine.place > 1 ? st.order[mine.place - 2] : undefined;
    const q = aheadSeat !== undefined ? st.racers[aheadSeat] : null;
    if (q && mine.finish < 0) {
      const p = v.project(q.s.x, q.s.z, 0, q.i), r = v.rect();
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
    const w = cur();
    if (!w) return;
    if (trial && !rb) { drawTrialOver(w); return; }
    // a cup counts every place: the rest of the field flies home behind the card (a second or so of steps, unseen)
    if (cup && !rb && !cupGot.length) {
      // (the race closes as you finish, but the clock runs on and the others still finish on their own times)
      const out = (): boolean => w.state.racers.some((r) => !!r && r.finish < 0);
      for (let k = 0; k < 60 * 90 && out(); k++) { w.step(w.state.racers.map(() => null)); w.events.length = 0; }
      cupGot = addRace(cup, placesOf(w.state));
      if (openTrack(save, w.track.def.id)) keep();
    }
    const st = w.state, mine = st.racers[me]!;
    const name = who;
    const won = mine.place === 1;
    const kick = cup ? t('{cup} · race {n} of {of}', { cup: cupName(cup.cup), n: cup.done, of: cupTracks(cup).length }) : t('{track} · three laps', { track: t(w.track.def.name) });
    const p = panel(kick, won ? t('You won') : t('{p} place', { p: ord(mine.place) }), cup ? t(w.track.def.name) : '', 'panel rc-over-p');
    const list = h('ol', 'rc-final');
    const leader = st.racers[st.order[0]!]!;
    st.order.forEach((seat) => {
      const r = st.racers[seat]!;
      const li = h('li', seat === me ? 'me' : seat === st.rival ? 'rival' : '');
      const gapText = r.finish >= 0 ? (r === leader ? clockText(r.finish) : `+${(r.finish - leader.finish).toFixed(1)}`) : t('Still racing');
      li.append(h('b', '', ord(r.place)), h('span', '', name(seat, r)), h('span', 'n', r.best ? t('Best {t}', { t: clockText(r.best) }) : ''), h('span', 'n', gapText));
      if (cup) li.append(h('span', 'n rc-pts', `+${cupGot[seat] ?? 0}`));
      list.append(li);
    });
    if (cup) list.classList.add('rc-cupf');
    p.append(list);
    // your records on this track at this class (only against the computer: online there is no class)
    if (!rb && mine.finish >= 0 && !recorded) {
      recorded = true;
      const was = noteRecord(save, w.track.def.id, cls, mine.best || null, mine.finish);
      keep();
      overRec = was.race ? t('A new best race here: {t}', { t: clockText(mine.finish) }) : was.lap ? t('New best lap on this track: {t}', { t: clockText(mine.best) }) : recordOf(w.track.def.id).lap ? t('Your best lap here is {t}', { t: clockText(recordOf(w.track.def.id).lap!) }) : '';
    }
    if (!rb && overRec) p.append(h('p', 'rc-wait', overRec));
    const acts = h('div', 'rc-acts');
    if (rb) {
      // online the room goes back to the lobby a few seconds after the race ends
      p.append(h('p', 'rc-wait', st.phase === 'done' ? t('Back to the room in a moment') : t('Back to the room when the race ends')));
      acts.append(button(t('Leave the room'), 'dim', () => leaveRoom()));
    } else if (cup) {
      acts.append(button(t('Standings'), 'ochre rc-go', () => drawStandings()), button(t('Leave the cup'), 'dim', () => { cup = null; goPage('title'); }));
    } else {
      acts.append(
        button(t('Race again'), 'ochre rc-go', () => { seed++; launch(); }),
        button(t('Next track'), '', () => { stepTrack(1); seed++; launch(); }),
        button(t('Change ship'), 'dim', () => goPage('quick')),
      );
    }
    p.append(acts);
    overSig = overKey();
    overSheet.replaceChildren(p);
    show('over');
    if (!touch) (overSheet.querySelector('.rc-go') as HTMLElement | null)?.focus();
  }

  /** A time trial's card: the time, the medal, each lap, how you stood on the ghost, and the run kept if it is your best. */
  function drawTrialOver(w: RaceWorld): void {
    const mine = w.state.racers[me]!, time = mine.finish, id = w.track.def.id;
    const was = trialBest(id);
    if (!trialKept && time > 0) {
      trialKept = true;
      trialNew = noteTrial(save, id, { time, laps: mine.laps.slice(0, RACE.laps), ship, ghost: encodeGhost(trialTape) });
      trialOpened = trialNew ? openNew(save) : [];
      if (trialNew) keep();
    }
    const m = medalFor(id, time), mt = medalTimes(id);
    const p = panel(t('Time trial · {track}', { track: t(w.track.def.name) }), clockText(time), '', 'panel rc-over-p rc-trial-p');
    const list = h('ol', 'rc-laps');
    const fastest = Math.min(...mine.laps.slice(0, RACE.laps));
    mine.laps.slice(0, RACE.laps).forEach((x, k) => {
      const li = h('li', x === fastest ? 'me' : '');
      li.append(h('b', '', t('Lap {n}', { n: k + 1 })), h('span', 'n', clockText(x)), h('span', '', onGhost(k + 1, clockAt(time, mine.laps.slice(0, RACE.laps), k + 1))));
      list.append(li);
    });
    p.append(list);
    // the medal, and how far off the next one
    const next = m === 'gold' ? t('Gold medal.') : m === 'silver' ? t('Silver medal. Gold is {t}: {d} to find.', { t: clockText(mt.gold), d: (time - mt.gold).toFixed(1) })
      : m === 'bronze' ? t('Bronze medal. Silver is {t}: {d} to find.', { t: clockText(mt.silver), d: (time - mt.silver).toFixed(1) })
      : t('No medal this time. Bronze is {t}: {d} to find.', { t: clockText(mt.bronze), d: (time - mt.bronze).toFixed(1) });
    const kept = trialNew ? (was ? t('A new best, {d} quicker: it flies as your ghost next time.', { d: (was.time - time).toFixed(1) }) : t('Your first run here: it flies as your ghost next time.'))
      : was ? t('Your best here is {t}.', { t: clockText(was.time) }) : '';
    for (const line of [next, kept].filter(Boolean)) p.append(h('p', 'rc-wait', line));
    const got = newLine(trialOpened);
    if (got) p.append(got);
    p.append(h('p', 'rc-wait rc-medals', t('Gold {g} · Silver {s} · Bronze {b}', { g: clockText(mt.gold), s: clockText(mt.silver), b: clockText(mt.bronze) })));
    const acts = h('div', 'rc-acts');
    acts.append(button(t('Race again'), 'ochre rc-go', () => startTrial()), button(t('Back'), 'dim', () => { trial = false; goPage('trial'); }));
    p.append(acts);
    overSig = overKey();
    overSheet.replaceChildren(p);
    show('over');
    if (!touch) (overSheet.querySelector('.rc-go') as HTMLElement | null)?.focus();
  }

  /** Points each seat took from the cup race just flown. */
  let cupGot: number[] = [];
  /** What the cup's end opened (kept for the podium, which can be drawn again). */
  let cupNew: UnlockId[] | null = null;

  /** The name of something opened, as the game says it. */
  function unlockName(id: UnlockId): string {
    const [kind, what] = id.split(':') as [string, string];
    if (kind === 'ship') return t(duelShip(what as DuelShipId).name);
    if (kind === 'class') return t('{c} class', { c: t(CLASSES[what as ClassId].name) });
    if (kind === 'cup') return t(cupDef(what as CupId)?.name ?? '');
    if (kind === 'paint') return t('{p} paint', { p: t(PAINTS.find((x) => x.id === what)?.name ?? '') });
    return t(trackDef(what as TrackId).name);
  }
  /** "New" and what a result just opened (cups not in the game yet, and the tracks a cup opens, go unsaid). */
  function newLine(ids: readonly UnlockId[]): HTMLElement | null {
    const said = ids.filter((id) => !id.startsWith('track:') && (!id.startsWith('cup:') || !!cupDef(id.slice(4) as CupId)));
    if (!said.length) return null;
    const line = h('p', 'rc-new');
    line.append(h('b', '', t('New')), ...said.map((id) => h('span', '', unlockName(id))));
    return line;
  }

  /** The cup table after a race: everyone by points (what they just took beside it), then the next track or the podium. */
  function drawStandings(): void {
    const w = cur();
    if (!cup || !w) return;
    const order = standings(cup), mineAt = standing(cup, me), last = cupOver(cup);
    const p = panel(t('{cup} · after race {n} of {of}', { cup: cupName(cup.cup), n: cup.done, of: cupTracks(cup).length }), t('You stand {p}', { p: ord(mineAt) }), '', 'panel rc-over-p');
    const list = h('ol', 'rc-final rc-table');
    order.forEach((seat, k) => {
      const r = w.state.racers[seat]!;
      const li = h('li', seat === me ? 'me' : seat === cup!.rival ? 'rival' : '');
      li.append(h('b', '', ord(k + 1)), h('span', '', `${who(seat, r)}${seat === cup!.rival ? ` · ${t('your rival')}` : ''}`), h('span', 'n rc-pts', `+${cupGot[seat] ?? 0}`), h('span', 'n', t('{n} pts', { n: cup!.points[seat]! })));
      list.append(li);
    });
    p.append(list);
    const next = nextTrack(cup);
    if (next) p.append(h('p', 'rc-wait', t('Next: {track}', { track: t(trackDef(next).name) })));
    const acts = h('div', 'rc-acts');
    if (last) acts.append(button(t('To the podium'), 'ochre rc-go', () => drawPodium()));
    else acts.append(button(t('Next race'), 'ochre rc-go', () => launch()), button(t('Leave the cup'), 'dim', () => { cup = null; goPage('title'); }));
    p.append(acts);
    overSheet.replaceChildren(p);
    setBack('results');
    if (!touch) (overSheet.querySelector('.rc-go') as HTMLElement | null)?.focus();
  }

  /** The cup's end: the top three on the podium, fireworks, then your trophy and the star if you beat your rival. */
  function drawPodium(): void {
    const w = cur();
    if (!cup || !w) return;
    const c = cup, order = standings(c), mineAt = standing(c, me), trophy = trophyFor(mineAt), star = !!trophy && beatRival(c, me);
    const p = panel(t('{cup} · {cls}', { cup: cupName(c.cup), cls: t(CLASSES[c.cls].name) }), trophy ? t('{t} trophy', { t: t(TROPHY_NAME[trophy]) }) : t('You finished {p}', { p: ord(mineAt) }), '', 'panel rc-over-p rc-podium-p');
    const cupPic = trophy ? pic(`trophy-${trophy}`, 'rc-trophy') : null;
    if (cupPic) p.prepend(cupPic);
    const stand = h('div', 'rc-podium');
    for (const k of [1, 0, 2]) {
      const seat = order[k];
      if (seat === undefined) continue;
      const r = w.state.racers[seat]!, col = h('div', `rc-step s${k + 1}${seat === me ? ' me' : ''}`);
      col.append(h('span', 'rc-step-n', who(seat, r)), h('span', 'rc-step-p', t('{n} pts', { n: c.points[seat]! })), h('b', '', String(k + 1)));
      stand.append(col);
    }
    p.append(stand);
    const rival = c.rival >= 0 ? w.state.racers[c.rival] : null;
    const rivalName = rival?.rival ? t(rivalDef(rival.rival)?.name ?? '') : t('your rival');
    p.append(h('p', 'rc-wait', trophy
      ? (star ? t('And you beat {r} across the cup: a star for the trophy.', { r: rivalName }) : t('{r} finished ahead of you across the cup. Beat them for a star.', { r: rivalName }))
      : t('The top three take a trophy. Have another go, or try Cadet.')));
    if (noteCup(save, c.cup, c.cls, trophy, star)) keep();
    if (!cupNew) { cupNew = openNew(save); if (cupNew.length) keep(); }
    const got = newLine(cupNew);
    if (got) p.append(got);
    if (trophy) view?.celebrate();
    const acts = h('div', 'rc-acts');
    acts.append(
      button(t('Race this cup again'), 'ochre rc-go', () => { cupId = c.cup; startCup(); }),
      button(t('Back to the Race title'), 'dim', () => { cup = null; goPage('title'); }),
    );
    p.append(acts);
    overSheet.replaceChildren(p);
    setBack('results');
    if (!touch) (overSheet.querySelector('.rc-go') as HTMLElement | null)?.focus();
  }

  /** The finish card online is drawn again as the others come home. */
  let overSig = '';
  /** This race's records are kept (once), and what the card says about them. */
  let recorded = false, overRec = '';
  function overKey(): string { const w = cur(); return w ? JSON.stringify([w.state.phase, w.state.order, w.state.racers.map((r) => r?.finish)]) : ''; }

  /** The pause card's settings, each a button that says what it is and whether it is on. */
  function options(): HTMLElement {
    const box = h('div', 'rc-opts');
    const opt = (label: string, note: string, get: () => boolean, set: (v: boolean) => void): HTMLButtonElement => {
      const b = button('', 'rc-opt', () => { set(!get()); paint(); openPause(true); (pauseSheet.querySelector(`[data-opt="${label}"]`) as HTMLElement | null)?.focus(); });
      b.dataset.opt = label;
      const paint = (): void => {
        b.replaceChildren(h('span', 'rc-opt-l', label), h('span', 'rc-opt-n', note), h('b', 'rc-opt-v', get() ? t('On') : t('Off')));
        b.setAttribute('aria-pressed', String(get()));
      };
      paint();
      return b;
    };
    box.append(
      opt(t('Steering help'), t('Keeps you off the rails'), steerHelp, (v) => { S.help = v; keep(); }),
      opt(t('Hold to accelerate'), touch ? t('Push the stick to go') : t('{key} or RT to go', { key: caps().accel }), () => S.hold, (v) => { S.hold = v; keep(); }),
      opt(t('Sound'), t('Engines, boosts and items'), () => S.sound !== 'off', (v) => { S.sound = v ? 'on' : 'off'; keep(); sound.set(S.sound, S.music); }),
      opt(t('Music'), t('The race theme'), () => S.music !== 'off', (v) => { S.music = v ? 'on' : 'off'; keep(); sound.set(S.sound, S.music); }),
    );
    return box;
  }

  let pausedAt = 0;
  function openPause(on: boolean): void {
    if (screen !== 'race') return;
    if (on && !paused) pausedAt = performance.now();
    if (on) { letGoThumbs(); itemTap = false; }
    paused = on;
    sound.pause(on);
    if (!on) quality.hold(RESUME_GRACE);
    // online the race goes on without you: the card is only a way out
    loop.paused = on && !rb;
    pauseSheet.hidden = !on;
    if (!on) return;
    const p = panel(t('Race'), rb ? t('The race goes on') : t('Paused'), '', 'panel rc-over-p');
    const acts = h('div', 'rc-acts');
    if (rb) acts.append(button(t('Carry on'), 'ochre rc-go', () => openPause(false)), button(t('Leave the room'), 'dim', () => { openPause(false); leaveRoom(); }));
    else acts.append(
      button(t('Carry on'), 'ochre rc-go', () => openPause(false)),
      button(t('Restart'), '', () => { openPause(false); begin(); }),
      button(cup ? t('Leave the cup') : trial ? t('Leave the trial') : t('Leave the race'), 'dim', () => { openPause(false); loop.paused = false; const back: Page = cup ? 'title' : trial ? 'trial' : 'quick'; cup = null; trial = false; goPage(back); }),
    );
    // a short phone runs the controls on in a line, so the card's buttons stay in view
    p.append(options(), ctlList(ctls(), t('Controls'), touch && innerHeight <= 420), acts);
    pauseSheet.replaceChildren(p);
    if (!touch) (pauseSheet.querySelector('.rc-go') as HTMLElement | null)?.focus();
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
  window.addEventListener('keydown', (e) => {
    if (takeKey(e)) return;
    held.add(e.code);
    const arrows = (screen === 'menu' && picking()) || (screen === 'lobby' && rb && !lobbyReady && !(document.activeElement instanceof HTMLButtonElement && document.activeElement.classList.contains('rc-arrow')));
    if (arrows) { if (e.code === 'ArrowLeft') stepShip(-1); else if (e.code === 'ArrowRight') stepShip(1); }
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => { held.clear(); letGoThumbs(); if (screen === 'race' && !paused) openPause(true); });
  // phones: Drift (the game's roll button) and Boost beside it, both held, and the item button over Drift; no lasers,
  // torpedo or reverse in a race. Like the game's buttons (main.css) these take no events themselves: a listener ahead
  // of the touch layer finds the button under a thumb, with some slack, and keeps that finger from the stick.
  let touchDrift = false, touchBoost = false, touchItem = false, itemTap = false, itemReady = false;
  const touchEl = el('touch');
  const rollB = el('roll');
  rollB.append(h('b', 'rc-bl', t('Drift')));
  const boostB = document.createElement('button');
  boostB.type = 'button'; boostB.id = 'boost'; boostB.tabIndex = -1; boostB.setAttribute('aria-label', t('Boost'));
  boostB.append(h('b', '', t('Boost')));
  touchEl.append(boostB);
  // the item: the torpedo button, shown while a pod's item rolls and lit once it's yours, its name beside it
  const itemB = el('torp'), itemName = h('span', 'rc-ibn');
  itemB.append(h('span', 'rc-ib'), itemName);
  type Thumb = { b: HTMLElement; set: (v: boolean) => void };
  const thumbs: Thumb[] = [
    // a tap is kept until the next step reads it, so a quick one is never lost between steps
    { b: itemB, set: (v) => { touchItem = v && itemReady; if (touchItem) itemTap = true; } },
    { b: boostB, set: (v) => { touchBoost = v; } },
    { b: rollB, set: (v) => { touchDrift = v; } },
  ];
  const fingers = new Map<number, Thumb>();
  /** The shown button nearest a thumb at (x, y), within a thumb's slack of its edge. */
  function thumbAt(x: number, y: number): Thumb | null {
    let best: Thumb | null = null, bestD = THUMB_SLACK;
    for (const th of thumbs) {
      const r = th.b.getBoundingClientRect();
      if (!r.width) continue;
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (d < bestD) { best = th; bestD = d; }
    }
    return best;
  }
  function press(th: Thumb, on: boolean): void {
    th.set(on);
    th.b.classList.toggle('down', on);
  }
  function letGoThumbs(): void {
    fingers.clear();
    for (const th of thumbs) press(th, false);
  }
  window.addEventListener('pointerdown', (e) => {
    // only a finger on the touch layer itself: never one on a card or the pause button over it
    if (screen !== 'race' || paused || !(e.target instanceof Node) || !touchEl.contains(e.target)) return;
    const th = thumbAt(e.clientX, e.clientY);
    if (!th) return;
    e.preventDefault();
    e.stopPropagation();
    fingers.set(e.pointerId, th);
    press(th, true);
  }, { capture: true });
  const lift = (e: PointerEvent): void => {
    const th = fingers.get(e.pointerId);
    if (!th) return;
    fingers.delete(e.pointerId);
    if (![...fingers.values()].includes(th)) press(th, false);
  };
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);
  // whatever a system gesture swallowed: with the last finger up nothing is held
  for (const ev of ['touchend', 'touchcancel'] as const) window.addEventListener(ev, (e) => { if (e.touches.length === 0) letGoThumbs(); });

  // dev: ?race&bots drives your own ship with a bot (for screenshots and the online tests)
  let autopilot = import.meta.env.DEV && params.has('bots');
  function localControls(w: RaceWorld): RaceControls {
    const f = input.sample(), pad = readRacePad(), helpNow = steerHelp();
    if (paused) return IDLE_RACE;
    if (autopilot) return w.state.phase === 'count' ? { ...IDLE_RACE, thrust: w.state.t < 0.3 ? 1 : 0 } : raceBot(w.state, w.track, me);
    // the throttle is always open and the brake held shuts it; W, RT or the stick's push count on the lights (a flying
    // start), and all the time with "Hold to accelerate" on
    const K = save.keys;
    const brake = heldAny(K, 'brake', held) || pad.brake;
    const go = f.thrust > 0.3 || pad.accel > 0.3 || heldAny(K, 'accel', held);
    const thrust = w.state.phase === 'count' ? (go ? 1 : 0) : brake ? 0 : S.hold ? (go ? 1 : 0) : 1;
    const c: RaceControls = {
      // keys, the d-pad and the phone's stick (input/input.ts), with the pad's stick as an analogue steer
      turn: Math.max(-1, Math.min(1, f.turn + pad.stick)),
      thrust,
      drift: heldAny(K, 'drift', held) || touchDrift || pad.drift,
      boost: heldAny(K, 'boost', held) || touchBoost || pad.boost,
      // used on the press (the race counts the moment it goes down): Space, the item button, X
      item: heldAny(K, 'item', held) || touchItem || itemTap || pad.item,
      // held back as it goes (the brake, or the stick pulled back): a web or a bolt goes behind
      back: brake || f.thrust < -0.5 || input.stickBack(),
    };
    itemTap = false;
    const mine = w.state.racers[me];
    return helpNow && mine && w.state.phase === 'race' ? assist(w.track, mine, c) : c;
  }

  // ── a pad on the menus and the pause card: the d-pad or stick moves between the buttons, A presses, B goes back ──
  const nav = new PadNav();
  const padButtons = (): HTMLButtonElement[] =>
    [...ui.querySelectorAll<HTMLButtonElement>('.sheet:not([hidden]) button:not([disabled])')].filter((b) => b.offsetParent !== null);
  function moveFocus(dx: number, dy: number): void {
    const all = padButtons(), at = document.activeElement;
    if (!(at instanceof HTMLButtonElement) || !all.includes(at)) { (ui.querySelector('.sheet:not([hidden]) .rc-go:not([disabled])') as HTMLElement | null ?? all[0])?.focus(); return; }
    const a = at.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2;
    let best: HTMLButtonElement | null = null, score = Infinity;
    for (const b of all) {
      if (b === at) continue;
      const r = b.getBoundingClientRect(), x = r.x + r.width / 2 - ax, y = r.y + r.height / 2 - ay;
      const ahead = x * dx + y * dy, side = Math.abs(x * dy - y * dx);
      if (ahead <= 4) continue;
      const k = ahead + side * 2;
      if (k < score) { score = k; best = b; }
    }
    best?.focus();
  }
  function navPad(): void {
    const e = nav.poll();
    if (!(e.left || e.right || e.up || e.down || e.a || e.b || e.lb || e.rb || e.start)) return;
    document.documentElement.classList.add('pad-ui');
    if (screen === 'race' && !paused) return;
    // Start pauses in the race (input/input.ts); on the card it carries on, once the press that opened it has passed
    if (e.start) { if (paused && performance.now() - pausedAt > 250) openPause(false); return; }
    if (e.b) {
      if (paused) { openPause(false); return; }
      [...padButtons()].reverse().find((b) => b.classList.contains('dim'))?.click();
      return;
    }
    if (screen === 'menu' && picking() && (e.lb || e.rb)) { stepShip(e.lb ? -1 : 1); return; }
    if (e.a) {
      const at = document.activeElement;
      if (at instanceof HTMLButtonElement && padButtons().includes(at)) at.click();
      else moveFocus(0, 0);
      return;
    }
    moveFocus(e.left ? -1 : e.right ? 1 : 0, e.up ? -1 : e.down ? 1 : 0);
  }

  /** The race on screen is in motion: what the governor judges and the reports count (not the card, a pause, the results). */
  const racing = (): boolean => screen === 'race' && !!view && !paused;
  const loop = new FixedStepLoop({
    step: () => stepOnce(),
    render: (alpha, frameDt) => {
      perf?.begin();
      telemetry.begin();
      navPad();
      if (toastT > 0) { toastT -= frameDt; if (toastT <= 0) toast.classList.remove('on'); }
      // behind a full-screen picture (the title, the results hall, a loading picture) nothing 3D is drawn
      if (backed()) { /* the picture covers the screen */ }
      else if (screen !== 'menu' && screen !== 'lobby' && view) {
        view.behind = screen === 'race' && !paused && racingHere() && (heldAny(save.keys, 'behind', held) || readRacePad().behind);
        view.render(paused ? 1 : alpha, paused ? 0 : frameDt);
        if (screen === 'race') { drawHud(frameDt); const w = cur(); if (w && !paused && racingHere()) sound.frame(w.state, me, frameDt); }
      } else showcase.render(frameDt);
      perf?.end();
      telemetry.end(racing());
    },
    measure: (raw) => {
      if (!view) return;
      // in motion, down at once when frames run slow; up only at a quiet moment (the pause card, the results)
      if (racing()) { if (quality.frame(raw, cur()?.state.phase === 'count')) applyQuality(); }
      else if ((screen === 'over' || paused) && quality.quiet()) applyQuality();
    },
  });

  /** The view for a race: each race starts where the last one settled (and tries a size better on the lights). */
  function newView(w: RaceWorld): RaceView {
    quality.start();
    if (quality.tier !== tier) { tier = quality.tier; matchTier(renderer, tier); showcase.setTier(tier); }
    loop.minInterval = quality.thirty ? 1 / 30 : 0;
    const v = new RaceView(renderer, tier, w, calm(), me, benchKit);
    v.off = perfOff;
    v.camReach = CAM_REACH[S.cam];
    return v;
  }

  /** The governor moved: a new drawing size, an even 30, or a new tier (a new post chain, built at once). */
  function applyQuality(): void {
    if (quality.tier !== tier) {
      tier = quality.tier;
      matchTier(renderer, tier);
      view?.setTier(tier);
      showcase.setTier(tier);
    }
    loop.minInterval = quality.thirty ? 1 / 30 : 0;
    fit();
  }
  function stepOnce(): void {
    if (rb) {
      stepOnline();
      const w = cur(), mine = w?.state.racers[me];
      if (w && mine && racingHere() && mine.finish >= 0) home(mine.place, mine.finish);
      if (screen === 'race' && racingHere() && overClock()) drawOver();
      else if (screen === 'over' && overKey() !== overSig) drawOver();
      return;
    }
    if (screen === 'menu' || !world || !view) return;
    const w = world;
    view.remember();
    let inputs = w.state.racers.map((r, i) => (r && i === me ? localControls(w) : null));
    // a trial keeps its presses rounded, as the ghost will have them, and the ghost flies its own step beside you
    if (trial) { const c = trialControls(inputs[me] ?? IDLE_RACE); tape.push(c); inputs = [c]; }
    w.step(inputs);
    ghost?.step();
    if (w.events.length) { view.hear(w.events); hear(w.events); w.events.length = 0; }
    if (screen === 'race' && overClock()) drawOver();
  }

  function fit(): void {
    // the governor's drawing size; the readout's ½ res halves it
    const ratio = quality.ratio * (perfOff.has('half') ? 0.5 : 1);
    fitRenderer(renderer, tier, 1, ratio);
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    showcase.resize(w, hh, ratio);
    view?.resize(w, hh, ratio);
    showcase.offset = w / Math.max(1, hh) > 1.5 ? (hh <= 520 ? 0.26 : 0.2) : 0;
  }
  new ResizeObserver(fit).observe(canvas);

  // ?perf: frame, CPU and GPU time, draws and triangles, the tier, and switches to take one layer out at a time (ui/perf.ts)
  const perf = params.has('perf') && debugEl ? new PerfReadout(debugEl, {
    renderer, quality: quality.gov, off: perfOff, fit, layers: RACE_LAYERS, title: 'Race',
    scene: () => view?.scene ?? showcase.scene,
    pin: (i) => { quality.gov.pin(i); applyQuality(); },
    uncap: (on) => { loop.minInterval = !on && quality.thirty ? 1 / 30 : 0; },
  }) : null;
  telemetry.attach({
    gl: renderer.getContext() as WebGL2RenderingContext,
    info: renderer.info,
    timerBusy: !!perf,
    scene: () => {
      const w = cur();
      return {
        mode: 'race', where: w ? `${w.track.def.id}${rb ? ' online' : ''}` : '', phase: w ? w.state.phase : screen,
        tier: quality.tier.name, scale: quality.gov.scale, dpr: Math.round(renderer.getPixelRatio() * 100) / 100,
        size: `${canvas.width}x${canvas.height}`, paused, thirty: quality.thirty ? 'governor' : null, ceiling: TIERS[quality.gov.ceiling]?.name ?? '',
      };
    },
  });

  // the front door opens on the Race title; from the title's Online screen, straight on the quick race card
  page = fromOnline ? 'quick' : 'title';
  document.documentElement.classList.toggle('rc-hud-big', S.hud === 'large');
  input.bindKeys(save.keys.left, save.keys.right, save.keys.accel);
  drawMenu();
  show('menu');
  telemetry.mark('title');
  loop.start();
  if (import.meta.env.DEV) Object.assign(window, { __race: { loop, quality, renderer, sound, world: () => cur(), rb: () => rb, view: () => view, begin, enterRoom, showcase, drawOver, openPause, stepN: (n: number) => { for (let k = 0; k < n; k++) stepOnce(); view?.snap(); noteT = Math.min(noteT, 0.01); }, auto: (on: boolean) => { autopilot = on; }, give: (id: ItemId) => { const r = world?.state.racers[me]; if (r) { r.item = id; r.roll = 0; } } } });
  // ?race&go starts a race at once (&track=, &ship= to choose)
  const want = params.get('track'), wantShip = params.get('ship');
  // the bench's tracks (content/race.ts BENCH_TRACKS) only this way, never in a picker; &kit= dresses any track in a cup's kit
  if (want && [...TRACKS, ...BENCH_TRACKS].some((x) => x.id === want)) trackId = want as TrackId;
  if (wantShip && DUEL_SHIPS.some((x) => x.id === wantShip)) { ship = wantShip as DuelShipId; showcase.show(ship, paintOf(ship)); }
  if (params.has('seed')) seed = Number(params.get('seed')) || seed;
  drawMenu();
  // ?race&r=<id>: a friend's room
  // ?race&quick: Play now, from the title
  const room = linkedRoom();
  if (room) enterRoom(room);
  else if (params.has('quick')) void findRace();
  else if (params.has('go')) begin();
}
