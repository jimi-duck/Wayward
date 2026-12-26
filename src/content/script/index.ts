import type { Row } from '../../sim/script';
import { ARRIVAL_ROWS } from './arrivals';
import { BROADCAST_ROWS } from './broadcasts';
import { ANSWER_ROWS } from './answers';
import { EVIDENCE_ROWS } from './evidence';
import { THRESHOLD_ROWS } from './threshold';
import { THREN_ROWS } from './thren';
import { CHASE_ROWS } from './chase';
import { ARC_ROWS } from './arc';
import { LEG_ROWS } from './legs';
import { NARROWS_ROWS } from './narrows';
import { REACH } from './reach';
import { CORE_ROWS } from './core';
import { TRUTH_ROWS } from './truth';
import { GISTS } from './gists';

/** Every stop's rows: the Reach, the Narrows, the seven legs past it and their arrivals, the Continuance's broadcasts, the present-day evidence, the Threshold scene, the Thren and the chases, ADA-1's own lines (core.ts) and the truth going out (truth.ts). A row's id is its key in `carry.seen`, so ids never change. */
/**
 * Old stops a hub folds in with no place of their own (content/hubs.ts): their job is met in the hub now (sim/journey.ts arrivalJob),
 * so the giver's reply to it plays on the hub's own script too, under its own id (fresh review, 18 December 2026).
 */
const FOLDED: Record<string, string> = { northfold: 'halden', m_wake: 'm_kessel', b_breakwater: 'b_kessler', d_longwater: 'd_lantern', d_ferry: 'd_lantern', d_fold: 'd_lantern', y_cutton: 'y_nine', y_anvil: 'y_nine', y_keel: 'y_nine', f_saltquay: 'y_nine', f_duarte: 'y_nine', f_penny: 'y_nine', f_gilt: 'y_nine', h_ashdeep: 'h_forge', l_lastlight: 'l_toll' };

const ROWS: Row[] = [...REACH, ...NARROWS_ROWS, ...LEG_ROWS, ...ARRIVAL_ROWS, ...BROADCAST_ROWS, ...ANSWER_ROWS, ...EVIDENCE_ROWS, ...THRESHOLD_ROWS, ...THREN_ROWS, ...CHASE_ROWS, ...ARC_ROWS, ...CORE_ROWS, ...TRUTH_ROWS];
export const SCRIPT: Row[] = withGists([...ROWS, ...hubReplies(ROWS)]);

function hubReplies(rows: Row[]): Row[] {
  return rows.filter((r) => FOLDED[r.stop] && /"job_/.test(JSON.stringify(r.on))).map((r) => ({ ...r, id: `${r.id}_hub`, stop: FOLDED[r.stop]! }));
}

/** A person's line carries its short version for the flight (gists.ts). */
function withGists(rows: Row[]): Row[] {
  // (a folded stop's reply plays under its own id with `_hub` on the end, and is the same line)
  const gist = (id: string) => GISTS[id] ?? GISTS[id.replace(/_hub$/, '')];
  return rows.map((r) => (gist(r.id) && 'radio' in r.do ? { ...r, do: { radio: { ...r.do.radio, gist: gist(r.id) } } } : r));
}
