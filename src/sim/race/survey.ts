import { CLASSES, RACE, RIVALS, type ClassId, type RivalDef } from '../../content/race';
import type { Track } from './track';
import { RaceWorld, type Entry } from './world';

// ── a track's survey: eight bots race it and say how it went ───────────────
// The track bench (tools/racetrack.html) and the tests (tests/race-tracks.test.ts) both ask this of a track: how long a
// race and a lap run at a class, how much of the time the field spends off the lane or scraping the rails, how often a
// pod is taken, and where the bots scrape most: the bends they can't take. The field is lined up as the game lines it
// up (race/app.ts lineUp), a bot standing in for you at the back. Bots aren't people: a dull or unfair track shows up
// here, a fun one only when someone plays it.

/** A stretch of the lap where the bots scrape or leave the lane more than anywhere else. */
export interface HotSpot {
  /** Its first sample and where that is round the lap (0 to 1 from the line). */
  i: number;
  at: number;
  /** Rail scrapes and steps off the lane there, per racer a lap. */
  rails: number;
  off: number;
}

export interface TrackSurvey {
  races: number;
  /** Races with every racer home. */
  finished: number;
  /** The winner's race time: mean, fastest and slowest (seconds), and the winner's mean lap. */
  race: { mean: number; min: number; max: number };
  lap: number;
  /** The fastest lap any bot flew. */
  best: number;
  /** Shares of the racers' race time off the lane (not through a shortcut), in dust, and out on a shortcut. */
  offLane: number;
  dusty: number;
  cutting: number;
  /** Per racer a lap: rail scrapes, pods taken; tows a race. */
  rails: number;
  pods: number;
  tows: number;
  /** The worst stretches (STRETCH units each), worst first. */
  hot: HotSpot[];
}

/** The stretches hot spots are counted over, in units. */
export const STRETCH = 20;

/** The field at a class, the game's way: the rivals by seed, the cup rival last and sharpest, a stand-in for you. */
export function surveyField(cls: ClassId, seed: number): Entry[] {
  const C = CLASSES[cls], n = RACE.seats - 1;
  let s = seed >>> 0;
  const next = (k: number): number => { s = (s * 1103515245 + 12345) >>> 0; return s % k; };
  const pool = RIVALS.filter((x) => !x.ace);
  const pick: RivalDef[] = cls === 'ace' || cls === 'mirror' ? RIVALS.filter((x) => x.ace) : [];
  while (pick.length < n && pool.length) pick.push(pool.splice(next(pool.length), 1)[0]!);
  const cup = pick.splice(next(pick.length), 1)[0]!;
  const field = pick.map((x, k): Entry => ({ ship: x.ship, bot: true, skill: C.skills[0] + (C.skills[1] - C.skills[0]) * (k / Math.max(1, n - 1)), rival: x.id }));
  const you = RIVALS[next(RIVALS.length)]!.ship;
  return [{ ship: you, bot: true, skill: 0.85 }, ...field, { ship: cup.ship, bot: true, skill: C.skills[1], rival: cup.id }];
}

/** Races `seeds` races on `track` at `cls` and sums them up. */
export function surveyTrack(track: Track, opts: { cls?: ClassId; seeds?: number; seed?: number } = {}): TrackSurvey {
  const cls = opts.cls ?? 'pilot', seeds = opts.seeds ?? 6, base = opts.seed ?? 1;
  const per = Math.max(1, Math.round(STRETCH / (track.len / track.n))), bins = Math.ceil(track.n / per);
  const railAt = new Float64Array(bins), offAt = new Float64Array(bins);
  const times: number[] = [];
  let finished = 0, best = Infinity, steps = 0, off = 0, dusty = 0, cutting = 0, rails = 0, pods = 0, tows = 0, racerLaps = 0;
  for (let k = 0; k < seeds; k++) {
    const seed = base + k * 7919;
    const w = new RaceWorld(track.def.id, surveyField(cls, seed), seed, undefined, track, { cls });
    for (let t = 0; t < 60 * 60 * 6 && w.state.phase !== 'done'; t++) {
      w.step([]);
      const st = w.state;
      if (st.phase === 'race') for (const r of st.racers) if (r && r.finish < 0) {
        steps++;
        if (r.dusty) dusty++;
        if (r.cutting) cutting++;
        else if (Math.abs(r.lat) > track.half[r.i]! && !track.warp[r.i]) { off++; offAt[Math.floor(r.i / per)]! += 1; }
      }
      for (const e of w.events) {
        if (e.type === 'rail') { rails++; const r = st.racers[e.p]; if (r) railAt[Math.floor(r.i / per)]! += 1; }
        else if (e.type === 'crate') pods++;
        else if (e.type === 'tow') tows++;
      }
      w.events.length = 0;
    }
    const st = w.state;
    if (st.phase === 'done' && st.racers.every((r) => !r || r.finish > 0)) finished++;
    for (const r of st.racers) if (r && r.best > 0) best = Math.min(best, r.best);
    const win = st.racers[st.order[0]!];
    if (win && win.finish > 0) times.push(win.finish);
    racerLaps += st.racers.filter(Boolean).length * RACE.laps;
  }
  const mean = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0;
  const hot: HotSpot[] = [];
  for (let b = 0; b < bins; b++) {
    if (!railAt[b] && !offAt[b]) continue;
    hot.push({ i: b * per, at: (b * per) / track.n, rails: railAt[b]! / racerLaps, off: offAt[b]! / 60 / racerLaps });
  }
  hot.sort((a, b) => b.rails + b.off - (a.rails + a.off));
  return {
    races: seeds, finished,
    race: { mean, min: times.length ? Math.min(...times) : 0, max: times.length ? Math.max(...times) : 0 },
    lap: mean / RACE.laps, best: Number.isFinite(best) ? best : 0,
    offLane: steps ? off / steps : 0, dusty: steps ? dusty / steps : 0, cutting: steps ? cutting / steps : 0,
    rails: rails / racerLaps, pods: pods / racerLaps, tows: tows / seeds,
    hot: hot.slice(0, 6),
  };
}
