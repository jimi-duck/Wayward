import { duelShip } from '../../content/duel';
import { BLAST, BOT, FENCE, FREIGHT, ITEM, MOVER, PILLAR, RACE, RACE_SHIPS, STYLES, TURN_AT_TOP } from '../../content/race';
import { datan2, dcos, dsin } from '../../core/dmath';
import { IDLE_RACE, stage, type RaceControls } from './drive';
import { aheadOf, blastIn, fenceSide, flareAt, freighterOver, gap, moverAt, place, within, type Track } from './track';
import { ahead as aheadSeat } from './items';
import type { RaceState, Racer } from './world';

// ── a bot that races ───────────────────────────────────────────────────────
// It follows the track's racing line (sim/race/track.ts `line`) a little ahead of itself, eases off or drifts when the
// bend coming is more than it can turn at its speed, burns the tank on the straights and goes round anyone in its way.
// Skill (content/race.ts BOT) sets how cleanly: a weaker bot wanders off the line, drifts less and wastes its boost.
// It reads only the state, so it steps the same on every device.

const wrapAngle = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export function raceBot(st: RaceState, t: Track, i: number): RaceControls {
  const r = st.racers[i];
  if (!r || st.phase === 'count') return IDLE_RACE;
  const s = r.s, stats = RACE_SHIPS[r.ship], skill = r.skill, step = t.len / t.n, S = STYLES[r.style];
  const hx = dcos(s.heading), hz = -dsin(s.heading);
  const v = Math.max(0, s.vx * hx + s.vz * hz), frac = Math.min(1, v / (stats.top * st.speed));
  // where to aim: the line a little ahead, a wander for the weaker, round whoever is in the way
  let ti = aheadOf(t, r.i, 12 + v * 0.45);
  // a jump gate ahead: aim through the middle of it, not along the line the warp stands for
  const span = (ti - r.i + t.n) % t.n;
  let gate = false;
  for (let k = 0; k <= span; k++) { const j = (r.i + k) % t.n; if (t.warp[j]) { ti = (j + 2) % t.n; gate = true; break; } }
  // the line through the bend, as far into it as the rival's style takes it (or the outside, for an odd one)
  const into = t.line[ti]! * (0.55 + 0.45 * skill) * S.apex;
  let lat = gate ? 0 : (S.odd ? -into * 0.4 : into) + (1 - skill) * 5 * S.wander * dsin(st.clock * 0.55 + i * 1.7);
  // holding the inside of the next bend with a ship close behind
  if (S.block && !gate) {
    let close = false;
    for (let j = 0; j < st.racers.length; j++) { const q = st.racers[j]; if (q && j !== i) { const b = gap(t, q.along, r.along); if (b > 0 && b < 14) close = true; } }
    if (close) { const bk = t.bend[aheadOf(t, r.i, 30)]!; if (bk !== 0) lat = Math.sign(bk) * t.half[ti]! * 0.55; }
  }
  // empty-handed, a row of pods coming: for the nearest one still there (gates and fences come first, below)
  if (!r.item && !gate) {
    let best = Infinity, to = lat;
    t.crates.forEach((c, k) => {
      const d = gap(t, r.along, c.i * step);
      if (d <= 4 || d > 40 || st.items.crates[k]! > 0) return;
      const cost = d * 0.05 + Math.abs(c.lat - r.lat);
      if (cost < best) { best = cost; to = c.lat; }
    });
    if (best < Infinity) lat = lat + (to - lat) * (0.5 + 0.4 * skill);
  }
  // a Sentinel fence or a bulkhead door coming: the half that will be open when it gets there. A sharp bot works it
  // out, and with the switch about as it arrives (which side is then anyone's guess) eases off and takes the side open
  // after it; a weaker one reads the beams as they are, and once they blink, the side they will leave open. Only the
  // nearest: with two close together, the next is for once it is through this one.
  let wait = false, aimAt = -1;
  let fence = -1, fenceD = Infinity;
  t.fences.forEach((f, k) => {
    const d = gap(t, r.along, f.i * step);
    if (d > 0 && d <= v * 1.3 + 30 && d < fenceD) { fence = k; fenceD = d; }
  });
  if (fence >= 0) {
    const f = t.fences[fence]!, ta = fenceD / Math.max(12, v);
    let shut: number;
    if (skill > 0.75) {
      const at = fenceSide(f, st.clock + ta), late = at.left < FENCE.guess, just = f.period - at.left < FENCE.guess;
      shut = late ? -at.side : at.side;
      if ((late || just) && fenceD > 6) wait = true;
    } else {
      const now = fenceSide(f, st.clock);
      shut = now.left < FENCE.warn && now.left < ta ? -now.side : now.side;
    }
    lat = -shut * t.half[f.i]! * 0.5;
  }
  for (let j = 0; j < st.racers.length; j++) {
    const q = st.racers[j];
    if (!q || j === i || q.tow > 0) continue;
    const ahead = gap(t, r.along, q.along);
    if (ahead > 0 && ahead < 16 && Math.abs(q.lat - lat) < 5) lat += q.lat > lat ? -7 : 7;
  }
  // a freighter lane coming: if a freighter will be over its place across the lane as it flies through (at the pace
  // it would be back at, a moment either side), the nearest place within reach by then that no freighter will be
  // over; with none, it brakes and lets one by. A weaker bot sees the freighter later, with less time to get clear.
  const cruise = Math.max(v, stats.top * st.speed * 0.75);
  for (const c of t.crossers) {
    const d = gap(t, r.along, c.i * step);
    if (d <= -FREIGHT.beam || d > v * (skill > 0.75 ? 2.4 : 1.5) + 30) continue;
    const half = t.half[c.i]!, h = half - S.lane, clear = FREIGHT.len / 2 + 3;
    const at = Math.max(0, d) / cruise, a0 = at - 0.2, a1 = at + (2 * FREIGHT.beam + 4) / cruise + 0.25, reach = 7 * at + 1;
    const hits = (x: number): boolean => freighterOver(c, half, x, st.clock, clear).some(([p0, p1]) => p0 < a1 && p1 > a0);
    // queued behind a ship waiting for the same freighter: wait too, rather than shove it into the freighter's path
    for (let j = 0; j < st.racers.length; j++) {
      const q = st.racers[j];
      if (!q || j === i || q.tow > 0) continue;
      const ahead = gap(t, r.along, q.along), qv = q.s.vx * hx + q.s.vz * hz;
      if (ahead > 0 && ahead < 14 && Math.abs(q.lat - r.lat) < 5 && qv < v - 4) wait = true;
    }
    if (!hits(lat) && Math.abs(lat - r.lat) <= reach) continue;
    let best = NaN;
    for (let k = 0; k <= 20; k++) {
      const x = -h + (2 * h * k) / 20;
      if (Math.abs(x - r.lat) > reach || hits(x)) continue;
      if (!(Math.abs(x - lat) >= Math.abs(best - lat))) best = x;
    }
    if (Number.isFinite(best)) { lat = best; if (d > 10) aimAt = c.i; }
    else if (d > FREIGHT.beam + 2) wait = true;
  }
  // a blast charge coming: if it goes off about as the bot passes, out of its reach, as far as it can get by then (or,
  // with no room, it lets it go first). A weaker bot times it only by the lamp, once it blinks, and never brakes for it.
  for (const b of t.blasts) {
    const d = gap(t, r.along, b.i * step), sharp = skill > 0.75;
    if (d <= -BLAST.r || d > (sharp ? v * 2 + 30 : v * 0.9 + 12)) continue;
    const at = Math.max(0, d) / cruise, fire = blastIn(b, st.clock);
    if (!sharp && fire > BLAST.warn) continue;
    if (Math.abs(fire - at) > 0.5 && Math.abs(fire + b.period - at) > 0.5) continue;
    const away = BLAST.r + 4.5, h = t.half[b.i]! - S.lane;
    if (Math.abs(lat - b.lat) >= away - 0.5) continue;
    const opts = [b.lat - away, b.lat + away].filter((x) => Math.abs(x) <= h);
    if (opts.length) {
      const x = opts.reduce((a, o) => (Math.abs(o - r.lat) < Math.abs(a - r.lat) ? o : a)), reach = 7 * at + 1;
      lat = Math.max(r.lat - reach, Math.min(r.lat + reach, x));
      if (d > 10) aimAt = b.i;
    } else if (sharp && d > BLAST.r + 2) wait = true;
  }
  // a flare's stretch: a sharp bot lines up on the side a flare will blow from while the lane warns, then goes with it
  // to the far side (carried, not fighting it, it fills the tank); a weaker one only goes with it once it blows.
  for (const f of t.flares) {
    const inside = within(r.i, f.i0, f.i1), d = inside ? 0 : gap(t, r.along, f.i0 * step);
    if (!inside && (d < 0 || d > v * 1.5 + 20)) continue;
    const sharp = skill > 0.75, now = flareAt(f, st.clock + (sharp ? d / cruise : 0)).now, h = t.half[r.i]! - S.lane;
    if (now === 'blow' && (inside || sharp)) lat = f.dir * h * 0.5;
    else if (now === 'warn' && sharp) lat = -f.dir * h * 0.8;
  }
  // something moving across the lane ahead (a reef tendril swaying, comet ice drifting): it works out where it will be
  // as it passes and takes the nearest place within reach it won't be near; with none, the one it will be furthest
  // from, easing off as it nears. A weaker one sees it later, with less time to get across.
  for (const m of t.movers) {
    const d = gap(t, r.along, m.i * step), sharp = skill > 0.75;
    if (d <= -m.r || d > (sharp ? v * 1.6 + 30 : v * 0.9 + 14)) continue;
    const half = t.half[m.i]!, h = half - S.lane, at = Math.max(0, d) / cruise, clear = m.r + MOVER.clear, reach = 5 * at + 1;
    const when = [at - 0.3, at, at + 0.3];
    const room = (x: number): number => Math.min(...when.map((u) => Math.abs(moverAt(m, half, st.clock + Math.max(0, u)) - x)));
    if (room(lat) >= clear) continue;
    // the nearest place within reach with room; with none, the one with most room, easing off once it is close
    let best = NaN, most = -1, roomiest = lat;
    for (let k = 0; k <= 20; k++) {
      const x = -h + (2 * h * k) / 20;
      if (Math.abs(x - r.lat) > reach) continue;
      const g = room(x);
      if (g > most) { most = g; roomiest = x; }
      if (g >= clear && !(Math.abs(x - lat) >= Math.abs(best - lat))) best = x;
    }
    if (Number.isFinite(best)) { lat = best; if (d > 10) aimAt = m.i; }
    else { lat = roomiest; if (d > m.r + 4 && d < v * 0.8 + 8) wait = true; }
  }
  // a crystal pillar on the lane ahead: round it on the wide side (they stand off the middle, each the other side from
  // the last: a weave), lined up early, easing off if it can't get across in time. Only the nearest: the next is for
  // once it is about level with this one. It aims beside the pillar once that is nearer than where it would aim
  // anyway. A weaker bot sees it later.
  let pillar = -1, pillarD = Infinity;
  t.pillars.forEach((k, j) => {
    const d = gap(t, r.along, k.i * step);
    if (d > 3 && d <= (skill > 0.75 ? v * 1.4 + 30 : v * 0.8 + 16) && d < pillarD) { pillar = j; pillarD = d; }
  });
  if (pillar >= 0) {
    const k = t.pillars[pillar]!, away = k.r + PILLAR.clear, wide = k.lat > 0 ? -1 : 1;
    if (Math.abs(lat - k.lat) < away) lat = k.lat + wide * away;
    if (pillarD > 8 && pillarD < gap(t, r.along, ti * step)) aimAt = k.i;
    // too fast to get across in time: it eases off
    if (Math.abs(lat - r.lat) * v > PILLAR.across * pillarD) wait = true;
  }
  // and one alongside: it keeps just clear, on the side it is on, until its tail is past (so it can line up for the
  // next one already)
  const rad = duelShip(r.ship).r;
  for (const k of t.pillars) {
    const d = gap(t, r.along, k.i * step), side = k.r + rad + PILLAR.side;
    if (Math.abs(d) < k.r + 3 && Math.abs(lat - k.lat) < side) lat = k.lat + (r.lat >= k.lat ? 1 : -1) * side;
  }
  lat = Math.max(-t.half[ti]! + S.lane, Math.min(t.half[ti]! - S.lane, lat));
  // a shortcut: a sharp bot with a boost to burn lines up on its side, then flies straight across the dust for the
  // far end of the gap, boosting all the way
  const cut = gate ? null : cutLine(t, r, skill, v);
  // an open edge with no rail: a bot not cutting keeps a little further in
  if (!cut?.aim && cut?.wait === undefined && t.open[ti] !== 0 && !t.well[ti] && lat * t.open[ti]! > t.half[ti]! - S.lane - 2.5) lat = t.open[ti]! * (t.half[ti]! - S.lane - 2.5);
  // round a black hole: in close to its open edge for the sling, as close as the bot dares (the sharp ones closest)
  if (t.well[ti] && !cut?.aim) {
    // (a ship sliding round the bend sits outside the point it aims at: it aims further in by what it is missing)
    const w = t.well[ti]!, dare = t.half[ti]! - S.lane - BOT.well[0] - (1 - skill) * BOT.well[1];
    const miss = t.well[r.i] ? Math.max(0, dare - r.lat * w) : 0;
    lat = w * Math.min(t.half[ti]! - 2, dare + miss * 0.8);
  }
  if (cut?.wait !== undefined) lat = cut.wait;
  const p = cut?.aim ?? place(t, aimAt >= 0 ? aimAt : ti, lat);
  const want = datan2(-(p.z - s.z), p.x - s.x);
  const turn = Math.max(-1, Math.min(1, -wrapAngle(want - s.heading) * 3.2));
  // the bend coming: how fast it must turn there at this speed, against how fast it can
  let far = 0, near = 0, nearWay = 0;
  const reachFar = Math.round((v * 1.1 + 20) / step), reachNear = Math.round(26 / step);
  for (let k = 0; k <= reachFar; k++) {
    const bk = t.bend[aheadOf(t, r.i, k * step)]!, b = Math.abs(bk);
    far = Math.max(far, b);
    if (k <= reachNear && b > near) { near = b; nearWay = Math.sign(bk); }
  }
  // a ship that slides turns wider than its nose: count it
  const have = stats.turn * (1 - (1 - TURN_AT_TOP) * frac) * (0.78 + 0.02 * stats.grip);
  const need = v * far, needNear = v * near;
  let drift = false;
  if (r.drift !== 0) {
    // hold it through the bend; let go once the charge it aims for is built and the bend is easing
    const aim = skill > 0.9 ? 3 : skill > 0.8 ? 2 : 1;
    // and never into the next bend the other way (an S): a drift only turns one way
    drift = needNear > have * 0.45 && nearWay === r.drift && !(stage(r.charge) >= aim && needNear < have * 0.85);
  } else drift = skill > 0.62 && need > have * 0.8 && frac > 0.55 && Math.abs(s.helm) > 0.3;
  // (the brake bites from top speed since 1 January 2027, so they leave it a little later than they did)
  const brake = need > have * (drift || r.drift !== 0 ? 1.7 : 1.25) * S.brake && frac > 0.45;
  const straight = need < have * 0.45;
  // a late racer saves the tank for the last lap
  const saving = S.late && r.lap < RACE.laps;
  // a shortcut coming: keep the tank for it
  const boost = cut?.aim ? r.tank > 0.02 : !saving && !cut?.hold && r.tank > 0.2 && (skill > 0.7 ? straight : straight && dsin(st.clock * 0.9 + i) > 0.3);
  const use = useItem(st, t, i, r, straight);
  if (cut?.aim) return { turn, thrust: 1, drift: false, boost, item: use > 0, back: use === 2 };
  return { turn, thrust: brake || wait ? 0 : 1, drift, boost: boost && !wait, item: use > 0, back: use === 2 };
}

/** A shortcut for this bot now: where across the lane to wait for the gap, or the point across the dust to fly at. */
function cutLine(t: Track, r: Racer, skill: number, v: number): { wait?: number; aim?: { x: number; z: number }; hold?: true } | null {
  if (skill < BOT.cut || !t.cuts.length) return null;
  const step = t.len / t.n;
  for (const c of t.cuts) {
    const d0 = gap(t, r.along, c.i0 * step), d1 = gap(t, r.along, c.i1 * step);
    const end = (c.i1 - Math.round(8 / step) + t.n) % t.n, half = t.half[end]!;
    // out in the dust already: on for the far end
    if (r.dusty && d1 > -20 && d0 < 0) return { aim: place(t, end, c.side * (half - 4)) };
    if (r.tank < BOT.cutTank) continue;
    if (d0 > 0 && d0 < 30 + v * 0.6) return { wait: c.side * (t.half[r.i]! - 3), hold: true };
    if (d0 > 0 && d0 < 200) return { hold: true };
    // in the gap on its side: out through it
    if (d0 <= 0 && d1 > 30 && r.lat * c.side > t.half[r.i]! - 6) return { aim: place(t, end, c.side * (half - 4)) };
  }
  return null;
}

/**
 * When a bot uses what it holds (0 not now, 1 use it, 2 use it held back): a boost on a straight, a mine or smoke with
 * someone close behind (but a mine kept while a seeker comes: it guards), a seeker or a tow line at the ship ahead, a
 * shield when something comes for it, a web ahead or dropped on a ship close behind, a bolt down a straight at a ship
 * in line, Overdrive at once. A weaker bot sits on it longer.
 */
/** Seconds a bot holds an item before it uses it anyway: a boost, a mine or smoke, one it aims; a keeper's mine. Held
 *  longer, a bot flies through the next row of crates with its hands full (step 19: items every 17 s, now about 15). */
const HOLD = { boost: 2, drop: 2.5, aim: 3, keep: 6 } as const;

function useItem(st: RaceState, t: Track, i: number, r: Racer, straight: boolean): 0 | 1 | 2 {
  const S = STYLES[r.style];
  if (!r.item || r.roll > 0 || r.itemT < (0.25 + (1 - r.skill) * 1.2) * S.wait) return 0;
  const front = aheadSeat(st, r), q = front >= 0 ? st.racers[front] : null;
  const gapAhead = q ? gap(t, r.along, q.along) : Infinity;
  let gapBehind = Infinity, coming = false;
  for (let j = 0; j < st.racers.length; j++) {
    const o = st.racers[j];
    if (!o || j === i || o.finish >= 0) continue;
    const b = gap(t, o.along, r.along);
    if (b > 0) gapBehind = Math.min(gapBehind, b);
  }
  for (const k of st.items.seekers) if (k.to === i) coming = true;
  const held = r.itemT, yes = (b: boolean): 0 | 1 => (b ? 1 : 0);
  // a trigger-happy rival uses it the moment it turns up (a seeker or a tow line still needs someone ahead)
  if (S.wait === 0) return yes((r.item !== 'seeker' && r.item !== 'tether') || !!q);
  switch (r.item) {
    case 'cell': case 'skip': return yes(S.late && r.lap < RACE.laps ? false : straight || held > HOLD.boost);
    // a mine rides behind as a guard: kept while a seeker comes, dropped on a ship close behind
    case 'mine': return yes(!coming && (gapBehind < 20 || held > (S.keep ? HOLD.keep : HOLD.drop)));
    case 'smoke': return yes(gapBehind < 20 || held > HOLD.drop);
    case 'shield': return yes(S.keep ? coming || held > HOLD.keep + 2 : coming || gapBehind < 12 || held > HOLD.aim);
    case 'seeker': return yes(!!q);
    case 'web': return gapBehind < 15 && !(gapAhead < 45) ? 2 : yes((gapAhead > 10 && gapAhead < 45) || held > HOLD.aim);
    case 'tether': return yes((gapAhead > 18 && gapAhead < ITEM.tether.range * 0.85) || held > HOLD.aim + 1);
    case 'bolt': {
      // straight at a ship in line ahead (or behind, held back), close enough to count
      const hx = dcos(r.s.heading), hz = -dsin(r.s.heading);
      let best: 0 | 1 | 2 = 0;
      for (let j = 0; j < st.racers.length; j++) {
        const o = st.racers[j];
        if (!o || j === i || o.finish >= 0 || o.tow > 0) continue;
        const dx = o.s.x - r.s.x, dz = o.s.z - r.s.z, along = dx * hx + dz * hz, side = Math.abs(dx * hz - dz * hx);
        if (along > 6 && along < 70 && side < 2.5) best = 1;
        else if (!best && along < -6 && along > -30 && side < 2.5) best = 2;
      }
      return best || (held > HOLD.aim + 0.5 ? 1 : 0);
    }
    case 'overdrive': return yes(straight || held > 1.5);
  }
  return 0;
}
