import { ECHO_FADE, type EchoDef } from '../content/echoes';
import type { AlienKind, Faction } from './enemies';
import { datan2 } from '../core/dmath';

// ── an echo playing (content/echoes.ts) ───────────────────────────────────
// Plain data for render/echo.ts: where each recorded hull is now, which way
// it faces, and how much of it shows. Nothing here touches the fight.

export interface EchoPlay {
  def: EchoDef;
  /** When it began (run time). */
  at: number;
  /** The relay's frame: its origin, and the unit vector from the relay toward the Jump Gate. */
  ox: number;
  oz: number;
  ux: number;
  uz: number;
}

export interface EchoPose { kind: AlienKind; faction: Faction; x: number; z: number; face: number; alpha: number }

/** Where a path is at `t` (eased between its points), and its heading in the frame. */
function along(path: Array<[number, number, number]>, t: number): { a: number; c: number; da: number; dc: number } {
  const last = path[path.length - 1]!;
  if (t <= path[0]![0]) { const [, a, c] = path[0]!, [, a2, c2] = path[1] ?? path[0]!; return { a, c, da: a2 - a, dc: c2 - c }; }
  for (let i = 1; i < path.length; i++) {
    const [t1, a1, c1] = path[i]!, [t0, a0, c0] = path[i - 1]!;
    if (t <= t1) {
      const k = (t - t0) / Math.max(1e-6, t1 - t0), e = k * k * (3 - 2 * k);
      return { a: a0 + (a1 - a0) * e, c: c0 + (c1 - c0) * e, da: a1 - a0, dc: c1 - c0 };
    }
  }
  const [, ap, cp] = path[path.length - 2] ?? last;
  return { a: last[1], c: last[2], da: last[1] - ap, dc: last[2] - cp };
}

/** The echo at run time `now`: each hull's pose, or null once it has played. */
export function echoPoses(e: EchoPlay, now: number): EchoPose[] | null {
  const t = now - e.at, d = e.def;
  if (t < 0 || t > d.secs) return null;
  const alpha = Math.min(1, t / ECHO_FADE, (d.secs - t) / ECHO_FADE);
  // across is to starboard of `u`: the heading convention's right hand (fwd(h) = (cos h, -sin h))
  const vx = -e.uz, vz = e.ux;
  return d.actors.map((ac) => {
    const p = along(ac.path, t);
    const x = e.ox + e.ux * p.a + vx * p.c, z = e.oz + e.uz * p.a + vz * p.c;
    const dx = e.ux * p.da + vx * p.dc, dz = e.uz * p.da + vz * p.dc;
    return { kind: ac.kind, faction: ac.faction, x, z, face: datan2(-dz, dx), alpha };
  });
}
