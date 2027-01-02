// ── Juno's log ────────────────────────────────────────────────────────────
// One line in her own words as she arrives at each stop and gate of the road,
// under the system's name on the jump's title card (ui/hud.ts titleCard). It
// tells the player where they are in the story without a card: what this place
// is to her, and why she came (living-world plan, 21 November 2026). Keyed by
// the stop's script (content/road.ts); a stop with no line shows none. German
// (English only since 4 December 2026.)

export const JUNO_LOG: Readonly<Record<string, string>> = {
  // the Reach
  northfold: 'One gate open. The voice in my ship says the rest will follow.',
  halden: 'Old Wardens retire here. One of them kept some paper.',
  marlow: 'Kellern counts everything. Somebody here counted honestly.',
  branford: 'Hester’s gate. Pirates want a toll, and Custody wants me.',
  copperline: 'The last Kellern port. After this, nobody works for them.',
  narrows: 'My grandmother was on watch here, the night they shut it.',
  // the Marches
  m_wake: 'Cut off for twenty-five years. Nobody out here expects visitors.',
  m_kessel: 'Everyone here lost somebody that night. And I’ve got the file.',
  m_tamsin: 'Kellern wants its money back, and me with it.',
  m_walk: 'A fleet that never stops, keeping the names of the lost.',
  m_gannet: 'Nine miners hid here, and nobody’s gone to look for them.',
  m_sallow: 'Last refit before the Rift. The Dust Traders charge what they like.',
  rift: 'No beacons, wrecks everywhere, and an inspector who wants my papers.',
  // the Salvage Belt
  b_breakwater: 'Wreck country. Everything’s got a price here, even air.',
  b_exchange: 'Word gets about. Somebody’s already pricing what I’ve got.',
  b_graveyard: 'A field of ships that met something, and stopped.',
  b_kessler: 'One of these wrecks was my grandmother’s. The recorder’s still running.',
  b_kiln: 'Somebody sold my route. I’d like to know who.',
  b_tarik: 'A man who draws the burned maps again, by hand.',
  scrapgate: 'A gate built out of dead ships. My grandmother’s key still fits.',
  // the Drift Deep
  d_longwater: 'The Drift never stops. Maybe they remember the pattern.',
  d_ferry: 'A ferry nobody hunts, and nobody asks. I like it.',
  d_lantern: 'There’s something warm in the rock. Digging makes it sing.',
  d_fold: 'A long way from anywhere. Hester’s crews come through here.',
  d_hush: 'A quiet Sentinel, with Thren drifting round it.',
  d_still: 'Hester’s own rig, and Custody’s followed me here.',
  d_kindmere: 'The shut gates make a ring. Ossie’s got it on a map.',
  slowdoor: 'The shut gates are a fence. So what were they before?',
  // the Breaker Yards
  y_cutton: 'Custody breaks up old ships here, and watches who’s looking.',
  y_nine: 'Somebody built the machines that shut the gates. Here.',
  y_anvil: 'Lost cargo. The Dust Traders say it’s theirs now.',
  y_keel: 'Sam, by way of three Sentinels. His brother works here.',
  y_torch: 'People locked in a dock, and their radio’s still on.',
  y_davit: 'Whoever’s been paying me is about to say hello.',
  breaker: 'One of the machines that shut the gates. Up close.',
  // the Free Ports
  f_saltquay: 'Gang ports. They’ll trade anything, and they kept the names.',
  f_duarte: 'A berth, and no questions. The Dust Traders want a friend.',
  f_penny: 'Something out here follows a full hold. So do the patrols.',
  f_mirren: 'Forty names: everyone who was in the room.',
  f_gilt: 'Everyone wants a copy. Everyone’s got a price.',
  f_nine: 'This is what’s left of Doris. She’s still on the air.',
  // (not why she's here: L. C. is her father once Norman says so, ten seconds later)
  tollgate: 'Calloway’s shut the gate behind me. There’s no way round her.',
  // the Hollows
  h_ashdeep: 'Nobody lives out here. This is where the Sentinels were made.',
  h_forge: 'Nobody lives out here. So who’s left the lights on?',
  h_vault: 'Kellern’s tug has come for the ship. Time to pay up.',
  h_cairn: 'Two voices, and each of them wants a favour.',
  h_cinder: 'The Thren’s gate. The drones are opening gates for them.',
  h_gaunt: 'Somebody who works for the Governor wants to know my plan.',
  seam: 'Nearly at the Last Lanes. And I know what happened at Varo.',
  // the Last Lanes
  l_lastlight: 'One Sentinel left. Then I decide what the file’s for.',
  l_toll: 'An old man at the end of every road, with three questions.',
  l_gap: 'Who am I to carry this? He’s going to write it down.',
  l_dimrim: 'What has it cost other people? I know some of the names.',
  l_step: 'What’s it for? Everyone wants to hear my answer.',
  l_dusk: 'Ashgrove again. He said he’d remember this ship.',
  l_wane: 'The last gate. The Patience got here first.',
  threshold: 'The last Sentinel. My grandmother never got this far.',
};
