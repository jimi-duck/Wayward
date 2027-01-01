import type { DuelShipId } from '../../content/duel';
import { CUP_ORDER, CUP_SHIPS, CUPS, PAINTS, START_SHIPS, TRACKS, type ClassId, type CupId, type PaintId, type TrackId } from '../../content/race';
import { medalFor } from './ghost';

// ── what opens what ────────────────────────────────────────────────────────
// Trophies open everything, with no money and no grind (docs/RACE.md "Unlocks and garage"; the rows are CUP_ORDER,
// START_SHIPS, CUP_SHIPS and PAINTS in content/race.ts). From the start: the Dock Cup and its tracks, Cadet and Pilot,
// four ships. A trophy in a cup opens the next cup and two ships; a track of a later cup opens for Quick race and Time
// trial once raced in its cup; gold in every cup there is at Pilot opens Ace, at Ace opens Mirror; every four time
// trial medals open a paint. A cup not in the game yet locks nothing: its ships are open until it comes. What is
// opened stays open (`opened` in Race's save), so a new cup arriving in a later build never closes anything again.

export type UnlockId = `cup:${CupId}` | `ship:${DuelShipId}` | `class:${ClassId}` | `paint:${PaintId}` | `track:${TrackId}`;

/** What the rules read: the cup trophies (by `cup.class`) and the time trials (by track), as Race's save keeps them. */
export interface Progress {
  cups: Readonly<Record<string, { trophy: 'gold' | 'silver' | 'bronze' }>>;
  trials: Readonly<Record<string, { time: number }>>;
  opened: string[];
}

const MEDAL_POINTS = { bronze: 1, silver: 2, gold: 3 } as const;

/** Time trial medals in all: a bronze counts one, a silver two, a gold three (each track's best run). */
export function medalPoints(p: Progress): number {
  let n = 0;
  for (const tr of TRACKS) {
    const run = p.trials[tr.id], m = run ? medalFor(tr.id, run.time) : null;
    if (m) n += MEDAL_POINTS[m];
  }
  return n;
}

const trophyIn = (p: Progress, cup: CupId): boolean => Object.entries(p.cups).some(([k, v]) => k.startsWith(`${cup}.`) && !!v.trophy);
const goldEverywhere = (p: Progress, cls: ClassId): boolean => CUPS.length > 0 && CUPS.every((c) => p.cups[`${c.id}.${cls}`]?.trophy === 'gold');

const inGame = (cup: CupId): boolean => CUPS.some((c) => c.id === cup);
const first = CUP_ORDER[0]!;

/** Everything the rules give for this progress, now (a track raced in a cup is opened by `openTrack`). */
export function earned(p: Progress): UnlockId[] {
  const out: UnlockId[] = ['cup:dock', 'class:cadet', 'class:pilot', ...START_SHIPS.map((s) => `ship:${s}` as const)];
  // the first cup's tracks, and any track in no cup, from the start
  for (const tr of TRACKS) {
    const cup = CUPS.find((c) => c.tracks.includes(tr.id));
    if (!cup || cup.id === first) out.push(`track:${tr.id}`);
  }
  CUP_ORDER.forEach((cup, k) => {
    if (inGame(cup) && !trophyIn(p, cup)) return;
    const next = CUP_ORDER[k + 1];
    if (next && inGame(cup)) out.push(`cup:${next}`);
    out.push(...CUP_SHIPS[cup].map((s) => `ship:${s}` as const));
  });
  if (goldEverywhere(p, 'pilot')) out.push('class:ace');
  if (goldEverywhere(p, 'ace')) out.push('class:mirror');
  const medals = medalPoints(p);
  for (const paint of PAINTS) if (medals >= paint.medals) out.push(`paint:${paint.id}`);
  return out;
}

/** Opens whatever the rules now give and `opened` doesn't hold yet; returns what was new, in the rules' order. */
export function openNew(p: Progress): UnlockId[] {
  const fresh = earned(p).filter((id) => !p.opened.includes(id));
  p.opened.push(...fresh);
  return fresh;
}

export const isOpen = (p: Progress, id: UnlockId): boolean => p.opened.includes(id);

/** A cup race flown on a track: it opens for Quick race and Time trial. True if it was new. */
export function openTrack(p: Progress, id: TrackId): boolean {
  const key: UnlockId = `track:${id}`;
  if (p.opened.includes(key)) return false;
  p.opened.push(key);
  return true;
}

/** How to open something, as the game says it (through t() at the caller). */
export function howToOpen(id: UnlockId): { text: string; vars?: Record<string, string | number> } {
  const [kind, what] = id.split(':') as [string, string];
  if (kind === 'cup') {
    const k = CUP_ORDER.indexOf(what as CupId), before = CUP_ORDER[k - 1];
    return before ? { text: 'Win a trophy in the {cup}', vars: { cup: CUPS.find((c) => c.id === before)?.name ?? before } } : { text: '' };
  }
  if (kind === 'ship') {
    const cup = CUP_ORDER.find((c) => CUP_SHIPS[c].includes(what as DuelShipId));
    return cup ? { text: 'Win a trophy in the {cup}', vars: { cup: CUPS.find((c) => c.id === cup)?.name ?? cupName(cup) } } : { text: '' };
  }
  if (kind === 'class') return what === 'ace' ? { text: 'Gold in every cup at Pilot' } : what === 'mirror' ? { text: 'Gold in every cup at Ace' } : { text: '' };
  if (kind === 'track') {
    const cup = CUPS.find((c) => c.tracks.includes(what as TrackId));
    return cup ? { text: 'Race it in the {cup}', vars: { cup: cup.name } } : { text: '' };
  }
  const paint = PAINTS.find((x) => x.id === what);
  return paint ? { text: '{n} time trial medals', vars: { n: paint.medals } } : { text: '' };
}

/** A cup's name before its row is in CUPS (the cups past the Dock come with steps 13 to 16). */
const cupName = (c: CupId): string => `${c[0]!.toUpperCase()}${c.slice(1)} Cup`;
