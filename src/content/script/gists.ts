// ── gists: a person's message, short enough to read in flight ─────────────
// In flight the one voice is ADA-1's (story delivery plan, 4 December 2026). A
// person of the story leaves a message: the flight shows their face, their
// name and this short version, in their own words; the whole message is in
// the radio log (L), and the long lines move to the berth scenes. Twelve words
// at the most (tests/gists.test.ts). Keyed by the script row's id.
// The gist is all most players read, so a name that is new says here who it
// is (tests/introduced.test.ts reads these, not the whole lines).

export const GISTS: Record<string, string> = {
  // ── the Governor hears the Sentinels (content/script/answers.ts) ──
  idris_narrows: '“That Sentinel’s reading the order out to everyone. Stop waking them up.”',
  idris_kessel: '“It says eleven warships. Our records say four. Somebody’s lying.”',
  // ── the Night Shift, a stop later (content/script/answers.ts): one plain line of what she has just done ──
  lan_halden: '“Doris here. A Sentinel’s awake! Lovely to have you back, Maud.”',
  lan_narrows: '“Doris here. Arthur’s awake as well, at Halden’s Reach. Lovely manners.”',
  lan_kessel: '“Doris again. Kettle on, Kessel. That yellow ship’s one of ours.”',
  lan_rift: '“Frank says eleven warships. The government says four. I believe Frank.”',
  lan_belt: '“That mark on the walls? It’s the Promise: nobody gets shut out.”',
  lan_scrap: '“Twenty-three ships that never got home. I’m reading out every name.”',
  lan_deep: '“Doris here. Varo was a lie. Somebody called L. C. signed it.”',
  lan_forge: '“Lucan Calloway signed it. That’s the Governor’s dad. Explains a lot.”',
  lan_secret: '“Ta, Juno. I owe you a request. I’ve only got one record.”',
  // ── who heard Ada's memories (content/script/truth.ts) ──
  ri_heard: '“We’ve read those names for twenty-five years. Tonight everybody heard them.”',
  sg_heard: '“The whole Belt just heard Ada’s voice. So she kept the keys!”',
  br_heard: '“My dad welded some of those breakers. Everyone knew. Nobody said.”',
  tg_heard: '“Now everybody knows who signed. They’re reading my mum’s list out.”',
  // ── the Reach ──
  nf_sam_g1: '“Something’s on your scope. Probably nothing. Keep an eye on it.”',
  hr_pike_won: '“It got through! Pike, Quiet Line. We smuggle folk past the gates.”',
  hr_pike_sold: '“Thirty-five Cyrite, for that medicine. Hope it was worth it.”',
  hr_pike_no: '“Fair enough. Pike, Quiet Line. We smuggle folk past the gates.”',
  hr_ilse: '“Ilse Marrow. I was a Warden, with Ada. I’m by the hospice.”',
  hr_canister: '“I’m popping it across. Real paper. They can’t wipe that.”',
  hr_paper: '“Signed L. C.? Kellern’s accountant might know who that is.”',
  hr_paper_books: '“L. C. again! They shut the gates, then made a packet.”',
  hr_relay_say: '“The Sentinel here’s called Arthur. Go and wake him up for me?”',
  ml_hail: '“Adam Brook, from Kellern accounts. I’m coming over. Hold still.”',
  ml_brook: '“Every payment Kellern made that night. I was never here.”',
  ml_sam_1: '“L. C. again! They shut the gates, then made a packet.”',
  ml_sam_alt: '“Every payment’s signed L. C. Remember that, Juno.”',
  ml_relay_say: '“Wake that Sentinel, and we can send the truth out.”',
  bf_hester: '“Hester, from the rigs. Pirates are blocking our gate. Lend a hand?”',
  bf_hester_won: '“That’s the beacon gone. My lot can work. I owe you one.”',
  bf_hester_lost: '“The beacon’s still up, but my lot know you tried.”',
  bf_hester_no: '“Fair enough. We’ll find another way. We always do.”',
  bf_sam: '“Custody’s closing in behind you. Don’t hang about.”',
  cl_sam: '“Last proper port before the Narrows. Get yourself patched up.”',
  // ── the Marches ──
  dm_voice: '“WE ARE THE VOICE. WE MADE THE SENTINELS. NOBODY SWITCHED US OFF.”',
  yk_voice: '“WE MADE THE SENTINELS. WE MADE THE BREAKERS, TOO.”',
  mw_anka: '“Forty-one people on this boat, and every one of them alive.”',
  mk_kin: '“Councillor Oduya, Kessel Hold. We’re a mining town. We need a word.”',
  mk_reprisal: '“We said no to the lockdown. So Custody’s warships burned our rigs.”',
  mk_relay_given: '“We’re with you. Find Ma Saffi. She kept the lost ships’ names.”',
  mk_relay_own: '“Keep it, then. Find Ma Saffi. She kept the lost ships’ names.”',
  mk_relay_say: '“That Sentinel turned those ships away. Tell it what Ma told you.”',
  mk_pike_won: '“Got the patrol timings, cheers. Somebody gets to go home tonight.”',
  mk_pike_sold: '“You sold those timings. The Quiet Line’s got a long memory.”',
  walk_wren: '“My mum and dad are number nine on Ma’s list.”',
  walk_hester: '“Hester here. Nine of my people are missing. Can you help?”',
  walk_hester_lost: '“Hester here. Nine of my people are missing. Can you help?”',
  mg_hester_won: '“All nine home. I keep a list of friends. You’re on it.”',
  ri_wren_1: '“It’s Wren. I’ve left you some beacons. Follow them.”',
  ms_hester: '“That tanker had our air filters on it. People breathe with those.”',
  // ── the Salvage Belt ──
  bb_steward_won: '“That’s another month of air, for all of us. Thank you.”',
  bb_steward_no: '“Then we’ll breathe shallow until someone else comes.”',
  bx_boy: '“The lad’s home with his mum. Free berth, any time you like.”',
  bx_boy_wake: '“The lad’s home. But that crew’s learned that ransom works.”',
  bx_boy_sold: '“You gave the Governor that crew, with the lad still on board.”',
  bk_after: '“Ada’s granddaughter! We cut up wrecks together for years.”',
  bk_relay_say: '“That Sentinel by the gate’s called Betty. Go and wake her up.”',
  bt_dunne_won: '“One engine and a lot of swearing, but we made it.”',
  bt_hester_lost: '“Not your fault, Juno. The Belt eats slow ships.”',
  sg_plates: '“That gate’s built out of the ships they turned back. Read them.”',
  // ── the Drift Deep and the Breaker Yards ──
  dm_survey: '“That warm thing’s moved four hundred metres. Rocks don’t do that.”',
  dm_relay_say: '“Survey Office, government scientists. Something’s jamming that Sentinel. Wait it out.”',
  dm_ossie_hail: '“Ossie Raine, I run the ferry. I’ve got a map for you.”',
  dm_ossie_on: '“The Sentinel here’ll tell you the rest. Bit deaf, mind.”',
  ev_survey: '“Off the record? More Cyrite, more Thren. Every single year.”',
  dn_hester: '“Somebody nicked my crews’ wages. I know it was you, Juno.”',
  dn_hester_warn: '“Hester here. The barges got home. That’s a month’s wages saved. Cheers.”',
  yc_joss: '“Everyone’s out, Juno. I counted twice. Thank you. Really.”',
  yn_after: '“See Old Mirren, at her pier. Her mum was in that room.”',
  yn_relay_say: '“It’s Sam! Your Sentinels pass my calls along. Wake another one!”',
  fp_survey: '“I’ve checked ten times. The Thren only come when there’s Cyrite about.”',
  // ── the Breaker and the Tollgate ──
  br_sam_b: '“Half of Cerro’s round at mine, listening to your Sentinels!”',
  tg_escort: '“Your Sentinels sent a warship home. The train it guarded is gone.”',
  // ── the Hollows and the last gate ──
  hf_train: '“Your Sentinels sent our escort home. ‘No warships.’ Look what came instead.”',
  lt_relay_hester: '“Hester here. Every Sentinel you’ve woken is listening. Wake this one.”',
  th_walk: '“Ma Saffi, with the whole Drift. You walked us there. Our turn.”',
  tg_brook: '“Halvard Brook’s my grandad. He was in that room. Write him down.”',
  tg_brook_b: '“Halvard Brook’s my grandad. He was in that room. Write him down.”',
};
