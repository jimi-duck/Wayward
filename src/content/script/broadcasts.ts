import type { Row } from '../../sim/script';
import { flag, radio } from './kit';

// ── the government's broadcasts ───────────────────────────────────────────
// The regime's own voice on the road: short, official, and wrong. There were
// eighteen of them, and in flight most showed a name and no words (owner,
// 1 January 2027: "too many pop up and message"). Three are left, and each is
// about Juno, said as she does the thing it is about: Brook broken out at
// Halden's Reach, the work orders taken at Yard Nine, and Commissioner Thane
// at the last gate (content/script/threshold.ts th_thane). Small on the
// screen, with their words (sim/floor.ts `minor`).

export const CPS = 'Government broadcast';
const OFFICE = 'office';
/** Seconds a broadcast may wait for a free sky before it is dropped. */
const STALE = 60;

const when = (id: string, stop: string, f: string, text: string, extra: Partial<Row> = {}): Row =>
  radio(id, stop, flag(f), CPS, OFFICE, text, { stale: STALE, ...extra });

export const BROADCAST_ROWS: Row[] = [
  when('cps_brook_free', 'halden', 'brook_free', '“A Custody transport was attacked in Halden’s Reach. Juno Aster is wanted for questioning.”'),
  when('cps_duarte', 'y_nine', 'orders_all', '“Commissioner Thane, for the government. Juno Aster’s so-called evidence is fake. I’ll prove it, on every channel.”'),
];
