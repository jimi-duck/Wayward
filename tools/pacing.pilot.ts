import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { STEP } from '../src/core/loop';
import { BERTHS, berthLines } from '../src/content/berths';
import { FAVOURS } from '../src/content/favours';
import { t } from '../src/i18n';
import type { PageView } from '../src/content/chapters';
import { memoryFlag } from '../src/content/memories';
import { whoCame } from '../src/content/friends';
import type { GameEvent } from '../src/sim/events';
import { weightOf } from '../src/sim/floor';
import { inFight } from '../src/sim/guide';
import { migrate } from '../src/meta/save';
import { bankAnswer, checkpoint, endSortie, newJourney, plot, sortieDef, type Journey } from '../src/sim/journey';
import { shownTitle } from '../src/sim/objective';
import { topSpeed } from '../src/sim/ship';
import { HUB_PICKS, journeyAtHub, type HubPick } from '../src/sim/skip';
import { choices } from '../src/sim/endings';
import { World } from '../src/sim/world';
import { flyWorld } from './pilot';
import { planRoute } from './route';
import { flyLesson, STRAT } from './tour';

// ── the pacing report ─────────────────────────────────────────────────────
// `npm run pilot:pacing` flies the Story from Cerro to the Threshold and writes down everything the player is shown, with its
// time: each card, radio line, notice, objective, place, berth, Sentinel question, job, fight and page between systems. From that
// it writes docs/BALANCE-PACING.md: how much reaches the player against the version before the calmer story (1 January 2027) and
// what it was planned to come to, what a player does each minute at every stop, the dead stretches (nothing new and nothing to
// do) and the crowded ones (cards on top of each other). Two players fly it: one follows the story, one goes to every place on
// the scan first and says yes to every job there. The world is paused while a card is read, so reading is charged on top (2 s to
// decide, 230 words a minute). Pilot numbers, not playtests: a person looks around, and takes longer.
//
// PACING_SEEDS=5000,5017 the journeys; PACING_WAYS=story,all who flies; PACING_HUB=yards one hub alone (sim/skip.ts), and
// PACING_STOPS how many stops from there; PACING_LOG=path every beat as a JSON line; PACING_OUT=path the report somewhere else.
// To fly the journeys at the same time, give each run its own PACING_TRIPS=path (it keeps what it flew there, and writes no report),
// then PACING_JOIN=path,path,… writes the report from them without flying.
//
// PACING_BREAK=quit:40,110,200 breaks each stop off once, that many seconds in (in turn), and flies it again to its end: she closes the
// game there and comes back to what was saved. PACING_BREAK=wreck:… wrecks her there instead. Nothing she did or left half done may
// stop her finishing the journey.

const SEEDS = (process.env.PACING_SEEDS ?? '5000,5017,5034').split(',').map(Number);
const HUB = process.env.PACING_HUB as HubPick | undefined;
const STOPS = Number(process.env.PACING_STOPS ?? 99);
const LOG = process.env.PACING_LOG;
const OUT = process.env.PACING_OUT ?? 'docs/BALANCE-PACING.md';
const TRIPS = process.env.PACING_TRIPS, JOIN = (process.env.PACING_JOIN ?? '').split(',').filter(Boolean);
const [BREAK, BREAK_AT] = (process.env.PACING_BREAK ?? '').split(':');
const breakAt = (BREAK_AT ?? '').split(',').filter(Boolean).map(Number);
interface Way { id: string; name: string; visit: boolean; linger?: { cyrite: number; secs: number } }
const WAYS: Way[] = ([
  { id: 'story', name: 'follows the story', visit: false, linger: { cyrite: 45, secs: 180 } },
  { id: 'all', name: 'goes everywhere first', visit: true, linger: { cyrite: 45, secs: 180 } },
] as Way[]).filter((w) => (process.env.PACING_WAYS ?? 'story,all').split(',').includes(w.id));

/** Seconds with nothing new and nothing to do that count as a dead stretch. */
const DEAD = 45;
/** Two cards closer than this (seconds of flight) are on top of each other, unless the second follows from the first. */
const CLOSE = 30;
/** Cards that belong together: the Sentinel's questions, the opening's lesson. */
const CHAINED = /^(board_|story_(bay|raiders|breach|codes|wake|rename))/;

type Act = 'fight' | 'hold' | 'job' | 'place' | 'fly' | 'still';
interface Beat { t: number; k: string; id: string; text: string; secs?: number }
interface StopLog {
  name: string; script: string; fly: number; read: number; beats: Beat[];
  acts: Record<Act, number>;
  /** Dead stretches: when each began and how long it ran. */
  dead: Array<{ at: number; secs: number }>;
  /** What reached her: pop-ups, talks at a dock, radio lines (and callers' names with no words), notices, pages on the way out. */
  cards: number; docks: number; lines: number; chatter: number; notices: number; pages: number; close: number; most: number;
  /** Jobs that rang, and how many of them once the gate was open. */
  calls: number; late: number;
  /** Seconds of reading, by what was read; and everyone she heard from. */
  reads: Record<string, number>; voices: string[];
  /** The jobs that ended here, and whether its favour was done (content/favours.ts). */
  ended: string[]; favour: boolean; through: boolean; strip: string;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const wpm = (n: number) => n / (230 / 60);

/** Everything the player is shown at one stop, as it comes. */
class Watch {
  beats: Beat[] = [];
  read = 0;
  acts: Record<Act, number> = { fight: 0, hold: 0, job: 0, place: 0, fly: 0, still: 0 };
  dead: Array<{ at: number; secs: number }> = [];
  strip: string[] = [];
  reads: Record<string, number> = {};
  voices = new Set<string>();
  private title = '';
  private act: Act = 'fly';
  private quietFrom = 0;
  private area = '';
  private phase = '';
  private place = '';
  private wasFight = false;
  private counts = new Map<Act, number>();

  constructor(private w: World) {
    const seen = w.berthSeen.bind(w);
    w.berthSeen = (id: string) => {
      // (what she hears as she stands: never both of two lines that only one of can be said)
      const lines = berthLines(BERTHS.find((x) => x.id === id)!, w.flags), n = lines.reduce((a, l) => a + words(t(l.text)), 0);
      for (const l of lines) this.hear(l.who);
      this.say('berth', id, lines.map((l) => `${l.who}: ${l.text}`).join(' / '), 1 + lines.length * 0.7 + wpm(n));
      seen(id);
    };
    const hail = w.answerHail.bind(w);
    w.answerHail = (fight: boolean) => { const p = w.command.pending; this.say('hail', p?.name ?? '', `${p?.name ?? ''} hails`, 4); hail(fight); };
  }

  say(k: string, id: string, text: string, secs = 0): void {
    this.beats.push({ t: this.w.runTime, k, id, text, ...(secs ? { secs } : {}) });
    this.read += secs;
    if (secs) this.reads[k] = (this.reads[k] ?? 0) + secs;
    if (k !== 'chatter' && k !== 'title') this.fresh();
  }

  /** Who is talking, without what they do ("Betty · Gate Sentinel"). */
  private hear(from: string): void { if (from) this.voices.add(from.replace(/ · .*/, '').trim()); }

  /** Something new was shown or done: a quiet stretch ends. */
  private fresh(): void {
    const now = this.w.runTime, secs = now - this.quietFrom;
    if (secs >= DEAD) this.dead.push({ at: this.quietFrom, secs });
    this.quietFrom = now;
  }

  card(): null {
    const o = this.w.comms ?? this.w.call;
    if (!o) return null;
    const d = o.def, ch = o.choices.map((c) => `[${c.label}${c.hint ? ` · ${c.hint}` : ''}${c.ok ? '' : ' (cannot)'}]`).join(' ');
    const n = words(d.title ?? '') + words(d.text ?? '') + o.choices.reduce((a, c) => a + words(c.label) + words(c.hint ?? ''), 0);
    this.hear(d.from);
    // (a talk that goes on is one pop-up: a Sentinel's two questions share a panel)
    this.say(d.talk ? 'turn' : 'card', d.id, `${d.from}: ${d.title} | ${d.text} | ${ch}`, (d.talk ? 1 : 2) + wpm(n));
    return null;
  }

  close(c: PageView): void {
    if (c.kind === 'memory') {
      this.say('close', memoryFlag(c.n), `${c.title} | ${c.lines.join(' ')} | next: ${c.next} · ${c.nextQuestion}`, 2 + wpm(words([c.title, c.kept, ...c.lines, c.next, c.nextQuestion].join(' '))));
      return;
    }
    const n = words([c.region, c.question, ...c.told.map((x) => x.said), ...c.stood.map((x) => `${x.who} ${x.did}`), c.stood.length ? '' : c.alone, c.next, c.nextQuestion].join(' '));
    this.say('close', c.stop, `${c.region} | ${c.question} | told: ${c.told.map((x) => `${x.said}${x.right ? '' : ' (wrong)'}`).join('; ')} | stood: ${c.stood.map((x) => `${x.who} ${x.did}`).join('; ') || c.alone} | next: ${c.next} · ${c.nextQuestion}`, 2 + wpm(n));
  }

  step(events: readonly GameEvent[]): void {
    const w = this.w;
    for (const e of events) {
      if (e.type === 'ping') { const k = weightOf(e); this.hear(e.from); this.say(k === 'chatter' ? 'chatter' : 'radio', e.id, `${e.from}: ${e.gist && k !== 'core' ? `${e.gist}  (whole: ${e.text})` : e.text}`); }
      else if (e.type === 'storyNotice') this.say('notice', e.headline, `[${e.tone}] ${e.headline}${e.reason ? ` · ${e.reason}` : ''}`);
      else if (e.type === 'shipHit' || e.type === 'shieldHit') this.beats.push({ t: w.runTime, k: 'hit', id: e.source, text: `${e.type === 'shipHit' ? 'hull' : 'shield'} hit · plates ${w.plates}` });
      else if (e.type === 'commsAnswer') this.beats.push({ t: w.runTime, k: 'answer', id: e.id, text: `${e.choice}: ${e.text}` });
      else if (e.type === 'jobEnd') this.say('jobend', e.id, `${e.name} · ${e.ok ? 'done' : 'failed'} · ${e.cyrite} CR · ${e.text}`);
      else if (e.type === 'jobDone') this.say('jobend', e.id, `${e.job} paid · ${e.cyrite} CR`);
      else if (e.type === 'sectorEvent') this.say('event', e.id, `${e.name}: ${e.text}`);
      else if (e.type === 'sectorEventEnd') this.say('event', e.id, `${e.name}: ${e.text} (${e.success ? 'done' : 'over'})`);
      else if (e.type === 'placeDone') this.say('place', e.look, `${e.look}${e.pickup ? ' aboard' : ' done'}`);
      else if (e.type === 'docked') this.say('dock', e.name, `docked at ${e.name}`, 12);
      else if (e.type === 'bossWarn' || e.type === 'bossSighted' || e.type === 'bossArrive' || e.type === 'bossDestroyed' || e.type === 'bossLeft' || e.type === 'bossJumped' || e.type === 'captainLeft') this.say('boss', e.type, `${e.type} ${e.name}`);
      else if (e.type === 'callEnd' && e.lapsed) this.say('lapsed', e.id, 'the call rang out');
    }
    const title = shownTitle(w);
    if (title !== this.title) { this.title = title; this.say('title', title, title); }
    const here = w.here?.name ?? '';
    if (here !== this.area) { this.area = here; this.say('area', here || 'out', here ? `into ${here}` : 'out in the system'); }
    if (w.sentinelPhase !== this.phase) { this.phase = w.sentinelPhase; if (this.phase) this.say('sentinel', this.phase, `Sentinel: ${this.phase}`); }
    const sp = w.storyPlace?.def.id ?? '';
    if (sp !== this.place) { this.place = sp; if (sp) this.say('place', sp, `story place: ${w.storyPlace!.def.name}`); }
    const s = w.ship, fight = inFight(w), job = !!w.stage?.taken && !w.stage.result, hold = w.uplinkShown >= 0 && !!w.wakeRelay;
    if (fight && !this.wasFight) this.say('fight', 'on', `fight: ${[...new Set(w.aliens.filter((a) => w.committed(a)).map((a) => a.variant ?? a.kind))].join(', ')}`);
    this.wasFight = fight;
    const near = !!w.storyPlace && Math.hypot(w.storyPlace.x - s.x, w.storyPlace.z - s.z) < w.storyPlace.def.r + 60;
    this.act = fight ? 'fight' : hold ? 'hold' : job ? 'job' : near || here ? 'place' : Math.hypot(s.vx, s.vz) > topSpeed(w.hull) * 0.25 ? 'fly' : 'still';
    this.acts[this.act] += STEP;
    // a fight, a hold or a job she is on is something to do: no dead stretch runs through it
    if (this.act === 'fight' || this.act === 'hold' || this.act === 'job') this.fresh();
    this.counts.set(this.act, (this.counts.get(this.act) ?? 0) + 1);
    // the strip: a letter each ten seconds, for what she mostly did in it
    if (Math.floor(w.runTime / 10) >= this.strip.length + 1) {
      const top = [...this.counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'fly';
      this.strip.push({ fight: 'x', hold: 's', job: 'j', place: 'o', fly: '-', still: '.' }[top]);
      this.counts.clear();
    }
  }

  end(j: { name: string; script: string; favour: boolean }, through: boolean): StopLog {
    this.fresh();
    const cards = this.beats.filter((b) => b.k === 'card'), real = cards.filter((c) => !CHAINED.test(c.id));
    const kinds = (k: string) => this.beats.filter((b) => b.k === k).length;
    const opened = this.beats.find((b) => b.k === 'sentinel' && (b.id === 'trust' || b.id === 'force'))?.t ?? Infinity;
    const calls = cards.filter((c) => c.id.startsWith('sc_'));
    return {
      ...j, fly: this.w.runTime, read: this.read, beats: this.beats, acts: this.acts, dead: this.dead, through,
      cards: cards.length, docks: kinds('berth'), lines: kinds('radio'), chatter: kinds('chatter'), notices: kinds('notice'), pages: kinds('close'),
      calls: calls.length, late: calls.filter((c) => c.t > opened).length, reads: this.reads, voices: [...this.voices],
      close: real.filter((c, i) => i > 0 && c.t - real[i - 1]!.t < CLOSE).length,
      most: Math.max(0, ...real.map((c) => real.filter((x) => x.t >= c.t && x.t < c.t + 180).length)),
      ended: this.beats.filter((b) => b.k === 'jobend').map((b) => b.id), strip: this.strip.join(''),
    };
  }
}

interface Trip { seed: number; way: Way; stops: StopLog[]; reached: boolean; end: string; wrecks: number; open: string[]; came: string[] }

function fly(seed: number, way: Way): Trip {
  let j: Journey = HUB && HUB_PICKS.includes(HUB) ? journeyAtHub(seed, undefined, HUB) : newJourney(seed, false, 'road', undefined, true);
  const trip: Trip = { seed, way, stops: [], reached: false, end: '', wrecks: 0, open: [], came: [] };
  const broken = new Set<string>();
  for (let n = 0; j.status !== 'over' && n < Math.min(80, STOPS); n++) {
    if (j.status === 'chart') plot(j, planRoute(j));
    const def = sortieDef(j);
    const w = new World(seed * 31 + n * 7 + 1, { mode: 'breakout', sortie: def, carry: j.carry });
    const log = new Watch(w), had = new Set(w.flags);
    // what she answers is banked as she answers it, and what she did by the port's berth, as the game does (main.ts)
    const answer = w.answer.bind(w), berth = w.berthSeen.bind(w);
    const keep = () => { if (j.status === 'sortie') bankAnswer(j, w.carry(), w.takePaid()); };
    w.answer = (id) => { const ok = answer(id); if (ok) keep(); return ok; };
    w.berthSeen = (id) => { berth(id); checkpoint(j, w.carry()); w.takePaid(); };
    const seen = (evs: readonly GameEvent[]) => { log.step(evs); if (evs.some((e) => e.type === 'jobEnd') && w.alive && w.phase !== 'over') keep(); };
    if (def.home) flyLesson(w, () => log.card(), (evs) => log.step(evs));
    const key = def.script ?? def.name, cut = breakAt.length && !def.home && !broken.has(key) ? breakAt[broken.size % breakAt.length]! : 0;
    if (cut) {
      broken.add(key);
      flyWorld(w, seed * 31 + n, STRAT, { maxTime: cut, breakout: true, policy: 'take', chase: true, linger: way.linger, visit: way.visit, answer: () => log.card(), watch: (_w, evs) => seen(evs) });
      if (w.phase !== 'over') {
        const at = shownTitle(w);
        if (BREAK === 'wreck') { endSortie(j, w.result()); j.lost = 0; } else j = migrate(JSON.parse(JSON.stringify(j)))!;
        if (LOG) appendFileSync(LOG, JSON.stringify({ seed, way: way.id, n, name: def.name, script: key, k: 'break', t: Math.round(w.runTime), id: BREAK, text: at }) + '\n');
        continue;
      }
    }
    flyWorld(w, seed * 31 + n, STRAT, { maxTime: 1800, breakout: true, policy: 'take', chase: true, linger: way.linger, visit: way.visit, answer: () => log.card(), watch: (_w, evs) => seen(evs) });
    const through = w.alive && w.phase === 'over';
    // the page between two systems, read as she leaves: a region's close, or one of Ada's memories
    const c = through ? w.pagePending() : null;
    if (c) { log.close(c); w.pageSeen(c); }
    const favour = FAVOURS.some((f) => w.flags.has(f.friend) && !had.has(f.friend));
    const s = log.end({ name: def.name, script: def.script ?? def.name, favour }, through);
    trip.stops.push(s);
    if (LOG) {
      const head = { seed, way: way.id, n, name: def.name, script: s.script };
      appendFileSync(LOG, s.beats.map((b) => JSON.stringify({ ...head, ...b, t: Math.round(b.t * 10) / 10 })).join('\n') + '\n');
      appendFileSync(LOG, JSON.stringify({ ...head, k: 'stop', t: Math.round(w.runTime), fly: Math.round(s.fly), read: Math.round(s.read), through, alive: w.alive, acts: Object.fromEntries(Object.entries(s.acts).map(([k, v]) => [k, Math.round(v)])), dead: s.dead.map((d) => `${Math.round(d.at)}+${Math.round(d.secs)}`), close: s.close, most: s.most, strip: s.strip, purse: w.cyrite, plates: w.plates, flags: [...w.flags].filter((f) => !had.has(f) && !/^(site:|seen_)/.test(f)) }) + '\n');
    }
    if (w.phase !== 'over') { trip.end = `stuck at ${def.name}`; break; }
    // the opening lost before its gate is flown again from the top (main.ts restartOpening): no wreck of the journey's
    if (def.home && !w.run.escaped && n < 6) continue;
    if (!w.alive) trip.wrecks++;
    const out = endSortie(j, w.result());
    if (LOG) appendFileSync(LOG, JSON.stringify({ seed, way: way.id, n, name: def.name, script: s.script, k: 'out', t: Math.round(w.runTime), id: out.kind, text: out.lines.join(' / ') }) + '\n');
  }
  trip.reached = j.status === 'over' && j.end === 'through';
  trip.end ||= trip.reached ? 'the Threshold' : (j.end ?? j.status);
  // what the journey comes to: the endings it may choose from, and who came to see it (content/script/threshold.ts)
  if (trip.reached) trip.open = choices(j).filter((c) => c.open).map((c) => t(c.def.name));
  trip.came = whoCame(new Set(j.carry.flags)).map((c) => c.tag);
  return trip;
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const mmss = (s: number) => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
const pct = (n: number) => `${Math.round(n * 100)}%`;
const sum = (tr: Trip, of: (s: StopLog) => number) => tr.stops.reduce((x, s) => x + of(s), 0);

/**
 * The calmer story (owner, 1 January 2027: "too many pop up and message and too much going on from one jump to the next"): the same player on the same
 * journeys that morning (2c76c4d), and what its plan said they would come to. Kept as measured; the last column is this run. Radio counts every caller,
 * also the 23 a journey whose name came up with no words.
 */
const CALMER: ReadonlyArray<readonly [what: string, before: string, plan: string, now: (tr: Trip) => number]> = [
  ['Pop-ups in flight', '68', 'about 28', (tr) => sum(tr, (s) => s.cards)],
  ['Radio lines', '199', 'about 75', (tr) => sum(tr, (s) => s.lines + s.chatter)],
  ['Notices', '128', 'about 35', (tr) => sum(tr, (s) => s.notices)],
  ['Talks at a dock', '5', '7', (tr) => sum(tr, (s) => s.docks)],
  ['Pages between systems', '7', '14', (tr) => sum(tr, (s) => s.pages)],
  ['**All of them**', '**407**', '**about 160**', (tr) => sum(tr, (s) => s.cards + s.lines + s.chatter + s.notices + s.docks + s.pages)],
  ['Different voices', 'about 70', 'about 40', (tr) => new Set(tr.stops.flatMap((s) => s.voices)).size],
  ['Jobs that rang once the gate was open', '11', 'none', (tr) => sum(tr, (s) => s.late)],
  ['Minutes flying', '59', '', (tr) => sum(tr, (s) => s.fly) / 60],
  ['Minutes reading', '32', 'about 15', (tr) => sum(tr, (s) => s.read) / 60],
];

/** The report's head: how much reaches the player, before the calmer story, as planned and now. */
function calmer(trips: Trip[]): string {
  const mine = trips.filter((tr) => tr.way.id === 'story' && tr.reached);
  if (!mine.length) return '';
  const row = (now: (tr: Trip) => number) => { const n = mean(mine.map(now)); return `${Math.round(n)}`; };
  const kind = (...ks: string[]) => Math.round(mean(mine.map((tr) => sum(tr, (s) => ks.reduce((a, k) => a + (s.reads[k] ?? 0), 0)))) / 60);
  return `## The calmer story: before, planned and now

One player who follows the story, a journey's average (${mine.map((tr) => tr.seed).join(', ')}). "Before" is the game on the morning of 1 January 2027, "planned" is what the
plan for the calmer story said it would come to (\`HUBS.md\`, \`DESIGN-GUIDELINES.md\` "The budget"), and "now" is the journeys below.

| | Before | Planned | Now |
|---|---|---|---|
${CALMER.map(([what, before, plan, now]) => `| ${what} | ${before} | ${plan} | ${what.startsWith('**') ? `**${row(now)}**` : row(now)} |`).join('\n')}

Of the minutes reading, ${kind('card', 'turn', 'hail')} go on pop-ups (25 before), ${kind('berth')} on talks at a dock, ${kind('close')} on the pages between systems and ${kind('dock')} on the docks' own screens (12 s a
visit). Reading is the one that came down less than planned: the talks at a dock and the pages are longer than the plan allowed for. They are
read parked or between two systems, with nothing else going on.

None of this was flown by a person. The counts hold for anyone; the minutes are the pilot's, and a person takes longer.
`;
}

it('times everything the player is shown', { timeout: 14_400_000 }, () => {
  const trips: Trip[] = JOIN.length ? JOIN.flatMap((p) => JSON.parse(readFileSync(p, 'utf8')) as Trip[]) : WAYS.flatMap((way) => SEEDS.map((seed) => fly(seed, way)));
  if (TRIPS) { writeFileSync(TRIPS, JSON.stringify(trips)); return; }
  const part = (way: Way): string => {
    const mine = trips.filter((x) => x.way.id === way.id);
    const order: string[] = [];
    for (const tr of mine) for (const s of tr.stops) if (!order.includes(s.script)) order.push(s.script);
    const rows = order.map((script) => {
      const at = mine.flatMap((tr) => tr.stops.filter((s) => s.script === script && s.through));
      if (!at.length) return `| ${mine.flatMap((tr) => tr.stops).find((s) => s.script === script)!.name} | wrecked | | | | | | | | | | | |`;
      const flown = mean(at.map((s) => s.fly)), a = (k: Act) => mean(at.map((s) => s.acts[k]));
      const busy = a('fight') + a('hold') + a('job');
      return `| ${at[0]!.name} | ${mmss(flown + mean(at.map((s) => s.read)))} | ${mmss(mean(at.map((s) => s.read)))} | ${pct(busy / Math.max(1, flown))} | ${[(s: StopLog) => s.cards, (s: StopLog) => s.docks, (s: StopLog) => s.lines + s.chatter, (s: StopLog) => s.notices, (s: StopLog) => s.pages, (s: StopLog) => s.ended.length].map((of) => mean(at.map(of)).toFixed(1)).join(' | ')} | ${mean(at.map((s) => s.close)).toFixed(1)} | ${mean(at.map((s) => s.dead.length)).toFixed(1)} | ${mmss(Math.max(0, ...at.flatMap((s) => s.dead.map((d) => d.secs))))} |`;
    });
    const total = (tr: Trip) => sum(tr, (s) => s.fly + s.read);
    const deadOf = (tr: Trip) => sum(tr, (s) => s.dead.reduce((y, d) => y + d.secs, 0));
    return `## A player who ${way.name}
${way.visit ? `
It sits in every place for half a minute or more, whether or not anything happens there, and beside half of the docks without docking, to see that whoever
waits there comes out to her. Its dead stretches are mostly those: a person would have flown on.
` : ''}
| Journey | Ended | Minutes | Reading | Pop-ups | Favours | Jobs | Wrecks | Dead stretches | Time in them |
|---|---|---|---|---|---|---|---|---|---|
${mine.map((tr) => `| ${tr.seed} | ${tr.end} | ${mmss(total(tr))} | ${mmss(sum(tr, (s) => s.read))} | ${sum(tr, (s) => s.cards)} | ${sum(tr, (s) => Number(s.favour))} of ${FAVOURS.length} | ${sum(tr, (s) => s.ended.length)} | ${tr.wrecks} | ${sum(tr, (s) => s.dead.length)} | ${mmss(deadOf(tr))} |`).join('\n')}

| Journey | Endings open | Who came to the last gate |
|---|---|---|
${mine.map((tr) => `| ${tr.seed} | ${tr.open.join(', ') || '—'} | ${tr.came.join(', ') || 'nobody'} |`).join('\n')}

| Stop | Minutes | Reading | Busy | Pop-ups | At a dock | Radio | Notices | Pages | Jobs | Pop-ups on top of each other | Dead stretches | Longest |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

Ten seconds a letter (the first journey): \`x\` a fight, \`s\` a Sentinel, \`j\` a job, \`o\` at a place, \`-\` flying, \`.\` still.

${(mine[0]?.stops ?? []).map((s) => `- ${s.name}: \`${s.strip}\``).join('\n')}
`;
  };
  const md = `# Pacing: what the player is shown, minute by minute

Generated by \`npm run pilot:pacing\` (${SEEDS.length} journeys each). The scripted pilot flies the Story from Cerro to the Threshold and
every pop-up, line, notice, page, job, fight and place is timed. The world is paused while a pop-up is read, so reading is charged on
top (2 s to decide, 230 words a minute). A dead stretch is ${DEAD} s or more with nothing new shown and nothing to do (no fight, job or
Sentinel). Pop-ups on top of each other are ${CLOSE} s or less apart. "Busy" is the share of the flying spent in a fight, on a job or at a
Sentinel. Pilot numbers, not playtests: a person looks around, and takes longer. (Three wrecks in a region end a pilot's journey here; the
game flies the region again from its gate.)

${calmer(trips)}
${WAYS.map(part).join('\n')}`;
  writeFileSync(OUT, md);
});
