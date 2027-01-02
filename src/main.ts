import WebGL from 'three/addons/capabilities/WebGL.js';
import { clamp } from './core/math';
import { FixedStepLoop } from './core/loop';
import { SlowMo } from './core/slowmo';
import { Input } from './input/input';
import { isTablet, touchFirst } from './input/device';
import { PAUSE_KEYS } from './input/keyboard';
import { CAMERA_VIEWS, ZOOMS, type CameraView } from './render/camera';
import { QualityGovernor, keptTier, saveTier, tabletRatio, tierIndex, TIERS } from './render/quality';
import { CalibScreen, paced } from './ui/calib';
import { createRenderer, fitRenderer, matchTier } from './render/renderer';
import { DOCK_SETTLE_MS, Sector } from './render/sector';
import { setLeanGeometry } from './render/lean';
import { lockLifted } from './sim/postjump';
import { World } from './sim/world';
import { DEN_ID } from './sim/den';
import { bestsOf, grants, loadProfile, recordJourney, recordRun, saveProfile } from './meta/profile';
import { chapterSave, clearJourney, hasBackup, loadJourney, onSaveFailed, restartChapter, restoreJourney, saveJourney, saveUnreadable } from './meta/save';
import { recap } from './sim/chapters';
import { courseView } from './sim/course';
import { jobReward } from './sim/jobpay';
import { jobRate } from './sim/stage';
import { cy } from './sim/purse';
import { ARCADE_SURVIVAL } from './content/survival';
import { autoCourse, bankAnswer, checkpoint, debrief, endSortie, hearNews, here, newJourney, options, plot, sortieDef, tally, type Journey, type Outcome, type Tally } from './sim/journey';
import { routeBetween, sysById, viewOf } from './sim/chart';
import { BerthPanel } from './ui/berth';
import { ClosePanel } from './ui/close';
import { IntroPanel } from './ui/intro';
import { fillSoFar } from './ui/sofar';
import { lastMemory, memoryOfCard, memoryView } from './content/memories';
import { wallRegion } from './sim/wall';
import { authoredEnd, journeyRecord, pending } from './sim/endings';
import { startExpanse } from './sim/expanse';
import { HUBS_FLAG } from './content/hubs';
import { HUB_PICKS, journeyAtHub, type HubPick } from './sim/skip';
import { EndingPanel } from './ui/ending';
import { JobDone } from './ui/jobdone';
import type { GameEvent } from './sim/events';
import { Cutscene } from './ui/adrift';
import { ChartPanel, regionName } from './ui/chart';
import { WreckScreen } from './ui/wreck';
import { CoursePanel } from './ui/course';
import { NavScreen } from './ui/nav';
import { watchScreen } from './ui/bars';
import { Hud } from './ui/hud';
import { DebugOverlay } from './ui/debug';
import { PerfReadout } from './ui/perf';
import { Radio, type JobTerms } from './ui/radio';
import type { Open } from './sim/comms';
import { PadNav } from './ui/dom';
import { cardView, CommsPanel, hailView } from './ui/comms';
import { StartOptions, SummaryPanel } from './ui/panels';
import { PortPanel, preloadPort } from './ui/port';
import { BayPanel } from './ui/bay';
import { showConsole } from './ui/briefing';
import { paintTip, pickTip, tipsFor } from './ui/tipcard';
import type { TipDef } from './content/tips';
import { forget, showHeard } from './ui/heard';
import type { RegionSet } from './content/regions';
import { installCrashCard, onCrashKeep } from './ui/crash';
import { TapGuard } from './ui/tapguard';
import { Haptics } from './ui/haptics';
import { DevicePrefs } from './ui/prefs';
import { num, plural, t } from './i18n';
import { ONLINE_READY, duelPage, duelPilots, invite, pilotsLine, placeOnlineArt, racePage, type OnlineMode } from './ui/online';
import { Telemetry, snapshot } from './ui/telemetry';
import { SETTLE_MAX, holdVeil, liftVeil, newVeil, stepVeil } from './ui/veil';

/** Seconds the quality governor ignores after a new system or a closed panel. */
const GRACE = 2;
/**
 * The start-up screen (main.ts calibrate), in seconds: the frames skipped once warm, the least it stays up, the most it waits
 * for the warm-up, the most it then measures, and its bar's pace.
 */
const CALIB_GRACE = 0.4, CALIB_MIN = 1.5, CALIB_WARM_MAX = 6, CALIB_MEASURE_MAX = 8;
/** At most this many warm rounds before play (main.ts warmRounds): the start-up gauge counts them. */
const WARM_ROUNDS = 5;
/**
 * The start-up gauge runs on time, in one smooth sweep over how long start-up took on this device last time (kept in
 * localStorage, `wayward.calibSecs`; the first time, the default). It reaches 95% as that time runs out, creeps after it if
 * this start is slower, and never passes a step that has not happened: 35% before the shaders link, 70% before the warm-up
 * is drawn, 97% before the quality verdict. In seconds: the default, and the least and most it will believe.
 */
const CALIB_EXPECT = 4.5, CALIB_EXPECT_MIN = 2, CALIB_EXPECT_MAX = 12;
const CALIB_KEY = 'wayward.calibSecs';
/**
 * A new Story journey is the Warden's Road: Cerro to the Threshold as fixed stops (docs/ROAD.md). The generated chart
 * (?classic, ?short) was taken out as a way in on 2026-11-27; a journey saved on it still loads and plays.
 */
const NEW_SET: RegionSet = 'road';
/** `?train` plays the training whether or not it has been played (to look at it). */
const TRAIN = new URLSearchParams(location.search).has('train');
/** `?hubs` starts a new Story journey whose Reach plays as one hub system with a dark Jump Gate (content/hubs.ts; the core redesign's slice). */
/** The hub systems are the story (owner, 5 December 2026: one story, no alternative): every new road journey plays them. */
const HUBS = true;

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing from index.html`);
  return node as T;
}

/** Performance reports and feedback from the owner's own devices, opt-in (ui/telemetry.ts); made first so it times the start. */
const telemetry = new Telemetry();

function boot(review: typeof import('./review') | null): void {
  const canvas = el<HTMLCanvasElement>('view');
  if (!WebGL.isWebGL2Available()) {
    el('app').replaceChildren(WebGL.getWebGL2ErrorMessage());
    return;
  }

  // ?quality=low|phone|medium|high pins a tier and switches the governor off.
  // Otherwise a phone starts on Phone and a computer on High, or where the start-up screen settled last time (`wayward.tier`):
  // the governor steps down under load and up when there is room, never above a tier this device found too slow.
  const params = new URLSearchParams(location.search);
  const pinned = tierIndex(params.get('quality'));
  // a phone or a tablet, an iPad with a keyboard or trackpad too (input/device.ts)
  const coarse = touchFirst();
  // a tablet draws its post-chain tiers to a pixel budget, not the screen's full density (docs/PERF.md pass 32)
  const tablet = isTablet();
  const TIER_KEY = 'wayward.tier';
  // the start-up screen's last verdict (docs/PERF.md pass 31): each launch starts there and tries one step better
  let verdict = pinned >= 0 ? null : keptTier(TIER_KEY);
  const fresh = tierIndex(coarse ? 'phone' : 'high');
  const firstTier = () => verdict ? verdict.tier : fresh;
  // a phone's governor breathes: it draws a little smaller before it gives up a tier, and holds an even 30 at the bottom
  // a computer's governor draws smaller before it gives up a tier too, but never below one pixel per CSS pixel
  const quality = new QualityGovernor(pinned >= 0 ? pinned : firstTier(), pinned >= 0, undefined, coarse, () => window.devicePixelRatio || 1,
    tablet ? () => tabletRatio(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight) : null);
  // and at the drawing size it settled on, so a visit does not open with seconds of slow frames while it is found again
  if (verdict?.dpr) quality.startAt(verdict.dpr);
  // a device that settled on an even 30 starts there, not with twenty seconds of ragged frames first
  if (verdict?.thirty) quality.thirty = true;
  /** Keep the start-up screen's verdict, and on a phone or tablet where play settled too (a computer never keeps a move made in play: a heavy fight kept a laptop low for a fortnight). */
  const keepTier = () => {
    if (pinned >= 0 || saver || quality.pinned || quality.probing) return;
    verdict = { tier: tierIndex(quality.tier.name), dpr: quality.drawn, ...(quality.thirty ? { thirty: true } : {}) };
    saveTier(TIER_KEY, quality.tier.name, quality.drawn, quality.thirty);
  };
  // Battery saver (a switch on the title's Settings and the pause card): the low tier and 30 frames a second. Kept per device.
  const SAVER_KEY = 'wayward.saver';
  let saver = false;
  try { saver = localStorage.getItem(SAVER_KEY) === '1'; } catch { /* no storage: off */ }
  if (saver && pinned < 0) quality.pin(0);

  // The pilot's record between runs: bests, unlocks, the survival mode chosen for the next run.
  const profile = loadProfile();
  // ?dev is the review world (docs/REVIEW.md): a gallery of everything in the game, flown without risk, and nothing it does is saved
  const dev = review !== null;
  const persist = (p: typeof profile) => { if (!dev) saveProfile(p); };
  const world = new World(Math.floor(Math.random() * 1e9), { unlocked: grants(profile), survival: dev ? ARCADE_SURVIVAL : profile.mode === 'arcade' ? profile.arcadeSurvival : profile.survival, mode: dev ? 'arcade' : profile.mode, space: !params.has('nospace'), review: dev });
  const showMode = () => document.documentElement.classList.toggle('breakout', world.mode === 'breakout');
  showMode();
  // a phone's meshes are built lean (render/lean.ts): decided once, before anything is built
  setLeanGeometry(coarse || quality.tier.name === 'low' || quality.tier.name === 'phone');
  const renderer = createRenderer(canvas, quality.tier);
  const sector = new Sector(renderer, quality.tier);
  sector.setCosmetic(profile.cosmetic);
  const debug = new DebugOverlay(el('debug'), params.get('debug') === '1');
  // `?debug=1` also leaves the world on window (the live one, after a new run too), for the screenshot scripts
  if (params.get('debug') === '1') Object.defineProperty(window, '__world', { get: () => world });

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  sector.reduceMotion = motion.matches;
  motion.addEventListener('change', (e) => { sector.reduceMotion = e.matches; });

  // ── zoom ───────────────────────────────────────────────────────────────
  // the middle distance by default: room to see what is coming; the choice is remembered
  sector.rig.zoom = clamp(Math.round(Number.isFinite(profile.zoom) ? profile.zoom : 1), 0, ZOOMS.length - 1);
  const zoom = (dir: number) => {
    sector.rig.zoom = clamp(sector.rig.zoom + dir, 0, ZOOMS.length - 1);
    profile.zoom = sector.rig.zoom;
    persist(profile);
  };
  const hud = new Hud();
  const tour = review ? review.startReview(el('app'), world, sector) : null;

  // An iPhone gives a page in a browser no fullscreen, and the browser keeps
  // its tabs and bars on screen until the page scrolls (the swipe screen,
  // below). Opened from the Home Screen the game has none of them, so in a
  // browser on an iPhone the start card also says how to add it.
  const homeScreen = (navigator as Navigator & { standalone?: boolean }).standalone === true
    || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  const iphoneBrowser = /iPhone|iPod/.test(navigator.userAgent) && !homeScreen;
  el('ios-tip').hidden = !iphoneBrowser;
  // a built game keeps itself on the device (public/sw.js): it starts and plays on without a signal once played.
  // Never in development or the review world, where a kept copy would hide a change.
  if (import.meta.env.PROD && 'serviceWorker' in navigator && !params.has('dev')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* plays without it */ }); });
  }
  const fit = () => {
    const dpr = fitRenderer(renderer, quality.tier, sector.off.has('half') ? 0.5 : 1, quality.drawn);
    const lift = hud.layout();
    sector.resize(canvas.clientWidth, canvas.clientHeight, dpr, lift);
  };
  new ResizeObserver(fit).observe(canvas);
  fit();
  // ?perf: the phone readout (frame, CPU and GPU time) with switches to take one layer out at a time; docs/PERF.md
  const perf = params.has('perf') ? new PerfReadout(el('debug'), {
    renderer, quality, off: sector.off, fit, scene: () => sector.scene,
    pin: (i) => { quality.pin(i); shownTier = quality.tier; matchTier(renderer, quality.tier); sector.setTier(quality.tier); fit(); void sector.warm(); loop.minInterval = saver || quality.thirty ? 1 / 30 : 0; },
    uncap: (on) => { loop.minInterval = !on && (saver || quality.thirty) ? 1 / 30 : 0; },
  }) : null;
  telemetry.attach({
    gl: renderer.getContext() as WebGL2RenderingContext,
    info: renderer.info,
    timerBusy: !!perf,
    scene: () => ({
      mode: world.mode, where: world.mode === 'breakout' ? (world.bk?.def.name ?? world.sortie.system) : world.survival.id, phase: world.phase,
      tier: quality.tier.name, scale: quality.scale, dpr: Math.round(renderer.getPixelRatio() * 100) / 100,
      size: `${canvas.width}x${canvas.height}`, paused: loop.paused,
      thirty: saver ? 'saver' : quality.thirty ? 'governor' : null, ceiling: TIERS[quality.ceiling]?.name ?? '',
    }),
  });
  // the console's text sizes change once the web fonts arrive
  document.fonts?.ready.then(fit);
  // The sky of the run about to begin (Arcade makes a new one every run) is painted behind the title, after the next
  // frame has shown the card, so the first frame of play does not pay for it.
  const stageSky = () => setTimeout(() => { if (!started) sector.stageSky(world); }, 120);
  // compile every shader behind the start card, once it has painted. The compile is sliced, so the title's buttons still answer
  // between slices; the one frame that draws everything (Sector.warmFrame) blocks for a long moment on a phone, so it waits for
  // the start-up screen, which draws it in its first warm round with a gauge running (calibrate, warmRounds). Drawn here, a tap
  // on the title in the first seconds did nothing until it was done (owner, 25 December 2026).
  const booted = new Promise<unknown>((ready) => setTimeout(() => ready(sector.warm().then(() => {
    telemetry.mark('warm');
    if (started) return;
    // Arcade is the title's first row and starts at a tap, so its run is made now: the world, then its sky
    if (world.mode !== 'arcade' || world.survival.id !== profile.arcadeSurvival) world.restart({ survival: profile.arcadeSurvival, mode: 'arcade', carry: null });
    // a saved journey is the title's first row: its system's sky is the one to have ready, the Arcade's is made on a tap
    const saved = liveJourney();
    if (saved && saved.status === 'sortie') sector.stageSortieSky(sortieDef(saved));
    else sector.stageSky(world);
  })), 60)).catch(() => {});

  // ── the run's stops: the bay, comms, port, report ──────────────────────
  // The world pauses itself at each and waits (an ambush only slows it); the
  // panels answer it. The comms panel draws both a Breakout card and the
  // arcade's capital-ship hail.
  const comms = new CommsPanel();
  /** What a job's call can say of its terms: the pay at this depth and the time it allows, read from the scene the call opens. */
  const jobTerms = (o: Open): JobTerms | null => {
    const st = world.stage, win = st?.def.win;
    if (!st || st.def.card !== o.def.id || !win) return null;
    return { reward: jobReward(st.def.id, win, world.pay * jobRate(st.def.id), num), limit: st.def.goal.limit ?? 0 };
  };
  const radio = new Radio((id) => radioAnswer(id), () => radioBlocked(), jobTerms);
  /** The card the comms panel is showing, so a slowed card that timed out can be taken down. */
  let shown: object | null = null;
  const summary = new SummaryPanel();
  const port = new PortPanel();
  const berth = new BerthPanel();
  const chapterClose = new ClosePanel();
  const intro = new IntroPanel(() => sector.reduceMotion);
  const chart = new ChartPanel();
  const course = new CoursePanel();
  // `?debug=1` also leaves the chart and the journey on window, for the screenshot scripts
  if (params.get('debug') === '1') (window as unknown as { __ui: unknown }).__ui = { chart, course, journey: () => journey, world: () => world };
  const ending = new EndingPanel();
  const jobDone = new JobDone();
  /** Jobs paid at a port, waiting for their pop-up (one at a time). */
  const jobsPaid: Array<Extract<GameEvent, { type: 'jobDone' }>> = [];
  const cut = new Cutscene();
  const wreck = new WreckScreen();
  const bay = new BayPanel();
  const padNav = new PadNav();
  let reported = false;
  /** Swallows the taps that land in the first moment after a card or the pause card opens (ui/tapguard.ts). */
  const tapGuard = new TapGuard(el('touch'));
  /** Vibration on phones that have it (ui/haptics.ts). */
  const haptics = new Haptics();
  let wasOpen = false, rollWas = 0;
  const panelOpen = () => intro.open || cut.open || chapterClose.open || wreck.open || bay.open || comms.open || port.open || chart.open || course.open || ending.open || jobDone.open || world.phase === 'dock' || world.phase === 'meet' || !el('summary').hidden || startOpts.logbookOpen;
  // the radio's calls ride along while the ship flies: answered by key or tap, banked in the journey like any card
  /** A call that asks for an answer holds the world still, like every other pop-up; it lets go when it is answered or lapses. */
  let callHold = false;
  // storage refused a save: say so once (the journey goes on in the tab)
  let saveWarned = false;
  onSaveFailed(() => { if (saveWarned) return; saveWarned = true; hud.note(world, t('Could not save · storage is full or blocked'), 'hit'); });
  const radioBlocked = () => !started || (loop.paused && !callHold) || panelOpen();
  const radioAnswer = (id: string) => { if (world.answer(id)) keepAnswer(); };
  /** What she has answered, done and been paid for goes into the save at once, so a closed tab does not take it back (sim/journey.ts bankAnswer). */
  const keepAnswer = () => {
    if (!journey || world.mode !== 'breakout' || journey.status !== 'sortie') return;
    bankAnswer(journey, world.carry(), world.takePaid());
    saveJourney(journey);
  };
  /** Everything aboard goes into the save, as a port does it: a load starts this system again with the hold as it is now. */
  const keepAll = () => {
    if (!journey || world.mode !== 'breakout') return;
    checkpoint(journey, world.carry());
    world.takePaid();
    saveJourney(journey);
  };

  // ── the journey ────────────────────────────────────────────────────────
  // The Breakout mode is a journey: system after system, with the chart
  // between them. It is saved between systems and at every port, so the
  // start card can carry on where the last session left off.
  let journey: Journey | null = loadJourney();
  // The title offers two ways to play, Arcade picked whenever the game opens (it starts at once, on one fixed difficulty);
  // Story mode carries on a saved journey, with a fresh one a click below.
  let pick: 'arcade' | 'breakout' = 'breakout';
  /** The title is a plain list; Arcade mode and Story mode lead to one step more (the difficulty, Normal ready), Settings to another. */
  type Step = 'menu' | 'diff' | 'set' | 'online' | 'way';
  let step: Step = 'menu';
  /** The Online screen: the mode picked, and the Duel's live count, asked every few seconds while its card is on screen. */
  const online = {
    mode: 'duel' as OnlineMode,
    timer: 0,
    watch(on: boolean): void {
      el('st-way-t').textContent = this.mode === 'race' ? t('Race') : t('Duel');
      if (!on) { clearInterval(this.timer); this.timer = 0; return; }
      if (this.timer) return;
      const ask = () => { if (!document.hidden) void duelPilots().then((n) => { el('o-duel-n').lastElementChild!.textContent = pilotsLine(n); el('o-duel-n').classList.toggle('on-live', !!n); }); };
      ask();
      this.timer = window.setInterval(ask, 6000);
    },
  };
  placeOnlineArt();
  const liveJourney = () => (journey && (journey.status !== 'over' || pending(journey)) ? journey : null);
  /** The rows on screen now, top to bottom: the list, or the step's own. */
  const STEP_ROWS: Record<Step, string> = { menu: '#st-menu', diff: '#st-diff', set: '#st-set', online: '#st-online', way: '#st-way' };
  const rows = () => [...document.querySelectorAll<HTMLElement>(`${STEP_ROWS[step]} .st-row:not([hidden])`)].filter((b) => !b.closest('[hidden]'));
  const paintStep = () => {
    el('st-menu').hidden = step !== 'menu';
    el('st-diff').hidden = step !== 'diff';
    el('st-set').hidden = step !== 'set';
    el('st-online').hidden = step !== 'online';
    el('st-way').hidden = step !== 'way';
    // the Online screen is wider (two cards) and has its own backdrop when there is one
    el('start').classList.toggle('st-on', step === 'online' || step === 'way');
    online.watch(step === 'online');
    // the chapter's recap and the save notes belong to the list, not to a step
    for (const id of ['recap', 'chapter', 'save-problem', 'restore']) el(id).classList.toggle('st-quiet', step !== 'menu');
    el('st-trip').classList.toggle('st-quiet', step !== 'menu');
  };
  const showStep = (to: Step, focus = true) => {
    step = to;
    showResume();
    if (!focus) return;
    // the step opens on its natural row: Normal for difficulty, Begin is one Down away
    const first = to === 'diff' ? document.querySelector<HTMLElement>('#mods .dif[aria-checked="true"]') : rows()[0];
    (first ?? rows()[0])?.focus({ preventScroll: true });
  };
  /** A New journey over a saved one: say so before it is begun, never after. */
  const paintWarn = () => {
    const warn = el('sv-keep');
    warn.hidden = !(pick === 'breakout' && liveJourney());
    warn.textContent = t('This will replace your saved journey.');
  };
  /** Where the journey stands, in two quiet lines under the word: the region and day, then the next stop. */
  const paintJourney = (live: Journey | null) => {
    const trip = el('st-trip');
    trip.hidden = !live;
    if (!live) return;
    const at = here(live), rn = regionName(live.chart, live.at);
    const dest = live.dest ? sysById(live.chart, live.dest) : null;
    const lane = dest ? routeBetween(live.chart, live.at, dest.id) : null;
    const line = (k: string, v: string) => {
      const row = document.createElement('span');
      row.className = 'st-tl';
      row.append(Object.assign(document.createElement('i'), { textContent: k }), Object.assign(document.createElement('b'), { textContent: v }));
      return row;
    };
    // on the road, a returning player is told where the story left her and why the next stop matters
    const cv = courseView(live);
    const was = cv?.here.purpose ? line(t('Previously'), `${cv.here.name} · ${t(cv.here.purpose)}`) : null;
    const next = cv?.next.purpose ? line(t('Next stop'), `${cv.next.name} · ${t(cv.next.purpose)}`) : null;
    trip.replaceChildren(
      Object.assign(line(t('Current journey'), `${rn || at.name} · ${t('Day {n}', { n: Math.floor(live.day) + 1 })}`), { className: 'st-tl cur' }),
      ...(was ? [was] : []),
      next ?? line(t('Next stop'), dest ? `${dest.name}${lane ? ` · ${plural(lane.days, '{n} day', '{n} days')}` : ''}` : t('Plot the next jump')),
    );
  };
  const showResume = () => {
    const live = liveJourney();
    const j = live;
    el('sv-rule').hidden = pick !== 'breakout';
    // a saved journey is the first row of the list, and the panels on the right
    el('m-continue').hidden = !live;
    paintStep();
    paintJourney(live);
    // the chapter just begun, and the way back to its gate (not in Hardcore, where nothing is taken back)
    const rc = j ? recap(j) : null;
    const box = el('recap');
    box.hidden = !rc;
    box.replaceChildren();
    if (rc) {
      const head = document.createElement('b');
      head.textContent = rc.name;
      box.append(head, ...[plural(rc.days, '{n} day', '{n} days'), plural(rc.stops, '{n} stop', '{n} stops'), ...rc.changes].map((c) => Object.assign(document.createElement('span'), { className: 'chip', textContent: c })));
    }
    const snap = j && !j.hardcore ? chapterSave() : null;
    el('chapter').hidden = !snap || !j || snap.day >= j.day;
    paintWarn();
    // a save that could not be read is said so, with the safety copy on offer if there is one
    const bad = saveUnreadable() && !journey;
    el('save-problem').textContent = t('Your saved journey could not be read.');
    el('save-problem').hidden = !bad;
    el('restore').hidden = !bad || !hasBackup();
  };
  el('st-ver').textContent = `WAYWARD · ${__BUILD__}`;
  showStep('menu');
  /** The stocks and the day as this system began, to show what it changed. */
  let sortieStart: Tally | null = null;
  /**
   * A system after a jump brings rocks, hulls and stations whose shaders the opening never used. Linked on the first frames they would
   * freeze the view for seconds on a phone, so the arrival stays behind the jump's veil, the world held, until they are ready (or
   * SETTLE_MAX passes, whichever is first), and the veil then lifts as it always did. A long hold sinks to dark (ui/veil.ts).
   */
  const curtain = newVeil();
  /**
   * Warm what the world now holds. A round is two frames, so the sector builds what the world holds (a station goes up a piece
   * a frame), then every program it has is linked and drawn once. Rounds go on while they find new programs, so what arrives a
   * few frames late is covered too; the cap keeps a slow link from holding the view for long.
   */
  const warmRounds = (known = -1, n = 0, round?: (n: number) => void): Promise<void> => new Promise<void>((next) => requestAnimationFrame(() => requestAnimationFrame(() => next())))
    .then(() => sector.warm()).then(() => sector.warmFrame())
    .then(() => { round?.(n + 1); const now = renderer.info.programs?.length ?? 0; return now === known || n >= WARM_ROUNDS - 1 ? undefined : warmRounds(now, n + 1, round); });
  const settle = () => {
    if (curtain.settling) return;
    holdVeil(curtain, performance.now());
    el('warp-dim').classList.add('holding');
    loop.paused = true;
    input.reset();
    const run = world.run;
    // the system's rocks, hulls and station are made by the first steps of the sim, not by restart: take a few, still and unseen
    const idle = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;
    for (let i = 0; i < 12; i++) world.step(1 / 60, idle);
    const done = () => {
      if (!curtain.settling) return;
      liftVeil(curtain);
      el('warp-dim').classList.remove('holding');
      if (world.run === run && !panelOpen()) { loop.paused = false; input.reset(); }
    };
    void Promise.race([warmRounds(), new Promise((r) => setTimeout(r, SETTLE_MAX * 1000))]).then(done, done);
  };
  /** Fly the journey's current system. */
  const startSortie = (intro = false) => {
    const j = journey!;
    sortieStart = tally(j);
    world.restart({ unlocked: grants(profile), mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
    // a new journey carries 99 plates for "full": the ship's own count is the start to compare with
    sortieStart = { ...sortieStart, plates: world.plates };
    showMode();
    reported = false;
    setPaused(false);
    const d = world.sortie;
    // every new Story journey starts with the training (after the intro, when there is one: she is flown in circles under it)
    if (d.home && !intro) world.train();
    if (!d.home && started) settle();
    if (d.expanse) hud.note(world, `${t(d.name)} · ${t('Free flight · hubs, raids, no end')}`);
    // through a Jump Gate the title card names the system and the objective says what is next: no third line saying both
    // a hub says nothing here: its locked gate is already the objective's top line, and one fact has one place (fresh review)
    else if (!hud.arriving && !d.hub) hud.note(world, d.home ? t('Clear the yards · head for the Jump Gate') : d.first && !lockLifted(j.carry.flags) ? t('Dock at the company port') : `${d.name} · ${t('Jump to {name}', { name: t(d.dest) })}`);
  };
  /** Between systems: the chart, to plot the next jump. */
  const openChart = (lines: string[]) => {
    const j = journey!;
    loop.paused = true;
    input.reset();
    const go = (id: string) => {
      plot(j, id);
      saveJourney(j);
      startSortie();
    };
    // the Warden's Road (?road) shows the Course in the Reach, not the chart
    if (CoursePanel.applies(j)) course.show(j, go);
    else chart.plot(j, lines, go);
  };
  /** Docked: the lanes out of here, to plot again with the dockmaster's news in hand. */
  const courseFor = (j: Journey) => {
    if (world.carry().flags.includes('news')) hearNews(j);
    return {
      lanes: () => options(j).map((o) => ({
        id: o.to.id, name: o.to.name, cyrite: o.fuel, days: o.route.days,
        note: [o.netted ? t('Custody holds this system') : '', o.shadow ? t('Calloway was last seen there') : '', o.to.kind === 'edge' ? t('the way out') : ''].filter(Boolean).join(' · '),
      })),
      current: () => j.dest,
    };
  };
  /** A notice with one way on: adrift, or the journey's end (into the Archive, then a new journey). */
  const noticeOf = (j: Journey, out: Outcome) => {
    loop.paused = true;
    input.reset();
    if (j.status === 'over') recordJourney(profile, journeyRecord(j));
    // a wreck she flies on from: the wreck screen, no chart
    if (out.kind === 'adrift') return wreck.show(j, { ...out, kind: 'adrift' }, input.device, () => startSortie());
    if (out.kind === 'held') return wreck.show(j, { ...out, kind: 'held' }, input.device, () => startSortie());
    chart.notice(j, out, () => {
      if (j.status === 'over') {
        journey = newJourney(Math.floor(Math.random() * 1e9), false, NEW_SET, profile.survival, HUBS);
        saveJourney(journey);
        startSortie();
        // a new journey starts in flight: the HUD and the lessons carry it, no card first
        loop.paused = false;
        input.reset();
        return;
      }
      startSortie();
    });
  };
  /** Through the Threshold: Ada's last memory (on the road), what Juno tells them, its epilogue, then how the journey went. */
  const threshold = (j: Journey, lines: string[]) => {
    loop.paused = true;
    input.reset();
    sector.storyScene = 'ending';
    const ask = () => ending.show(j, () => {
      sector.storyScene = null;
      saveJourney(j);
      noticeOf(j, { kind: 'through', lines: [...j.log.slice(-1).map((l) => l.text), ...lines] });
    }, () => {
      // fly on: the ending goes into the Archive, the ship stays (sim/expanse.ts)
      sector.storyScene = null;
      recordJourney(profile, journeyRecord(j));
      startExpanse(j);
      saveJourney(j);
      startSortie();
      loop.paused = false;
      input.reset();
    });
    if (authoredEnd(j)) chapterClose.show(lastMemory(j.carry.flags), ask);
    else ask();
  };
  /** The sortie is over: fold it into the journey, then the chart, a notice, the Threshold, or the end. */
  /** The opening is lost before the Jump Gate (a wreck, or the raiders' offer taken): the whole level starts again, nothing kept. */
  const restartOpening = () => {
    startSortie();
    hud.note(world, t('Contract 08-441 starts again from the top'), 'hit');
  };
  const sortieOver = () => {
    const j = journey!;
    if (world.sortie.home && !world.run.escaped) return restartOpening();
    const rec = recordRun(profile, world.run);
    // the page she reads on the way out: hers from here on, so closing the game on it loses nothing
    const page = world.run.escaped ? world.pagePending() : null;
    if (page) world.pageSeen(page);
    const out = endSortie(j, world.result());
    // the third wreck in a region: it is flown again from its gate
    if (out.kind === 'wrecked' && !j.hardcore) return regionLost(j);
    saveJourney(j);
    chart.debrief(sortieStart ? debrief(sortieStart, j) : []);
    const lines = [...out.lines, ...rec.unlocked.map((u) => `${t('Unlocked')} · ${t(u.name)}`)];
    // the first jump has one lane and nowhere to look: no chart, straight on
    if (out.kind === 'jumped' && j.expanse) { saveJourney(j); hud.note(world, out.lines[0] ?? '', 'ok'); return startSortie(); }
    if (out.kind === 'jumped') {
      const on = () => { if (autoCourse(j)) { saveJourney(j); return startSortie(); } return openChart(lines); };
      // a region's close, or one of Ada's memories, is read between the systems (ui/close.ts)
      if (!page) return on();
      loop.paused = true;
      input.reset();
      return chapterClose.show(page, on);
    }
    if (pending(j)) return threshold(j, lines);
    if (out.kind === 'adrift') {
      loop.paused = true;
      input.reset();
      return cut.play('adrift', () => noticeOf(j, { ...out, lines }));
    }
    noticeOf(j, { ...out, lines });
  };
  /** A total loss: back to the gate the region was entered by (the chapter save), or the start of the journey in the first. The Archive keeps nothing of it. */
  const regionLost = (j: Journey) => {
    const snap = chapterSave();
    const back = snap && snap.seed === j.seed ? snap : newJourney(j.seed, false, j.chart.regionSet ?? 'three', j.survival, j.carry.flags.includes(HUBS_FLAG));
    journey = back;
    saveJourney(back);
    loop.paused = true;
    input.reset();
    cut.play('lost', () => {
      const where = regionName(back.chart, back.at);
      const lines = [snap ? t('Back at the gate of {region}, with the ship you had then.', { region: where }) : t('Back at the start of the run out of Cerro, with the ship you stole.'), t('What you missed there is still out there.')];
      wreck.show(back, { kind: 'lost', lines }, input.device, () => startSortie());
    });
  };
  const startOpts = new StartOptions(profile, () => {
    persist(profile);
    sector.setCosmetic(profile.cosmetic);
    // before the first launch nothing has happened yet, so the run can be re-made in the new survival mode
    if (!started && pick === 'arcade') { world.restart({ survival: profile.arcadeSurvival, mode: 'arcade', carry: null }); stageSky(); }
    showBrief();
    showResume();
  }, () => go(document.querySelector<HTMLElement>('#mods .dif[aria-checked="true"]'), () => launch(pick)));
  // Docking from flight: the port's screen waits a beat while the view settles into the station's floodlights (render/sector.ts);
  // not when coming back from the refit bay, and not with reduced motion
  let dockAt = -1, lastPhase = world.phase;
  const docked = (): boolean => {
    if (world.phase === 'dock' && lastPhase === 'play' && !sector.reduceMotion) dockAt = performance.now();
    lastPhase = world.phase;
    if (world.phase !== 'dock' || dockAt < 0) return true;
    if (performance.now() - dockAt < DOCK_SETTLE_MS) return false;
    dockAt = -1;
    return true;
  };
  /** The people at a dock, or in the boat alongside, face to face (content/berths.ts). Said, she is under way again, and the journey is saved. */
  const talk = (then: () => void) => {
    const b = world.berthDue()!, boat = world.berthBoat;
    input.reset();
    berth.show(b, boat || (world.bk?.port?.name ?? ''), (picks) => {
      world.berthSeen(b.id, picks);
      input.reset();
      then();
      keepAll();
    }, !!boat);
  };
  const stops = () => {
    const dockReady = docked();
    if (world.phase === 'bay' && !bay.open) {
      // the refit bay: the player opened it, and the world waits until they launch (or go back to the dock)
      input.reset();
      bay.show(world, () => { world.closeBay(); input.reset(); if (world.phase === 'play') hud.note(world, t('Launched')); });
    } else if (world.phase === 'hail' && world.command.pending && !comms.open) {
      input.reset();
      shown = world.command.pending;
      comms.show(hailView(world.command.pending), (i) => { world.answerHail(i === 0); input.reset(); });
    } else if (world.phase === 'comms' && world.comms && !comms.open && !chapterClose.open) {
      input.reset();
      const memory = memoryOfCard(world.comms.def.id);
      const answer = (i: number) => {
        world.answer(i);
        if (world.redo && journey) { restartOpening(); input.reset(); return; }
        keepAnswer();
        input.reset();
      };
      // (the one memory of Ada's that opens in flight, the Seam's, is the same page as those between systems)
      if (memory) chapterClose.show(memoryView(memory), () => answer(0));
      else {
        shown = world.comms;
        comms.show(cardView(world.comms, world.bk?.def.name ? t(world.bk.def.name) : ''), answer);
      }
    } else if (world.phase === 'meet' && !berth.open && world.berthDue()) {
      // whoever waited at a dock she flew past has come out to her (World.stepBoat): the same talk, alongside
      talk(() => undefined);
    } else if (world.phase === 'dock' && !port.open && !berth.open && dockReady) {
      // docked at the port, or back from its refit bay: she patches up, and then whoever is here has a word on her way out (content/berths.ts)
      input.reset();
      port.show(world, () => {
        const out = () => hud.note(world, `${t('Leave port')} · ${t('Saved')}`);
        if (world.berthDue()) return talk(out);
        input.reset();
        out();
        keepAll();
      }, () => { world.openBay(); input.reset(); }, journey && world.mode === 'breakout' && world.bk?.def.port && !world.bk.def.expanse ? courseFor(journey) : null, keepAll);
    } else if (world.phase === 'over' && !reported && world.mode === 'breakout' && journey) {
      reported = true;
      sortieOver();
    } else if (world.phase === 'over' && !reported) {
      reported = true;
      input.reset();
      const rec = recordRun(profile, world.run);
      summary.show(world.run, rec, () => {
        world.restart({ unlocked: grants(profile), survival: profile.mode === 'arcade' ? profile.arcadeSurvival : profile.survival, mode: profile.mode });
        showMode();
        reported = false;
        startOpts.render();
        if (!profile.trained || TRAIN) world.train();
        hud.capitalHelp = profile.life.runs < 3;
        hud.note(world, `${t('Run started')} · ${t(world.hull.name)}`);
        input.reset();
      }, input.device);
    }
    // an ambush's clock runs down on the panel; if it ran out, the world has answered for you
    if (comms.open) {
      const o = world.comms;
      if (o && o === shown) comms.timer(o.slow > 0 ? o.slow / o.def.slow!.timeout : 0);
      else if (shown !== world.command.pending || world.phase !== 'hail') { comms.close(); shown = null; }
    }
    // a gamepad answers the open panel
    if (intro.open || cut.open || wreck.open || bay.open || comms.open || port.open || berth.open || chapterClose.open || jobDone.open || chart.open || course.open || ending.open || !el('summary').hidden) {
      const p = padNav.poll();
      if (intro.open) intro.padInput(p);
      else if (cut.open) cut.padInput(p);
      else if (wreck.open) wreck.padInput(p);
      else if (berth.open) berth.padInput(p);
      else if (chapterClose.open) chapterClose.padInput(p);
      else if (bay.open) bay.padInput(p);
      else if (comms.open) comms.padInput(p);
      else if (port.open) port.padInput(p);
      else if (chart.open && journey) chart.padInput(p);
      else if (course.open) course.padInput(p);
      else if (jobDone.open) jobDone.padInput(p);
      else if (ending.open) ending.padInput(p);
      else summary.padInput(p);
    }
    // a panel that stops the run takes the screen: the HUD steps back
    const open = panelOpen();
    if (open && !wasOpen) { tapGuard.arm(); if (input.device === 'touch') haptics.buzz('card'); }
    wasOpen = open;
    document.documentElement.classList.toggle('panel-open', open);
  };

  // ── the refit bay ──────────────────────────────────────────────────────
  // B, a pad's Back, the HUD's badge, or the pause card's button. In
  // flight while the alert is clear, and always at a port; not in battle (the HUD's state says which), and
  // when it will not open the HUD says why in a line.
  const openBay = () => {
    if (!started || comms.open || port.open || chart.open || course.open || ending.open || bay.open) return;
    const why = world.bayClosed();
    if (why) { hud.bayDenied(world, why); return; }
    setPaused(false);
    world.openBay();
  };
  hud.onBay = openBay;

  // ── start, pause ───────────────────────────────────────────────────────
  // The run waits behind the start card, so the first key or tap is the one
  // that launches, and in an embedded frame that click also gives the page
  // keyboard focus.
  let started = false;
  // an Arcade run is only kept when it ends: if the game breaks mid-run, keep its score and time before the crash card
  onCrashKeep(() => {
    if (!started || world.mode !== 'arcade' || reported || world.run.time < 1) return null;
    reported = true;
    try {
      recordRun(profile, world.run);
      persist(profile);
      return t('Your run so far is saved. Reload to play again.');
    } catch {
      return t('This run could not be saved. Reload to play again.');
    }
  });
  /** The pause card has been up since the launch: only a resume from it counts as the briefing read. */
  let carded = false;
  document.documentElement.classList.add('prelaunch');
  const setPaused = (on: boolean) => {
    if (on && !loop.paused && started) tapGuard.arm();
    // the first stop of the first run is the briefing; once read, it is the pause card
    if (!on && loop.paused && started && carded && !profile.briefed) { profile.briefed = true; persist(profile); }
    if (on && started) carded = true;
    callHold = false;
    loop.paused = on;
    if (!on && photo) setPhoto(false);
    if (on) showSettings(false);
    else { showLog(false); el('pause').classList.remove('nav-on', 'sofar-on', 'fb-on'); }
    document.documentElement.classList.toggle('paused', on && started);
    if (on) {
      input.reset();
      showBrief();
      pauseTip();
      showConsole(world, journey && world.mode === 'breakout' ? courseView(journey) : null, world.mode === 'arcade' ? bestsOf(profile, world.survival.id) : null);
    }
  };
  /** Photo mode, from the pause card: the HUD and the card step away and the camera drifts round the ship. Any key or tap brings the card back. */
  let photo = false;
  const setPhoto = (on: boolean) => {
    photo = on;
    sector.photo = on;
    document.documentElement.classList.toggle('photo', on);
    if (!on) el('p-go').focus({ preventScroll: true });
  };
  window.addEventListener('pointerdown', (e) => { if (photo) { e.preventDefault(); e.stopPropagation(); setPhoto(false); } }, true);
  /** The pause card's other face: engine colour and camera, kept off the card that explains the game. */
  const settingsOpen = () => el('pause').classList.contains('settings-on');
  const showSettings = (on: boolean) => {
    el('pause').classList.toggle('settings-on', on);
    if (on) el('pause').classList.remove('log-on', 'nav-on', 'sofar-on');
    showBrief();
    if (on) el('p-back').focus({ preventScroll: true });
  };
  /** The pause card's log face: the last lines said (ui/heard.ts). L in flight opens the card on it. */
  /** The pause card's Story so far face (ui/sofar.ts): the world, the Sentinels, what she knows, who is after her. */
  const sofarOpen = () => el('pause').classList.contains('sofar-on');
  const showSoFar = (on: boolean) => {
    const can = on && world.mode === 'breakout' && !!journey;
    el('pause').classList.toggle('sofar-on', can);
    if (can) { el('pause').classList.remove('nav-on', 'log-on', 'settings-on'); fillSoFar(journey!); el('p-sofarback').focus({ preventScroll: true }); }
    el('p-sofar').setAttribute('aria-pressed', String(can));
  };
  const logOpen = () => el('pause').classList.contains('log-on');
  const showLog = (on: boolean) => {
    el('pause').classList.toggle('log-on', on);
    if (on) { el('pause').classList.remove('nav-on', 'sofar-on'); showSettings(false); showHeard(); el('p-logback').focus({ preventScroll: true }); }
    showBrief();
  };
  /** The feedback face (F9, or the card's row while reports are on): a note, a picture of the moment, the save (ui/telemetry.ts). */
  let shotDue = false, feedbackShot: string | null = null;
  const feedbackOpen = () => el('pause').classList.contains('fb-on');
  // over the cold open, a card or the start-up screen there is no pause card to write on: flight and the card only
  const askFeedback = () => { if (!feedbackOpen() && !panelOpen() && calib < 0) shotDue = true; };
  const showFeedback = (on: boolean) => {
    el('pause').classList.toggle('fb-on', on);
    if (on) {
      el('pause').classList.remove('nav-on', 'log-on', 'sofar-on', 'settings-on');
      el('fb-state').textContent = t(feedbackShot ? 'A picture of this moment and your save go with it.' : 'Your save goes with it.');
      el<HTMLButtonElement>('fb-send').disabled = false;
      el<HTMLTextAreaElement>('fb-text').focus({ preventScroll: true });
    } else el('p-go').focus({ preventScroll: true });
  };
  const sendFeedback = async () => {
    const box = el<HTMLTextAreaElement>('fb-text'), go = el<HTMLButtonElement>('fb-send');
    go.disabled = true;
    el('fb-state').textContent = t('Sending…');
    let save: string | null = null;
    try { save = localStorage.getItem('wayward.journey'); } catch { /* none */ }
    const ok = await telemetry.note(box.value.trim(), feedbackShot, save);
    el('fb-state').textContent = t(ok ? 'Sent. Thank you.' : 'Couldn’t send it. Check the connection and try again.');
    if (!ok) { go.disabled = false; return; }
    box.value = '';
    feedbackShot = null;
    setTimeout(() => { if (feedbackOpen()) showFeedback(false); }, 1200);
  };
  /** The pause card's Navigation face (ui/nav.ts): the places in the system and the course. M in flight opens the card on it. */
  const nav = new NavScreen();
  const navOpen = () => el('pause').classList.contains('nav-on');
  const showNav = (on: boolean) => {
    const can = on && world.mode === 'breakout' && !!world.bk;
    el('pause').classList.toggle('nav-on', can);
    if (can) {
      el('pause').classList.remove('settings-on', 'log-on', 'sofar-on');
      nav.open(world);
      (document.querySelector('#nav-list .nav-row.sel') as HTMLElement | null)?.focus({ preventScroll: true });
    } else el('p-go').focus({ preventScroll: true });
    showBrief();
  };
  /** The briefing's live parts: its title, the bay's count, the settings' rows. */
  const showBrief = () => {
    const first = !profile.briefed;
    el('pause').classList.toggle('first', first);
    // the menu's head says Paused; the Arcade's card before its first launch names what the run asks
    el('pause-t').textContent = t(world.mode === 'arcade' && world.runTime < 1 ? 'Survive' : 'Paused');
    // the menu marks the face the panel shows
    el('p-set').setAttribute('aria-pressed', String(settingsOpen()));
    el('p-log').setAttribute('aria-pressed', String(logOpen()));
    el('p-paint-r').hidden = !el('paint').childElementCount;
  };
  /** The pause menu's foot: one tip for this mode and the controls in hand, not the one shown last (ui/tipcard.ts). */
  let pauseLast: TipDef | null = null;
  const pauseTip = () => {
    const tip = pickTip(tipsFor(world.mode === 'arcade' ? 'arcade' : 'breakout', input.device), pauseLast);
    el('pz-tip').hidden = !tip;
    if (!tip) return;
    pauseLast = tip;
    paintTip(tip, input.device, el('pz-key'), el('pz-cat'), el('pz-line'));
  };
  // Phones and tablets take the whole screen where the browser allows it
  // (Android, iPad; never an iPhone browser), and on its side where it can
  // lock that too (Android, once fullscreen). Both need a tap, and a touch
  // only counts once it lifts, so every tap in a run asks again until it
  // holds: after a launch from a press, or after a swipe out of fullscreen.
  const fullscreen = (launching = false) => {
    const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    if ((!started && !launching) || !coarse || document.fullscreenElement) return;
    try {
      const p = root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen?.();
      if (p instanceof Promise) p.then(landscape, () => {});
    } catch {
      // not allowed here: the game fits the window it has
    }
  };
  const landscape = () => {
    const o = screen.orientation as ScreenOrientation & { lock?: (to: 'landscape') => Promise<void> };
    o?.lock?.('landscape').catch(() => {});
  };
  window.addEventListener('pointerup', () => fullscreen(), true);
  /** Launch from the start card: the arcade, a new journey, or (`resume`) the saved one. */
  const launch = (mode: 'breakout' | 'arcade' = 'breakout', resume = false) => {
    if (started) return;
    launchRun(mode, resume);
    if (started) calibrate();
    // no start-up screen (the dev build): the intro at once
    if (introDue && calib < 0 && !calibLeaving) startIntro();
  };
  /** A new journey's intro is due: it plays once the start-up screen has gone, while she flies herself (World.cruise). */
  let introDue = false;
  const startIntro = () => {
    introDue = false;
    loop.paused = true;
    input.reset();
    intro.show(() => {
      el('app').classList.remove('intro-on');
      Object.assign(world.prev, world.ship);
      if (world.sortie.home && !world.tutor) world.train();
      setPaused(false);
      input.reset();
    });
  };
  const launchRun = (mode: 'breakout' | 'arcade', resume: boolean) => {
    if (mode !== profile.mode) {
      profile.mode = mode;
      persist(profile);
    }
    started = true;
    setTimeout(preloadPort, 4000);
    el('start').hidden = true;
    document.documentElement.classList.remove('prelaunch');
    fullscreen();
    window.focus();
    fit();
    setPaused(false);
    if (mode === 'arcade') {
      if (world.mode !== 'arcade' || world.survival.id !== profile.arcadeSurvival) world.restart({ survival: profile.arcadeSurvival, mode, carry: null });
      // a new player's first run opens with the lesson (roll, shoot, refit), not only the run after it
      if ((!profile.trained || TRAIN) && !world.tutor) world.train();
      showMode();
      // the first three runs show a sighted capital ship's two outcomes
      hud.capitalHelp = profile.life.runs < 3;
      hud.note(world, `${t('Run started')} · ${t(world.hull.name)}`);
      // how to play first: the pause card, until any key or tap
      setPaused(true);
      return;
    }
    let fresh = false;
    if (!resume || !journey || (journey.status === 'over' && !pending(journey))) {
      fresh = true;
      forget();
      // a journey left at the Threshold still goes into the Archive, the file unchosen
      if (journey && pending(journey)) recordJourney(profile, journeyRecord(journey));
      journey = newJourney(Math.floor(Math.random() * 1e9), false, NEW_SET, profile.survival, HUBS);
      saveJourney(journey);
    } else if (pending(journey)) return threshold(journey, [t('Journey resumed · you have passed the Threshold')]);
    else if (journey.status === 'chart') return openChart([t('Journey resumed · drive cooled; plot your next jump')]);
    startSortie(fresh);
    // a new journey opens on the intro (content/intro.ts: the government's broadcast, the Night Shift, Juno; owner, 11 December
    // 2026) over the game itself: the world held, the HUD away, and she flies herself round Cerro under it (World.cruise; owner,
    // 11 December 2026). Then the helm is hers and the opening's lesson begins ahead of her (sheet A), no card first
    // ...only once the start-up screen has gone (owner, 11 December 2026: the intro never covers the loading screen)
    if (fresh) {
      loop.paused = true;
      world.cruiseClear();
      el('app').classList.add('intro-on');
      introDue = true;
      return;
    }
    setPaused(true);
  };

  const input = new Input(
    {
      layer: el('touch'), stick: el('stick'), knob: el('knob'), fire: el('fire'), torpedo: el('torp'), brk: el('brk'), roll: el('roll'), goal: el('objective'),
    },
    () => (started ? (calib >= 0 || calibLeaving ? undefined : photo ? setPhoto(false) : panelOpen() ? undefined : settingsOpen() ? showSettings(false) : logOpen() ? showLog(false) : navOpen() ? showNav(false) : setPaused(!loop.paused)) : menuEnter()),
    () => openBay(),
    () => toggleAutopilot(),
  );

  let lastRun: unknown = null, lastSystem = '', wasPaused = true;
  /** The tier the renderer is set up for, so a change of drawing size alone does not rebuild it. */
  let shownTier = quality.tier;

  const slowmo = new SlowMo();
  const loop = new FixedStepLoop({
    step(dt) {
      const frame = input.sample();
      // auto-fire (Settings, touch only): the lasers fire while a ship (never rock or traffic) sits in the torpedo's sights
      if (prefs.autoFire && world.lock !== null && (world.aliens.some((a) => a.id === world.lock) || world.lock === DEN_ID || world.command.targetable()?.id === world.lock)) frame.fire = true;
      world.step(dt, frame);
      debug.step();
    },
    render(alpha, frameDt) {
      const dt = loop.paused ? 0 : frameDt;
      const events = world.drain();
      if (world.tutor?.done && !profile.trained) { profile.trained = true; persist(profile); hud.note(world, t(world.tutor.skipped ? 'Training skipped' : 'Training complete · you are ready to fly')); }
      // the Wanted bar is explained by a tip on the pause screen and the start-up screen (content/tips.ts), not under the objective
      // (owner, 4 December 2026: it made no sense there)
      // a kill lands harder for a beat of stillness (never with reduced motion)
      const hold = sector.react(events);
      // and never on a slow frame, where a held beat is a whole frame the helm does nothing
      if (hold > 0 && !sector.reduceMotion && frameDt < 1 / 30) loop.freeze(hold);
      // a big kill slows the clock for a moment; a pause, a pop-up or reduced motion lets it go at once
      if (sector.slow) { slowmo.request(sector.slow.scale, sector.slow.secs); sector.slow = null; }
      if (loop.paused || sector.reduceMotion || !world.alive) slowmo.clear();
      loop.timeScale = slowmo.step(dt);
      hud.events(events, world);
      // a job paid at the port says so, in a pop-up that holds the world (the lane's are a quiet notice, hud.ts)
      for (const e of events) if (e.type === 'jobDone' && e.at === 'port') jobsPaid.push(e);
      // a job done is done, and its pay hers, whatever becomes of the tab; and Calloway, beaten at the last gate, stays beaten
      if (events.some((e) => e.type === 'jobEnd' || (e.type === 'bossDestroyed' && !!world.gathering)) && world.alive && world.phase !== 'over') keepAnswer();
      if (jobsPaid.length && !jobDone.open && started) {
        const e = jobsPaid.shift()!;
        const was = loop.paused;
        loop.paused = true;
        input.reset();
        jobDone.show(e, () => { loop.paused = was; input.reset(); });
      }
      radio.events(events);
      if (world.unheard.length) radio.unheard(world.unheard);
      if (world.logged.length) radio.logged(world.logged);
      if (input.device === 'touch') {
        haptics.events(events);
        // a roll just began: its cooldown jumped back up
        if (world.ship.rollCooldown > rollWas) haptics.buzz('roll');
      }
      rollWas = world.ship.rollCooldown;
      if (started && world.call && !callHold && !loop.paused && !panelOpen()) { callHold = true; loop.paused = true; input.reset(); }
      else if (callHold && !world.call) { callHold = false; if (!panelOpen()) { loop.paused = false; input.reset(); } }
      radio.sync(world.call, world.callUntil - world.runTime);
      // the title covers the canvas and the HUD: nothing to draw until the first launch, but a pad walks its list
      if (!started) return titlePad();
      // under the intro she flies herself, the world held round her (World.cruise): drawn live, in no pause card's light
      const cruising = intro.open && loop.paused;
      if (cruising) world.cruise(Math.min(frameDt, 0.1));
      sector.console = bay.open ? bay.zone : loop.paused && started && !cruising ? 'brief' : null;
      sector.covered = bay.covers;
      sector.blind = port.open;
      // a card that stops the world (hail, comms, dock, bay) stops stepping: drawn between two old steps the ship and the hulls would shimmer back and forth, so hold on the latest
      const live = world.phase === 'play' || (world.phase === 'comms' && !!world.comms && world.comms.slow > 0);
      perf?.begin();
      telemetry.begin();
      sector.frame(world, live && !cruising ? alpha : 1, cruising ? frameDt : dt, frameDt);
      // the jump: the HUD steps back, and the view goes pale teal at the end of it; once the sortie is over the veil lifts again, off the chart
      el('app').classList.toggle('warping', sector.jumping);
      // (coming out of the wormhole the veil goes quickly, onto the throat still round her)
      // a camera cut scene: the autopilot flies her while it plays (World.cinematic)
      world.cinematic = sector.cutScene;
      // (a long hold sinks to dark, and a veil left up with the world flying comes down: ui/veil.ts)
      stepVeil(curtain, { dt: Math.min(frameDt, 0.25), now: performance.now(), warp: sector.warpVeil, exiting: sector.exiting, over: world.phase === 'over', flying: !loop.paused && world.phase === 'play' });
      el('warp').style.opacity = curtain.veil.toFixed(3);
      el('warp-dim').style.opacity = curtain.dim.toFixed(3);
      tour?.frame();
      hud.update(world, sector, frameDt);
      perf?.end();
      telemetry.end(sector.drawing && !loop.paused && calib < 0);
      // the feedback note's picture: the frame just drawn, before the browser clears it
      if (shotDue) { shotDue = false; feedbackShot = snapshot(canvas); if (!loop.paused) setPaused(true); showFeedback(true); }
      if (started) stops();
      if (!perf) debug.frame(frameDt, renderer, quality, input, loop.paused);
    },
    measure(dt) {
      // a new system, or a panel just closed: the first frames are slow for their own reasons, so the governor waits
      const system = world.mode === 'breakout' ? world.sortie.system : '';
      if (world.run !== lastRun || system !== lastSystem || (wasPaused && !loop.paused)) { lastRun = world.run; lastSystem = system; quality.hold(calib >= 0 ? CALIB_GRACE : GRACE); }
      wasPaused = loop.paused;
      if (calib >= 0) { calibFrame(dt); return; }
      // the refit bay or the port hides the scene: those quick empty frames would read as room to climb (Chrome on an M1
      // went up to Medium in the bay and judged it again in flight: docs/PERF.md pass 26), so they are not measured
      if (!sector.drawing) { if (!loop.paused) quality.hold(GRACE); return; }
      // down at once when the frames are too slow; up only while the world is held (a pop-up, the pause card), never in flight
      if (!loop.paused ? quality.sample(dt) : started && !curtain.settling && !bay.open && quality.stepUp()) applyQuality();
    },
  });
  /** The governor moved: a new drawing size, an even 30, or a new tier (new shaders). */
  const applyQuality = () => {
    if (quality.tier !== shownTier) {
      shownTier = quality.tier;
      matchTier(renderer, quality.tier);
      sector.setTier(quality.tier);
      void sector.warm();
    }
    fit();
    loop.minInterval = saver || quality.thirty ? 1 / 30 : 0;
    // a phone or tablet keeps where play settled too, so the next launch does not stutter down the same steps again;
    // that launch still tries one step better behind the start-up screen, so a heavy fight heals (docs/PERF.md pass 32)
    if (coarse && calib < 0) keepTier();
  };
  /**
   * The start-up screen, on every launch from the title (owner 2026-11-27: "always shown"; a game opened fresh played its first
   * seconds stuttering and at a quality still moving). In-theme, over a held world, it waits until the game is really ready:
   * first every shader linked and the run's world drawn once (the title's warm-up, then rounds for what the launch made), then
   * a quick verdict from the governor on real frames, so a device with nothing kept finds its tier and size unseen and one
   * with a kept setting confirms it. It lifts once the verdict comes with no step waiting.
   */
  let calib = -1, calibReady = false, calibAt = 0, calibLeaving = false;
  /** What the gauge can truthfully count: the shaders linked (`calibBooted`), the warm rounds drawn, the verdict window run. */
  let calibBooted = false, calibRounds = 0, calibGauge = 0, calibStart = 0, calibExpect = CALIB_EXPECT;
  const calibScreen = new CalibScreen();
  const calibrate = () => {
    if (dev) return;
    telemetry.mark('launch');
    calib = 0;
    calibAt = performance.now();
    calibReady = false;
    calibBooted = false;
    calibRounds = 0;
    calibGauge = 0;
    calibStart = performance.now();
    try {
      const v = Number(localStorage.getItem(CALIB_KEY));
      calibExpect = v > 0 ? Math.min(CALIB_EXPECT_MAX, Math.max(CALIB_EXPECT_MIN, v)) : CALIB_EXPECT;
    } catch { calibExpect = CALIB_EXPECT; }
    quality.quick = true;
    // every launch starts from the last verdict, not from where the last run's fights left it, and tries one step better:
    // a verdict that came from a bad moment heals a step a launch (a private window, judged fresh, played better: pass 31)
    if (pinned < 0 && !saver && !quality.pinned) {
      quality.restore(verdict, fresh);
      quality.probe(fresh);
      applyQuality();
    }
    loop.paused = true;
    calibLeaving = false;
    calibScreen.show(world.mode === 'arcade' ? 'arcade' : 'breakout', input.device);
    const ready = () => {
      if (calib < 0) return;
      calibReady = true;
      calibBooted = true;
      calibAt = performance.now();
      quality.hold(CALIB_GRACE);
    };
    const linked = () => { calibBooted = true; };
    void Promise.race([booted.then(linked).then(() => warmRounds(-1, 0, (n) => { if (calib >= 0) calibRounds = n; })), new Promise((r) => setTimeout(r, CALIB_WARM_MAX * 1000))]).then(ready, ready);
  };
  const calibFrame = (dt: number) => {
    // the world stays held under the screen, whatever a key or a card asked for meanwhile
    loop.paused = true;
    // a frame held up by a shader link counts as one frame, not as the seconds it took
    calib += Math.min(dt, 0.1);
    // frames while shaders link are not the machine: measured only once the warm-up is done
    if (calibReady && sector.drawing && quality.sample(dt)) applyQuality();
    // one smooth sweep, paced by how long this device took last time; a step not yet done holds it back (CALIB_EXPECT)
    const pace = paced((performance.now() - calibStart) / 1000, calibExpect);
    const cap = !calibBooted ? 0.35 : !calibReady ? 0.7 : quality.quiet ? 0.99 : 0.97;
    calibGauge = Math.max(calibGauge, Math.min(pace, cap));
    calibScreen.set(calibGauge);
    // the cap is wall time from the end of the warm-up: a device too slow to judge quickly still gets to play
    if (calibReady && ((calib > CALIB_MIN && quality.quiet) || performance.now() - calibAt > CALIB_MEASURE_MAX * 1000)) calibrated();
  };
  const calibrated = () => {
    calib = -1;
    telemetry.mark('ready');
    // how long this start took, blended with the last, paces the next one's gauge
    try {
      const took = (performance.now() - calibStart) / 1000, last = Number(localStorage.getItem(CALIB_KEY));
      localStorage.setItem(CALIB_KEY, (last > 0 ? (last + took) / 2 : took).toFixed(2));
    } catch { /* private window: the default next time */ }
    quality.quick = false;
    keepTier();
    // the ready flash holds the world a moment longer; then, as the screen irises out, back to what the launch asked
    // for: the how-to card in the Arcade, flight in a new journey
    calibLeaving = true;
    calibScreen.ready(() => {
      calibLeaving = false;
      if (introDue) return startIntro();
      loop.paused = document.documentElement.classList.contains('paused') || panelOpen();
      input.reset();
    });
  };
  loop.minInterval = saver || quality.thirty ? 1 / 30 : 0;
  // the player's device settings: touch layout, auto-fire, the stick, the compact HUD, the camera view (ui/prefs.ts)
  // a tablet's stick ring is larger and its steering gentler by default (docs/PERF.md pass 32)
  document.documentElement.classList.toggle('tablet', tablet);
  const prefs = new DevicePrefs(coarse, haptics, sector.rig, tablet);
  prefs.paint();
  const paintSaver = () => {
    for (const id of ['s-saver', 'p-saver']) {
      el(id).classList.toggle('on', saver);
      el(id).setAttribute('aria-pressed', String(saver));
      el(`${id}-v`).textContent = t(saver ? 'On' : 'Off');
    }
  };
  const setSaver = (on: boolean) => {
    saver = on;
    try { localStorage.setItem(SAVER_KEY, on ? '1' : '0'); } catch { /* not kept */ }
    loop.minInterval = on ? 1 / 30 : 0;
    // on: the low tier now. off: back to where a phone starts, and the governor judges again
    quality.pin(on ? 0 : pinned >= 0 ? pinned : firstTier());
    if (!on && pinned < 0) quality.pin(null);
    shownTier = quality.tier;
    matchTier(renderer, quality.tier);
    sector.setTier(quality.tier);
    fit();
    void sector.warm();
    paintSaver();
  };
  paintSaver();
  /** Performance reports (Settings): on, this device sends its frame times; the reports page reads them. */
  const paintReports = () => {
    for (const id of ['s-reports', 'p-reports']) {
      el(id).classList.toggle('on', telemetry.on);
      el(id).setAttribute('aria-pressed', String(telemetry.on));
      el(`${id}-v`).textContent = t(telemetry.on ? 'On' : 'Off');
    }
    el('s-reportpage').hidden = !telemetry.on;
    el('p-fb').hidden = !telemetry.on;
  };
  paintReports();
  loop.paused = true;
  // dev server only: a handle for tools/shots.mjs to put any screen up
  if (import.meta.env.DEV) Object.assign(window, { wayward: { world, sector, hud, renderer, loop, launch, startSortie, openChart, chart, cut, get journey() { return journey; } } });

  // a phone held upright, or an iPhone browser with its bars out, covers the game and pauses a run (ui/bars.ts)
  watchScreen(canvas, iphoneBrowser, () => { if (started && !panelOpen()) setPaused(true); });

  // The title is a list of buttons: nothing starts from a tap on the picture. Enter, or a pad's start, presses the row that has the focus.
  const menuEnter = () => {
    const f = document.activeElement;
    if (f instanceof HTMLElement && el('start').contains(f) && f.closest('.st-row')) f.click();
    else rows()[0]?.click();
  };
  /**
   * A pad on the title walks it as the keys do: the d-pad or stick moves (and steps the difficulty left and right), A presses the
   * row with the focus, B goes back. Start already presses it (Input's pause).
   */
  const titlePad = () => {
    const p = padNav.poll();
    const key = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    if (p.up) key('ArrowUp');
    else if (p.down) key('ArrowDown');
    else if (p.left) key('ArrowLeft');
    else if (p.right) key('ArrowRight');
    if (p.a) menuEnter();
    else if (p.b) key('Escape');
  };
  /**
   * A row whose work takes a moment (a run built, a page opened): the row lights and breathes at once, the title stops taking
   * presses, and the work starts once that has been painted, so a press is never followed by a still screen (title.css .st-wait).
   */
  let going = false;
  function go(row: HTMLElement | null, f: () => void, leaving = false): void {
    if (going || started) return;
    going = true;
    row?.classList.add('st-wait');
    el('start').classList.add('st-going');
    // a row that opens another page stays lit until the page goes
    const done = () => { going = false; row?.classList.remove('st-wait'); el('start').classList.remove('st-going'); };
    // back to this page from the one it opened (the browser's page cache): the title answers again
    if (leaving) addEventListener('pageshow', () => {
      done();
      if (!document.documentElement.classList.contains('st-away')) return;
      document.documentElement.classList.remove('st-away');
      el('calib').classList.remove('on', 'idle', 'locked');
      el('start').hidden = false;
    }, { once: true });
    // a launch asks for the whole screen inside the press itself, where the browser still counts it as the player's
    else fullscreen(true);
    requestAnimationFrame(() => setTimeout(() => {
      try { f(); } finally { if (!leaving) done(); }
    }, 0));
  }
  const press = (id: string, f: () => void) => {
    el(id).addEventListener('click', (e) => { e.stopPropagation(); f(); });
    el(id).addEventListener('pointerdown', (e) => e.stopPropagation());
  };
  press('m-continue', () => go(el('m-continue'), () => launch('breakout', true)));
  press('m-journey', () => {
    pick = 'breakout';
    startOpts.arcade = false;
    startOpts.render();
    showStep('diff');
    // while the difficulty is chosen, paint the new journey's first sky (the same whatever the seed)
    setTimeout(() => { if (!started && step === 'diff') sector.stageSortieSky(sortieDef(newJourney(1, false, NEW_SET, profile.survival, HUBS))); }, 120);
  });
  // Arcade's difficulty step opens on the last one chosen, so a returning player begins with one more tap
  press('m-arcade', () => {
    pick = 'arcade';
    startOpts.arcade = true;
    startOpts.render();
    showStep('diff');
    if (world.mode !== 'arcade' || world.survival.id !== profile.arcadeSurvival) { world.restart({ survival: profile.arcadeSurvival, mode: 'arcade', carry: null }); stageSky(); }
  });
  press('m-settings', () => showStep('set'));
  // Race is its own page, at /race (public/early.js shows the loading screen until its title is up)
  press('m-race', () => go(el('m-race'), () => {
    (window as unknown as { __stAway?: (what: string) => void }).__stAway?.('race');
    location.href = new URL('race', location.origin + location.pathname).href;
  }, true));
  // Online: the cards, then two ways in, Play now and Invite a friend (ui/online.ts); each opens the mode's own page
  press('m-online', () => showStep('online'));
  press('o-duel', () => { online.mode = 'duel'; showStep('way'); });
  press('o-race', () => { if (ONLINE_READY.race) { online.mode = 'race'; showStep('way'); } });
  press('o-back', () => showStep('menu'));
  press('w-back', () => showStep('online'));
  // an online game is its own page: the loading screen goes up at once and stays up until that page's own screen is ready,
  // so the menu never shows on the way (public/early.js __stAway)
  const openPage = (row: string, page: string) => go(el(row), () => {
    (window as unknown as { __stAway?: (what: string) => void }).__stAway?.(online.mode);
    location.search = page;
  }, true);
  // the two ways in (owner, 26 December 2026): play the computer, or share a link that makes a match for a friend to join
  press('w-quick', () => openPage('w-quick', online.mode === 'race' ? racePage.bots() : duelPage.bots()));
  press('w-invite', () => {
    if (going) return;
    el('w-invite').classList.add('st-wait');
    invite(online.mode, coarse, (page) => openPage('w-invite', page), (line) => { el('w-invite-s').textContent = line; el('w-invite-s').hidden = false; });
  });
  press('d-back', () => showStep('menu'));
  press('s-back', () => showStep('menu'));
  press('s-saver', () => setSaver(!saver));
  press('s-reports', () => { telemetry.toggle(); paintReports(); });
  press('s-reportpage', () => { window.open('/reports', '_blank', 'noopener'); });
  press('s-lefty', () => prefs.setLefty(!prefs.lefty));
  press('s-review', () => go(el('s-review'), () => { location.search = '?dev'; }, true));
  press('chapter', () => { const j = restartChapter(); if (j) { journey = j; showResume(); } });
  press('restore', () => { const j = restoreJourney(); if (j) { journey = j; showResume(); } });
  // the pointer moves the highlight the way the arrows do
  for (const r of document.querySelectorAll<HTMLElement>('#start .st-row')) r.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') r.focus({ preventScroll: true }); });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    // the feedback note: Escape closes it, every other key is typing
    if (feedbackOpen()) { if (e.code === 'Escape') { e.preventDefault(); showFeedback(false); } return; }
    // F9 sends feedback from anywhere in play, with a picture of this moment (docs/PERF.md "Reports from real devices")
    if (e.code === 'F9' && started && telemetry.on) { e.preventDefault(); askFeedback(); return; }
    if (!started) {
      if (startOpts.logbookOpen) { if (e.code === 'Escape') startOpts.logbook(false); return; }
      // Up and Down walk the rows, Back (Esc, Backspace) leaves a step, Enter presses the row that has the focus
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        e.preventDefault();
        const all = rows();
        const at = all.indexOf(document.activeElement as HTMLElement);
        const next = all[at < 0 ? (e.code === 'ArrowDown' ? 0 : all.length - 1) : (at + (e.code === 'ArrowDown' ? 1 : -1) + all.length) % all.length];
        next?.focus({ preventScroll: true });
        // on a short screen the title scrolls: keep the row the keys landed on in view
        next?.scrollIntoView({ block: 'nearest' });
        return;
      }
      // in the difficulty list Left and Right step through Easy, Normal, Hard as well
      if (step === 'diff' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && document.activeElement?.closest('#mods')) {
        const all = [...document.querySelectorAll<HTMLButtonElement>('#mods button')];
        const at = all.indexOf(document.activeElement as HTMLButtonElement);
        all[Math.max(0, Math.min(all.length - 1, at + (e.code === 'ArrowRight' ? 1 : -1)))]?.focus();
        return;
      }
      // the two Online cards sit side by side: Left and Right move between them
      if (step === 'online' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && document.activeElement?.closest('.on-cards')) {
        (e.code === 'ArrowRight' ? el('o-race') : el('o-duel')).focus();
        return;
      }
      if ((e.code === 'Escape' || e.code === 'Backspace') && step !== 'menu') { showStep(step === 'way' ? 'online' : 'menu'); return; }
      // Enter on a focused button presses that button; with none, the first row
      if ((e.code === 'Enter' || e.code === 'Space') && !(e.target instanceof HTMLButtonElement)) menuEnter();
      return;
    }
    if (startOpts.logbookOpen) { if (e.code === 'Escape') startOpts.logbook(false); return; }
    if (photo) { setPhoto(false); return; }
    if (panelOpen()) return;
    if (e.code === 'Tab') e.preventDefault();
    // Any key resumes, except the pause keys themselves: Input has already
    // toggled on those, and answering them here as well would undo it.
    // in Settings a key does not resume: Backspace goes back, the pause keys are Input's
    if (settingsOpen()) { if (e.code === 'Backspace') showSettings(false); return; }
    // the Navigation face: ↑ ↓ choose, Enter sets the course, Backspace goes back to the card, M closes it and flies on
    if (navOpen()) {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); nav.move(-1); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); nav.move(1); }
      else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); nav.go(); }
      else if (e.code === 'Backspace') showNav(false);
      else if (e.code === 'KeyM') setPaused(false);
      return;
    }
    if (e.code === 'KeyM' && world.mode === 'breakout' && world.bk && !callHold) { if (!loop.paused) setPaused(true); showNav(true); return; }
    // the log face: L or Backspace goes back to the card; L in flight, or on the card, opens it
    if (logOpen()) { if (e.code === 'Backspace' || e.code === 'KeyL') showLog(false); return; }
    if (sofarOpen()) { if (e.code === 'Backspace') showSoFar(false); return; }
    if (e.code === 'KeyL' && world.mode === 'breakout' && !callHold) { if (!loop.paused) setPaused(true); showLog(true); return; }
    // Enter skips Ned's yard while it plays (World.skipYard)
    if (e.code === 'Enter' && !loop.paused && world.yardSkippable) { e.preventDefault(); world.skipYard(); return; }
    // Q asks ADA-1 where things stand (sim/ask.ts): in flight only
    if (e.code === 'KeyQ' && !loop.paused && !callHold && !e.repeat) { askAda(); return; }
    // G (or a click on the objective) switches the autopilot on or off (sim/autopilot.ts): in flight only
    if (e.code === 'KeyG' && !loop.paused && !callHold && !e.repeat) { toggleAutopilot(); return; }
    // a call holds the world itself: its own keys (and any held key) must not lift that hold from under the card
    // Tab (Shift+Tab back) switches the camera view in flight; while paused it only resumes, as any key does
    if (e.code === 'Tab' && !loop.paused) prefs.nextView(e.shiftKey ? -1 : 1);
    if (loop.paused && !callHold && !PAUSE_KEYS.includes(e.code)) setPaused(false);
    if (e.code === 'KeyB') openBay();
    if (e.code === 'KeyZ') zoom(sector.rig.zoom === ZOOMS.length - 1 ? -sector.rig.zoom : 1); // cycles round
    if (e.code === 'KeyC') prefs.nextView(); // the camera view, as Tab and Settings
    if (e.code === 'Minus') zoom(1);
    if (e.code === 'Equal') zoom(-1);
  });

  // Leaving the tab or the window pauses, as in the original. Coming back
  // waits for the player: a key or a tap resumes.
  /** Ask ADA-1 where things stand: the journey places her on the Wall (Q). */
  function askAda(): void {
    const j = journey;
    if (!j || world.mode !== 'breakout') return;
    const set = j.chart.regionSet ?? 'three';
    world.askAda(wallRegion(j.trail.length, viewOf(j.chart, j.at), set), set);
  }
  /** The autopilot (sim/autopilot.ts): a tap or a click on the objective, or G, flies her toward it; again, or any helm, hands it back. */
  function toggleAutopilot(): void {
    if (!started || loop.paused || callHold) return;
    world.setAutopilot(!world.autopilot);
  }
  // a tap or a click on the objective; the flight controls never see it (where the touch layer lies over it, it passes the tap on: input/touch.ts)
  document.getElementById('objective')!.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); toggleAutopilot(); });

  const away = () => { if (started) setPaused(true); };
  // A phone can take the GPU back while the page sleeps. Without preventDefault
  // the canvas stays black for good; with it, three.js rebuilds on restore, and
  // the sky, its reflections and the cloud and smoke atlases are baked again.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); away(); });
  canvas.addEventListener('webglcontextrestored', () => { sector.restoreContext(); fit(); });
  // A phone closes background tabs often (a call, a few other apps), and a journey saves at gates and ports: when the
  // page is hidden mid-system, the hold and everything else carried is saved as a port would (2026-11-23), so a closed
  // tab costs the system's flight, never its Cyrite. Not in the opening, which starts again from the top by design.
  const keepPlace = () => {
    if (!coarse || !started || !journey || world.mode !== 'breakout' || journey.status !== 'sortie') return;
    if (!world.alive || world.phase === 'over' || world.sortie.home) return;
    keepAll();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { keepPlace(); away(); } });
  window.addEventListener('pagehide', keepPlace);
  window.addEventListener('blur', away);
  // so does a swipe out of fullscreen, and the tap that resumes takes it back
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) away(); });
  // touch has no key to pause with: a small button, out of both thumbs' way
  // It pauses as the finger lifts, not as it lands: a card opened on the landing put Save & exit under the
  // same tap's click (phones, 2026-11-23). The tap guard below swallows that click whatever lies under it.
  el('pause-b').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  el('pause-b').addEventListener('pointerup', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (started && !loop.paused && !panelOpen()) setPaused(true);
  });
  el('pause-b').addEventListener('click', (e) => e.stopPropagation());
  // a phone's menu that runs past the screen fades at the foot while more lies below it (pause.css .more)
  const pzNav = document.querySelector<HTMLElement>('#pause .pz-nav')!;
  const navMore = () => pzNav.classList.toggle('more', pzNav.scrollTop + pzNav.clientHeight < pzNav.scrollHeight - 2);
  pzNav.addEventListener('scroll', navMore, { passive: true });
  new ResizeObserver(navMore).observe(pzNav);
  new MutationObserver(navMore).observe(el('pause'), { attributes: true, attributeFilter: ['class'] });
  // A tap on the shade round the menu steps back a face, or resumes. Taps and drags on the menu, the panel or the tip never
  // do: on a phone the panel scrolls under the thumb, and a resume on the landing closed it before it could (2026-12-19).
  // It answers as the finger lifts, and only to a tap that stayed put: a drag is a scroll, not a tap.
  const PAUSE_KEEP = '.pz-nav, .pz-panel, .pz-tip, .pz-state';
  let shadeTap: { id: number; x: number; y: number } | undefined;
  el('pause').addEventListener('pointerdown', (e) => {
    shadeTap = undefined;
    if (e.target instanceof Element && e.target.closest(PAUSE_KEEP)) return;
    e.preventDefault();
    shadeTap = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  el('pause').addEventListener('pointercancel', () => { shadeTap = undefined; });
  el('pause').addEventListener('pointerup', (e) => {
    const t = shadeTap;
    shadeTap = undefined;
    if (!t || t.id !== e.pointerId || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12) return;
    if (e.target instanceof Element && e.target.closest(PAUSE_KEEP)) return;
    if (settingsOpen()) showSettings(false);
    else if (logOpen()) showLog(false);
    else if (navOpen()) showNav(false);
    else setPaused(false);
  });
  // the briefing's buttons answer themselves, without resuming underneath
  const act = (id: string, f: () => void) => {
    el(id).addEventListener('pointerdown', (e) => e.stopPropagation());
    el(id).addEventListener('click', (e) => { e.stopPropagation(); f(); });
  };
  act('p-set', () => showSettings(!settingsOpen()));
  act('p-back', () => showSettings(false));
  act('p-log', () => showLog(!logOpen()));
  act('p-reports', () => { telemetry.toggle(); paintReports(); });
  act('p-fb', () => askFeedback());
  act('fb-send', () => { void sendFeedback(); });
  act('fb-back', () => showFeedback(false));
  act('yard-skip', () => world.skipYard());
  act('p-nav', () => showNav(true));
  act('p-course', () => showNav(true));
  act('nav-go', () => nav.go());
  act('p-logback', () => showLog(false));
  act('p-sofar', () => showSoFar(!sofarOpen()));
  act('p-sofarback', () => showSoFar(false));
  // the intro again, from Story so far (owner's leftover, 12 December 2026): over the paused world, the card stepping away as in photo mode
  act('p-intro', () => {
    if (intro.open) return;
    document.documentElement.classList.add('replay');
    el('app').classList.add('intro-on');
    intro.show(() => {
      el('app').classList.remove('intro-on');
      document.documentElement.classList.remove('replay');
      input.reset();
      el('p-intro').focus({ preventScroll: true });
    });
  });
  act('p-saver', () => setSaver(!saver));
  act('p-lefty', () => prefs.setLefty(!prefs.lefty));
  act('p-compact', () => prefs.toggleCompact());
  for (const b of prefs.camButtons) act(b.id, () => prefs.setView(b.dataset.view as CameraView));
  press('s-view', () => prefs.nextView());
  press('s-compact', () => prefs.toggleCompact());
  act('p-stick', () => prefs.toggleStick());
  press('s-stick', () => prefs.toggleStick());
  act('p-steer', () => prefs.nextSteer());
  press('s-steer', () => prefs.nextSteer());
  act('p-buzz', () => prefs.toggleBuzz());
  press('s-buzz', () => prefs.toggleBuzz());
  act('p-autofire', () => prefs.toggleAuto());
  act('p-btnsize', () => prefs.nextSize());
  press('s-autofire', () => prefs.toggleAuto());
  press('s-btnsize', () => prefs.nextSize());
  act('p-go', () => setPaused(false));
  act('p-photo', () => setPhoto(true));
  // Story mode saves the journey as it stands (the last chart or dock); the arcade just leaves. Either way the page reloads to the title
  act('p-exit', () => {
    if (journey && world.mode === 'breakout') saveJourney(journey);
    location.reload();
  });
  // iOS Safari ignores user-scalable=no for pinch zoom; this is what stops it.
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  // Development only: lets an automated check step the loop while the tab is
  // hidden (no animation frames) and read the state back. Stripped from builds.
  if (import.meta.env.DEV) Object.assign(window, { __ab: { world, loop, sector, renderer, input, launch, hud, profile, journey: () => journey, clearJourney, setPaused, showNav, showLog, berth, chapterClose, intro, course } });

  // the review world has no title: it opens in the gallery, flying
  if (dev) { launch('arcade'); setPaused(false); }
  // `?chapter` is the review menu's "Play the Story from a chapter": the journey it saved, resumed at once
  else if (params.has('chapter') && journey) launch('breakout', true);
  // `?expanse` (review): a finished journey flown on into the Expanse, `?expanse=3` from the third sector
  else if (params.has('expanse')) {
    journey = newJourney(Math.floor(Math.random() * 1e9), false, NEW_SET, profile.survival, HUBS);
    startExpanse(journey);
    journey.expanse!.sector = Math.max(1, Number(params.get('expanse')) || 1);
    saveJourney(journey);
    launch('breakout', true);
  }
  // `?hubs=halden|kessel|belt|deep|yards|hollows|last` (review): a hub journey flying into that hub system (content/hubs.ts, sim/skip.ts)
  else if (HUB_PICKS.includes(params.get('hubs') as HubPick)) {
    journey = journeyAtHub(Math.floor(Math.random() * 1e9), profile.survival, params.get('hubs') as HubPick);
    saveJourney(journey);
    launch('breakout', true);
  }
  loop.start();
  // the title's buttons answer from here: what came before was the game being built behind it. A press made meanwhile was kept
  // by public/early.js; it is pressed now.
  telemetry.mark('title');
  document.documentElement.classList.remove('st-boot');
  // back from a Duel (`?online`): the Online screen again, and a clean address
  if (new URLSearchParams(location.search).has('online')) {
    history.replaceState(null, '', location.pathname);
    if (!started) showStep('online');
  }
  const early = (window as unknown as { __stTap?: string }).__stTap;
  if (early) {
    const row = document.getElementById(early);
    row?.classList.remove('st-wait');
    if (!started && row && !row.hidden) row.click();
  }
}

/** Wayward Race's own address, /race (a trailing slash is sent back to /race by the worker). */
function racePath(): boolean { return /\/race\/?$/.test(location.pathname); }
// The review world's code is fetched only for ?dev.
const reviewing = new URLSearchParams(location.search).has('dev');
// ?fingerprint prints the maths fingerprint instead of the game, to compare two devices before a duel (docs/DUEL.md).
if (new URLSearchParams(location.search).has('fingerprint')) void import('./ui/fingerprint').then((m) => m.showFingerprint(el('app')));
// ?duel: two players on one screen (docs/DUEL.md), its own small app
else if (new URLSearchParams(location.search).has('duel')) void import('./duel/app').then((m) => m.startDuel(el('app')));
// /race (or ?race): Wayward Race, its own small app with its own front door (docs/RACE.md)
else if (racePath() || new URLSearchParams(location.search).has('race')) void import('./race/app').then((m) => m.startRace(el('app')));
else (reviewing ? import('./review') : Promise.resolve(null)).then((review) => boot(review));
installCrashCard();
