import { ASSIST } from '../../content/race';
import { datan2 } from '../../core/dmath';
import type { RaceControls } from './drive';
import type { Track } from './track';
import type { Racer } from './world';

// Steering help (a pause-card setting, off by default): with the stick left alone the ship follows the lane a little
// ahead of itself and keeps off the rails; a steer into a rail it is already on is softened. The pilot's own steer
// always wins. It changes only the controls a pilot sends, so a race online stays the same on both screens.

/** The controls with steering help: `c` as the pilot gave them. */
export function assist(t: Track, r: Racer, c: RaceControls): RaceControls {
  if (r.spin > 0 || r.tow > 0 || r.drift !== 0 || r.finish >= 0) return c;
  const k = (r.i + ASSIST.look) % t.n;
  let err = datan2(-t.tz[k]!, t.tx[k]!) - r.s.heading;
  err -= Math.PI * 2 * Math.round(err / (Math.PI * 2));
  // the lane to the left of the nose (err above 0) wants a left steer (-1)
  let want = -err * ASSIST.gain;
  const e = r.lat / t.half[r.i]!, near = Math.abs(e) - ASSIST.edge;
  if (near > 0) want -= Math.sign(e) * ASSIST.away * near / (1 - ASSIST.edge);
  want = Math.max(-1, Math.min(1, want));
  let turn = c.turn;
  if (Math.abs(c.turn) < ASSIST.hands) turn = want * ASSIST.share;
  else if (Math.sign(c.turn) === Math.sign(e) && Math.abs(e) > ASSIST.rail) turn = c.turn * 0.5;
  return turn === c.turn ? c : { ...c, turn };
}
