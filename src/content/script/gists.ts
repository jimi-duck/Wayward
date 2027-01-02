// ── gists: a person's message, short enough to read in flight ─────────────
// In flight the one voice is ADA-1's (story delivery plan, 4 December 2026). A
// person of the story leaves a message: the flight shows their face, their
// name and this short version, in their own words; the whole message is in
// the radio log (L), and the long lines move to the berth scenes. Twelve words
// at the most (tests/gists.test.ts). Keyed by the script row's id.
// The gist is all most players read, so a name that is new says here who it
// is (tests/introduced.test.ts reads these, not the whole lines).

export const GISTS: Record<string, string> = {
  // ── the Night Shift, at each big system (content/script/answers.ts): one plain line of what she has just done ──
  lan_halden: '“Doris here. A Sentinel’s awake! Lovely to have you back, Maud.”',
  lan_kessel: '“Doris again. Kettle on, Kessel. That yellow ship’s one of ours.”',
  lan_belt: '“That mark on the walls? It’s the Promise: nobody gets shut out.”',
  lan_deep: '“Say hello to Walter for me. Loudly. He’s a bit deaf.”',
  lan_yards: '“Olive’s awake! Mind yourself at Yard Nine. They built the breakers there.”',
  lan_forge: '“That’s where they made us, you know. I don’t go back much.”',
  lan_last: '“Heard about Sam. Half of Cerro’s outside the Custody office. Keep going.”',
  lan_secret: '“Ta, Juno. I owe you a request. I’ve only got one record.”',
  // ── the Reach ──
  nf_sam_g1: '“Something’s on your scope. Probably nothing. Keep an eye on it.”',
  hr_ilse: '“Ilse Marrow. I was a Warden, with Ada. Come alongside.”',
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
  // ── the Marches ──
  dm_ossie_yes: '“They’re asking ‘is it this one?’ Tonight I get to say yes.”',
  mg_hester_won: '“All nine home. I keep a list of friends. You’re on it.”',
  ri_wren_1: '“It’s Wren. Follow my beacons, left of the big wreck. Don’t stop.”',
  // ── the Salvage Belt ──
  bt_dunne_won: '“One engine and a lot of swearing, but we made it.”',
  bt_hester_lost: '“Not your fault, Juno. The Belt eats slow ships.”',
  // ── the Drift Deep and the Breaker Yards ──
  yc_joss: '“Everyone’s out, Juno. I counted twice. Thank you. Really.”',
  yn_relay_say: '“It’s Sam! Your Sentinels pass my calls along. Wake another one!”',
  // ── the Breaker and the Tollgate ──
  br_sam_b: '“Half of Cerro’s round at mine, listening to your Sentinels!”',
  // ── the Hollows and the last gate ──
  hf_train: '“They only took the Cyrite. Your Sentinels sent our escort home.”',
  th_walk: '“Ma Saffi, with the whole Drift. You walked us there. Our turn.”',
  th_hester: '“Hester, with every rig you ever stood up for. Wouldn’t miss it.”',
  th_ossie: '“It’s Ossie! Every seat’s taken. They want to see one open.”',
  th_anand: '“Ben Anand. I’ve, er, borrowed a tug. I feel amazing.”',
  th_cradle: '“Joss, and the whole Cradle Crew. You opened a door for us.”',
  th_dov: '“Dov. I’ve brought every scrapper in the Belt. Nobody touches the gate.”',
  th_kestrel: '“Kestrel crew here. You stopped for us, so we’ve stopped for you.”',
  th_sam_free: '“Juno? They’ve let me go! I’m all right. Go on, open it!”',
};
