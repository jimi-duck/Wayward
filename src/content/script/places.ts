import type { StoryPlaceDef } from '../../sim/places';

// ── the story's places ────────────────────────────────────────────────────
// Where each beat of the road happens (sim/places.ts). A row of the stop's
// script waits on the place (`{ on: 'place', place: id }`) and plays once she
// has flown by it, a hull has kept pace alongside her, or what it handed
// across is aboard. A fixed place stands on her line to the Jump Gate
// (sim/places.ts placeAt); `along` and `off` only order and side it now
// (owner, 23 November 2026: "far away, out of the direction of the game").

export const STORY_PLACES: StoryPlaceDef[] = [
  // Halden's Reach: Ilse's skiff off the hospice ring; she hands the order over
  { id: 'hr_skiff', stop: 'halden', name: 'Ilse’s skiff', look: 'skiff', along: 60, off: -32, act: { hold: 3 }, r: 16, done: 'ilse_met', hail: 'hr_ilse', skip: ['frag_order'], show: 'ilse_lead', verb: 'Meet Ilse by the hospice' },
  // Tallyhouse: Brook's shuttle, idling off the accounts station; then the spike he leaves behind
  { id: 'ml_shuttle', stop: 'marlow', name: 'Brook’s shuttle', look: 'skiff', along: 60, off: -32, act: { hold: 3 }, r: 16, done: 'brook_alongside', hail: 'ml_hail', skip: ['frag_ledger'], verb: 'Brook’s shuttle is coming alongside' },
  { id: 'ml_spike', stop: 'marlow', name: 'Brook’s data drive', look: 'canister', along: 80, off: -22, act: { pickup: true }, r: 3, done: 'spike_aboard', show: 'frag_ledger', after: 'ml_brook', verb: 'The data drive is coming across' },
  // Tallyhouse: Ilse's message buoy, left on Juno's way to the books (only if Juno never heard her at Halden)
  { id: 'ml_buoy', stop: 'marlow', name: 'Ilse’s message buoy', look: 'buoy', along: 58, off: 32, act: { pass: true }, r: 14, done: 'buoy_read', skip: ['frag_order'], verb: 'Fly by Ilse’s message buoy', spent: 'Message read · still blinking' },
  // ── the road past the Narrows: each meeting happens at a hull she can see ──
  // The Long Walk: Ma Saffi's ship, the fleet's last, keeping the manifests
  { id: 'mw_saffi', stop: 'm_walk', name: 'Ma Saffi’s ship', look: 'ferry', along: 78, off: -42, act: { hold: 3 }, r: 26, done: 'saffi_alongside', skip: ['frag_manifests'], verb: 'Ma Saffi’s ship is coming alongside' },
  // Kessler's Wreck: the Warden cutter Aster, the recorder still running
  // ...Dov asks at the dock, and she keeps Custody off while he cuts (content/favours.ts recorder), then it comes across from the wreck to her
  // (owner, 17 December 2026: "the recorder should feel like something worth travelling for"). The second row is what the wreck's tag says
  // once the recorder is out (sim/sitetags.ts); the hold in it is for a save that said yes to Dov's old card (aster_cutting)
  { id: 'bk_aster', stop: 'b_kessler', name: 'Ada’s old wreck', look: 'wreck', along: 78, off: -42, act: { pass: true }, r: 18, done: 'aster_reached', skip: ['frag_blackbox'], verb: 'Fly by Ada’s old wreck', spent: 'A Warden ship · recorder still on board' },
  { id: 'bk_cut', stop: 'b_kessler', name: 'Ada’s old wreck', look: 'wreck', along: 78, off: -42, act: { hold: 6 }, r: 18, done: 'recorder_cut', show: 'aster_cutting', skip: ['frag_blackbox'], verb: 'Hold by the wreck while Dov cuts', as: 'bk_aster', crew: 'skiff', spent: 'Recorder cut free · it’s in your file' },
  { id: 'bk_recorder', stop: 'b_kessler', name: 'Ada’s recorder', look: 'canister', along: 78, off: -42, act: { pickup: true }, r: 3, done: 'frag_blackbox', show: 'recorder_cut', verb: 'The recorder is coming across' },
  // Yard Nine: the breaker line (the Yards' set piece, living-world plan). Security purges the archive down the yard's chute, and the other
  // work orders spill out from the claim office, one after another, on her way to Mirren's Pier (sim/places.ts trailAt), once Ben has given
  // her the first (content/berths.ts yards_anand, content/favours.ts orders)
  { id: 'yn_order1', stop: 'y_nine', name: 'Work order BY9-002', look: 'canister', along: 115, off: -40, act: { pickup: true }, r: 3, done: 'order_1', show: 'frag_workorder', verb: 'Take work order 1 of 4 aboard', trail: true },
  { id: 'yn_order2', stop: 'y_nine', name: 'Work order BY9-003', look: 'canister', along: 230, off: 36, act: { pickup: true }, r: 3, done: 'order_2', show: 'order_1', verb: 'Take work order 2 of 4 aboard', trail: true },
  { id: 'yn_order3', stop: 'y_nine', name: 'Work order BY9-004', look: 'canister', along: 345, off: -32, act: { pickup: true }, r: 3, done: 'order_3', show: 'order_2', verb: 'Take work order 3 of 4 aboard', trail: true },
  { id: 'yn_order4', stop: 'y_nine', name: 'Work order BY9-005', look: 'canister', along: 460, off: 40, act: { pickup: true }, r: 3, done: 'order_4', show: 'order_3', verb: 'Take work order 4 of 4 aboard', trail: true },
  // Mirren's Pier: the old pier boat where she keeps the box
  { id: 'fm_mirren', stop: 'f_mirren', name: 'Old Mirren’s boat', look: 'skiff', along: 60, off: -32, act: { hold: 3 }, r: 16, done: 'mirren_alongside', skip: ['frag_witnesses'], verb: 'Old Mirren’s boat is coming alongside' },
  // the Last Toll: Oren's three lights, lit by her answers (content/berths.ts last_oren, content/hubs.ts lt_lamp1 to 3). They show her the way to
  // the gate and ask nothing: gone by, however wide, is as good as reached
  { id: 'lt_way1', stop: 'l_toll', name: 'Oren’s first light', look: 'lamp', along: 0, off: 0, act: { pass: true }, r: 34, done: 'lamp_1', show: 'light_1', verb: 'Follow Oren’s lights', sight: 'lt_lamp1' },
  { id: 'lt_way2', stop: 'l_toll', name: 'Oren’s second light', look: 'lamp', along: 0, off: 0, act: { pass: true }, r: 34, done: 'lamp_2', show: 'lamp_1', verb: 'Follow Oren’s lights', sight: 'lt_lamp2' },
  { id: 'lt_way3', stop: 'l_toll', name: 'Oren’s third light', look: 'lamp', along: 0, off: 0, act: { pass: true }, r: 34, done: 'lamp_3', show: 'lamp_2', verb: 'Follow Oren’s lights', sight: 'lt_lamp3' },
];
