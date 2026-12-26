import type { Row } from '../../sim/script';
import { ACCOUNTS, after, ANALYST, arrive, card, flag, free, HESTER, leave, main, notice, objective, PIKE, QUILL, radio, relay, SAM, settle, wall } from './kit';
import { ADA } from '../story';
import { core, CORE_STALE, RESTING } from './core';
import { sentinelFrom } from '../sentinels';

// ── the road past the Narrows: the legs' scripts ───────────────────────────
// Seven legs, seven stops each, in the order of the Beat Map
// (docs/overhaul/BEAT_MAP.md §1): landfall, hub, work, turn, breather, work
// under pressure, reckoning. A stop has one main card (a few have a second), which holds
// the gate and comes before the stop's job. Copy is the Script's
// (docs/overhaul/SCRIPT_EN_DE.md); lines it does not give are short and in
// the same voice. The arrivals at the gates are in arrivals.ts.

const pike = (id: string, stop: string, f: string, text: string, extra: Partial<Row> = {}) => radio(id, stop, flag(f), PIKE[0], PIKE[1], text, extra);
const hester = (id: string, stop: string, f: string, text: string, extra: Partial<Row> = {}) => radio(id, stop, flag(f), HESTER[0], HESTER[1], text, extra);
const quill = (id: string, stop: string, f: string, text: string) => radio(id, stop, flag(f), QUILL[0], QUILL[1], text);
const analyst = (id: string, stop: string, f: string, text: string, extra: Partial<Row> = {}) => radio(id, stop, flag(f), ANALYST[0], ANALYST[1], text, extra);
/** The Account answers each job won with what is left of the debt. */
const accounts = (id: string, stop: string, job: string) =>
  radio(id, stop, flag(`job_${job}_won`), ACCOUNTS[0], ACCOUNTS[1], '“{debt} outstanding. Thank you for your business.”', { if: { not: [`job_${job}_warn`] } });
const rest = (id: string, stop: string, name: string, jumps: string): Row[] => [
  notice(`${id}_notice`, stop, arrive(0), 'teal', name, 'nice and quiet · nobody following'),
  objective(`${id}_objective`, stop, arrive(0), 'Rest here, or keep moving', jumps),
];

// ── Leg 2 · the Marches: who stands with you ──────────────────────────────
const MARCHES_ROWS: Row[] = [
  // 1 · Wake (landfall): note 1's lead becomes the goal; the edge relay (Calloway's file on her: content/script/arc.ts)
  notice('mw_notice', 'm_wake', arrive(), 'teal', 'Wake', 'the Marches · past the charts'),
  objective('mw_objective', 'm_wake', arrive(), 'Next: Kessel Hold', 'The Rift · 6 jumps'),
  radio('mw_edge', 'm_wake', free(6), 'Edge Sentinel', 'unknown', '“Automated warning. You are leaving mapped space. No map past this point has been updated in twenty-five years. Fly carefully.”'),
  // the ledger's second route: Brook freed without it, his own copy finds her here
  radio('mw_brook', 'm_wake', after('mw_edge', 2), 'Adam Brook', 'kellern', '“It’s Adam Brook. I’m out, thanks to you, and still counting. You’ve got my copy of Kellern’s books now. Make them read it.”', { if: { has: ['brook_free'], not: ['frag_ledger'] }, wall: 'frag_ledger' }),
  wall('mw_brook_sig', 'm_wake', after('mw_brook'), 'clue_sig_reach'),
  // the lifeboat (standalone): Anka answers
  radio('mw_anka', 'm_wake', flag('job_lifeboat_wake_won'), 'Anka Mor', 'miners', '“Forty-one people on this boat, Juno, and every one of them alive. I’ll say your name every time I count them.”'),
  radio('mw_anka_paid', 'm_wake', flag('job_lifeboat_wake_pay'), 'Anka Mor', 'miners', '“Thank you. The raiders took the Cyrite and left. They’ll be back, mind. Out here, they always are.”'),
  objective('mw_gate', 'm_wake', leave(), 'Jump to Kessel Hold'),

  // 2 · Kessel Hold (hub): Oduya and the moot; then Quiet Line 2, the patrol codes
  notice('mk_notice', 'm_kessel', arrive(), 'teal', 'Kessel Hold', 'a mining town · the council’s meeting'),
  // past the Narrows, Sam's signal is gone (content/script/narrows.ts nr_sam_last)
  notice('mk_lost', 'm_kessel', arrive(3), 'white', 'Signal lost', 'Sam Okoro', { if: { not: ['sam_silent'] }, wall: 'sam_silent' }),
  objective('mk_objective', 'm_kessel', arrive(), 'Kessel Hold · the council wants your evidence', 'a mining town · refit bay open'),
  // why Kessel matters, before she reaches the council (owner, 12 December 2026: "I don't get the Kessel story"): Oduya calls as
  // she arrives with what Kessel lost and what was done to it, so the council's ask makes sense when she gets there. Said first (`cue`): behind
  // the Night Shift and the Governor's news it was never heard before she had reached the council (25 December 2026)
  radio('mk_kin', 'm_kessel', arrive(2), 'Councillor Oduya', 'miners', '“Wayward? Councillor Oduya, Kessel Hold. We’re a mining town, and the council wants a word. My mother was on an ore ship when the gates shut. ‘Lost in service,’ they told me.”', { until: 'moot_reached', cue: true }),
  radio('mk_reprisal', 'm_kessel', after('mk_kin', 2), 'Councillor Oduya', 'miners', '“When the gates shut, Kessel said no. A month later Custody’s warships came and burned our rigs. Our own Sentinel let them through. It had orders.”', { until: 'moot_reached' }),
  // then Oduya asks, at the rigs
  main('mk_moot', 'm_kessel', { on: 'place', place: 'mk_moot' }, 'story_moot'),
  pike('mk_pike_won', 'm_kessel', 'job_keep_distance_won', '“Got the patrol timings, cheers. Somebody gets to sleep in their own bed tonight instead of a cell. That’s down to you, Wayward.”', { if: { not: ['job_keep_distance_sell'] } }),
  pike('mk_pike_sold', 'm_kessel', 'job_keep_distance_sell', '“You sold those timings. People are going to get picked up because of you. The Quiet Line’s got a long memory, Wayward.”'),
  // heard, Oduya sends her to Ma Saffi, whose names are what the Sentinel will ask for (content/hubs.ts needs); then to the Sentinel
  radio('mk_relay_given', 'm_kessel', flag('moot_heard'), 'Councillor Oduya', 'miners', '“Kessel’s with you. Every rig out here’s going to hear what you read. Now find Ma Saffi, on the Long Walk. She kept the names of the ships they turned away.”', { if: { has: ['pact_holdfast'] }, main: true, until: 'frag_manifests' }),
  radio('mk_relay_own', 'm_kessel', flag('moot_heard'), 'Councillor Oduya', 'miners', '“Keep it, then. We won’t stop you. But find Ma Saffi before you go, on the Long Walk. She kept the names of the ships they turned away.”', { if: { not: ['pact_holdfast'] }, main: true, until: 'frag_manifests' }),
  radio('mk_relay_say', 'm_kessel', flag('frag_manifests'), 'Councillor Oduya', 'miners', '“That Sentinel by the gate turned those ships away, and let the warships in. Go and tell it what Ma Saffi told you.”', { if: { has: ['moot_heard'] }, until: 'relay_m_kessel' }),
  { id: 'mk_relay', stop: 'm_kessel', on: relay(), wall: 'relay_m_kessel', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'The gate is open' } }, main: true, urgent: true },
  objective('mk_gate', 'm_kessel', leave(), 'Jump to Tamsin Field'),

  // 3 · Tamsin Field (work): the Account's first call (Wanted: Alive); Calloway only watches here (content/script/arc.ts)
  notice('mt_notice', 'm_tamsin', arrive(), 'teal', 'Tamsin Field', 'gang territory'),
  objective('mt_objective', 'm_tamsin', arrive(), 'Tamsin Field · Kellern offers to clear your debt'),
  accounts('mt_acc', 'm_tamsin', 'wanted'),
  objective('mt_gate', 'm_tamsin', leave(), 'Jump to the Long Walk'),

  // 4 · the Long Walk (turn, the Marches' set piece): Ma Saffi's card hands over the manifests, then she walks the Drift to the
  // Jump Gate under Kellern guns (content/situations.ts drift_walk). Wren talks on the way; the count comes back after
  notice('walk_notice', 'm_walk', arrive(), 'teal', 'The Long Walk', 'Drift fleet · five ships waiting'),
  objective('walk_objective', 'm_walk', arrive(), 'The Long Walk · the Drift remember the lost ships'),
  main('walk_saffi', 'm_walk', { on: 'place', place: 'mw_saffi' }, 'story_drift'),
  radio('walk_wren', 'm_walk', after('walk_saffi', 2), 'Wren Saffi', 'miners', '“My mum and dad are number nine on Ma’s list. Their ship got turned away, that night. Ma reads out every name, once a year. I just fly.”'),
  // the lifeboat's echo
  radio('walk_boat', 'm_walk', after('walk_wren', 4), 'Ma Saffi', 'miners', '“Anka’s boat made it. That’s a whole boatload of people I won’t have to put on my list. That’s your doing, Juno.”', { if: { has: ['lifeboat_saved'] } }),
  // what was Low Harrow's (cut 22 November 2026): a scored hull in the fleet, Wren's rule about full tanks, Hester's call for Gannet
  notice('walk_hull', 'm_walk', after('walk_saffi', 30), 'white', 'Drift ship', 'covered in long scratches', { wall: 'saw_scored' }),
  radio('walk_rule', 'm_walk', after('walk_hull', 2), 'Wren Saffi', 'miners', '“Don’t jump with a hold full of Cyrite. The Thren come for it, every time. Everybody out here knows that. Nobody back home will say it out loud.”', { if: { full: false } }),
  radio('walk_rule_full', 'm_walk', after('walk_hull', 2), 'Wren Saffi', 'miners', '“That’s a lot of Cyrite you’ve got there. The Thren will come for it. I’d dump some before you jump, if I were you. Don’t tell Ma I said that.”', { if: { full: true } }),
  // the count, said once the walk is over: a hull lost stays lost
  radio('walk_cost', 'm_walk', flag('drift_walk_cost'), 'Wren Saffi', 'miners', '“We didn’t all make it to the gate. Kellern’s guns saw to that. Ma’ll have more names to read this year.”'),
  radio('walk_lost', 'm_walk', flag('drift_scattered'), 'Wren Saffi', 'miners', '“Kellern scattered the fleet. We’ll find each other again. We’ve been doing it since the gates shut. We always do.”'),
  radio('walk_hester', 'm_walk', flag('drift_walked'), HESTER[0], HESTER[1], '“Juno, it’s Hester, from the mining crews. Nice work with the fleet. Now I’ve got nine people missing at Gannet Reach, and Kellern won’t say why. Can you have a look?”'),
  radio('walk_hester_lost', 'm_walk', flag('drift_scattered'), HESTER[0], HESTER[1], '“Juno, it’s Hester, from the mining crews. Sorry about the fleet. Now I’ve got nine people missing at Gannet Reach, and Kellern won’t say why. Can you have a look?”'),
  objective('walk_gate', 'm_walk', leave(), 'Jump to Gannet Reach'),

  // 6 · Gannet Reach (pressure): Oduya's rigs (if the moot stands with her), then Hester's missing shift
  notice('mg_notice', 'm_gannet', arrive(), 'amber', 'Gannet Reach', 'Kessel’s rigs · Kellern troops on board'),
  objective('mg_objective', 'm_gannet', arrive(), 'Gannet Reach · Kellern has boarded the rigs'),
  hester('mg_hester_won', 'm_gannet', 'job_missing_shift_won', '“All nine home, Juno. Kellern wanted to make an example of them. I keep a list of people who’ve stuck up for us. You’re on it.”', { if: { not: ['job_missing_shift_tell'] } }),
  hester('mg_hester_lost', 'm_gannet', 'job_missing_shift_lost', '“You went looking for them when no one else would. I won’t forget that.”'),
  hester('mg_hester_no', 'm_gannet', 'job_missing_shift_declined', '“Then I’ll go myself. We can’t leave nine people missing just because everyone else is busy.”'),
  objective('mg_gate', 'm_gannet', leave(), 'Jump to Sallow Port'),

  // 7 · Sallow Port (reckoning): the Account's heavy tanker, which carries the crews' filters
  notice('ms_notice', 'm_sallow', arrive(), 'teal', 'The Claim Hall', 'Kessel’s trade, supplies and refit'),
  objective('ms_objective', 'm_sallow', arrive(), 'The Claim Hall · refit before the Rift'),
  accounts('ms_acc', 'm_sallow', 'heavy_tanker'),
  hester('ms_hester', 'm_sallow', 'job_heavy_tanker_won', '“That tanker you hit was carrying our air filters, Juno. People breathe with those. I know who gave you the job.”', { if: { not: ['job_heavy_tanker_warn'] } }),
  objective('ms_gate', 'm_sallow', leave(), 'Jump to the Rift'),
];

// ── Leg 3 · the Salvage Belt: what things are worth ───────────────────────
const BELT_ROWS: Row[] = [
  // 1 · Breakwater (landfall): the quiet at the Rift lands one jump late; Hester's last filter
  notice('bb_notice', 'b_breakwater', arrive(), 'teal', 'Breakwater', 'the Salvage Belt · wrecks and claims'),
  notice('bb_after', 'b_breakwater', arrive(5), 'red', 'Rift Sentinel lit', 'they know your next gate', { if: { has: ['relay_rift'] } }),
  objective('bb_objective', 'b_breakwater', arrive(), 'Next: Scrap Exchange', 'The Scrapgate · 6 jumps'),
  radio('bb_steward_won', 'b_breakwater', flag('job_one_filter_won'), 'Settlement steward', 'miners', '“That filter’s another month of air, for all of us. Nobody’s brought us parts since the gates shut. I won’t forget it.”'),
  radio('bb_steward_lost', 'b_breakwater', flag('job_one_filter_lost'), 'Settlement steward', 'miners', '“You came, and that matters. Others heard the call and didn’t.”'),
  radio('bb_steward_no', 'b_breakwater', flag('job_one_filter_declined'), 'Settlement steward', 'miners', '“Then we’ll breathe shallow until someone else comes. Twenty-five years out here, we’ve got good at it.”'),
  objective('bb_gate', 'b_breakwater', leave(), 'Jump to Scrap Exchange'),

  // 2 · Scrap Exchange (hub): Val's advance
  notice('bx_notice', 'b_exchange', arrive(), 'teal', 'Scrap Exchange', 'Dust Trader port · everything for sale'),
  objective('bx_objective', 'b_exchange', arrive(), 'Scrap Exchange · everyone knows what you carry', 'Dust Trader port · refit bay open'),
  // the ransom crew (standalone): dispatch answers
  radio('bx_boy', 'b_exchange', flag('job_ransom_crew_won'), 'Dust Traders dispatch', 'guild', '“The lad’s home with his mum. We’re scrap dealers, but we pay what we owe. You’ve got a berth at the Exchange any time you like.”', { if: { not: ['lifeboat_ransomed'] } }),
  radio('bx_boy_wake', 'b_exchange', flag('job_ransom_crew_won'), 'Dust Traders dispatch', 'guild', '“The lad’s home. But somebody paid that crew off once, back at Kessel. Now they know it works, so now they take kids.”', { if: { has: ['lifeboat_ransomed'] } }),
  radio('bx_boy_sold', 'b_exchange', flag('job_ransom_crew_sell'), 'Dust Traders dispatch', 'guild', '“You handed that crew to the Governor’s people, with the lad still on board. You’d better hope they’re careful with him.”'),
  objective('bx_gate', 'b_exchange', leave(), 'Jump to the Graveyard'),

  // 3 · the Graveyard (work): the Survey's first call
  notice('bg_notice', 'b_graveyard', arrive(), 'teal', 'The Graveyard', 'a field of old ships'),
  objective('bg_objective', 'b_graveyard', arrive(), 'The Graveyard · a wreck that remembers'),
  analyst('bg_survey', 'b_graveyard', 'job_wreck_remembered_won', '“Good find. That ship met something out here and turned back, twenty-five years ago. Whatever it was, it’s still about. Keep your eyes open.”'),
  objective('bg_gate', 'b_graveyard', leave(), 'Jump to Kessler’s Wreck'),

  // 4 · Kessler's Wreck (turn): the recorder, Ada's cutter; her voice if it is cut free; Quiet Line 3, the dead drop
  notice('bk_notice', 'b_kessler', arrive(), 'teal', 'Kessler’s Wreck', 'a scrapyard · one old Warden ship'),
  objective('bk_objective', 'b_kessler', arrive(), 'Kessler’s Wreck · a recorder that still runs'),
  main('bk_kessler', 'b_kessler', { on: 'place', place: 'bk_aster' }, 'story_salvor'),
  notice('bk_cut_done', 'b_kessler', { on: 'place', place: 'bk_cut' }, 'teal', 'Recorder cut free', 'coming across from the wreck'),
  // the recorder aboard, Ada's voice plays there and then (an earned card: it opens at the wreck, ahead of anything else)
  card('bk_box', 'b_kessler', { on: 'place', place: 'bk_recorder' }, 'story_ada', { holdsJob: true }),
  notice('bk_wall', 'b_kessler', after('bk_box'), 'teal', 'New evidence', 'Ada’s last message', { wall: 'ada_died' }),
  radio('bk_after', 'b_kessler', after('bk_wall', 2), 'Dov Kessler', 'miners', '“Ada’s granddaughter! Well, I never. We cut up wrecks together for years, and she never once said she had family. I’ll paint her name on the gate.”'),
  // Aster's relay in Kessler's yard (spaceways plan, step 6): Dov points to it once the wreck has spoken
  radio('bk_relay_say', 'b_kessler', flag('aster_reached'), 'Dov Kessler', 'miners', '“See that Sentinel by the gate? We call her Betty. Your grandmother used to park up next to her and chat for hours. Go and wake her, Juno. She’d like that.”', { until: 'relay_b_kessler' }),
  { id: 'bk_relay', stop: 'b_kessler', on: relay(), wall: 'relay_b_kessler', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'Betty’s gate is open' } }, main: true, urgent: true },
  objective('bk_gate', 'b_kessler', leave(), 'Jump to Kiln'),

  // 5 · Saltmarsh (breather): the first sighting, a river of motes; it turns toward a full tank
  notice('bs_river', 'b_kessler', settle(), 'white', 'Little Thren', 'a whole river of them', { wall: 'saw_thren' }),
  objective('bs_river_obj', 'b_kessler', after('bs_river'), undefined, 'Wait for it to pass, or drift by with the lights off.'),
  notice('bs_turn', 'b_kessler', after('bs_river', 6), 'white', 'It’s turning', 'it can smell your Cyrite', { if: { full: true }, wall: 'saw_turn' }),

  // 6 · Kiln (pressure): Kesh, if Val is in it; Quiet Line 4, the witness, who names Val
  notice('bn_notice', 'b_kiln', arrive(), 'amber', 'Kiln', 'gang territory'),
  objective('bn_objective', 'b_kiln', arrive(), 'Kiln · somebody’s selling your route'),
  objective('bn_gate', 'b_kiln', leave(), 'Jump to Tarik’s Lamps'),

  // 7 · Tarik's Lamps (reckoning): the burned charts; Val's sale, if she was taken up; Hester's hauler
  notice('bt_notice', 'b_tarik', arrive(), 'teal', 'Tarik’s Lamps', 'a map-maker’s old place, adrift'),
  objective('bt_objective', 'b_tarik', arrive(), 'Tarik’s Lamps · the maps they burned'),
  radio('bt_dunne_won', 'b_tarik', flag('job_long_walk_won'), 'Hauler Dunne', 'miners', '“We made it, Wayward. One engine and a lot of swearing, but we made it. First round’s on us.”'),
  hester('bt_hester_lost', 'b_tarik', 'job_long_walk_lost', '“It’s not your fault, Juno. The Belt eats slow ships, and there’s none slower than Dunne’s.”'),
  objective('bt_gate', 'b_tarik', leave(), 'Jump to the Scrapgate'),
];

// ── Leg 4 · the Drift Deep: the ring ──────────────────────────────────────
const DEEP_ROWS: Row[] = [
  notice('dl_notice', 'd_longwater', arrive(), 'teal', 'Longwater', 'the Deep · nobody’s in charge here'),
  objective('dl_objective', 'd_longwater', arrive(), 'Next: The Quiet Ferry', 'The Slow Door · 7 jumps'),
  objective('dl_gate', 'd_longwater', leave(), 'Jump to the Quiet Ferry'),

  // 2 · the Quiet Ferry (hub): Ossie Raine; Quiet Line 5, Quill's race
  notice('df_notice', 'd_ferry', arrive(), 'teal', 'The Quiet Ferry', 'a slow old ferry · no questions'),
  objective('df_objective', 'd_ferry', arrive(), 'The Quiet Ferry · a lift, no questions'),
  objective('df_gate', 'd_ferry', leave(), 'Jump to Lantern Mile'),

  // 3 · Lantern Mile (work): the Survey, something in the dark, moving toward the lanes
  notice('dm_notice', 'd_lantern', arrive(), 'teal', 'Lantern Mile', 'a mining claim, all lit up'),
  objective('dm_objective', 'd_lantern', arrive(), 'Lantern Mile · something warm, and moving'),
  analyst('dm_survey', 'd_lantern', 'job_something_dark_won', '“Survey Office again. That warm thing of yours has moved four hundred metres since yesterday. Towards the gate. Rocks don’t do that. Could you have another look?”'),
  // the claim's relay (spaceways plan, step 6): jammed by the warm thing's static, woken between the bursts
  radio('dm_relay_say', 'd_lantern', after('dm_objective', 8), ANALYST[0], ANALYST[1], '“Survey Office here. Government scientists. You didn’t hear this from me, but something warm out there keeps jamming that Sentinel. Wait for it to stop, then push on.”', { main: true, until: 'relay_d_lantern' }),
  // the Voice, met on the way (owner, 6 December 2026: more of the other aliens; docs/SENTINELS.md)
  radio('dm_voice', 'd_lantern', flag('relay_d_lantern'), 'The Voice', 'unknown', '“YELLOW SHIP. WE ARE THE VOICE. WE MADE THE SENTINELS, IN THE OLD FACTORY. THEN EVERYBODY WENT HOME. NOBODY SWITCHED US OFF.”'),
  { id: 'dm_relay', stop: 'd_lantern', on: relay(), wall: 'relay_d_lantern', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'Lantern Mile’s gate is open' } }, main: true, urgent: true },
  // the hub (owner, 19 December 2026): Ossie Raine's ferry has marked every gate that turned it back, and the marks make a ring
  wall('dm_lead', 'd_lantern', after('dm_objective', 12), 'ossie_lead'),
  radio('dm_ossie_hail', 'd_lantern', flag('ossie_lead'), 'Ossie Raine', 'miners', '“All right, love? Ossie Raine. I run the ferry. Hester says you’ve been asking about the shut gates. Pull up alongside. I’ve got a map you’ll want to see.”'),
  radio('dm_ossie', 'd_lantern', { on: 'place', place: 'dm_ferry' }, 'Ossie Raine', 'miners', '“Every time a gate turned me back, I put a cross on my map. Twenty-five years of crosses. Don’t look at them one by one. Look at the lot.”'),
  { ...notice('dm_ring', 'd_lantern', after('dm_ossie', 12), 'teal', 'A ring', 'the shut gates make a circle'), wall: 'ring_seen', main: true },
  core('dm_core_ring', 'd_lantern', after('dm_ring', 4), '“It’s a ring, Juno. All the way round the core. That’s not a wall to keep the Thren out. That’s a fence.”'),
  radio('dm_ossie_on', 'd_lantern', after('dm_core_ring', 6), 'Ossie Raine', 'miners', '“The Sentinel here’ll tell you the rest, once it’s up. Bit deaf, mind. And watch that warm thing in the rock. It sings when you dig.”', { until: 'relay_d_lantern' }),
  objective('dm_gate', 'd_lantern', leave(), 'Jump to Ninth Fold'),

  // 4 · Ninth Fold (turn): Corin Ashe aboard the ferry; the Account's payroll, which is Hester's crews' wages
  notice('dn_notice', 'd_fold', arrive(), 'teal', 'Ninth Fold', 'where the ferry ties up'),
  objective('dn_objective', 'd_fold', arrive(), 'Ninth Fold · somebody’s watching'),
  hester('dn_hester', 'd_fold', 'job_missing_payroll_won', '“Somebody nicked my crews’ wages, Juno. Kids went hungry. And I know it was you. I keep two lists, and you’ve just moved.”', { if: { not: ['job_missing_payroll_warn'] } }),
  hester('dn_hester_warn', 'd_fold', 'job_missing_payroll_warn', '“You warned the barges in time. That’s a month’s wages, home to families who’d have gone without. Cheers, Juno. I won’t forget it.”'),
  objective('dn_gate', 'd_fold', leave(), 'Jump to Hushlight'),

  // 5 · Hushlight (breather): the Voice, first contact, in a quiet stop so it lands
  ...rest('dh', 'd_hush', 'Hushlight', 'The Slow Door · 3 jumps'),
  objective('dh_gate', 'd_hush', leave(), 'Jump to Stillwater'),

  // 6 · Stillwater (pressure): Hester's own rig
  notice('ds_notice', 'd_still', arrive(), 'amber', 'Stillwater', 'Hester’s rig · raiders coming'),
  objective('ds_objective', 'd_still', arrive(), 'Stillwater · Hester’s own rig'),
  radio('ds_hester', 'd_still', free(4), HESTER[0], HESTER[1], '“This is my rig. It’s got my mother’s name on it. I’m not leaving. So if you’re staying, neither are you.”'),
  hester('ds_hester_won', 'd_still', 'job_last_shift_won', '“Still here, Juno. You, me and the rig. Kellern wanted it empty. They can whistle for it.”', { if: { not: ['job_last_shift_tow'] } }),
  hester('ds_hester_tow', 'd_still', 'job_last_shift_tow', '“The rig’s gone. We’re not. I’ll take that.”'),
  objective('ds_gate', 'd_still', leave(), 'Jump to Kindmere'),

  // 7 · Kindmere (reckoning): a signal that answers; the ring, from Tarik's charts or from Drift memory
  notice('dk_notice', 'd_kindmere', arrive(), 'teal', 'Kindmere Stores', 'Kindmere’s shop, supplies and refit'),
  objective('dk_objective', 'd_kindmere', arrive(), 'Kindmere · refit before the Slow Door'),
  // Tarik's bend (standalone), and what Hester's rig means at the stores
  notice('dk_stores', 'd_kindmere', arrive(3), 'teal', 'Kindmere Stores', 'Hester’s rig is safe · mates’ rates', { if: { has: ['rig_held'] } }),
  objective('dk_gate', 'd_kindmere', leave(), 'Jump to the Slow Door'),
];

// ── Leg 5 · the Breaker Yards: who built it ───────────────────────────────
const YARDS_ROWS: Row[] = [
  // 1 · Cutton (landfall): Calloway asks what gathered on the Slow Door
  notice('yc_notice', 'y_cutton', arrive(), 'teal', 'Cutton', 'Kellern’s shipyards · Custody’s watching'),
  objective('yc_objective', 'y_cutton', arrive(), 'Next: Yard Nine', 'The Breaker · 6 jumps'),
  // Calloway's question at Cutton is cut (story direction plan): her best scene is the Tollgate
  // the cradle crew (standalone): Joss answers
  radio('yc_joss', 'y_cutton', flag('job_cradle_crew_won'), 'Joss Peller', 'miners', '“Everyone’s out, Juno. I counted twice. They locked us in there and called it a safety measure. Thank you. Really.”'),
  radio('yc_joss_fuel', 'y_cutton', flag('job_cradle_crew_fuel'), 'Joss Peller', 'miners', '“You took our supplies and left us locked in. Fine. We’ll remember that, Wayward.”'),
  objective('yc_gate', 'y_cutton', leave(), 'Jump to Yard Nine'),

  // 2 · Yard Nine (hub): Ben Anand and the first work order; Quiet Line 6, the Needle, where Quill joins
  notice('yn_notice', 'y_nine', arrive(), 'teal', 'Yard Nine', 'they built the gate breakers here'),
  objective('yn_objective', 'y_nine', arrive(), 'Find out who built the gate breakers', 'Kellern’s shipyard · refit bay open'),
  main('yn_anand', 'y_nine', { on: 'place', place: 'yn_anand' }, 'story_workorder'),
  // the breaker line: the rest of the orders spill down the chute, and yard security comes for them (content/script/places.ts)
  radio('yn_spill', 'y_nine', flag('frag_workorder'), 'Ben Anand', 'kellern', '“They’ve rumbled me. Security’s chucking the old records out to burn. Every breaker order’s in there, Juno. Grab what you can!”'),
  notice('yn_order1', 'y_nine', { on: 'place', place: 'yn_order1' }, 'teal', 'Work order saved', '1 of 4'),
  notice('yn_security', 'y_nine', { on: 'place', place: 'yn_order1' }, 'red', 'Yard security', 'they want those orders back'),
  { id: 'yn_chase', stop: 'y_nine', on: { on: 'place', place: 'yn_order1' }, do: { chase: true } },
  notice('yn_order2', 'y_nine', { on: 'place', place: 'yn_order2' }, 'teal', 'Work order saved', '2 of 4'),
  notice('yn_order3', 'y_nine', { on: 'place', place: 'yn_order3' }, 'teal', 'Work order saved', '3 of 4'),
  notice('yn_order4', 'y_nine', { on: 'place', place: 'yn_order4' }, 'teal', 'Work order saved', 'all four'),
  radio('yn_all', 'y_nine', { on: 'place', place: 'yn_order4' }, 'Ben Anand', 'kellern', '“That’s the lot! The first five gate breakers, on paper. The government ordered them well before Varo, Juno. They had it all planned.”', { wall: 'orders_all' }),
  // the hub (owner, 19 December 2026): Anand sends her on to Mirren, and the yard's own Sentinel waits by the gate
  radio('yn_after', 'y_nine', after('yn_all', 8), 'Ben Anand', 'kellern', '“Go and see Old Mirren, at her pier. The night they decided it, her mum was in the room, taking notes. If anyone’s got the names, it’s her.”', { until: 'frag_witnesses' }),
  radio('yn_relay_say', 'y_nine', flag('frag_witnesses'), SAM[0], SAM[1], '“Juno! It’s Sam! Guess what? Your Sentinels are passing my calls along. There’s one asleep by your gate. Wake it up, and everybody hears what Ben just gave you.”', { if: { has: ['hubs'] }, until: 'relay_y_nine' }),
  { id: 'yn_relay', stop: 'y_nine', on: relay(), wall: 'relay_y_nine', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'Yard Nine’s gate is open' } }, main: true, urgent: true, if: { has: ['hubs'] } },
  objective('yn_gate', 'y_nine', leave(), 'Jump to Anvil Slip'),

  // 3 · Anvil Slip (work): the Account's Drift cache, which is Drift property
  notice('ya_notice', 'y_anvil', arrive(), 'teal', 'Anvil Slip', 'Kellern’s claim · a wrecked cargo train'),
  objective('ya_objective', 'y_anvil', arrive(), 'Anvil Slip · cases drifting'),
  objective('ya_gate', 'y_anvil', leave(), 'Jump to Keelberth'),

  // 4 · Keelberth (turn): Sam, patched through the relays: Eben and the scarred hulls; the Survey's voice on the wire
  notice('yk_notice', 'y_keel', arrive(), 'teal', 'Keelberth', 'Kellern’s breaking yard'),
  objective('yk_objective', 'y_keel', arrive(), 'Keelberth · Sam, by way of the Sentinels'),
  // Keelberth's relay (spaceways plan, step 6): Sam calls through it; hungry, it drinks her jump fluid as it wakes
  radio('yk_relay_say', 'y_keel', after('yk_objective', 6), SAM[0], SAM[1], '“Juno? It’s Sam. Your Sentinels are passing my calls along. This one’s thirsty. Give it some Cyrite, and I’ll hear you properly.”', { main: true }),
  radio('yk_voice', 'y_keel', flag('relay_y_keel'), 'The Voice', 'unknown', '“WE MADE THE SENTINELS. WE MADE THE BREAKERS. NOBODY TOLD US ONE WAS FOR THE OTHER.”'),
  { id: 'yk_relay', stop: 'y_keel', on: relay(), wall: 'relay_y_keel', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'Sam’s line is clear' } }, main: true, urgent: true },
  objective('yk_gate', 'y_keel', leave(), 'Jump to Torchwall'),

  // 5 · Cradle Gap (breather): the cage, a breaker still holding a knot of motes
  notice('yg_cage', 'y_keel', settle(), 'white', 'Breaker BY9-014', 'there’s something still in there', { wall: 'saw_cage' }),
  notice('yg_pulse', 'y_keel', after('yg_cage', 6), 'white', 'It’s awake', 'it can smell your Cyrite', { if: { full: true } }),

  // 6 · Torchwall (pressure): Marit Voss and the strike; Hester's crossing
  notice('yt_notice', 'y_torch', arrive(), 'amber', 'Torchwall', 'the crews are restless'),
  objective('yt_objective', 'y_torch', arrive(), 'Torchwall · the crews may strike'),
  // the committee argues first (content/script/resistance.ts), then Marit asks
  // the cradle's echo, and Hester's rig
  objective('yt_gate', 'y_torch', leave(), 'Jump to Davit Dock'),

  // 7 · Davit Dock (reckoning): the hulk in the yard; on a hub journey, the Claim Office
  notice('yd_notice', 'y_davit', arrive(), 'teal', 'Kellern Claim Office', 'Yard Nine’s shop, supplies and refit'),
  objective('yd_objective', 'y_davit', arrive(), 'Kellern Claim Office · something in the dock'),
  objective('yd_gate', 'y_davit', leave(), 'Jump to the Breaker'),
];

// ── Leg 6 · the Free Ports: who was in the room ───────────────────────────
const PORTS_ROWS: Row[] = [
  notice('fs_notice', 'f_saltquay', arrive(), 'teal', 'Saltquay', 'the Free Ports · everyone trades'),
  objective('fs_objective', 'f_saltquay', arrive(), 'Next: Duarte Harbour', 'The Tollgate · 6 jumps'),
  objective('fs_gate', 'f_saltquay', leave(), 'Jump to Duarte Harbour'),

  // 2 · Duarte Harbour (hub): Ines Duarte's berth
  notice('fd_notice', 'f_duarte', arrive(), 'teal', 'Duarte Harbour', 'Dust Traders’ harbour · very good manners'),
  objective('fd_objective', 'f_duarte', arrive(), 'Duarte Harbour · a berth, no questions', 'Free port · refit bay open'),
  objective('fd_gate', 'f_duarte', leave(), 'Jump to Penny Cross'),

  // 3 · Penny Cross (work): the Survey's tell, confirmed: it answers a full tank
  notice('fp_notice', 'f_penny', arrive(), 'teal', 'Penny Cross', 'gang territory'),
  objective('fp_objective', 'f_penny', arrive(), 'Penny Cross · something follows a full hold'),
  analyst('fp_survey', 'f_penny', 'job_something_dark_won', '“Survey Office. I’ve checked it ten times now. The Thren only come when there’s Cyrite about. Every time. Nobody here wants to talk about what that means.”', { wall: 'clue_cyrite' }),
  notice('fp_wall', 'f_penny', after('fp_survey'), 'teal', 'New evidence', 'Cyrite brings them'),
  // Pike's dead drop moved here from Kessler's Wreck, whose two story cards leave no room for a job (owner, 6 November 2026)
  objective('fp_gate', 'f_penny', leave(), 'Jump to Mirren’s Pier'),

  // 4 · Mirren's Pier (turn): Old Mirren and the Forty
  notice('fm_notice', 'f_mirren', arrive(), 'teal', 'Mirren’s Pier', 'one old lady, one little boat'),
  objective('fm_objective', 'f_mirren', arrive(), 'Mirren’s Pier · forty names in a biscuit tin'),
  main('fm_mirren', 'f_mirren', { on: 'place', place: 'fm_mirren' }, 'story_witnesses'),
  notice('fm_names', 'f_mirren', flag('forty_held'), 'teal', 'New evidence', 'forty names · and one is Ada’s'),
  // drawing the pickets off (standalone): the Guild gunship answers
  radio('fm_gun', 'f_mirren', flag('job_be_bait_won'), 'Dust Trader gunship', 'guild', '“That’s three down. The pier’s clear. The Dust Traders owe you one.”'),
  radio('fm_gun_warn', 'f_mirren', flag('job_be_bait_warn'), 'Dust Trader gunship', 'guild', '“You tipped them off. We saw. I’d be careful where you park, if I were you.”'),
  // the pier's relay (spaceways plan, step 6): refused; Mirren asks her to leave it dark as she comes to it
  card('fm_dark', 'f_mirren', { on: 'near', site: 'mast', within: 150 }, 'story_mirren_relay', { main: true }),
  { id: 'fm_relay', stop: 'f_mirren', on: relay(), wall: 'relay_f_mirren', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'the pier’s on the map now' } }, main: true, urgent: true, if: { not: ['relay_dark_f_mirren'] } },
  objective('fm_gate', 'f_mirren', leave(), 'Jump to Gilt Market'),

  // 6 · Gilt Market (pressure): Thane's hearing, Ines's price, Corin Ashe if he was exposed or used; Quiet Line 7
  notice('fg_notice', 'f_gilt', arrive(), 'amber', 'Gilt Market', 'a gang market · everyone’s selling'),
  objective('fg_objective', 'f_gilt', arrive(), 'Gilt Market · everyone wants a copy'),
  // Ines's offer is optional (not a main beat): the hearing is Gilt Market's main card
  // Val's reckoning is cut (story direction plan): her story ends at the Scrapgate
  objective('fg_gate', 'f_gilt', leave(), 'Jump to Ninehaven'),

  // 7 · Ninehaven (reckoning): the Voice on the approach: Ada's note 1, back in static; then "We kept the keys"
  notice('fn_notice', 'f_nine', arrive(), 'teal', 'Ninehaven', 'free port · before the Tollgate'),
  objective('fn_objective', 'f_nine', arrive(), 'Ninehaven · refit before the Tollgate'),
  radio('fn_static', 'f_nine', free(8), 'Static', 'unknown', '“…if the Sentinels still know my name…”'),
  main('fn_voice', 'f_nine', { on: 'place', place: 'fn_relay' }, 'story_voice'),
  objective('fn_gate', 'f_nine', leave(), 'Jump to the Tollgate'),
];

// ── Leg 7 · the Hollows: what it was for ──────────────────────────────────
const HOLLOWS_ROWS: Row[] = [
  notice('ha_notice', 'h_ashdeep', arrive(), 'teal', 'Ashdeep', 'the Hollows · nobody lives here'),
  notice('ha_act', 'h_ashdeep', arrive(6), 'white', 'Act III', 'what’s the file worth?'),
  objective('ha_objective', 'h_ashdeep', arrive(), 'Next: Hollowforge', 'The Seam · 6 jumps'),
  // the black-hole job is cut (story direction plan): its reading folds into the Thren story here
  radio('ha_reading', 'h_ashdeep', free(20), ANALYST[0], ANALYST[1], '“Survey Office. Thren attacks have gone up every year since the Sentinels went quiet. They knew that would happen. It’s in the file they buried.”'),
  // the reversal's cost in the world (content/script/arrivals.ts tg_escort): what is left of the ore train that went on alone
  notice('ha_train_seen', 'h_ashdeep', free(40), 'white', 'Ore train Kestrel', 'in bits · no escort', { if: { has: ['escorts_barred'] } }),
  radio('ha_train', 'h_ashdeep', after('ha_train_seen', 5), 'Ore train Kestrel · a survivor', 'miners', '“Twenty-five years we had an escort. Your Sentinels sent it home. ‘No warships,’ they said. You tell them what turned up instead.”', { if: { has: ['escorts_barred'] } }),
  objective('ha_gate', 'h_ashdeep', leave(), 'Jump to Hollowforge'),

  // 2 · Hollowforge (hub): the Thren's pattern, which only changes as she moves
  notice('hf_notice', 'h_forge', arrive(), 'teal', 'Hollowforge', 'the old Sentinel factory · still running'),
  objective('hf_objective', 'h_forge', arrive(), 'Hollowforge · something on the scope'),
  notice('hf_scope', 'h_forge', free(6), 'white', 'Strange pattern', 'it changes when you move', { wall: 'saw_thren' }),
  main('hf_thren', 'h_forge', { on: 'place', place: 'hf_pattern' }, 'story_thren'),
  // the foundry's relay (spaceways plan, step 6): loud, the Thren follow its noise; woken fast and fought, or drifting and quiet
  radio('hf_relay_say', 'h_forge', after('hf_objective', 8), ADA, 'core', '“This Sentinel sings when it wakes up, Juno. Lovely voice. But the Thren’ll hear it. Go slow, and I’ll keep it quiet.”', { main: true, until: 'relay_h_forge' }),
  { id: 'hf_relay', stop: 'h_forge', on: relay(), wall: 'relay_h_forge', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'the factory’s gate is open' } }, main: true, urgent: true },
  // on a hub journey Ashdeep is folded in: what is left of the ore train drifts between Palecairn and the gate, and she flies past it
  // (content/hubs.ts hf_kestrel; the midpoint's cost, content/script/arrivals.ts tg_escort). ADA-1 names it, someone aboard answers, and
  // ADA-1 has the last word. It was a notice and a voice from nowhere until 25 December 2026
  radio('hf_kestrel', 'h_forge', flag('sight_hf_kestrel'), ADA, 'core', '“That’s the Kestrel, Juno. The ore train Calloway told us about. One of the carriages has still got air in it.”', { if: { has: ['hubs', 'escorts_barred'] }, cue: true }),
  radio('hf_train', 'h_forge', after('hf_kestrel', 2), 'Ore train Kestrel · a survivor', 'miners', '“Twenty-five years we had an escort. Your Sentinels sent it home. ‘No warships,’ they said. You tell them what turned up instead.”'),
  radio('hf_core_cost', 'h_forge', after('hf_train', 2), ADA, 'core', '“No warships means no warships. Even one that’s guarding somebody. The Promise was never kind, Juno. It was fair. It’s not the same thing.”'),
  // the pattern's card done, ADA-1 points her at Palecairn, where the gate's second need waits: at once, or she is there before the line is
  radio('hf_cairn', 'h_forge', after('hf_thren', 1), ADA, 'core', '“See that dead Sentinel, over at Palecairn? Something on it’s still talking. Two somethings. I think we should go and say hello.”', { if: { has: ['hubs'] }, until: 'voices_heard' }),
  objective('hf_gate', 'h_forge', leave(), 'Jump to Coldvault'),

  // 3 · Coldvault (work): Kellern's tug comes for the registry (the Account's last step)
  notice('hv_notice', 'h_vault', arrive(), 'teal', 'Coldvault', 'where the factory dumps its scrap'),
  objective('hv_objective', 'h_vault', arrive(), 'Coldvault · the middle of the ring is close'),
  radio('hv_key', 'h_vault', flag('job_recovery_order_won'), ACCOUNTS[0], ACCOUNTS[1], '“You have our key. Keep it. We still have your file.”', { if: { not: ['job_recovery_order_pay'] } }),
  radio('hv_paid', 'h_vault', flag('job_recovery_order_pay'), ACCOUNTS[0], ACCOUNTS[1], '“Paid in full. Kellern Recovery thanks you for your business.”'),
  radio('hv_lost', 'h_vault', flag('job_recovery_order_lost'), ACCOUNTS[0], ACCOUNTS[1], '“We’re still coming for that ship, Ms Aster. Next time we’ll bring a bigger tug.”'),
  objective('hv_gate', 'h_vault', leave(), 'Jump to Palecairn'),

  // 4 · Palecairn (turn): Echo or Sable
  notice('hc_notice', 'h_cairn', arrive(), 'teal', 'Palecairn', 'a dead Sentinel · one small ship'),
  objective('hc_objective', 'h_cairn', arrive(), 'Palecairn · two voices want a favour'),
  // (its wall is the Hollows hub's second need: the gate waits until she has heard them, whatever she answers)
  main('hc_echo', 'h_cairn', free(12), 'story_echo_sable', { wall: 'voices_heard' }),
  objective('hc_gate', 'h_cairn', leave(), 'Jump to Ghostcinder'),

  // 6 · Ghostcinder (pressure): the swarm lane; machines letting swarms through the gates
  notice('hg_notice', 'h_cinder', arrive(), 'red', 'Ghostcinder', 'the Thren’s gate · hundreds of them'),
  objective('hg_objective', 'h_cinder', arrive(), 'Ghostcinder · the Thren’s gate'),
  objective('hg_gate', 'h_cinder', leave(), 'Jump to Gaunt Watch'),

  // 7 · Gaunt Watch (reckoning): Noor Haddad, the Survey buyer, who holds the third key
  notice('hw_notice', 'h_gaunt', arrive(), 'teal', 'Gaunt Watch', 'the Governor’s ship · no guns showing'),
  objective('hw_objective', 'h_gaunt', arrive(), 'Gaunt Watch · somebody who works for the Governor'),
  // the Survey's last step: Noor calls if she worked for it, the card opens "The Survey analyst. That was me."
  main('hw_noor', 'h_gaunt', free(12), 'story_aide', { if: { has: ['thread_survey_1'] } }),
  objective('hw_gate', 'h_gaunt', leave(), 'Jump to the Seam'),
];

// ── Leg 8 · the Last Lanes: what you do with it ───────────────────────────
const LAST_ROWS: Row[] = [
  notice('ll_notice', 'l_lastlight', arrive(), 'teal', 'Lastlight', 'the last gate’s just ahead'),
  objective('ll_objective', 'l_lastlight', arrive(), 'Next: The Last Toll', 'The Threshold · 7 jumps'),
  // the last relay before the Threshold (spaceways plan, step 6): every relay she woke answers it, and it wakes the faster for each
  radio('ll_relay_say', 'l_lastlight', after('ll_objective', 8), SAM[0], SAM[1], '“They’re all listening, Juno, right back to Maud. Wake this one, and they’ll all push with you.”', { main: true }),
  { id: 'll_relay', stop: 'l_lastlight', on: relay(), wall: 'relay_l_lastlight', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'the way’s open · last gate next' } }, main: true, urgent: true },
  objective('ll_gate', 'l_lastlight', leave(), 'Jump to the Last Toll'),

  // 2 · the Last Toll (hub): Oren Lisle's toll
  notice('lt_notice', 'l_toll', arrive(), 'teal', 'The Last Toll', 'a toll booth · one light on'),
  objective('lt_objective', 'l_toll', arrive(), 'The Last Toll · where every road ends'),
  // Sam was taken at the Seam (content/legs.ts seam_sam): Calloway says where he is as she comes in. ADA-1 tells Juno about the contract, and
  // asks what she is to her, on the way from the first light to the second, once Oren has asked Juno who she is. Both were the Seam's until
  // 25 December 2026, where there was no room to hear them
  radio('se_held', 'l_toll', arrive(5), 'Governor Idris Calloway', 'calloway', '“Your friend Sam Okoro is aboard my ship, the Patience. He’s safe, and he’s been fed. He stays with me until the last gate. Come and talk.”', { main: true, if: { has: ['sam_taken'], not: ['sam_freed'] } }),
  main('se_implant', 'l_toll', after('lg_oren', 20), 'story_implant', { if: { not: ['implant_kept', 'implant_rewritten', 'implant_burned'] } }),
  // on a hub journey Lastlight is folded in: its chorus Sentinel is the Toll's own. ADA-1 says so when the third light is answered (Sam is
  // aboard the Patience by now), or Hester if she was let rest
  core('lt_relay_say', 'l_toll', flag('light_3'), '“They’re all listening, Juno, right back to Maud. Wake the one by the Toll, and they’ll all push with you.”', { if: { has: ['hubs'], not: [RESTING] }, until: 'relay_l_toll' }),
  hester('lt_relay_hester', 'l_toll', 'light_3', '“It’s Hester. Every Sentinel you’ve woken is on this channel, right back to the first one. Wake the one by the Toll, and they’ll all push with you.”', { if: { has: ['hubs', RESTING] }, until: 'relay_l_toll' }),
  // between the second light and the third: what Ada was afraid of, now the First Sentinel is close (it was said at the Seam, over her note)
  core('se_core_note', 'l_toll', after('ld_oren', 8), '“Ada was scared of what the First Sentinel would ask her. I’m not. I think we’ve got an answer for it.”', { if: { not: [RESTING] }, stale: CORE_STALE }),
  // the last two jobs (moved here from Yard Nine, 25 December 2026): each can cost her someone at the Threshold (sim/evidence.ts line_stands, drift_stands)
  pike('lt_pike_won', 'l_toll', 'job_dead_drop_won', '“You’ve got them? Nice one. Read them out when you’re through, Wayward. Every name.”'),
  pike('lt_pike_lost', 'l_toll', 'job_dead_drop_lost', '“Then somebody’s talked, and Custody’s got the list. Get through that gate anyway.”'),
  pike('lt_pike_sold', 'l_toll', 'job_dead_drop_tell', '“You sold us out. Right. You can do the last bit on your own, then.”'),
  radio('lt_wren', 'l_toll', flag('job_drift_cache_won'), 'Wren Saffi', 'miners', '“Those cases were ours, Juno. Ma says you’re not one of us any more.”', { if: { has: ['pact_drift'] } }),
  { id: 'lt_relay', stop: 'l_toll', on: relay(), wall: 'relay_l_toll', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'the way’s open · last gate next' } }, main: true, urgent: true, if: { has: ['hubs'] } },
  // every Sentinel is on the channel now, and Winnie has the answer to the clue she and Ada never finished (Ada's memory 1: content/story.ts).
  // She is always awake: nobody can force the Narrows. ADA-1's word on the noise follows hers (script/core.ts ll_core_chorus)
  radio('lt_winnie', 'l_toll', after('lt_relay', 4), sentinelFrom('narrows'), 'sentinel', '“It’s Winnie, at the Narrows. I finally got Ada’s last clue. Seven letters: ‘You give it, then you keep it.’ Promise. I wish I could tell her.”'),
  objective('lt_gate', 'l_toll', leave(), 'Jump to Thin Gap'),

  // 3, 4, 5 · Oren's three questions, one at each light
  notice('lg_notice', 'l_gap', arrive(), 'teal', 'Thin Gap', 'Oren’s first light'),
  objective('lg_objective', 'l_gap', arrive(), 'Thin Gap · the first question'),
  // (each answer sets its light's flag, the Last Lanes hub's need, so the marker stays at the light until she has answered; the second
  // and third wait for the one before, so the questions keep their order)
  main('lg_oren', 'l_gap', free(10), 'story_oren_who'),
  objective('lg_gate', 'l_gap', leave(), 'Jump to Dimrim'),
  notice('ld_notice', 'l_dimrim', arrive(), 'teal', 'Dimrim', 'Oren’s second light'),
  objective('ld_objective', 'l_dimrim', arrive(), 'Dimrim · the second question'),
  main('ld_oren', 'l_dimrim', free(10), 'story_oren_cost', { if: { has: ['light_1'] } }),
  objective('ld_gate', 'l_dimrim', leave(), 'Jump to Lone Step'),
  ...rest('ls', 'l_step', 'Lone Step', 'The Threshold · 3 jumps'),
  main('ls_oren', 'l_step', free(10), 'story_oren_why', { if: { has: ['light_2'] } }),
  objective('ls_gate', 'l_step', leave(), 'Jump to Dusk Mark'),

  // 6 · Dusk Mark (pressure): instruments disagree; Ashgrove signals through, or flies with the Offices' fleet; her last offer
  notice('lk_notice', 'l_dusk', arrive(), 'amber', 'Dusk Mark', 'one jump from the end'),
  objective('lk_objective', 'l_dusk', arrive(), 'Dusk Mark · the scope’s gone funny'),
  radio('lk_ash', 'l_dusk', free(12), 'Inspector Ashgrove', 'custody', '“Afternoon. You’ve never once shot at my people. I noticed that. I’ve put it in writing. Off you go.”', { if: { has: ['ashgrove_met'], not: ['ashgrove_crossed'] }, wall: 'ashgrove_clean' }),
  radio('lk_ash_fleet', 'l_dusk', free(12), 'Inspector Ashgrove', 'custody', '“Ashgrove here, and I’ve brought friends. Nothing personal. I did say I’d remember that ship.”', { if: { has: ['ashgrove_crossed'] }, wall: 'ashgrove_fleet' }),
  card('lk_stop', 'l_dusk', free(45), 'offer_stop'),
  objective('lk_gate', 'l_dusk', leave(), 'Jump to Wane Rest'),

  // 7 · Wane Rest (reckoning): beyond the ring they are gathering (content/script/threshold.ts)
  notice('lw_notice', 'l_wane', arrive(), 'teal', 'Wane Rest', 'last stop · the last gate’s ahead'),
  objective('lw_objective', 'l_wane', arrive(), 'Wane Rest · the last gate’s ahead'),
  // the gathering is the Threshold scene's now (content/script/threshold.ts)
];

export const LEG_ROWS: Row[] = [...MARCHES_ROWS, ...BELT_ROWS, ...DEEP_ROWS, ...YARDS_ROWS, ...PORTS_ROWS, ...HOLLOWS_ROWS, ...LAST_ROWS];
