import type { Row } from '../../sim/script';
import { SAM, after, flag, notice, radio } from './kit';

// ── spreading the truth (owner, 29 November 2026) ────────────────────────
// The road is about three things: open the gates, learn why they were shut,
// and carry the truth further. Each of Ada's memories goes out down every
// relay Juno has woken, and someone she met on the road hears it.

const sent = (p: string, stop: string, n: number, on: Row['on'] = flag(`warden_note_${n}`)): Row => notice(`${p}_sent`, stop, on, 'teal', 'Memory broadcast', 'every woken Sentinel carries it');
const spread = (p: string, stop: string, n: number, who: string, caller: string, text: string): Row[] => [
  sent(p, stop, n),
  radio(`${p}_heard`, stop, after(`${p}_sent`, 8), who, caller, text),
];

export const TRUTH_ROWS: Row[] = [
  // the Narrows already has its voices (Ashgrove, Calloway, Sam's goodbye): the memory goes out after Ashgrove, and nobody answers yet
  sent('nr', 'narrows', 1, after('nr_ashgrove', 2)),
  ...spread('ri', 'rift', 2, 'Ma Saffi', 'miners', '“Twenty-three ships. The Long Walk has read those names for twenty-five years, Juno. Now the whole Marches can hear them.”'),
  ...spread('sg', 'scrapgate', 3, 'Dov Kessler', 'miners', '“Every hull in the Belt just heard Ada’s voice, Juno. Half of them never knew she kept the keys. Now they do.”'),
  ...spread('sd', 'slowdoor', 4, 'Hester Vane', 'miners', '“The Sentinels were meant to keep us safe. The government changed their orders and sent warships through. People on my rigs know that now, Juno. Nobody’s going back to work quietly.”'),
  ...spread('br', 'breaker', 5, 'Ben Anand', 'kellern', '“They built the gunships that came through the gates, Juno. My father welded those hulls. The whole yard knew what they were for.”'),
  ...spread('tg', 'tollgate', 6, 'Old Mirren', 'guild', '“Forty names, and now everyone knows who signed. The free ports are reading my list out at every dock, Juno.”'),
  ...spread('se', 'seam', 7, 'Sam Okoro', 'miners', '“Juno, it’s Sam. Your Sentinels carried that all the way back to Cerro. Everyone here heard it. Nobody believes the Varo story any more.”'),
  // the low point (owner, 19 December 2026): the truth reached Cerro, and so did Custody. Sam is taken for the code he gave her,
  // and held aboard the Patience until the Threshold (sim/calloway.ts finaleCard; freed there, content/script/threshold.ts)
  radio('se_taken', 'seam', after('se_heard', 10), SAM[0], SAM[1], '“Juno, there’s a Custody cutter at the dock. They want the man who gave you the code. Don’t turn round. Whatever they—”', { main: true }),
  { id: 'se_lost', stop: 'seam', on: after('se_taken', 3), wall: 'sam_taken', do: { notice: { tone: 'white', headline: 'Signal lost', reason: 'Sam Okoro · Cerro' } }, main: true, urgent: true },
  radio('se_held', 'seam', after('se_lost', 14), 'Governor Idris Calloway', 'calloway', '“Your friend Okoro is aboard the Patience. He’s safe, and he stays with me until the Threshold. Come and talk.”', { main: true }),
];
