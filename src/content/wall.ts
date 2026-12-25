import { FRAGMENTS_ALL } from './story';

// ── the Wall ──────────────────────────────────────────────────────────────
// What the archive has put together so far, as the player reads it: each
// fragment of the Severance file and each supporting clue says what it
// proves, what it does not prove yet, and where to look next. The rows are
// read off flags the story already sets (`frag_*`, `clue_*`); the Wall adds
// no state of its own (sim/wall.ts). docs/archive/STORY_BIBLE.md §8 and §9 say why
// each row is worded as it is.
//
// `at` is the region the row belongs to on the eight-region chart, -1 for
// Cerro. `short` marks the rows the three-region chart plays too.

type Certainty = 'fact' | 'inference';

export interface WallItem {
  flag: string;
  kind: 'fragment' | 'clue';
  name: string;
  certainty: Certainty;
  /** The region it comes in (eight-region chart; -1 is Cerro). */
  at: number;
  /** One line: what it proves. */
  proves: string;
  /** One line: what it does not prove yet. */
  not: string;
  /** For the curious: a little more. Never the only place a fact lives. */
  detail: string;
  /** The question it answers, shown while it is missing. */
  ask: string;
  /** Where to look next, once it is found. */
  lead: string;
  /** On the three-region chart too. */
  short?: boolean;
  /** The Continuance's own line it answers (content/script/broadcasts.ts), shown as "They say". */
  says?: string;
  /** Other rows it ties to: once both are found, the Wall says so. */
  links?: string[];
}

type Row = Omit<WallItem, 'kind' | 'name'> & { name?: string };

const fragment = (r: Row): WallItem => {
  const f = FRAGMENTS_ALL.find((x) => x.flag === r.flag);
  if (!f) throw new Error(`no fragment ${r.flag}`);
  return { kind: 'fragment', ...r, name: f.name };
};
const clue = (r: Row & { name: string }): WallItem => ({ kind: 'clue', ...r });

/** In the order the story finds them. */
export const WALL: WallItem[] = [
  clue({
    // ADA-1 (sentient-ship plan, owner 2026-11-27): the "archive" is the ship's own Warden core, awake since Ned's reboot
    flag: 'archive_woke', name: 'ADA-1, the Warden core', certainty: 'fact', at: -1, short: true,
    proves: 'Ada Aster’s tender has a mind, and it holds her key.',
    not: 'What Ada did, or why.',
    detail: 'ADA-1 flew this hull with Ada from the night the gates closed until Ada died. Kellern took it as salvage and shut her in for five years. Ned’s reboot gave her the ship back.',
    ask: 'What does she remember?',
    lead: 'Reactivate the Sentinels. Each one gives a memory back.',
  }),
  clue({
    flag: 'clue_archive_log', name: 'The Warden Line log', certainty: 'fact', at: -1, short: true,
    proves: 'ADA-1 came back when Kellern’s lock came off. She put this hull on your contract herself.',
    not: 'What she needs you for.',
    detail: 'Tenders take their Warden’s call sign: ADA-1 is A. Aster, Gate Warden. The keys work in any hand.',
    ask: 'Why this hull?',
    lead: 'Ada Aster wanted this found. Learn who remembers her.',
  }),
  clue({
    flag: 'clue_reserves', name: 'Varo’s last warning', certainty: 'fact', at: -1, short: true,
    proves: 'The Varo Cascade was no failure. Its Sentinel saw the swarm coming and was ordered silent.',
    not: 'Who gave the order, or why the swarm came to Varo at all.',
    detail: 'The first Sentinel ADA-1 woke still held Varo’s last broadcast: a swarm warning, and the Continuance order that blocked it, from the same hour.',
    ask: 'Did the gate mind fail at Varo?',
    lead: 'Someone in the Reach heard the order given, and Kellern keeps its books there.',
  }),
  fragment({
    flag: 'frag_order', certainty: 'fact', at: 0, short: true,
    proves: 'The gates were shut by signed order, not by failure.',
    not: 'Who signed it, or why.',
    detail: 'A Sentinel operator remembers the order arriving with a core seal, and the instruction to stop answering calls.',
    ask: 'Who shut the gates, and on whose word?',
    lead: 'Find out who signed it. Kellern’s books may say.',
  }),
  clue({
    flag: 'clue_order_sig', name: 'The closing order, signed L. C.', certainty: 'fact', at: 0,
    proves: 'The order to close the outer Sentinels was written and signed, by someone marked L. C.',
    not: 'Who L. C. is.',
    detail: 'Order of Continuity 1: the emergency protocol loaded into every outer Sentinel, the Wardens to surrender their keys, each lockdown recorded as a Varo safety measure.',
    ask: 'Who signed the closing order?',
    lead: 'Kellern’s books may carry the same initials.',
  }),
  clue({
    flag: 'clue_ghost', name: 'Thren, close to the lanes', certainty: 'fact', at: 0,
    proves: 'Thren are drifting in the Reach, inside the lanes. They used to stay far out past them.',
    not: 'What has drawn them in.',
    detail: 'Three of them, a far shimmer off the Sentinel by Halden’s gate, going nowhere. The rock round here is scored with their cuts.',
    ask: 'What brings the Thren in so close?',
    lead: 'They hunt moving Cyrite. See who is moving it.',
  }),
  clue({
    flag: 'clue_relay_answered', name: 'The Narrows Sentinel answered Ada’s key', certainty: 'fact', at: 0,
    proves: 'The Narrows Sentinel still answers Ada’s key, and it named the hull that carried it, on every band.',
    not: 'Who was listening, or how many.',
    detail: 'The mast lit section by section when the key reached it. The Warden channel opened and announced both.',
    ask: 'Who knows the archive is aboard?',
    lead: 'Anyone listening on the Warden channel. Keep moving.',
  }),
  clue({
    flag: 'warden_note_1', name: 'Ada’s memory 1 of 8', certainty: 'fact', at: 0,
    proves: 'Ada Aster switched the Narrows off on order, kept the key, and left seven more Sentinels that know her name.',
    not: 'What she saw at the other Sentinels.',
    detail: 'Left in the Narrows Sentinel for whoever the Sentinels let through. It ends: find the Drift, they never stopped moving.',
    ask: 'What did Ada leave on the road?',
    lead: 'Find the Drift.',
  }),
  clue({
    flag: 'ada_named', name: 'Ada Aster', certainty: 'fact', at: 0,
    proves: 'The archive’s writer was Ada Aster, a Gate Warden on the Narrows watch.',
    not: 'What she saw there, or why she left the Sentinel listening.',
    detail: 'A retired Warden knew Ada’s tender by its lamps, and its core by its arguing. Juno’s family were only ever told Ada was lost in service.',
    ask: 'Who wrote the archive?',
    lead: 'Go to the Narrows. Ada left it listening.',
  }),
  fragment({
    flag: 'frag_ledger', certainty: 'fact', at: 0, short: true,
    proves: 'The outer systems’ Krail never reached them. The books show it moved to core stores and private accounts.',
    not: 'Who ordered the gates closed, or what the Thren have to do with it.',
    detail: 'Every shipment the Scatter was refused is entered twice: once as scarce, once as stored.',
    ask: 'Where did the outer systems’ Krail go?',
    lead: 'The Marches lost ships that night. Their manifests may say where they went.',
  }),
  clue({
    flag: 'clue_sig_reach', name: 'Initials on the authorisation', certainty: 'inference', at: 0,
    proves: 'The ledger’s releases are all authorised by someone marked L. C.',
    not: 'Who L. C. is.',
    detail: 'Two initials and a core seal, on every release. The same hand each time.',
    ask: 'Who is L. C.?',
    lead: 'A work order in the Breaker Yards may carry the same hand.',
  }),
  clue({
    flag: 'rec_closing', name: 'The closing log · the Narrows', certainty: 'fact', at: 0,
    proves: 'The Narrows was powered down by hand, from the watch, on the night of the Severance.',
    not: 'Who gave the order that night.',
    detail: 'A Warden network log, given back by ADA-1. One line: Sentinel powered down manually, watch officer A. Aster.',
    ask: 'How did the Narrows go dark?',
    lead: 'The Rift Sentinel keeps the next log.',
  }),
  fragment({
    flag: 'frag_manifests', certainty: 'fact', at: 1, short: true,
    proves: 'Ships “lost” in the blackout were redirected or scuttled on purpose.',
    not: 'Who gave the orders, or why.',
    detail: 'Dozens of hulls were routed to gates already announced closed.',
    ask: 'What happened to the ships lost that night?',
    lead: 'A Warden’s wreck may hold the last call from the night. Try the Salvage Belt.',
  }),
  clue({
    flag: 'rec_turnaway', name: 'The turn-away log · the Rift', certainty: 'fact', at: 1,
    proves: 'Twenty-three ships were turned back from the Narrows that night, each logged by hull and souls aboard.',
    not: 'Where they went after.',
    detail: 'Given back by ADA-1 from the Rift Sentinel. Every entry ends the same way: refused, no reason given.',
    ask: 'Who was shut out?',
    lead: 'The Belt’s wrecks carry the names.',
  }),
  fragment({
    flag: 'frag_blackbox', certainty: 'fact', at: 2,
    proves: 'Ada Aster’s Warden ship recorded the night, and she meant the archive for her family.',
    not: 'Her whole reason.',
    detail: 'Her last call names the Sentinel and the order, and something she would not describe on an open line.',
    ask: 'What did Ada Aster see that night?',
    lead: 'Old charts should show how the gates were closed. Look in the Drift Deep.',
  }),
  clue({
    flag: 'rec_keys', name: 'The key transfer record · the Scrapgate', certainty: 'fact', at: 2,
    proves: 'Eight Warden keys were surrendered to Ada, and copied into her tender’s core the same night.',
    not: 'Where the originals are now.',
    detail: 'Given back by ADA-1. The transfer is logged to A. Aster. A second write, never logged, went to the tender’s core.',
    ask: 'How does the Wayward carry Ada’s keys?',
    lead: 'Ask the Drift where the closures run.',
  }),
  fragment({
    flag: 'frag_charts', certainty: 'inference', at: 3,
    proves: 'The closed gates make a ring round the core. It is a fence, and the Scatter is on the wrong side of it.',
    not: 'Who drew it.',
    detail: 'Twenty-five years of Ossie Raine’s marks, and Ada’s own chart. Every closed gate sits on the same curve.',
    ask: 'What pattern did the closures follow?',
    lead: 'Someone built the machines that closed the gates. The Breaker Yards filed everything.',
  }),
  clue({
    flag: 'clue_agent', name: 'An Office agent aboard', certainty: 'fact', at: 3,
    proves: 'The Offices of Peace ride the unregistered routes too, and watch who moves.',
    not: 'What they have already reported.',
    detail: 'The Quiet Ferry carries people no one asks about. One of them was writing it all down.',
    ask: 'Who else rides the quiet routes?',
    lead: 'The Breaker Yards are where the Custody takes its own ships apart.',
  }),
  clue({
    flag: 'clue_survey', name: 'The sealed Survey reports', certainty: 'fact', at: 3,
    proves: 'The Survey’s own records show Thren attacks rising every year since the Sentinels went quiet. Every report is sealed.',
    not: 'What the Thren are, and what draws them to the gates.',
    detail: 'An analyst at Lantern Mile, off the record. The Survey knows mining drives the Thren, and buries it.',
    ask: 'What does the Survey know about the Thren?',
    lead: 'Use the Sentinel chart to find the Threshold.',
    says: 'The Survey Office finds no link to extraction.',
    links: ['frag_charts', 'clue_cyrite'],
  }),
  clue({
    flag: 'rec_ring', name: 'The Covenant · the Slow Door', certainty: 'fact', at: 3,
    proves: 'Every Sentinel was built to enforce three rules: peaceful ships can pass, armed warships cannot, and no people can be cut off from the rest.',
    not: 'Who broke those rules?',
    detail: 'Given back by ADA-1 from the Slow Door Sentinel. The chart is dated a year before the night the gates closed.',
    ask: 'Was the ring planned?',
    lead: 'Find who built the gate breakers. The yards remember.',
  }),
  fragment({
    flag: 'frag_workorder', certainty: 'fact', at: 4,
    proves: 'The Continuance ordered thirty-one gate breakers built at Yard Nine. The order has a date, a budget and a seal.',
    not: 'Whose name the seal stands for in full.',
    detail: 'Every breaker built has a work order. This is the first, in the Continuance’s own hand.',
    ask: 'Who built the machines that closed the gates?',
    lead: 'The names of those in the room may be kept in the Free Ports.',
  }),
  clue({
    flag: 'clue_sig_yards', name: 'The Governor’s cipher', certainty: 'inference', at: 4,
    proves: 'The work order’s seal is a Governor’s cipher, the same hand as the ledger’s L. C.',
    not: 'Which Governor, or their full name.',
    detail: 'The cipher is partial. The family mark is there; the name is not.',
    ask: 'Whose cipher is this?',
    lead: 'The full signature may sit in the minutes of the room. Find the Forty.',
  }),
  clue({
    flag: 'clue_scarred', name: 'Thren-scarred hulls', certainty: 'fact', at: 4,
    proves: 'Hulls under restriction at the yards carry scars no human weapon makes.',
    not: 'What made them, or when.',
    detail: 'Claw-cut plate and cored frames, stacked in the breaking berths under the Custody’s seals.',
    ask: 'What scarred these hulls?',
    lead: 'Something besides the Continuance was in this. Ask who was in the room.',
  }),
  clue({
    flag: 'rec_readings', name: 'The Warden training log · the Breaker', certainty: 'fact', at: 4,
    proves: 'Ada Aster taught the Wardens to load the emergency protocol.',
    not: 'Did she know what the protocol would let through?',
    detail: 'Given back by ADA-1. A second check is logged under the tender’s core. The sums hold.',
    ask: 'Whose readings closed the gates?',
    lead: 'Find the room. The free ports kept the names.',
  }),
  fragment({
    flag: 'frag_witnesses', certainty: 'fact', at: 5,
    proves: 'Forty people were in the room when the order was read, and kept quiet.',
    not: 'That each took a bargain, or that their heirs are guilty.',
    detail: 'Scatter leaders are on the list beside core officials. Some got Krail rights, contracts or safety. Ancestry is not guilt.',
    ask: 'Who was in the room, and what did they accept?',
    lead: 'Find the full signature in the minutes, then see what the keys guard.',
  }),
  clue({
    flag: 'clue_sig_ports', name: 'Lucan Calloway’s signature', certainty: 'fact', at: 5,
    proves: 'The minutes carry the full signature: Lucan Calloway, Chair of the Emergency Authority.',
    not: 'What his daughter knows. It is not Ada’s recording.',
    detail: 'The same hand as the ledger’s L. C. and the yard’s cipher. Idris Calloway’s father signed the Severance order.',
    ask: 'Whose hand signed the order?',
    lead: 'She will want to know. Decide who hears it first.',
  }),
  clue({
    flag: 'rec_minutes', name: 'The minutes · the Tollgate', certainty: 'fact', at: 5,
    proves: 'Forty were present when the order was read, and the minutes record no objection.',
    not: 'Why nobody spoke.',
    detail: 'Given back by ADA-1 from the Tollgate Sentinel. Two Wardens are listed. Neither is minuted as saying anything.',
    ask: 'What does the record of the room say?',
    lead: 'Go where the gates began. Ask what’s waiting there.',
  }),
  fragment({
    flag: 'frag_keys', certainty: 'fact', at: 6, short: true,
    proves: 'The Voice helped build the Sentinels’ minds. It still remembers their original instructions.',
    not: 'What it knows, and whether it will tell you.',
    detail: '“We kept the keys. We were told to.” The Voice has held them for twenty-five years.',
    ask: 'Who holds the keys, and what are they guarding?',
    lead: 'Ask what the keys can wake.',
  }),
  clue({
    flag: 'clue_cyrite', name: 'Cyrite draws the Thren', certainty: 'fact', at: 6,
    proves: 'The Thren follow moving Cyrite. We mine it to power the gates, and they follow it. With the Sentinels quiet, no one warns ships when a swarm is near.',
    not: 'Whether the Thren can be stopped.',
    detail: 'The threat was real. The Continuance used it, hid who chose, and left whole worlds outside.',
    ask: 'What does Cyrite have to do with it?',
    lead: 'The Threshold waits. Decide what the file is for.',
  }),
  clue({
    flag: 'rec_sealed', name: 'The Survey’s sealed readings · the Seam', certainty: 'fact', at: 6,
    proves: 'The Survey’s own reports show more settlements lost after the Sentinels went quiet. The Office sealed the reports.',
    not: 'Who ordered the reports sealed?',
    detail: 'Given back by ADA-1 from the Seam Sentinel. The page was in Ada’s readings. Nobody in the room asked for it.',
    ask: 'What did the Survey know about the Thren?',
    lead: 'The Threshold. The First Sentinel.',
  }),
];

export const WALL_BY_FLAG: Record<string, WallItem> = Object.fromEntries(WALL.map((w) => [w.flag, w]));
