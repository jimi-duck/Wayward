import type { StoryPlaceDef } from '../../sim/places';

// ── the story's places ────────────────────────────────────────────────────
// Where each beat of the road happens (sim/places.ts). A row of the stop's
// script waits on the place (`{ on: 'place', place: id }`) and plays once she
// has flown by it, a hull has kept pace alongside her, or what it handed
// across is aboard. A fixed place stands on her line to the Jump Gate
// (sim/places.ts placeAt); `along` and `off` only order and side it now
// (owner, 23 November 2026: "far away, out of the direction of the game").

export const STORY_PLACES: StoryPlaceDef[] = [
  // Halden's Reach: Ilse's skiff off the hospice ring; she reads the order to her, then puts the paper out in a canister
  { id: 'hr_skiff', stop: 'halden', name: 'Ilse’s skiff', look: 'skiff', along: 60, off: -32, act: { hold: 3 }, r: 16, done: 'ilse_met', hail: 'hr_ilse', skip: ['frag_order'], show: 'ilse_lead', verb: 'Meet Ilse by the hospice' },
  { id: 'hr_paper', stop: 'halden', name: 'The order, on paper', look: 'canister', along: 80, off: -22, act: { pickup: true }, r: 3, done: 'order_aboard', show: 'frag_order', after: 'hr_canister', verb: 'The order is coming across' },
  // Tallyhouse: Brook's shuttle, idling off the accounts station; then the spike he leaves behind
  { id: 'ml_shuttle', stop: 'marlow', name: 'Brook’s shuttle', look: 'skiff', along: 60, off: -32, act: { hold: 3 }, r: 16, done: 'brook_alongside', hail: 'ml_hail', skip: ['frag_ledger'], verb: 'Brook’s shuttle is coming alongside' },
  { id: 'ml_spike', stop: 'marlow', name: 'Brook’s data drive', look: 'canister', along: 80, off: -22, act: { pickup: true }, r: 3, done: 'spike_aboard', show: 'frag_ledger', after: 'ml_brook', verb: 'The data drive is coming across' },
  // Tallyhouse: Ilse's message buoy, left on Juno's way to the books (only if Juno never heard her at Halden)
  { id: 'ml_buoy', stop: 'marlow', name: 'Ilse’s message buoy', look: 'buoy', along: 58, off: 32, act: { pass: true }, r: 14, done: 'buoy_read', skip: ['frag_order'], verb: 'Fly by Ilse’s message buoy', spent: 'Message read · still blinking' },
  // ── the road past the Narrows: each meeting happens at a hull she can see ──
  // The Long Walk: Ma Saffi's ship, the fleet's last, keeping the manifests
  { id: 'mw_saffi', stop: 'm_walk', name: 'Ma Saffi’s ship', look: 'ferry', along: 78, off: -42, act: { hold: 3 }, r: 26, done: 'saffi_alongside', skip: ['frag_manifests'], verb: 'Ma Saffi’s ship is coming alongside' },
  // Kessler's Wreck: the Warden cutter Aster, the recorder still running
  // ...Dov's card asks her to help cut the recorder free: she holds by the wreck while he cuts, then it comes across from the wreck to her
  // (owner, 17 December 2026: "the recorder should feel like something worth travelling for")
  { id: 'bk_aster', stop: 'b_kessler', name: 'Ada’s old wreck', look: 'wreck', along: 78, off: -42, act: { pass: true }, r: 18, done: 'aster_reached', skip: ['frag_blackbox'], verb: 'Fly by Ada’s old wreck', found: 'a Warden ship · its recorder’s still running', spent: 'A Warden ship · recorder still on board' },
  { id: 'bk_cut', stop: 'b_kessler', name: 'Ada’s old wreck', look: 'wreck', along: 78, off: -42, act: { hold: 6 }, r: 18, done: 'recorder_cut', show: 'aster_cutting', skip: ['frag_blackbox'], verb: 'Hold by the wreck while Dov cuts', as: 'bk_aster', crew: 'skiff', spent: 'Recorder cut free · it’s in your file' },
  { id: 'bk_recorder', stop: 'b_kessler', name: 'Ada’s recorder', look: 'canister', along: 78, off: -42, act: { pickup: true }, r: 3, done: 'frag_blackbox', show: 'recorder_cut', verb: 'The recorder is coming across' },
  // Lantern Mile (the Drift Deep's hub): Ossie Raine's ferry, which has marked every gate that turned it back for twenty-five years
  { id: 'dm_ferry', stop: 'd_lantern', name: 'The Quiet Ferry', look: 'ferry', along: 60, off: 34, act: { hold: 3 }, r: 26, done: 'ossie_alongside', hail: 'dm_ossie_hail', skip: ['ring_seen'], show: 'ossie_lead', verb: 'Ossie Raine’s ferry is coming alongside' },
  // Yard Nine: Ben Anand's tender, off the claim office where nobody can listen
  // ...then the breaker line (the Yards' set piece, living-world plan): security purges the archive down the yard's chute, and the
  // other work orders spill out behind the tender, one after another, on her way to Mirren's Pier (sim/places.ts trailAt)
  { id: 'yn_order1', stop: 'y_nine', name: 'Work order BY9-002', look: 'canister', along: 115, off: -40, act: { pickup: true }, r: 3, done: 'order_1', show: 'frag_workorder', after: 'yn_spill', verb: 'Take work order 1 of 4 aboard', trail: true },
  { id: 'yn_order2', stop: 'y_nine', name: 'Work order BY9-003', look: 'canister', along: 230, off: 36, act: { pickup: true }, r: 3, done: 'order_2', show: 'order_1', verb: 'Take work order 2 of 4 aboard', trail: true },
  { id: 'yn_order3', stop: 'y_nine', name: 'Work order BY9-004', look: 'canister', along: 345, off: -32, act: { pickup: true }, r: 3, done: 'order_3', show: 'order_2', verb: 'Take work order 3 of 4 aboard', trail: true },
  { id: 'yn_order4', stop: 'y_nine', name: 'Work order BY9-005', look: 'canister', along: 460, off: 40, act: { pickup: true }, r: 3, done: 'order_4', show: 'order_3', verb: 'Take work order 4 of 4 aboard', trail: true },
  { id: 'yn_anand', stop: 'y_nine', name: 'Ben Anand’s shuttle', look: 'skiff', along: 60, off: -32, act: { hold: 3 }, r: 16, done: 'anand_alongside', skip: ['frag_workorder'], verb: 'Ben Anand, a clerk, is coming alongside' },
  // Mirren's Pier: the old pier boat where she keeps the box
  { id: 'fm_mirren', stop: 'f_mirren', name: 'Old Mirren’s boat', look: 'skiff', along: 60, off: -32, act: { hold: 3 }, r: 16, done: 'mirren_alongside', skip: ['frag_witnesses'], verb: 'Old Mirren’s boat is coming alongside' },
  // ── set pieces, one of a kind (owner, 23 November 2026: "distinctive, unique and interesting to look at") ──
  // Kessel Hold: the moot, the holdings' rigs moored round their hall; it speaks once she is among them
  { id: 'mk_moot', stop: 'm_kessel', name: 'The council', look: 'moot', along: 82, off: -44, act: { pass: true }, r: 22, done: 'moot_reached', verb: 'Fly through the council’s rigs', found: 'Kessel’s rigs, parked round their hall', spent: 'Kessel’s rigs · the council sits here' },
  // Ninehaven: an old relay ring, broken open, that still speaks
  { id: 'fn_relay', stop: 'f_nine', name: 'The singing Sentinel', look: 'chorus', along: 82, off: -44, act: { pass: true }, r: 22, done: 'chorus_heard', verb: 'Fly by the singing Sentinel', found: 'broken open · still transmitting', spent: 'Broken open · still singing' },
  // Hollowforge: the pattern on the scope, hung in space
  { id: 'hf_pattern', stop: 'h_forge', name: 'The strange signal', look: 'spiral', along: 82, off: -44, act: { pass: true }, r: 24, done: 'pattern_seen', verb: 'Fly by the strange signal', found: 'bits of Thren, hung in a slow spiral', spent: 'Bits of Thren · the spiral holds' },
];
