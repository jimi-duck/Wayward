import type { Row } from '../../sim/script';
import { DORIS, SAM, after, flag, notice, radio } from './kit';

// ── spreading the truth (owner, 29 November 2026) ────────────────────────
// The road is about three things: open the gates, learn why they were shut,
// and carry the truth further. Each of Ada's memories goes out down every
// relay Juno has woken, and someone she met on the road hears it.

const sent = (p: string, stop: string, n: number, on: Row['on'] = flag(`warden_note_${n}`)): Row => notice(`${p}_sent`, stop, on, 'teal', 'Everyone heard it', 'your Sentinels passed it on');
const spread = (p: string, stop: string, n: number, who: string, caller: string, text: string): Row[] => [
  sent(p, stop, n),
  radio(`${p}_heard`, stop, after(`${p}_sent`, 8), who, caller, text),
];

export const TRUTH_ROWS: Row[] = [
  // the Narrows already has its voices (Ashgrove, Calloway, Sam's goodbye): the memory goes out after Ashgrove, and nobody answers yet
  sent('nr', 'narrows', 1, after('nr_ashgrove', 2)),
  ...spread('ri', 'rift', 2, 'Ma Saffi', 'miners', '“Twenty-three ships. We’ve read those names out to ourselves for twenty-five years, Juno. Tonight everybody heard them.”'),
  ...spread('sg', 'scrapgate', 3, 'Dov Kessler', 'miners', '“Every ship in the Belt just heard Ada’s voice, Juno. Nobody ever knew she’d kept the keys. They do now.”'),
  // Doris, who has been telling everyone, tells Juno who she is: the reveal every player hears, right after Ada's note on what the Sentinels
  // promised (it was an optional job's, at Yard Nine; Hester's word on it went for this). ADA-1 answers: script/core.ts sd_core_doris
  ...spread('sd', 'slowdoor', 4, DORIS[0], DORIS[1], '“Juno? It’s Doris. Can you keep a secret? That night, they told me to shut my gate. I said no. So they switched me off. Missed a bit, didn’t they?”'),
  ...spread('br', 'breaker', 5, 'Ben Anand', 'kellern', '“They built those breakers in our yard, Juno. My dad did some of the welding. Everyone knew what they were for. Nobody ever said.”'),
  ...spread('tg', 'tollgate', 6, 'Old Mirren', 'guild', '“Forty names, and now everybody knows who signed. They’re reading my mum’s list out at every dock in the Free Ports, Juno.”'),
  // (the Seam's memory goes out in Sam's own card: content/legs.ts seam_sam)
];
