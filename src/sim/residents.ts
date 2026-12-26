import type { World } from './world';
import type { Alien } from './enemies';
import { leave, provoke } from './enemies';
import { laneBack, relayOf } from './breakout';
import { ADA } from '../content/story';
import { GATE_RESIDENTS, type Resident } from '../content/hubs';
import { t as tr } from '../i18n';
import { dcos, dhypot, dsin } from '../core/dmath';

// ── who lives in a hub ─────────────────────────────────────────────────────
// The Thren and the Voice, seen more (owner, 6 December 2026; docs/SENTINELS.md): Voice drones at the Marches' Sentinel, a weaver
// in a Belt wreck, a far shimmer in the Reach (content/hubs.ts residents). They are there when she arrives, keep to themselves
// (wary: they turn only if shot) and ADA-1 names each once, when she first comes near. Voice drones scatter a few seconds after,
// so they are never in her fight at the Sentinel. The Slow Door, a gate between the hubs, has its motes the same way.

/** The flag that says ADA-1 has named a resident, by its hub's or its gate's script: once a journey. */
export const residentSaid = (stop: string, i: number): string => `resident_${stop}_${i}`;

export class Residents {
  private spawned = false;
  private hulls: Alien[][] = [];
  /** When each was named (run seconds), for the shy ones. */
  private namedAt: number[] = [];
  /** She has fired on one of them. */
  private fired = false;

  constructor(private readonly w: World) {}

  /** Where a resident lives in this system, or null if the system has no such place. */
  private anchor(r: Resident): { x: number; z: number } | null {
    const b = this.w.bk;
    if (!b) return null;
    const base = r.at === 'lane' ? b.lane : r.at === 'relay' ? relayOf(b) : b.areas?.find((a) => a.script === r.at) ?? b.sights?.find((g) => g.id === r.at) ?? null;
    const o = this.across(r, r.dx, r.dz);
    return base ? { x: base.x + o.x, z: base.z + o.z } : null;
  }

  /** An offset as its row gives it: across the system and along it, or, for one by the Jump Gate, across her way in and back along it. */
  private across(r: Resident, dx: number, dz: number): { x: number; z: number } {
    return r.at === 'lane' && this.w.bk ? laneBack(this.w.bk.lane, dz, dx) : { x: dx, z: dz };
  }

  step(): void {
    const b = this.w.bk, hub = b?.def.hub, stop = hub?.stop ?? b?.def.script;
    if (!b || !stop) return;
    // the system's sights (content/hubs.ts): ADA-1 names each once, when she first comes near
    for (const g of hub?.sights ?? []) {
      const at = b.sights?.find((x) => x.id === g.id), key = `sight_${g.id}`;
      if (!at || this.w.flags.has(key) || this.w.phase !== 'play' || dhypot(at.x - this.w.ship.x, at.z - this.w.ship.z) > g.sayR) continue;
      this.w.flags.add(key);
      if (g.say) this.w.radioLines(key, tr(ADA), 'core', [tr(g.say)], 0);
    }
    const list = hub ? hub.residents : GATE_RESIDENTS[stop];
    if (!list?.length) return;
    if (!this.spawned) {
      this.spawned = true;
      this.hulls = list.map((r) => (r.until && this.w.flags.has(r.until) ? [] : this.spawn(r)));
    }
    const s = this.w.ship;
    list.forEach((r, i) => {
      const alive = (this.hulls[i] = (this.hulls[i] ?? []).filter((a) => this.w.aliens.includes(a)));
      if (!alive.length) return;
      // gone once she has done what drives them off: the Voice does not pick at a Sentinel that is awake
      const named = this.namedAt[i];
      if ((r.until && this.w.flags.has(r.until)) || (r.shy !== undefined && named !== undefined && this.w.runTime - named > r.shy)) { for (const a of alive) if (a.ward) { leave(a); delete a.ward; } this.hulls[i] = []; return; }
      const key = residentSaid(stop, i);
      if (named !== undefined || this.w.phase !== 'play') return;
      if (alive.some((a) => dhypot(a.x - s.x, a.z - s.z) < r.sayR)) {
        this.namedAt[i] = this.w.runTime;
        // (a crossing waits where it is until she has seen it, then drifts away off the lanes)
        if (r.act === 'pass') {
          const off = this.across(r, Math.sign(r.dx || 1) * 1400, r.dz * 2);
          for (const a of alive) if (a.ward) { a.ward.act = 'pass'; a.ax = a.ward.hx = a.x + off.x; a.az = a.ward.hz = a.z + off.z; }
        }
        // (ADA-1 names each once a journey; seen again on a later visit, it is only seen)
        if (this.w.flags.has(key)) return;
        this.w.flags.add(key);
        if (r.wall) this.w.flags.add(r.wall);
        this.w.radioLines(key, tr(ADA), 'core', [tr(r.say)], 0);
      }
    });
  }

  /** One of a system's residents: no job's and no card's business (sim/world.ts leaves it out of theirs). */
  owns(al: Alien): boolean { return this.hulls.some((g) => g.includes(al)); }

  /** She was told the Thren at this gate leave a quiet ship alone, and she has not fired on them: the system sends no swarm of its own (sim/world.ts). */
  get truce(): boolean {
    const d = this.w.bk?.def;
    return !!d && !d.hub && !!GATE_RESIDENTS[d.script ?? '']?.length && !this.fired;
  }

  /** She shot one: it and its kind turn on her (wary: only if shot). */
  shot(al: Alien): void {
    this.fired = true;
    const g = this.hulls.find((x) => x.includes(al));
    for (const a of g ?? []) if (a.ward && this.w.aliens.includes(a)) provoke(a, this.w.events);
  }

  private spawn(r: Resident): Alien[] {
    const at = this.anchor(r);
    if (!at) return [];
    // (scenery: the run's dice are put back afterwards, so the rest of the system plays as it would without it)
    const dice = this.w.rng.state;
    const out: Alien[] = [];
    for (let i = 0; i < r.n; i++) {
      const k = (i / r.n) * Math.PI * 2;
      const x = at.x + dcos(k) * (r.n > 1 ? 9 : 0), z = at.z + dsin(k) * (r.n > 1 ? 9 : 0);
      const al = this.w.spawnHostile(r.variant, { x, y: this.w.rng.range(-1.5, 1.5), z }, null, true);
      al.canCloak = false; al.cloak = 0;
      al.mode = 'drift'; al.escort = false;
      // it holds where it lives; a crossing sets off once she has seen it (step)
      al.ax = x; al.az = z;
      al.ward = { act: 'hold', temper: 'wary', hx: x, hz: z, ring: 30, warned: 0, tag: r.tag };
      if (r.act === 'pass') al.spK *= 0.6;
      out.push(al);
    }
    this.w.rng.state = dice;
    return out;
  }
}
