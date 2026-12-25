import { DUEL_FIELD, duelShip, fenceAt, GATE, RADAR, SIGHT, WARP } from '../../content/duel';
import { topSpeed } from '../ship';
import { angleDelta, clamp } from '../../core/math';
import { dcos, dhypot, dsin } from '../../core/dmath';
import type { FlightControls } from '../controls';
import { bearing, bladeAt, duelBuild, fenceOf, gateFace, gateMineAt, gateX, pylonAt, turretAt, type DuelArena, type DuelControls, type DuelPlayer, type DuelState } from './world';

// ── the duel bot ───────────────────────────────────────────────────────────
// A scripted pilot: the arena's bots and the balance pilot (`npm run pilot:duel`). It reads the state like a player
// reads the screen. One in four minds its own gate and fights what comes near it; the rest go for the enemy gate
// (its shield pylons first, then its turrets and ring, or a run through its throat) and fight what gets in the way. It leads its shots, keeps the range its ship likes, rolls out of torpedo locks and steers round
// rock. In a Duel it flies (`duelMind`): it hunts where the other ship was last seen, fights it when it finds it, and
// when it's losing, runs on its boost for the nearest big rock and lies low there until its shield is back.
// Deterministic: its only dice are the tick and the seed.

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

/** The enemy the bot goes for: the nearest alive one it can see (a ghosted ship only very near). */
function pickFoe(st: DuelState, i: number): DuelPlayer | null {
  const me = st.players[i]!;
  let best: DuelPlayer | null = null, bd = Infinity;
  st.players.forEach((q, j) => {
    if (!q || j === i || q.team === me.team || !q.alive) return;
    const d = dhypot(q.s.x - me.s.x, q.s.z - me.s.z);
    if (q.ghost > 0 && d > 20) return;
    if (q.hidden > 0) return;
    if (d < bd) { bd = d; best = q; }
  });
  return best;
}

/** How near an enemy must be for an attacker to leave the gate run and fight; a defender's watch round its own gate. */
const ENGAGE = 30;
const WATCH = GATE.alarmR + 20;

/** A bot's job this battle: the third place on each side minds its own gate, the rest go for the enemy's. */
export const isDefender = (i: number): boolean => i % 4 === 2;

export function botControls(st: DuelState, arena: DuelArena, i: number, style: BotStyle = { skill: 0.7 }): DuelControls {
  const me = st.players[i];
  const c: DuelControls = NONE();
  if (!me || !me.alive) return c;
  const duel = st.mode === 'duel';
  if (duel ? st.match?.phase !== 'fight' : st.won >= 0) return c;
  const s = me.s, d = duelShip(me.ship), { stats } = duelBuild(me.ship);
  const own = me.team, foeSide = 1 - own, ogx = gateX(own), of = gateFace(own), egx = gateX(foeSide), ef = gateFace(foeSide);
  const near = pickFoe(st, i);
  const foeD = near ? dhypot(near.s.x - me.s.x, near.s.z - me.s.z) : Infinity;
  // an enemy close to our gate, for a defender
  let raider: DuelPlayer | null = null, rd = WATCH;
  st.players.forEach((q) => { if (q && q.alive && q.team !== own && q.ghost === 0) { const g = dhypot(q.s.x - ogx, q.s.z); if (g < rd) { rd = g; raider = q; } } });
  // lined up on the enemy throat: a breach run carries on through a fight
  const along = (s.x - egx) * ef;
  const running = along > 3 && along < 60 && Math.abs(s.z) < GATE.throat * 0.7 && Math.abs(angleDelta(s.heading, ef > 0 ? Math.PI : 0)) < 0.45;
  const defender = isDefender(i);
  let foe: DuelPlayer | null = null;
  if (duel) foe = near;
  else if (defender) foe = raider ?? (foeD < 45 ? near : null);
  else if (!running && foeD < ENGAGE) foe = near;
  const fast = d.bars.speed >= 4;
  const pref = fast ? 32 : d.second === 'mine' ? 30 : 58;

  // where to go and what to shoot: the foe's lead point, a turret, the gate, the throat, our own gate's front
  let tx = 0, tz = 0, wantD = 0, hold = false;
  let aimOff = 0, aimD = Infinity, shoot: { r: number } | null = null, torpAt = false;
  if (foe) {
    const b0 = bearing(s, foe.s.x, foe.s.z);
    const t = b0.d / stats.laserSpeed;
    const miss = (1 - style.skill) * 0.3 * (dice(st.tick >> 4, i) - 0.5);
    tx = foe.s.x + (foe.s.vx - s.vx) * t; tz = foe.s.z + (foe.s.vz - s.vz) * t;
    const b = bearing(s, tx, tz);
    aimOff = b.off + miss; aimD = b.d;
    wantD = pref;
    if (foe.protect === 0) { shoot = { r: duelShip(foe.ship).r }; torpAt = true; }
  } else if (duel) {
    // out of sight: hunt (where it was last seen, then a sweep of the field)
    const at = hunt(st, arena, i);
    tx = at.x; tz = at.z; wantD = 0;
    aimOff = bearing(s, tx, tz).off;
  } else if (defender) {
    // on watch by one of our pylons, facing the field
    const at = pylonAt(own, i % 8 < 4 ? 0 : 1);
    tx = at.x + of * 14; tz = at.z * 0.7;
    hold = dhypot(tx - s.x, tz - s.z) < 8;
    aimOff = hold ? bearing(s, near ? near.s.x : 0, near ? near.s.z : 0).off : bearing(s, tx, tz).off;
  } else {
    const g = st.gates[foeSide]!;
    // alone, an attacker waits short of the enemy gate for a friend to come up (but not for ever)
    let friends = 0;
    st.players.forEach((q, j) => { if (q && j !== i && q.alive && q.team === own && !isDefender(j) && dhypot(q.s.x - s.x, q.s.z - s.z) < 60) friends++; });
    const stage = friends === 0 && along > GATE.pylonX + 60 && along < GATE.pylonX + 120 && (st.tick >> 9) % 3 !== 2;
    // the throat is sealed while both pylons stand: break the nearest; once open, run it (between runs, while it is
    // shut, strip a turret or the other pylon)
    const standing = g.pylons.filter((t) => t.hp > 0).length;
    const shut = g.shut > 2;
    let pk = -1, pd = Infinity;
    g.pylons.forEach((t, k) => { if (t.hp > 0) { const at = pylonAt(foeSide, k); const dd = dhypot(at.x - s.x, at.z - s.z); if (dd < pd) { pd = dd; pk = k; } } });
    let tk = -1, td = Infinity;
    g.turrets.forEach((t, k) => { if (t.hp > 0) { const at = turretAt(foeSide, k); const dd = dhypot(at.x - s.x, at.z - s.z); if (dd < td) { td = dd; tk = k; } } });
    const strip = standing === 2 || (shut && (pk >= 0 || tk >= 0)) || (pk >= 0 && dice(st.battle + me.deaths, i + 5) < 0.25);
    if (stage) {
      tx = egx + ef * (GATE.pylonX + 90); tz = s.z; hold = true;
      aimOff = bearing(s, egx, 0).off;
    } else if (strip) {
      const at = pk >= 0 ? pylonAt(foeSide, pk) : turretAt(foeSide, tk);
      tx = at.x; tz = at.z; wantD = 42;
      const b = bearing(s, tx, tz); aimOff = b.off; aimD = b.d;
      shoot = { r: pk >= 0 ? GATE.pylonR : 1.4 }; torpAt = true;
    } else {
      // the throat: line up in front of it, then go through. Most keep to the always-open middle; a few cut it fine.
      const lane = (dice(st.battle + me.deaths, i + 11) - 0.5) * 2 * GATE.throat * (0.2 + (1 - style.skill) * 0.4);
      // the nearest armed mine between it and the throat, near its lane: shot first, from a safe way off
      let mk = -1, md = Infinity;
      g.mines.forEach((m, k) => {
        if (m > 0) return;
        const at = gateMineAt(foeSide, k), ma = (at.x - egx) * ef;
        if (ma < along - 4 && Math.abs(at.z - lane) < GATE.mineTrigger + 4) { const dd = dhypot(at.x - s.x, at.z - s.z); if (dd < md) { md = dd; mk = k; } }
      });
      if (mk >= 0 && !running) {
        const at = gateMineAt(foeSide, mk);
        tx = at.x; tz = at.z; wantD = 26;
        const b = bearing(s, tx, tz); aimOff = b.off; aimD = b.d;
        shoot = { r: GATE.mineR }; torpAt = false;
      } else {
        if (running || (along > 8 && along < 55 && Math.abs(s.z - lane) < 3)) { tx = egx - ef * 30; tz = lane; }
        else { tx = egx + ef * 48; tz = lane; }
        aimOff = bearing(s, tx, tz).off;
        // a clever pilot waits out a blade over its lane
        if (along > 6 && along < 22 && Math.abs(lane) > GATE.throat * GATE.bladeOpen && bladeAt(foeSide, lane, st.tick + Math.round(along / 30 * 60), g.shut) && dice(st.tick >> 3, i) < style.skill) hold = true;
        // shoot the turrets on the way in
        if (tk >= 0 && along > 30) { const at = turretAt(foeSide, tk), b = bearing(s, at.x, at.z); if (Math.abs(b.off) < 0.3) { aimD = b.d; shoot = { r: 1.4 }; } }
      }
    }
  }
  // a Duel: losing, it runs for cover on its boost and lies low there; healthy and far off, it boosts to close
  let boost = false;
  if (duel) {
    const other = st.players.find((q, j) => q && j !== i && q.team !== me.team && q.alive) ?? null;
    if (other && losing(me, other, style, st, i)) {
      const at = cover(arena, me, other);
      tx = at.x; tz = at.z; wantD = 0;
      aimOff = bearing(s, tx, tz).off;
      // lie low only once out of its sight; seen, keep the rock between (the point slides round it as the other moves)
      const there = dhypot(tx - s.x, tz - s.z) < 7;
      hold = there && me.hidden > 2;
      // still in its sight: burn for it (not when the rock is right there, or it overshoots)
      if (me.hidden === 0 && !there && Math.abs(aimOff) < 0.5 && dhypot(tx - s.x, tz - s.z) > 30) boost = true;
      // fire only when it's close and lined up anyway
      if (!(foe && aimD < 40 && Math.abs(aimOff) < 0.15)) shoot = null;
    } else if (me.boost > 0.6 && Math.abs(aimOff) < 0.35 && dhypot(tx - s.x, tz - s.z) > (foe ? 260 : 180)) boost = true;
  }
  if (st.cell && dhypot(st.cell.x - s.x, st.cell.z - s.z) < 60 && foeD > 50 && !running) { tx = st.cell.x; tz = st.cell.z; wantD = 0; hold = false; aimOff = bearing(s, tx, tz).off; shoot = null; }
  // a Duel's supply drop: worth a detour when it's nearer than the other ship is (as far as it knows), or when hurt
  if (duel && st.cell && foeD > 90) {
    const other = st.players.find((q, j) => q && j !== i && q.team !== me.team && q.alive) ?? null;
    const mine = dhypot(st.cell.x - s.x, st.cell.z - s.z), theirs = other ? dhypot(st.cell.x - other.lastX, st.cell.z - other.lastZ) : Infinity;
    if ((mine < theirs * 0.9 && mine < 380) || (share(me) < 0.7 && mine < 250)) { tx = st.cell.x; tz = st.cell.z; wantD = 0; hold = false; aimOff = bearing(s, tx, tz).off; shoot = null; }
  }

  // a Duel's jump gates: through one when it's the only way (a walled-off field) or a good deal shorter
  if (duel && !(foe && foeD < 150) && !hold) {
    const g = viaGate(arena, me, tx, tz);
    if (g) { tx = g.x; tz = g.z; aimOff = bearing(s, tx, tz).off; if (!foe) shoot = null; }
  }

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
  const [fl, fw] = fenceOf(st, arena);
  if (fenceAt(s.x, s.z, Math.min(25, fw * 0.25), fl, fw) > 1) steer = bearing(s, 0, 0).off;
  c.turn = clamp(-steer * 2.6, -1, 1);

  const dist = dhypot(tx - s.x, tz - s.z);
  const facing = Math.abs(aimOff) < 1.2;
  c.thrust = hold ? 0.12 : wantD === 0 ? 1 : !facing ? 0.7 : dist > wantD ? 1 : dist > wantD * 0.6 ? 0.45 : 0.15;
  // a Duel's fight is passes, not circling: close in, go past firing, run on out (boosting) and come round again
  if (duel && foe && !hold) {
    c.thrust = Math.max(c.thrust, 0.75);
    const behind = Math.abs(aimOff) > 1.1, near = dhypot(foe.s.x - s.x, foe.s.z - s.z);
    // past it and close: straighten out and open the range for a few seconds (a window of the clock, per bot)
    const extend = ((st.tick + i * 97) >> 7) % 2 === 0;
    if (behind && near < 80 && extend && fenceAt(s.x, s.z, 60, fl, fw) < 1) {
      c.turn = 0; c.thrust = 1;
      if (me.boost > 0.5 && me.s.rollT < 0) boost = true;
    }
  }

  if (shoot) {
    const reach = stats.laserSpeed * stats.laserLife * 0.92;
    const cone = 0.09 + shoot.r / Math.max(1, aimD) + (stats.laserLances > 1 ? 0.06 : 0) + (stats.laserHoming > 0 ? 0.12 : 0);
    // a clear line: no rock between
    let clearShot = true;
    for (const r of arena.rocks) {
      const rx = r.x - s.x, rz = r.z - s.z, along = rx * hx + rz * hz;
      if (along > 0 && along < dist && Math.abs(rx * -hz + rz * hx) < r.r) { clearShot = false; break; }
    }
    c.fire = clearShot && aimD < reach && Math.abs(aimOff) < cone;
    if (d.second === 'torpedo') c.torpedo = torpAt && clearShot && me.arms.rack > 0 && dist < stats.torpSeek * 0.7 && Math.abs(aimOff) < stats.torpCone * 0.7 && dice(st.tick, i + 7) < 0.04 * style.skill;
    else if (foe) {
      // drop a mine when the foe is on the tail
      const behind = Math.abs(bearing(s, foe.s.x, foe.s.z).off) > 2.2;
      c.torpedo = behind && dist < 34 && (st.tick & 15) === 0;
    }
  }

  // a minelayer on a run through the throat sows the gate as it passes
  if (d.second === 'mine' && running && along < 16 && (st.tick & 7) === 0) c.torpedo = true;

  // roll out of a lock: a torpedo near and closing, or fire coming in at short range
  let threat = false;
  for (const q of st.players) {
    if (!q || q === me || q.team === me.team) continue;
    for (const t of q.torps) {
      const dx = s.x - t.x, dz = s.z - t.z, dd = dhypot(dx, dz);
      if (dd < 14 && dx * t.vx + dz * t.vz > 0) { threat = true; break; }
    }
  }
  if (!threat && foe && dist < 45 && Math.abs(bearing(foe.s, s.x, s.z).off) < 0.12) threat = dice(st.tick >> 3, i + 3) < 0.08 * style.skill;
  if (threat && s.rollCooldown === 0) { c.roll = true; c.rollDir = dice(st.tick, i) < 0.5 ? -1 : 1; }
  if (boost) { c.boost = true; c.fire = false; c.thrust = 1; }
  // a Duel's stalk: out of sight and closing on where the other was, a careful bot slows under the radar
  if (duel && !foe && !hold && dist < 260 && dice(st.match?.round ?? 0, i + 41) < 0.35 + style.skill * 0.5) {
    const v = dhypot(s.vx, s.vz), top = topSpeed(duelBuild(me.ship).hull);
    if (v > top * RADAR.quiet * 0.85) { c.thrust = 0; c.boost = false; }
  }
  // a Duel has no roll: that button is the ship's special
  if (duel) c.roll = me.specCd === 0 && useSpecial(st, i, me, foe, style);
  return c;
}

// ── a Duel's mind: hunt, fight, run ─────────────────────────────────────────

/** Hull and shield left, as a share of the whole. */
const share = (p: DuelPlayer): number => { const d = duelShip(p.ship); return (p.hull + p.shield) / (d.hull + d.shield); };

/** Losing: its shield mostly gone and less ship left than the other's. Some bots never run (a dice a round, more of
 *  the skilled ones run); a runner lies low until its shield is back. */
export function losing(me: DuelPlayer, other: DuelPlayer, style: BotStyle, st: DuelState, i: number): boolean {
  if (dice(st.match?.round ?? 0, i + 31) > 0.3 + style.skill * 0.6) return false;
  const d = duelShip(me.ship), mine = share(me);
  if (me.hidden > 0) return me.shield < d.shield * 0.8 && mine < 0.9;
  return me.shield < d.shield * 0.4 && mine < share(other) - 0.05;
}

/** Where to hide from the other ship: in the shadow of a big rock near it, on the side away from the other ship; once
 *  out of its sight, on down the shadow, putting distance between them. */
export function cover(arena: DuelArena, me: DuelPlayer, other: DuelPlayer): { x: number; z: number } {
  const s = me.s, r0 = duelShip(me.ship).r;
  let best = { x: s.x, z: s.z }, bs = Infinity;
  // a dust cloud near and not past the other ship: into its heart, where only a ship right alongside sees it
  for (const k of arena.clouds ?? []) {
    const dm = dhypot(k.x - s.x, k.z - s.z);
    if (dm > 260 || dhypot(k.x - other.s.x, k.z - other.s.z) < k.r + 40) continue;
    if (dm - 60 < bs) { bs = dm - 60; best = { x: k.x, z: k.z }; }
  }
  for (const r of arena.rocks) {
    if (r.r < DUEL_FIELD.boulderMin) continue;
    const dm = dhypot(r.x - s.x, r.z - s.z);
    if (dm > 320) continue;
    const ox = r.x - other.s.x, oz = r.z - other.s.z, od = Math.max(1, dhypot(ox, oz));
    // a rock between them is best; one the other side of the other ship is no good
    const toward = ((r.x - s.x) * (other.s.x - s.x) + (r.z - s.z) * (other.s.z - s.z)) / Math.max(1, dm * dhypot(other.s.x - s.x, other.s.z - s.z));
    const score = dm + (toward > 0.3 ? 400 : 0) + Math.max(0, 120 - od);
    if (score < bs) { bs = score; const k = (r.r + r0 + (me.hidden > 0 ? 110 : 22)) / od; best = { x: r.x + ox * k, z: r.z + oz * k }; }
  }
  return best;
}

/** Where to look for a ship out of sight: where it was last seen, then after eight seconds a sweep from big rock to
 *  big rock, a new one every eight seconds or so. */
function hunt(st: DuelState, arena: DuelArena, i: number): { x: number; z: number } {
  const me = st.players[i]!, other = st.players.find((q, j) => q && j !== i && q.team !== me.team && q.alive);
  if (!other) return { x: 0, z: 0 };
  if (other.ghost > 0) return { x: 0, z: 0 };
  if (other.known < 8) return { x: other.lastX, z: other.lastZ };
  const big = arena.rocks.filter((r) => r.r >= DUEL_FIELD.rockMax);
  if (!big.length) return { x: 0, z: 0 };
  const r = big[Math.floor(dice(st.tick >> 9, i + 17) * big.length)]!;
  return { x: r.x * 0.9, z: r.z * 0.9 };
}

/** Where to fly to take a Duel's jump gate toward (tx, tz), or null to fly straight: in through a gate's face (the
 *  ship comes out of the other's face, into the field), lining up in front of it first. */
export function viaGate(arena: DuelArena, me: DuelPlayer, tx: number, tz: number): { x: number; z: number } | null {
  const ws = arena.warps ?? [];
  if (!ws.length) return null;
  const s = me.s;
  const direct = arena.split && Math.sign(s.x) !== Math.sign(tx) && Math.abs(tx) > 4 ? Infinity : dhypot(tx - s.x, tz - s.z);
  let best = -1, bc = Infinity;
  ws.forEach((w, k) => {
    const o = ws[w.to]!;
    if (arena.split && Math.sign(w.x) !== Math.sign(s.x)) return;
    const c = dhypot(w.x - s.x, w.z - s.z) + dhypot(tx - o.x, tz - o.z);
    if (c < bc) { bc = c; best = k; }
  });
  // a split field's narrow pass in the middle: in from this side, out the other
  const side = Math.sign(s.x) || 1;
  const pass = arena.split ? dhypot(s.x - side * 22, s.z) + dhypot(tx + side * 22, tz) + 20 : Infinity;
  if (pass < bc && pass + 40 < direct * 0.85) return Math.abs(s.x) > 24 || Math.abs(s.z) > 8 ? { x: side * 22, z: 0 } : { x: -side * 30, z: 0 };
  if (best < 0 || !(bc + 40 < direct * 0.85)) return null;
  const w = ws[best]!, nx = dcos(w.face), nz = -dsin(w.face), rx = s.x - w.x, rz = s.z - w.z;
  const along = rx * nx + rz * nz, lat = Math.abs(rx * nz - rz * nx);
  // lined up in front of it: straight through; otherwise to the spot in front first
  if (along > 0 && along < 34 && lat < WARP.throat * 0.6) return { x: w.x - nx * 10, z: w.z - nz * 10 };
  return { x: w.x + nx * 24, z: w.z + nz * 24 };
}

/** When a bot presses its special: each in the moment it's for. `foe` is the other ship while it can be seen. */
function useSpecial(st: DuelState, i: number, me: DuelPlayer, foe: DuelPlayer | null, style: BotStyle): boolean {
  const d = duelShip(me.ship), s = me.s;
  const other = st.players.find((q, j) => q && j !== i && q.team !== me.team && q.alive) ?? null;
  if (!other || dice(st.tick >> 4, i + 41) > 0.25 + style.skill * 0.5) return false;
  const b = foe ? bearing(s, foe.s.x, foe.s.z) : null;
  const ahead = !!b && Math.abs(b.off) < 0.25, behind = !!b && Math.abs(b.off) > 2.4;
  const theyFace = !!foe && Math.abs(bearing(foe.s, s.x, s.z).off) < 0.4;
  const hurt = share(me) < 0.5;
  switch (d.special) {
    case 'rapid': return ahead && b!.d < 90;
    case 'scan': return other.hidden > 3;
    case 'wall': return theyFace && !!b && b.d < 110 && me.shield < d.shield * 0.7;
    case 'dash': return (ahead && b!.d > 50 && b!.d < 130) || (hurt && me.hidden === 0 && !!foe && !ahead);
    case 'salvo': return ahead && b!.d < 90 && me.arms.rack >= 2;
    case 'minefield': return behind && b!.d < 45;
    case 'cloak': return (hurt && me.hidden === 0) || (!!foe && b!.d > 120 && b!.d < SIGHT.range);
    case 'smoke': return hurt && me.hidden === 0 && !!foe;
    case 'heavy': return ahead && b!.d < 140;
    case 'mend': return me.hull < d.hull * 0.5;
    case 'web': return ahead && b!.d < 70;
    case 'ram': return ahead && b!.d < 55;
    default: return false;
  }
}
