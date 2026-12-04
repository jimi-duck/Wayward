// ── gists: a person's message, short enough to read in flight ─────────────
// In flight the one voice is ADA-1's (story delivery plan, 4 December 2026). A
// person of the story leaves a message: the flight shows their face, their
// name and this short version, in their own words; the whole message is in
// the radio log (L), and the long lines move to the berth scenes. Twelve words
// at the most (tests/gists.test.ts). Keyed by the script row's id.

export const GISTS: Record<string, string> = {
  // ── the Reach ──
  nf_sam_g1: '“Something’s on your scope. Probably a relay ghost. Watch it anyway.”',
  hr_pike_won: '“The medicine reached the hospice. People will live. I’ll call again.”',
  hr_pike_sold: '“Custody paid you thirty-five for my medicine. The hospice paid more.”',
  hr_pike_no: '“No offence taken. The Quiet Line can wait for you.”',
  hr_ilse: '“Ilse Marrow, off the hospice ring. Keep flying. I’ll come to you.”',
  hr_canister: '“The paper’s coming across in a canister. Seventy years I kept it.”',
  hr_paper: '“A signed order, Juno. L. C. Tallyhouse will know the hand.”',
  hr_ada: '“Ada Aster’s tender. We stood watch together the night it went dark.”',
  hr_relay_say: '“Wake the relay by your gate, and Halden can trade again.”',
  ml_hail: '“Adam Brook, Kellern accounts. I’m coming out to you. Keep your heading.”',
  ml_brook: '“The spike’s coming across. Every payment from the night the gates closed.”',
  ml_sam_1: '“L. C. again. On the order, and on the money behind it.”',
  ml_sam_alt: '“Every transfer’s signed L. C. Remember it, Juno.”',
  ml_relay_say: '“That relay carried Kellern’s books out. Wake it, and the truth travels.”',
  bf_hester: '“Our gate’s shut twice: a pirate toll beacon, and a buried relay.”',
  bf_hester_won: '“The beacon’s gone and my crews can haul. I owe you one.”',
  bf_hester_lost: '“The beacon’s still there, but my crews saw who stood up.”',
  bf_hester_no: '“Understood. We’ll find another way. We always do.”',
  bf_sam: '“Custody’s Net is spreading behind you. Don’t stop long.”',
  cl_sam: '“Last port before the Narrows. Refit here. My signal ends with it.”',
  // ── the Marches ──
  mk_kin: '“My mother was lost that night. Three words, and nothing since.”',
  mk_relay_given: '“Our crews are on your relay. Keep Custody off them.”',
  mk_relay_own: '“Wake the relay yourself. Kessel won’t stand in your way.”',
  mk_pike_won: '“Clean patrol timings. Somebody walks home tonight, not into a cell.”',
  mk_pike_sold: '“You sold the patrol timings. The Line will hear who to.”',
  walk_wren: '“Line nine on Ma’s list. My parents. Turned away that night.”',
  walk_hester: '“The Walk made it. Now nine people have gone quiet at Gannet.”',
  walk_hester_lost: '“The Walk scattered. Now nine people have gone quiet at Gannet.”',
  mg_hester_won: '“All nine home. You’re on my list of who stood up.”',
  ms_hester: '“That tanker carried our air filters. I know whose job it was.”',
};
