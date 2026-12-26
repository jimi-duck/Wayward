import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import { BERTHS } from '../src/content/berths';
import { t } from '../src/i18n';
import type { ChapterView } from '../src/content/chapters';
import { GATHERING } from '../src/content/script/threshold';
import type { GameEvent } from '../src/sim/events';
import { weightOf } from '../src/sim/floor';
import { inFight } from '../src/sim/guide';
import { migrate } from '../src/meta/save';
import { bankAnswer, checkpoint, endSortie, newJourney, plot, sortieDef, type Journey } from '../src/sim/journey';
import { shownTitle } from '../src/sim/objective';
import { topSpeed } from '../src/sim/ship';
import { HUB_PICKS, journeyAtHub, type HubPick } from '../src/sim/skip';
import { choices } from '../src/sim/endings';
import { stepOf } from '../src/sim/tutor';
import { World } from '../src/sim/world';
import { flyWorld, type Strategy } from './pilot';
import { planRoute } from './route';

// ── the pacing report ─────────────────────────────────────────────────────
// `npm run pilot:pacing` flies the Story from Cerro to the Threshold and writes down everything the player is shown, with its
// time: each card, radio line, notice, objective, place, berth, Sentinel question, job, fight and region's close. From that it
// writes docs/BALANCE-PACING.md: what a player does each minute at every stop, the dead stretches (nothing new and nothing to
// do) and the crowded ones (cards on top of each other). Two players fly it: one follows the story and says yes to every job
// that calls, one goes to every place on the scan first. The world is paused while a card is read, so reading is charged on top
// (2 s to decide, 230 words a minute). Pilot numbers, not playtests: a person looks around, and takes longer.
//
// PACING_SEEDS=5000,5017 the journeys; PACING_WAYS=story,all who flies; PACING_HUB=yards one hub alone (sim/skip.ts), and
// PACING_STOPS how many stops from there; PACING_LOG=path every beat as a JSON line; PACING_OUT=path the report somewhere else.
//
// PACING_BREAK=quit:40,110,200 breaks each stop off once, that many seconds in (in turn), and flies it again to its end: she closes the
// game there and comes back to what was saved. PACING_BREAK=wreck:… wrecks her there instead. Nothing she did or left half done may
// stop her finishing the journey.

const SEEDS = (process.env.PACING_SEEDS ?? '5000,5017,5034').split(',').map(Number);
const HUB = process.env.PACING_HUB as HubPick | undefined;
const STOPS = Number(process.env.PACING_STOPS ?? 99);
const LOG = process.env.PACING_LOG;
const OUT = process.env.PACING_OUT ?? 'docs/BALANCE-PACING.md';
const [BREAK, BREAK_AT] = (process.env.PACING_BREAK ?? '').split(':');
const breakAt = (BREAK_AT ?? '').split(',').filter(Boolean).map(Number);
const STRAT: Strategy = { kind: 'focus', branch: 'torpedo', second: 'defence' };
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
  cards: number; lines: number; chatter: number; notices: number; close: number; most: number;
  ended: string[]; through: boolean; strip: string;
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
      const b = BERTHS.find((x) => x.id === id)!;
      const n = b.lines.reduce((a, l) => a + words(t(l.text)), 0);
      this.say('berth', id, b.lines.map((l) => `${l.who}: ${l.text}`).join(' / '), 1 + b.lines.length * 0.7 + wpm(n));
      seen(id);
    };
    const hail = w.answerHail.bind(w);
    w.answerHail = (fight: boolean) => { const p = w.command.pending; this.say('hail', p?.name ?? '', `${p?.name ?? ''} hails`, 4); hail(fight); };
  }

  say(k: string, id: string, text: string, secs = 0): void {
    this.beats.push({ t: this.w.runTime, k, id, text, ...(secs ? { secs } : {}) });
    this.read += secs;
    if (k !== 'chatter' && k !== 'title') this.fresh();
  }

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
    this.say('card', d.id, `${d.from}: ${d.title} | ${d.text} | ${ch}`, 2 + wpm(n));
    return null;
  }

  close(c: ChapterView): void {
    const n = words([c.region, c.question, ...c.told.map((x) => x.said), ...c.stood.map((x) => `${x.who} ${x.did}`), c.stood.length ? '' : c.alone, c.next, c.nextQuestion].join(' '));
    this.say('close', c.stop, `${c.region} | ${c.question} | told: ${c.told.map((x) => `${x.said}${x.right ? '' : ' (wrong)'}`).join('; ')} | stood: ${c.stood.map((x) => `${x.who} ${x.did}`).join('; ') || c.alone} | next: ${c.next} · ${c.nextQuestion}`, 2 + wpm(n));
  }

  step(events: readonly GameEvent[]): void {
    const w = this.w;
    for (const e of events) {
      if (e.type === 'ping') { const k = weightOf(e); this.say(k === 'chatter' ? 'chatter' : 'radio', e.id, `${e.from}: ${e.gist && k !== 'core' ? `${e.gist}  (whole: ${e.text})` : e.text}`); }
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

  end(j: { name: string; script: string }, through: boolean): StopLog {
    this.fresh();
    const cards = this.beats.filter((b) => b.k === 'card'), real = cards.filter((c) => !CHAINED.test(c.id));
    const kinds = (k: string) => this.beats.filter((b) => b.k === k).length;
    return {
      ...j, fly: this.w.runTime, read: this.read, beats: this.beats, acts: this.acts, dead: this.dead, through,
      cards: cards.length, lines: kinds('radio'), chatter: kinds('chatter'), notices: kinds('notice'),
      close: real.filter((c, i) => i > 0 && c.t - real[i - 1]!.t < CLOSE).length,
      most: Math.max(0, ...real.map((c) => real.filter((x) => x.t >= c.t && x.t < c.t + 180).length)),
      ended: this.beats.filter((b) => b.k === 'jobend').map((b) => b.id), strip: this.strip.join(''),
    };
  }
}

const blank = (o: Partial<InputFrame> = {}): InputFrame => ({ turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard', ...o });

/** The opening's lesson, flown plainly: laser the rock, fly to the Work Bay, laser another, refuse the raiders and shoot them. */
function flyLesson(w: World, log: Watch): void {
  w.train();
  while (w.tutor && !w.tutor.done && w.phase !== 'over' && w.runTime < 900) {
    if (w.comms ?? w.call) { log.card(); const o = (w.comms ?? w.call)!; w.answer(o.choices.find((c) => c.ok && c.id !== 'pay')!.id); continue; }
    if (w.phase === 'dock') { w.undock(); continue; }
    if (w.phase === 'bay') { w.closeBay(); continue; }
    const s = w.ship, step = stepOf(w);
    let to: { x: number; z: number } | null = null, fire = false, torpedo = false, stop = 0;
    if (step === 'shoot') {
      const foe = w.aliens.filter((a) => w.tutor!.pirates.includes(a.id)).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
      to = foe ?? null; fire = true; torpedo = !!foe && Math.floor(w.runTime) % 3 === 0; stop = 26;
    } else if (step === 'bay') { to = w.bk!.port; stop = 4; }
    else {
      const rock = w.field.rocks.find((r) => r.id === w.tutor!.rockId);
      to = rock ?? w.pickups[0] ?? null; fire = !!rock; stop = rock ? 22 : 0;
    }
    let turn = 0, thrust = 0, brk = false;
    if (to) {
      const d = Math.hypot(to.x - s.x, to.z - s.z), want = Math.atan2(-(to.z - s.z), to.x - s.x);
      const off = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading)), v = Math.hypot(s.vx, s.vz) / topSpeed(w.hull);
      turn = Math.max(-1, Math.min(1, -off * 4));
      thrust = d > stop && Math.abs(off) < 0.6 && v < Math.min(0.7, d / 160 + 0.08) ? 1 : 0;
      brk = d < stop + 30 && v > 0.25;
    }
    w.step(STEP, blank({ turn, thrust, fire, torpedo, brk }));
    log.step(w.drain());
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
    if (def.home) flyLesson(w, log);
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
    // a region's close is read between the systems, as she leaves its hub
    const c = through ? w.chapterPending() : null;
    if (c) { log.close(c); w.chapterSeen(c.stop); }
    const s = log.end({ name: def.name, script: def.script ?? def.name }, through);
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
  trip.came = GATHERING.filter((c) => j.carry.flags.includes(c.flag)).map((c) => c.tag);
  return trip;
}

/** The story pass of 25 December 2026, for the report's head: the same journeys on the game as it was that morning (d044fa5), and after it. Kept as measured. */
const BEFORE = `## The story pass, before and after (25 December 2026)

The same two players and the same three journeys, on the game as it was that morning and after the pass (\`HUBS.md\`, "The order things
come in"). Read across: the journeys are 5000, 5017 and 5034.

| | Before | After |
|---|---|---|
| **Follows the story**: got to the Threshold | 2 of 3 | 3 of 3 |
| Wrecks | 0, 0, 7 | 0, 1, 1 |
| Minutes | 86, 86, lost at 179 | 90, 89, 90 |
| Jobs finished | 11, 12, 12 | 13, 13, 13 |
| Cards within ${CLOSE} s of the last one | 15, 12, 7 | 6, 8, 10 |
| Most cards in two minutes | 7 (Yard Nine) | 5 (the Last Toll) |
| **Goes everywhere first**: got to the Threshold | 1 of 3 | 3 of 3 |
| Wrecks | 2, 6, 3 | 0, 1, 1 |
| Minutes | captured at 149, 187, lost at 101 | 147, 148, 151 |
| Jobs finished | 18, 20, 17 | 22, 23, 22 |

Where it was crowded, a visit's average for the one who follows the story (cards within ${CLOSE} s of each other, then the most in two minutes):

| Stop | Before | After |
|---|---|---|
| Halden’s Reach | 0, 3 | 0, 3 |
| Kessler’s Wreck | 1.3, 3.7 | 1, 4 |
| Lantern Mile | 2, 5 | 0, 2.3 |
| Yard Nine | 5, 5.7 | 1, 4 |
| The Last Toll | 1, 3.5 | 2.3, 4.7 |

The Last Toll is fuller because two jobs moved there and ADA-1 asks her question there; it is the last stop before the last gate, and the
fullest one left. The journey "captured at 149" is the fault that ended a journey at Wane Rest on the first wreck, now gone.

Is it harder? Ten first halves each (Cerro to Lantern Mile, seeds 6001 to 6010, the player who goes everywhere): 4 wrecks, 78 hits on the
hull and 63 jobs before; 2 wrecks, 55 hits and 105 jobs after. One job changed its balance: in Race for the Wreck the rival flew at 0.9 of
her top speed and the pilot won one race in ten, by a second. At 0.75 it wins eight in ten (18 of 22, at Hollowforge). (The journeys below were flown at 0.8.)
`;

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const mmss = (s: number) => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
const pct = (n: number) => `${Math.round(n * 100)}%`;

it('times everything the player is shown', { timeout: 14_400_000 }, () => {
  const trips = WAYS.flatMap((way) => SEEDS.map((seed) => fly(seed, way)));
  const part = (way: Way): string => {
    const mine = trips.filter((x) => x.way.id === way.id);
    const order: string[] = [];
    for (const tr of mine) for (const s of tr.stops) if (!order.includes(s.script)) order.push(s.script);
    const rows = order.map((script) => {
      const at = mine.flatMap((tr) => tr.stops.filter((s) => s.script === script && s.through));
      if (!at.length) return `| ${mine.flatMap((tr) => tr.stops).find((s) => s.script === script)!.name} | wrecked | | | | | | | | |`;
      const flown = mean(at.map((s) => s.fly)), a = (k: Act) => mean(at.map((s) => s.acts[k]));
      const busy = a('fight') + a('hold') + a('job');
      return `| ${at[0]!.name} | ${mmss(flown + mean(at.map((s) => s.read)))} | ${mmss(mean(at.map((s) => s.read)))} | ${pct(busy / Math.max(1, flown))} | ${mean(at.map((s) => s.cards)).toFixed(1)} | ${mean(at.map((s) => s.lines)).toFixed(1)} | ${mean(at.map((s) => s.ended.length)).toFixed(1)} | ${mean(at.map((s) => s.close)).toFixed(1)} | ${mean(at.map((s) => s.dead.length)).toFixed(1)} | ${mmss(Math.max(0, ...at.flatMap((s) => s.dead.map((d) => d.secs))))} |`;
    });
    const total = (tr: Trip) => tr.stops.reduce((x, s) => x + s.fly + s.read, 0);
    const deadOf = (tr: Trip) => tr.stops.reduce((x, s) => x + s.dead.reduce((y, d) => y + d.secs, 0), 0);
    return `## A player who ${way.name}

| Journey | Ended | Minutes | Reading | Cards | Jobs finished | Wrecks | Dead stretches | Time in them |
|---|---|---|---|---|---|---|---|---|
${mine.map((tr) => `| ${tr.seed} | ${tr.end} | ${mmss(total(tr))} | ${mmss(tr.stops.reduce((x, s) => x + s.read, 0))} | ${tr.stops.reduce((x, s) => x + s.cards, 0)} | ${tr.stops.reduce((x, s) => x + s.ended.length, 0)} | ${tr.wrecks} | ${tr.stops.reduce((x, s) => x + s.dead.length, 0)} | ${mmss(deadOf(tr))} |`).join('\n')}

| Journey | Endings open | Who came to the Threshold |
|---|---|---|
${mine.map((tr) => `| ${tr.seed} | ${tr.open.join(', ') || '—'} | ${tr.came.join(', ') || 'nobody'} |`).join('\n')}

| Stop | Minutes | Reading | Busy | Cards | Radio | Jobs finished | Cards on top of each other | Dead stretches | Longest |
|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

Ten seconds a letter (the first journey): \`x\` a fight, \`s\` a Sentinel, \`j\` a job, \`o\` at a place, \`-\` flying, \`.\` still.

${(mine[0]?.stops ?? []).map((s) => `- ${s.name}: \`${s.strip}\``).join('\n')}
`;
  };
  const md = `# Pacing: what the player is shown, minute by minute

Generated by \`npm run pilot:pacing\` (${SEEDS.length} journeys each). The scripted pilot flies the Story from Cerro to the Threshold and
every card, line, notice, job, fight and place is timed. The world is paused while a card is read, so reading is charged on
top (2 s to decide, 230 words a minute). A dead stretch is ${DEAD} s or more with nothing new shown and nothing to do (no fight, job or
Sentinel). Cards on top of each other are ${CLOSE} s or less apart. "Busy" is the share of the flying spent in a fight, on a job or at a
Sentinel. Pilot numbers, not playtests: a person looks around, and takes longer. (Three wrecks in a region end a pilot's journey here; the
game flies the region again from its gate.)

${BEFORE}
${WAYS.map(part).join('\n')}`;
  writeFileSync(OUT, md);
});
