// ── gists: a person's message, short enough to read in flight ─────────────
// In flight the one voice is ADA-1's (story delivery plan, 4 December 2026). A
// person of the story leaves a message: the flight shows their face, their
// name and this short version, in their own words; the whole message is in
// the radio log (L), and the long lines move to the berth scenes. Twelve words
// at the most (tests/gists.test.ts). Keyed by the script row's id.

export const GISTS: Record<string, string> = {
  // ── the Governor hears the Sentinels (content/script/answers.ts) ──
  idris_narrows: '“The Narrows Sentinel reads out the order. Stop waking them.”',
  idris_kessel: '“It says eleven warships. Our records say four. Who’s lying?”',
  // ── the Lantern, a stop later (content/script/answers.ts): it read its whole page over an arrival's first fifteen seconds ──
  lan_narrows: '“Lantern, 02:14. A gate in the Reach woke today. Somebody remembers.”',
  lan_kessel: '“Lantern, 02:14. The Narrows is talking again. Kessel, leave a light on.”',
  lan_rift: '“Lantern, 02:14. Kessel’s Sentinel counted eleven warships. Write it on your walls.”',
  lan_belt: '“Lantern, 02:14. Three strokes in a ring, on a hundred walls now.”',
  lan_scrap: '“Lantern, 02:14. Twenty-three names, read out at last. Say them.”',
  // ── who heard Ada's memories (content/script/truth.ts) ──
  ri_heard: '“Twenty-three ships. Now the whole Marches can hear their names.”',
  sg_heard: '“Every hull in the Belt just heard Ada’s voice, Juno.”',
  sd_heard: '“My rigs know now, Juno. Nobody’s going back to work quietly.”',
  br_heard: '“My father welded those breakers. The whole place knew, Juno.”',
  tg_heard: '“Forty names. The free ports are reading them out at every dock.”',
  // ── the Reach ──
  nf_sam_g1: '“Something’s on your scope. Probably a Sentinel ghost. Watch it anyway.”',
  hr_pike_won: '“The medicine reached the hospice. People will live. I’ll call again.”',
  hr_pike_sold: '“Custody paid you thirty-five for my medicine. The hospice paid more.”',
  hr_pike_no: '“No offence taken. The Quiet Line can wait for you.”',
  hr_ilse: '“Ilse Marrow. I’d know Ada’s ship anywhere. I’m off the hospice ring.”',
  hr_canister: '“I’m sending the paper across. I’ve kept it for twenty-five years.”',
  hr_paper: '“The order is signed L. C. Tallyhouse may know who that is.”',
  hr_paper_books: '“L. C. again. Same initials on the order and Brook’s books.”',
  hr_relay_say: '“Wake the Sentinel at your gate. We might put that right.”',
  ml_hail: '“Adam Brook, Kellern accounts. I’m coming over. Keep your ship steady.”',
  ml_brook: '“Sending the drive now. Every payment from the night the gates closed.”',
  ml_sam_1: '“L. C. again. Same initials on the order and the payments.”',
  ml_sam_alt: '“Every payment is signed L. C. Remember that, Juno.”',
  ml_relay_say: '“Wake that Sentinel, and we can send the truth out.”',
  bf_hester: '“A pirate toll beacon is blocking our gate, and our Sentinel’s buried.”',
  bf_hester_won: '“The beacon’s gone. My crews can work again. I owe you one.”',
  bf_hester_lost: '“The beacon’s still there, but my crews know you tried to help.”',
  bf_hester_no: '“Fair enough. We’ll find another way. We always do.”',
  bf_sam: '“Custody is closing in behind you. Keep moving.”',
  cl_sam: '“Last port before the Narrows. Repair here. I can’t reach past it.”',
  // ── the Marches ──
  dm_voice: '“We remember the Accord too. We remember what came before it.”',
  yk_voice: '“We built their minds. They built the guns.”',
  mk_kin: '“The council meets at our rigs. My mother was ‘lost in service’.”',
  mk_reprisal: '“We said no. Warships burned our rigs. Our Sentinel let them through.”',
  mk_relay_given: '“Kessel stands with you. Now find Ma Saffi, on the Long Walk.”',
  mk_relay_own: '“Keep it, then. But find Ma Saffi, out on the Long Walk.”',
  mk_relay_say: '“The Sentinel turned those ships away. Tell it what Ma told you.”',
  mk_pike_won: '“I’ve got the patrol timings. Someone gets to go home tonight.”',
  mk_pike_sold: '“You sold the patrol timings. The Line will hear who bought them.”',
  walk_wren: '“My parents are number nine on Ma’s list. Turned away that night.”',
  walk_hester: '“The fleet made it. Now nine people are missing at Gannet.”',
  walk_hester_lost: '“The fleet was scattered. Now nine people are missing at Gannet.”',
  mg_hester_won: '“All nine are home. Your name’s on my list.”',
  ms_hester: '“That tanker had our air filters. I know who sent you.”',
  // ── the Salvage Belt ──
  bb_steward_won: '“That filter is another month of air for all of us.”',
  bb_steward_no: '“Then we’ll breathe shallow until someone else comes.”',
  bx_boy: '“The boy’s home. Your berth at the Exchange is yours, any time.”',
  bx_boy_wake: '“The boy’s home. But that crew learned that ransom pays.”',
  bx_boy_sold: '“You gave the Offices that crew, with the boy still aboard.”',
  bk_after: '“Ada Aster’s granddaughter. She cut wrecks with me for years.”',
  bk_relay_say: '“That Sentinel by the gate was your grandmother’s. Wake it, Juno.”',
  bt_dunne_won: '“We limped home on one drive. My crew will drink to you.”',
  bt_hester_lost: '“Not your fault, Juno. The Belt eats slow ships.”',
  sg_plates: '“Read the plates. Those ships were turned back. We repainted the names.”',
  // ── the Breaker and the Tollgate ──
  br_sam_b: '“It’s Sam. Half of Cerro’s in my kitchen, listening to your Sentinels.”',
  tg_escort: '“Your Sentinels sent our escort home. The Thren found the ore train.”',
  tg_brook: '“Halvard Brook was my grandfather. It was for him too.”',
  tg_brook_b: '“Halvard Brook was my grandfather. It was for him too.”',
};
