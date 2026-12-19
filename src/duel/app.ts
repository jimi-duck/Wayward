import '../styles/duel.css';
import { CELL_NAME, DUEL_SHIPS, duelShip, type DuelShipId } from '../content/duel';
import { FixedStepLoop } from '../core/loop';
import { DuelInput, KEY_HINTS } from '../input/duel';
import { DuelView } from '../render/duel';
import { TIERS, tierIndex } from '../render/quality';
import { createRenderer, fitRenderer } from '../render/renderer';
import { botControls } from '../sim/duel/bot';
import { DuelWorld, type DuelEvent } from '../sim/duel/world';
import { t } from '../i18n';

// ── the Duel on one screen ─────────────────────────────────────────────────
// `?duel` (the title's "Duel"): two players pick a ship each, then fight in a
// rock arena, the screen split down the middle, until one of them leaves
// (docs/DUEL.md). Pausing is fine here: both players are at the same screen.

type Phase = 'pick' | 'fight' | 'paused' | 'over';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const PLAYER = [t('Player 1'), t('Player 2')] as const;

export function startDuel(root: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  // two views at once: one step down from the computer's usual High, unless ?quality says otherwise
  const tier = TIERS[Math.max(0, tierIndex(params.get('quality') ?? 'medium'))]!;
  const canvas = h('canvas', 'du-view');
  const ui = h('div', 'du-ui');
  root.replaceChildren(canvas, ui);
  const renderer = createRenderer(canvas, tier);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const input = new DuelInput();

  let phase: Phase = 'pick';
  const picks: [DuelShipId, DuelShipId] = ['wayward', 'scout'];
  const ready = [false, false];
  let world: DuelWorld | null = null;
  let view: DuelView | null = null;
  let pending: DuelEvent[] = [];

  // ── the picker ──
  const pickSheet = h('div', 'sheet du-pick');
  const pickPanel = h('div', 'panel du-pick-p');
  const head = h('header', 'ph');
  head.append(h('span', 'kick', t('Duel · two players')), h('h2', '', t('Pick your ships')), h('span', 'sub', t('No upgrades: the ship is the build. First to leave ends it.')));
  const cols = h('div', 'du-cols');
  const colEls: HTMLElement[][] = [[], []];
  const readyBtns: HTMLButtonElement[] = [];
  for (const p of [0, 1] as const) {
    const col = h('section', 'du-col');
    const k = KEY_HINTS[p];
    col.append(h('h3', 'du-who', PLAYER[p]));
    const list = h('div', 'du-list');
    for (const s of DUEL_SHIPS) {
      const row = h('button', 'ng-n du-ship');
      row.type = 'button';
      const top = h('span', 'du-top');
      top.append(h('b', 'du-name', t(s.name)), h('span', 'du-maker', t(s.maker)));
      const bars = h('span', 'du-bars');
      for (const [label, n] of [[t('Speed'), s.bars.speed], [t('Handling'), s.bars.handling], [t('Armour'), s.bars.armour], [t('Firepower'), s.bars.firepower]] as const) {
        const b = h('span', 'du-bar');
        b.append(h('i', '', label));
        const pips = h('span', 'du-pips');
        for (let j = 0; j < 5; j++) pips.append(h('u', j < n ? 'on' : ''));
        b.append(pips);
        bars.append(b);
      }
      row.append(top, h('span', 'du-line', t(s.line)), bars);
      row.addEventListener('click', () => { if (!ready[p]) { picks[p] = s.id; drawPick(); } });
      list.append(row);
      colEls[p]!.push(row);
    }
    const go = h('button', 'ng-n ochre du-ready');
    go.type = 'button';
    go.addEventListener('click', () => { ready[p] = !ready[p]; drawPick(); });
    readyBtns.push(go);
    const keys = h('p', 'du-keys');
    keys.textContent = p === 1 && input.who()[1] === 'pad'
      ? t('Pad: D-pad to choose · A to lock in')
      : t('{a} to choose · {b} to lock in', { a: p === 0 ? 'W S' : '↑ ↓', b: k.fire! });
    col.append(list, go, keys);
    cols.append(col);
  }
  const foot = h('footer', 'pf');
  const back = h('button', 'ghost', t('Back to the title'));
  back.type = 'button';
  back.addEventListener('click', () => { location.search = ''; });
  foot.append(h('span', 'keys', t('Both players lock in to launch')), back);
  pickPanel.append(head, cols, foot);
  pickSheet.append(pickPanel);

  function drawPick(): void {
    for (const p of [0, 1] as const) {
      colEls[p]!.forEach((row, i) => {
        const on = DUEL_SHIPS[i]!.id === picks[p];
        row.classList.toggle('on', on);
        row.classList.toggle('dim', ready[p]! && !on);
        row.setAttribute('aria-pressed', String(on));
      });
      readyBtns[p]!.textContent = ready[p] ? t('Locked in · {ship}', { ship: t(duelShip(picks[p]).name) }) : t('Lock in');
      readyBtns[p]!.classList.toggle('on', ready[p]!);
    }
    if (ready[0] && ready[1]) launch();
  }

  input.onAny = (p, what) => {
    if (phase !== 'pick') return;
    const i = DUEL_SHIPS.findIndex((s) => s.id === picks[p]);
    if (!ready[p] && (what === 'up' || what === 'left')) picks[p] = DUEL_SHIPS[(i + DUEL_SHIPS.length - 1) % DUEL_SHIPS.length]!.id;
    else if (!ready[p] && (what === 'down' || what === 'right')) picks[p] = DUEL_SHIPS[(i + 1) % DUEL_SHIPS.length]!.id;
    else if (what === 'ok') ready[p] = !ready[p];
    else if (what === 'back') ready[p] = false;
    drawPick();
  };

  // ── the fight's HUD: one per half ──
  const hud = h('div', 'du-hud');
  const halves = [0, 1].map((p) => {
    const half = h('div', `du-half p${p}`);
    const score = h('div', 'du-score');
    const name = h('span', 'du-pn'), nums = h('b', 'du-nums');
    score.append(name, nums);
    const bars = h('div', 'du-hp');
    const hull = h('div', 'du-meter hull'), shield = h('div', 'du-meter shield');
    hull.append(h('i')); shield.append(h('i'));
    bars.append(h('span', 'du-ml', t('Shield')), shield, h('span', 'du-ml', t('Hull')), hull);
    const marker = h('div', 'du-foe');
    const note = h('div', 'du-note');
    const note1 = h('b'), note2 = h('span');
    note.append(note1, note2);
    const fx = h('div', 'du-fx');
    half.append(score, bars, marker, note, fx);
    hud.append(half);
    return { half, name, nums, hull: hull.firstElementChild as HTMLElement, shield: shield.firstElementChild as HTMLElement, marker, note, note1, note2, fx, noteT: 0 };
  });
  hud.append(h('div', 'du-split'));

  // ── the pause card and the result ──
  const pauseSheet = h('div', 'sheet du-pause');
  pauseSheet.hidden = true;
  const results = h('div', 'sheet du-over');
  results.hidden = true;

  ui.append(pickSheet, hud, pauseSheet, results);
  hud.hidden = true;

  function button(text: string, cls: string, fn: () => void): HTMLButtonElement {
    const b = h('button', `ng-n ${cls}`, text);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }

  function controlsCard(): HTMLElement {
    const box = h('div', 'du-ctl');
    const who = input.who();
    for (const p of [0, 1] as const) {
      const k = KEY_HINTS[p], col = h('div');
      col.append(h('b', '', PLAYER[p]));
      const lines = who[p] === 'pad'
        ? [t('Stick or D-pad: fly · RT: throttle'), t('A: fire · X: second weapon'), t('B: roll · Start: pause')]
        : [t('{k}: fly', { k: k.fly! }), t('{f}: fire · {s}: second weapon', { f: k.fire!, s: k.second! }), t('{r}: roll · {b}: break and turn', { r: k.roll!, b: k.brk! })];
      for (const l of lines) col.append(h('span', '', l));
      box.append(col);
    }
    return box;
  }

  function showPause(on: boolean): void {
    if (phase !== 'fight' && phase !== 'paused') return;
    phase = on ? 'paused' : 'fight';
    loop.paused = on;
    pauseSheet.hidden = !on;
    if (!on) return;
    const p = h('div', 'panel narrow');
    const hd = h('header', 'ph');
    hd.append(h('span', 'kick', t('Duel')), h('h2', '', t('All stop')), h('span', 'sub', scoreLine()));
    const acts = h('div', 'du-acts');
    acts.append(button(t('Resume'), 'ochre', () => showPause(false)), button(t('Leave the duel'), 'red', () => finish()));
    p.append(hd, controlsCard(), acts);
    pauseSheet.replaceChildren(p);
    (acts.firstElementChild as HTMLElement).focus();
  }
  input.onPause = () => { if (phase === 'fight') showPause(true); else if (phase === 'paused') showPause(false); };

  function scoreLine(): string {
    if (!world) return '';
    const [a, b] = world.state.players;
    return `${PLAYER[0]} ${a.kills} – ${b.kills} ${PLAYER[1]}`;
  }

  function finish(): void {
    if (!world) return;
    phase = 'over';
    loop.paused = true;
    pauseSheet.hidden = true;
    const [a, b] = world.state.players;
    const mins = Math.round(world.time / 60);
    const p = h('div', 'panel narrow');
    const hd = h('header', 'ph');
    const lead = a.kills === b.kills ? t('Even') : a.kills > b.kills ? t('{p} wins', { p: PLAYER[0] }) : t('{p} wins', { p: PLAYER[1] });
    hd.append(h('span', 'kick', t('Duel over')), h('h2', '', lead), h('span', 'sub', mins < 1 ? t('Under a minute in the arena') : mins === 1 ? t('A minute in the arena') : t('{m} minutes in the arena', { m: mins })));
    const table = h('div', 'du-res');
    for (const q of [0, 1] as const) {
      const pl = world.state.players[q];
      const col = h('div', 'du-rc');
      col.append(h('span', 'du-who', PLAYER[q]), h('b', 'du-big', String(pl.kills)), h('span', '', t(duelShip(pl.ship).name)),
        h('span', 'du-dim', t('{d} lost · best streak {b}', { d: pl.deaths, b: pl.best })));
      table.append(col);
    }
    const acts = h('div', 'du-acts');
    acts.append(button(t('Rematch'), 'ochre', () => { results.hidden = true; launch(); }),
      button(t('Change ships'), '', () => { results.hidden = true; toPick(); }),
      button(t('Back to the title'), 'dim', () => { location.search = ''; }));
    p.append(hd, table, acts);
    results.replaceChildren(p);
    results.hidden = false;
    hud.hidden = true;
    (acts.firstElementChild as HTMLElement).focus();
  }

  function toPick(): void {
    phase = 'pick';
    ready[0] = ready[1] = false;
    pickSheet.hidden = false;
    hud.hidden = true;
    drawPick();
  }

  function launch(): void {
    const seed = (Math.random() * 2 ** 31) | 0;
    world = new DuelWorld(seed, [picks[0], picks[1]]);
    view?.dispose();
    view = new DuelView(renderer, tier, world, reduceMotion);
    fit();
    pending = [];
    halves.forEach((v, p) => { v.name.textContent = `${PLAYER[p]} · ${t(duelShip(picks[p as 0 | 1]).name)}`; v.noteT = 0; });
    say(-1, t('Fight'), t('Rock stops fire · roll to dodge'), 3);
    pickSheet.hidden = true;
    hud.hidden = false;
    phase = 'fight';
    loop.paused = false;
  }

  /** A low-centre notice in one half (or both, p = -1). */
  function say(p: number, head: string, line: string, secs: number, tone = ''): void {
    for (const q of [0, 1]) {
      if (p !== -1 && p !== q) continue;
      const v = halves[q]!;
      v.note1.textContent = head; v.note2.textContent = line;
      v.note.className = `du-note on ${tone}`;
      v.noteT = secs;
    }
  }

  function hear(events: DuelEvent[]): void {
    if (!world) return;
    for (const e of events) {
      if (e.type === 'kill') {
        const k = e.p === 0 ? 1 : 0;
        say(e.p, t('Destroyed'), t('{p} has {n} · back in a moment', { p: PLAYER[k], n: world.state.players[k].kills }), 3.6, 'red');
        say(k, t('Kill'), e.streak >= 3 ? t('{n} in a row', { n: e.streak }) : `${world.state.players[k].kills} – ${world.state.players[e.p].kills}`, 2.4, 'ochre');
      } else if (e.type === 'cell') say(-1, t(CELL_NAME[e.kind]), t('Salvage cell in the middle of the field'), 3, 'teal');
      else if (e.type === 'cellTaken') say(e.p, t(CELL_NAME[e.kind]), t('Taken'), 1.6, 'teal');
    }
  }

  function drawHud(dt: number): void {
    if (!world || !view) return;
    const st = world.state;
    for (const p of [0, 1] as const) {
      const v = halves[p]!, me = st.players[p], foe = st.players[p === 0 ? 1 : 0], d = duelShip(me.ship);
      // each half reads its own score first
      v.nums.textContent = `${me.kills} – ${foe.kills}`;
      v.hull.style.transform = `scaleX(${me.hull / d.hull})`;
      v.shield.style.transform = `scaleX(${me.shield / d.shield})`;
      v.half.classList.toggle('dead', !me.alive);
      v.half.classList.toggle('low', me.alive && me.hull / d.hull < 0.34);
      if (!me.alive) { v.note2.textContent = t('Back in {s}', { s: Math.max(1, Math.ceil(me.respawn)) }); v.noteT = Math.max(v.noteT, 0.2); }
      v.noteT -= dt;
      if (v.noteT <= 0) v.note.classList.remove('on');
      // the other ship: a mark on it, or a chevron at the edge pointing to it
      const r = view.rect(p);
      if (!foe.alive || !me.alive) { v.marker.className = 'du-foe'; continue; }
      const at = view.project(p, foe.s.x, foe.s.z);
      const m = 28;
      const inside = at.ahead && at.x > m && at.x < r.w - m && at.y > m && at.y < r.h - m;
      if (inside) {
        v.marker.className = 'du-foe on';
        v.marker.style.transform = `translate(${at.x}px, ${at.y}px)`;
      } else {
        const cx = r.w / 2, cy = r.h / 2;
        let dx = at.x - cx, dy = at.y - cy;
        if (!at.ahead) { dx = -dx; dy = -dy; }
        const k = Math.min((r.w / 2 - m) / Math.max(1e-3, Math.abs(dx)), (r.h / 2 - m) / Math.max(1e-3, Math.abs(dy)));
        const ang = Math.atan2(dy, dx);
        v.marker.className = 'du-foe on edge';
        v.marker.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) rotate(${ang}rad)`;
      }
    }
  }

  const bots = params.has('bots');
  const loop = new FixedStepLoop({
    step: (dt) => {
      if (!world || !view || phase !== 'fight') return;
      void dt;
      view.remember();
      // ?bots: the balance bot flies both ships (a demo, and the screenshots)
      world.step(bots ? [botControls(world.state, world.arena, 0), botControls(world.state, world.arena, 1)] : input.sample());
      pending.push(...world.events);
      world.events.length = 0;
    },
    render: (alpha, frameDt) => {
      if (phase === 'pick') input.pollMenu();
      if (phase === 'paused' || phase === 'over') input.pollMenu();
      if (!view) return;
      if (pending.length) { view.hear(pending); hear(pending); pending = []; }
      // paused or over: the last frame stays on screen (a frame drawn with no time passing washes the glare out white)
      if (phase !== 'fight') return;
      view.render(alpha, frameDt);
      drawHud(frameDt);
    },
  });
  loop.paused = true;

  function fit(): void {
    fitRenderer(renderer, tier);
    view?.resize(canvas.clientWidth, canvas.clientHeight);
    // a resize clears the canvas: draw the held frame again
    if (view && phase !== 'fight' && phase !== 'pick') view.render(1, 1 / 60);
  }
  new ResizeObserver(fit).observe(canvas);
  window.addEventListener('blur', () => { if (phase === 'fight') showPause(true); });

  drawPick();
  loop.start();
  // dev only: stop the loop and step it by hand for screenshots (the bot can stand in for either player)
  if (import.meta.env.DEV) Object.assign(window, { __duel: { loop, world: () => world, view: () => view } });
  // ?duel=wayward,lancer skips the picker (screenshots, quick tests)
  const quick = params.get('duel');
  if (quick && quick.includes(',')) {
    const [a, b] = quick.split(',') as [DuelShipId, DuelShipId];
    if (DUEL_SHIPS.some((s) => s.id === a) && DUEL_SHIPS.some((s) => s.id === b)) { picks[0] = a; picks[1] = b; launch(); }
  }
}
