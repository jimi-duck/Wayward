import { t } from '../i18n';
import { leave, provoke, type Alien } from './enemies';
import type { World } from './world';
import { datan2, dcos, dhypot, dsin } from '../core/dmath';

// ── stop, run or shoot ─────────────────────────────────────────────────────
// Three patrol ships sit across the way to the Scrapgate (the calmer story, 1 January 2027). They tell her to cut her engines
// and come out to meet her, and she answers with the ship, not a menu. It was a card with two answers, both of them a fight.
//
//   stop    the engine off: one of them comes alongside and has a look round. Clean papers (Calloway's name) or a Fake ID and
//           they wave her on. Otherwise they keep some Cyrite, as "evidence", and go
//   run     the engine lit until their patience is up, or moving off while they are aboard: they give chase, and Wanted goes up
//   shoot   the first hit on any of them, at any time: a fight, and Wanted goes up more
//
// The one decision in the story that does not pause the world: there is nothing to read but one line and the clock under it.
// Plain data: the pilot and the tests answer it the way she does.

/** Ships in the line, how far apart they sit across her way, and how far short of the gate. */
export const PATROL_N = 3;
const APART = 46;
export const PATROL_BACK = 240;
/** They call her over inside this of the line (units), or at the line's own range from the gate, if she has gone round it. */
export const HAIL_AT = 210;
/** Seconds with her engine lit before they take it that she is running. */
export const PATIENCE = 8;
/** Seconds they are aboard. */
export const ABOARD = 5;
/** Her engine is lit above this much throttle, and she has stopped below this speed (units a second). */
const LIT = 0.05;
const STOPPED = 4;
/** Where they fly round her, by ship: ahead and across (units). The first comes alongside to board. */
const ROUND: ReadonlyArray<readonly [number, number]> = [[6, 46], [4, -52], [72, 6]];
const ALONGSIDE: readonly [number, number] = [2, 15];
/** What they keep: a share of her hold, at least this, at most that. */
const SHARE = 0.25;
const LEAST = 20;
const MOST = 90;
/** Wanted, for running and for shooting; and what clean papers take off it. */
const RAN = 0.2;
const SHOT = 0.3;
const CLEARED = 0.15;
/** They fly this much quicker than in a fight while they keep up with her. */
const KEEP_UP = 1.9;

export type StandoffEnd = 'cleared' | 'faked' | 'skint' | 'searched' | 'ran' | 'shot';

export class Standoff {
  hulls: Alien[] = [];
  /** Waiting across her way, calling her over, aboard her, or over. */
  state: 'wait' | 'hail' | 'board' | 'done' = 'wait';
  end: StandoffEnd | null = null;
  /** Seconds left: of their patience, or of their look round. */
  left = PATIENCE;
  /** Cyrite they kept. */
  kept = 0;

  constructor(w: World) {
    const g = w.bk!.lane, s = w.ship;
    const dx = g.x - s.x, dz = g.z - s.z, d = dhypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    for (let i = 0; i < PATROL_N; i++) {
      const k = (i - (PATROL_N - 1) / 2) * APART;
      const x = g.x - ux * PATROL_BACK - uz * k, z = g.z - uz * PATROL_BACK + ux * k;
      const a = w.spawnHostile('picket', { x, y: w.rng.range(-1, 1), z }, null, true);
      a.canCloak = false; a.cloak = 0; a.escort = false; a.ttl = 0; a.mode = 'drift';
      a.ax = x; a.az = z; a.face = datan2(-(s.z - z), s.x - x);
      a.ward = { act: 'hold', temper: 'wary', hx: x, hz: z, ring: 0, warned: 0, tag: 'Custody patrol' };
      this.hulls.push(a);
    }
  }

  /** They are waiting on her answer, or aboard: nothing else at the gate starts until it is over. */
  get live(): boolean { return this.state === 'hail' || this.state === 'board'; }

  /** What the HUD says while it is live (English, for t()): the title, and the line under it. */
  get title(): string { return this.state === 'board' ? 'Hold still' : 'Stop, run or shoot'; }
  get line(): string { return this.state === 'board' ? 'They’re having a look round' : 'Cut your engines, or they’ll come after you'; }

  step(w: World, dt: number): void {
    if (this.state === 'done') return;
    this.hulls = this.hulls.filter((a) => w.aliens.includes(a));
    if (!this.hulls.length) { this.state = 'done'; return; }
    const s = w.ship, g = w.bk!.lane;
    if (this.state === 'wait') {
      const near = Math.min(...this.hulls.map((a) => dhypot(a.x - s.x, a.z - s.z)));
      // (never over the arrival's hush or a line already being said, nor in the middle of somebody else's fight)
      if ((near < HAIL_AT || dhypot(g.x - s.x, g.z - s.z) < PATROL_BACK) && !w.floor.leadsIn(w.runTime) && !w.inDanger()) {
        this.state = 'hail';
        for (const a of this.hulls) a.spK *= KEEP_UP;
        this.say(w, 'hail', t('“Wayward. Cut your engines. We’re coming aboard.”'));
      }
      return;
    }
    this.keepUp(w);
    // (somebody else turns up with guns: the clock stops, and so do they)
    if (w.inDanger()) return;
    const speed = dhypot(s.vx, s.vz), lit = s.thrust > LIT;
    if (this.state === 'hail') {
      if (lit) this.left -= dt;
      if (this.left <= 0) this.turn(w, 'ran');
      else if (!lit && speed < STOPPED && this.hulls.some((a) => dhypot(a.x - s.x, a.z - s.z) < ROUND[0]![1] * 2)) { this.state = 'board'; this.left = ABOARD; }
      return;
    }
    if (lit && speed > STOPPED) { this.turn(w, 'ran'); return; }
    this.left -= dt;
    if (this.left <= 0) this.verdict(w);
  }

  /** Round her, whatever she does: one on either beam and one across her bows; the first comes right alongside to board. */
  private keepUp(w: World): void {
    const s = w.ship, fx = dcos(s.heading), fz = -dsin(s.heading), rx = dsin(s.heading), rz = dcos(s.heading);
    this.hulls.forEach((a, i) => {
      const [on, off] = this.state === 'board' && i === 0 ? ALONGSIDE : ROUND[i] ?? ROUND[0]!;
      a.mode = 'drift';
      a.ax = s.x + s.vx * 1.2 + fx * on + rx * off; a.az = s.z + s.vz * 1.2 + fz * on + rz * off;
      if (a.ward) { a.ward.hx = a.ax; a.ward.hz = a.az; }
    });
  }

  /** They have had their look round. */
  private verdict(w: World): void {
    const held = Math.floor(w.cyrite);
    this.end = w.flags.has('owes_calloway') ? 'cleared' : (w.levels.md_spoofer ?? 0) > 0 ? 'faked' : held < LEAST ? 'skint' : 'searched';
    if (this.end === 'searched') {
      this.kept = Math.min(MOST, Math.max(LEAST, Math.round((held * SHARE) / 5) * 5));
      w.applyOutcome({ text: '', cyrite: -this.kept }, 0, []);
    }
    if (this.end === 'cleared') w.bk!.heat = Math.max(0, w.bk!.heat - CLEARED);
    this.say(w, 'told', this.end === 'cleared' ? t('“The Governor cleared you herself? Right. Sorry, Captain. Mind how you go.”')
      : this.end === 'faked' ? t('“Says here you’re carrying milk. Fair enough. On your way.”')
      : this.end === 'skint' ? t('“Nothing in the hold at all? Blimey. Go on, off you go.”')
      : t('“Your nan’s old key? Ah, bless. We’re keeping {n} Cyrite, mind. Evidence.”', { n: this.kept }));
    for (const a of this.hulls) { delete a.ward; leave(a); }
    this.state = 'done';
  }

  /** She ran, or shot at them. */
  private turn(w: World, end: 'ran' | 'shot'): void {
    this.end = end;
    if (this.state !== 'wait') for (const a of this.hulls) a.spK /= KEEP_UP;
    this.state = 'done';
    const b = w.bk!;
    b.heat = Math.min(1, b.heat + (end === 'ran' ? RAN : SHOT));
    for (const a of this.hulls) provoke(a, w.events);
    this.say(w, 'told', end === 'ran' ? t('“She’s not stopping. After her!”') : t('“She’s shooting at us! Get her!”'));
  }

  /** One of them was hit. */
  shot(w: World, al: Alien): void {
    if (this.state !== 'done' && this.hulls.includes(al)) this.turn(w, 'shot');
  }

  private say(w: World, id: string, text: string): void {
    w.events.push({ type: 'ping', id: `now_patrol_${id}`, from: t('Custody patrol'), caller: 'custody', text, moment: 'calm', system: w.sortie.name });
  }
}
