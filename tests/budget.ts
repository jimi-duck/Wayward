import { expect } from 'vitest';
import { SCRIPT } from '../src/content/script';
import type { Journey } from '../src/sim/journey';
import { tour, type Told } from '../tools/tour';

// ── the message budget (docs/DESIGN-GUIDELINES.md "The budget") ───────────
// The owner, 1 January 2027: "too many pop up and message and too much going on from one jump to the next". Earlier passes spaced the
// messages out and they crept back, so each system has a limit now, and the story is flown here to hold it: a player who follows the
// story, one journey in three parts (budget-first, -middle and -last.test.ts, so they fly side by side). Over the limit fails.

/** The most one system may show her: pop-ups (job calls with them), dock scenes, radio lines, notices, and pages between systems. Warnings in a fight come on top. */
export type Budget = Record<Exclude<Told, 'fight'>, number>;
const budget = (pop: number, dock: number, radio: number, notice: number, page: number): Budget => ({ pop, dock, radio, notice, page });
const BIG = budget(3, 1, 7, 2, 1), SHORT = budget(1, 0, 3, 1, 1);

export const BUDGET: Record<string, Budget> = {
  // the opening teaches her to fly, and the ship wakes up in the system after it
  cerro: budget(2, 0, 6, 0, 0),
  audit: budget(4, 0, 6, 2, 0),
  halden: BIG, narrows: SHORT, m_kessel: BIG, rift: SHORT, b_kessler: BIG, scrapgate: SHORT, d_lantern: BIG, slowdoor: SHORT,
  y_nine: BIG, breaker: SHORT, tollgate: SHORT, h_forge: BIG, seam: SHORT, l_toll: BIG,
  // the last gate, which has more to say than anywhere, and nothing else going on: four of the friends who came, Sam, the First Sentinel's
  // question and its answer, the roll call and Doris. Calloway's two cards, and a notice as they arrive and as it opens
  l_wane: budget(2, 0, 9, 2, 0),
};

/**
 * Over it for now, and by how much: for a change that comes in steps. Each step lowers its rows, and the last leaves none. Never raise one to get
 * a change through. (The calmer story, step by step, 1 and 2 January 2027: none left since the last gate.)
 */
export const STILL: Record<string, Partial<Budget>> = {};

/** The furthest off a goal of the story may be as it comes up: 20 km, in units of ten metres (owner, 5 December 2026: "no flight to anything over 20 km"). */
export const GOAL_FAR = 2000;

/** Story flags the straight story has set by the time she reaches Kessel Hold, and by Yard Nine: a part of the journey flown on its own starts with them. */
export const BY_KESSEL = ['core_met', 'clue_reserves', 'relay_first', 'covenant_heard', 'sam_topup', 'stores_taught', 'thren_told', 'ilse_lead', 'frag_ledger', 'brook_met', 'spike_aboard', 'ada_named', 'ilse_met', 'frag_order',
  'clue_order_sig', 'copy_warden', 'gov_pass_seen', 'board_asked_halden', 'relay_halden_trusted', 'sentinels_hub_trusted', 'relay_halden', 'echo_halden', 'brook_free', 'relay_broadcast', 'clue_relay_answered', 'relay_narrows',
  'rec_closing', 'warden_note_1', 'narrows_gate_open', 'calloway_asked', 'calloway_named', 'sam_silent', 'relays_1',
  // Brook's favour at Halden (content/favours.ts)
  'berth_halden_dock', 'crate_aboard', 'crate_over', 'friend_ilse'];
export const BY_YARDS = [...BY_KESSEL, 'berth_kessel_oduya', 'pact_holdfast', 'oduya_name', 'moot_heard', 'saffi_alongside', 'frag_manifests', 'pact_drift', 'wren_trust', 'thren_sighted', 'thren_met', 'thren_drawn', 'swarm_told',
  'drift_walk_whole', 'drift_walk_last', 'drift_walk_over', 'friend_drift', 'drift_walked', 'drift_stands', 'board_asked_m_kessel', 'relay_m_kessel_trusted', 'relay_m_kessel', 'echo_m_kessel', 'ashgrove_met', 'relay_rift_trusted',
  'relay_rift', 'rec_turnaway', 'warden_note_2', 'relays_2',
  'aster_reached', 'berth_belt_dov', 'recorder_over', 'friend_dov', 'recorder_cut', 'frag_blackbox', 'ada_heard', 'ada_kept', 'ada_died', 'board_asked_b_kessler', 'relay_b_kessler_trusted', 'relay_b_kessler',
  'echo_b_kessler', 'relay_scrapgate_trusted', 'relay_scrapgate', 'rec_keys', 'warden_note_3', 'relays_3',
  'berth_deep_ossie', 'ring_seen', 'warm_over', 'friend_ossie', 'saw_object', 'board_asked_d_lantern', 'relay_d_lantern_trusted', 'relay_d_lantern', 'echo_d_lantern', 'relay_slowdoor_trusted', 'relay_slowdoor',
  'rec_ring', 'frag_charts', 'warden_note_4', 'relays_4'];

/**
 * Fly the journey on, and hold each system it comes through to its budget. `next`: what the part after this one starts with, which this one
 * must have set, so the three parts add up to one journey.
 */
export function holdBudget(j: Journey, scripts: readonly string[], past: readonly string[] = [], next: readonly string[] = []): void {
  for (const f of past) if (!j.carry.flags.includes(f)) j.carry.flags.push(f);
  // (and has heard what they set off, wherever it is said)
  for (const r of SCRIPT) if (r.stop === '*' && r.on.on === 'flag' && past.includes(r.on.flag)) j.carry.seen.push(r.id);
  const systems = tour(j, scripts.length);
  expect(systems.map((s) => s.script), 'the systems she flew').toEqual(scripts);
  const over: string[] = [];
  for (const s of systems) {
    expect(s.through, `${s.name}: she gets through it`).toBe(true);
    expect(s.legs.length, `${s.name}: it has goals to fly to`).toBeGreaterThan(0);
    for (const l of s.legs) if (l.far > GOAL_FAR) over.push(`${s.name}: ${l.goal} is ${(l.far / 100).toFixed(1)} km off as it comes up`);
    for (const kind of ['pop', 'dock', 'radio', 'notice', 'page'] as const) {
      const ids = s.shown.filter((x) => x.kind === kind).map((x) => x.id), most = BUDGET[s.script]![kind] + (STILL[s.script]?.[kind] ?? 0);
      if (ids.length > most) over.push(`${s.name}: ${ids.length} × ${kind}, at most ${most} (${ids.join(', ')})`);
    }
  }
  expect(over).toEqual([]);
  // (a favour can be lost, and the Thren turn up where they please)
  const sure = next.filter((f) => !f.startsWith('friend_') && f !== 'thren_told');
  expect(sure.filter((f) => !j.carry.flags.includes(f)), 'what the next part takes as done').toEqual([]);
}
