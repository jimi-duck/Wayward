import { duelShip } from '../../content/duel';
import { clamp } from '../../core/math';
import { dcos, dhypot, dsin } from '../../core/dmath';
import type { FlightControls } from '../controls';
import { bearing, duelBuild, type DuelArena, type DuelPlayer, type DuelState } from './world';

// ── the duel bot ───────────────────────────────────────────────────────────
// A scripted pilot: the practice opponent and the balance pilot
// (`npm run pilot:duel`). It reads the state like a player reads the screen,
// goes for the nearest pilot, leads its shots, keeps the range its ship likes, rolls out of torpedo locks
// and steers round rock. Deterministic: its only dice are the tick and the seed.

export interface BotStyle {
  /** 0 to 1: how well it aims and how quickly it answers. */
  skill: number;
}

/** A hash of a few integers into 0..1, for the bot's dice. */
function dice(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

const NONE = (): FlightControls => ({ turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false });

/** The other pilot the bot goes for: the nearest alive one, any if none is alive. */
function pickFoe(st: DuelState, i: number): DuelPlayer | null {
  const me = st.players[i]!;
  let best: DuelPlayer | null = null, bd = Infinity;
  st.players.forEach((q, j) => {
    if (!q || j === i) return;
    const d = (q.alive ? 0 : 1e6) + dhypot(q.s.x - me.s.x, q.s.z - me.s.z);
    if (d < bd) { bd = d; best = q; }
  });
  return best;
}

export function botControls(st: DuelState, arena: DuelArena, i: number, style: BotStyle = { skill: 0.7 }): FlightControls {
  const me = st.players[i];
  const c = NONE();
  if (!me || !me.alive) return c;
  const foe = pickFoe(st, i) ?? me;
  const alone = foe === me;
  const s = me.s, d = duelShip(me.ship), { stats } = duelBuild(me.ship);
  const fast = d.bars.speed >= 4;
  const pref = fast ? 32 : d.second === 'mine' ? 30 : 58;

  // where to go: the foe's lead point, a cell worth having, or the middle
  let tx = 0, tz = 0, wantD = 0;
  let aimOff = 0, aimD = Infinity;
  if (!alone && foe.alive) {
    const b0 = bearing(s, foe.s.x, foe.s.z);
    const t = b0.d / stats.laserSpeed;
    const miss = (1 - style.skill) * 0.25 * (dice(st.tick >> 4, i) - 0.5);
    tx = foe.s.x + (foe.s.vx - s.vx) * t; tz = foe.s.z + (foe.s.vz - s.vz) * t;
    const b = bearing(s, tx, tz);
    aimOff = b.off + miss; aimD = b.d;
    wantD = pref;
  }
  if (st.cell && (alone || !foe.alive || dhypot(st.cell.x - s.x, st.cell.z - s.z) < 60)) { tx = st.cell.x; tz = st.cell.z; wantD = 0; aimOff = bearing(s, tx, tz).off; }

  // steer: at the target, round rock, back from the edge
  let steer = aimOff;
  const ahead = 22 + dhypot(s.vx, s.vz) * 0.6;
  const hx = dcos(s.heading), hz = -dsin(s.heading);
  for (const r of arena.rocks) {
    const rx = r.x - s.x, rz = r.z - s.z;
    const along = rx * hx + rz * hz;
    if (along < 0 || along > ahead + r.r) continue;
    const side = rx * hz - rz * hx; // left of the nose is positive
    const clear = r.r + d.r + 3;
    if (Math.abs(side) < clear) {
      // turn away from the side the rock is on, harder the nearer it is
      steer += (side >= 0 ? -1 : 1) * 1.4 * (1 - along / (ahead + r.r));
    }
  }
  const fromMid = dhypot(s.x, s.z);
  if (fromMid > arena.radius - 25) steer = bearing(s, 0, 0).off;
  c.turn = clamp(-steer * 2.6, -1, 1);

  const dist = !alone && foe.alive ? dhypot(foe.s.x - s.x, foe.s.z - s.z) : Infinity;
  const facing = Math.abs(aimOff) < 1.2;
  c.thrust = wantD === 0 ? 1 : !facing ? 0.7 : dist > wantD ? 1 : dist > wantD * 0.6 ? 0.45 : 0.15;

  if (!alone && foe.alive && foe.protect === 0) {
    const reach = stats.laserSpeed * stats.laserLife * 0.92;
    const cone = 0.09 + duelShip(foe.ship).r / Math.max(1, aimD) + (stats.laserLances > 1 ? 0.06 : 0) + (stats.laserHoming > 0 ? 0.12 : 0);
    // a clear line: no rock between
    let clearShot = true;
    for (const r of arena.rocks) {
      const rx = r.x - s.x, rz = r.z - s.z, along = rx * hx + rz * hz;
      if (along > 0 && along < dist && Math.abs(rx * -hz + rz * hx) < r.r) { clearShot = false; break; }
    }
    c.fire = clearShot && aimD < reach && Math.abs(aimOff) < cone;
    if (d.second === 'torpedo') c.torpedo = clearShot && me.arms.rack > 0 && dist < stats.torpSeek * 0.7 && Math.abs(aimOff) < stats.torpCone * 0.7 && dice(st.tick, i + 7) < 0.04 * style.skill;
    else {
      // drop a mine when the foe is on the tail
      const behind = Math.abs(bearing(s, foe.s.x, foe.s.z).off) > 2.2;
      c.torpedo = behind && dist < 34 && (st.tick & 15) === 0;
    }
  }

  // roll out of a lock: a torpedo near and closing, or fire coming in at short range
  let threat = false;
  for (const q of st.players) {
    if (!q || q === me) continue;
    for (const t of q.torps) {
      const dx = s.x - t.x, dz = s.z - t.z, dd = dhypot(dx, dz);
      if (dd < 14 && dx * t.vx + dz * t.vz > 0) { threat = true; break; }
    }
  }
  if (!threat && !alone && foe.alive && dist < 45 && Math.abs(bearing(foe.s, s.x, s.z).off) < 0.12) threat = dice(st.tick >> 3, i + 3) < 0.08 * style.skill;
  if (threat && s.rollCooldown === 0) { c.roll = true; c.rollDir = dice(st.tick, i) < 0.5 ? -1 : 1; }
  return c;
}
