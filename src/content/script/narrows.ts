import type { Row } from '../../sim/script';
import { MEMORY } from '../sentinels';

// ── The Narrows: one scene (docs/ROAD.md) ──────────────────────────────────
// Custody has locked the Jump Gate. Ada's key at the old relay overrides it
// and the gate opens at once; the blockade comes for her, the Patience calls
// as she makes for the ring (sim/narrows.ts, run by the world), and Sam's
// signal ends. The handshake sets `relay_broadcast`: from then on the
// hunt knows the route (sim/calloway.ts), and the Course screen names Calloway.
// Three people speak: Sam, Winnie and Calloway. Inspector Ashgrove had two
// lines here, and waits for the Rift now (owner, 1 January 2027).

const STOP = 'narrows';
const radio = (id: string, from: string, caller: string, on: Row['on'], text: string, extra: Partial<Row> = {}): Row => ({ id, stop: STOP, on, do: { radio: { from, caller, text } }, ...extra });
const notice = (id: string, on: Row['on'], tone: 'teal' | 'amber' | 'red' | 'white', headline: string, reason?: string): Row => ({ id, stop: STOP, on, do: { notice: { tone, headline, reason } } });

export const NARROWS_ROWS: Row[] = [
  // ── 1 · Locked ──
  notice('nr_notice', { on: 'arrive', delay: 2 }, 'amber', 'The Narrows', 'Custody has locked the Jump Gate'),
  { id: 'nr_objective', stop: STOP, on: { on: 'arrive', delay: 2 }, do: { objective: { main: 'Reach Ada’s Sentinel', quiet: 'Custody has locked the Jump Gate' } } },
  // his goodbye is here, on the way in: it was for the open gate, and in fourteen flights nobody heard it (25 December 2026). She is through
  // the ring a second or two after Calloway's card
  radio('nr_sam_1', 'Sam Okoro', 'miners', { on: 'arrive', delay: 12 }, '“This was your grandmother’s gate, Juno. Her key’ll wake the Sentinel. And this is as far as my signal goes. You’ve still got the ship to talk to. Listen to her.”', { until: 'narrows_gate_open' }),

  // ── 2 · The key: 2 km from the mast ──
  { id: 'nr_answer', stop: STOP, on: { on: 'near', site: 'relay', within: 200 }, wall: 'relay_broadcast', do: { wall: 'clue_relay_answered' }, main: true },
  { id: 'nr_lit', stop: STOP, on: { on: 'near', site: 'relay', within: 200 }, do: { wall: 'relay_narrows' } },
  { ...notice('nr_key', { on: 'near', site: 'relay', within: 200 }, 'teal', 'Ada’s key works', 'the Sentinel is waking up'), urgent: true },
  // Ada's own Sentinel, awake again: what it has kept for twenty-five years (urgent: the blockade is on her by now)
  radio('nr_sentinel', 'Winnie · Gate Sentinel', 'sentinel', { on: 'after', row: 'nr_key', delay: 1 }, MEMORY.narrows!, { urgent: true }),
  // the key opens the gate at once (sim/world.ts gateHold), so the objective moves on with it: "Reach Ada’s Sentinel" stayed up while the
  // marker had already turned to the gate (owner, 11 December 2026)
  { id: 'nr_way', stop: STOP, on: { on: 'near', site: 'relay', within: 200 }, do: { objective: { main: 'Jump to Wake', quiet: 'Find the Drift: families nobody would let land' } } },
  // urgent, with the key's notice: if the pursuit has caught her here, the note still comes, or the gate would never start its reboot (road pilot, 22 November 2026)
  { id: 'nr_note', stop: STOP, on: { on: 'after', row: 'nr_key', delay: 2 }, wall: 'rec_closing', do: { card: 'warden_note_1' }, main: true, urgent: true },

  // ── 3 · Gate open: the world opens it as the note closes (`narrows_reboot`, `narrows_gate_open`), and the Patience calls a moment later (sim/narrows.ts) ──

  // ── 4 · The way out ──
  { id: 'nr_gate', stop: STOP, on: { on: 'flag', flag: 'narrows_gate_open' }, do: { objective: { main: 'Jump to Wake', quiet: 'Find the Drift: families nobody would let land' } } },
  // his last words, as Calloway's call closes: said at once, so they run over the jump
  radio('nr_sam_last', 'Sam Okoro', 'miners', { on: 'flag', flag: 'calloway_asked' }, '“It’s open! Go on, Juno. Go. I can hardly hear y—”', { urgent: true, cue: 'now' }),
  // (he is gone with the line cut off: ADA-1 says so at Kessel Hold, core.ts mw_core)
  { id: 'nr_lost', stop: STOP, on: { on: 'after', row: 'nr_sam_last', delay: 1 }, do: { wall: 'sam_silent' }, urgent: true },
];
