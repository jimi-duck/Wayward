import { t } from '../i18n';
import { lockLifted } from './postjump';
import { portStyleOf } from './site';
import type { World } from './world';
import { MARKET_R } from './market';
import { STORY_PLACES } from '../content/script/places';
import { dhypot } from '../core/dmath';

// ── what a place is, said where it stands ──────────────────────────────────
// Every built thing in a system names itself when you come near: what it is on
// the first line, what it does for you (or why it will not, now) on the second.
// Read by the targeting overlay (ui/targeting.ts), which pins it beside the
// model. Plain data from what the world already holds (docs/SITES.md).

export interface SiteTag {
  x: number; z: number;
  /** Height of the label's anchor above the plane (units). */
  y: number;
  name: string;
  /** What it does, or what it is doing now. One short line. */
  line: string;
  /** A warning (amber) rather than a plain teal tag. */
  warn?: boolean;
  /** Has to be read, even where the HUD is over the thing it names (a phone's corners). */
  must?: boolean;
}

/** Inside this range (units) a place names itself. */
export const TAG_R = 240;
/** Calloway's ship does from further off: a warship end on is a speck until she is nearly on it. */
const PATIENCE_TAG_R = 460;

/** Who runs a depot, by holder: said under its name. */
const HOLDER_LINE: Record<ReturnType<typeof portStyleOf>, string> = {
  frontier: 'Frontier Supply · stores and refits',
  kellern: 'Kellern Company · fuel, claims, checks',
  gutter: 'Gang port · no questions asked',
  holdfast: 'Mining town · guarded by flak',
  guild: 'Dust Traders · goods from anywhere',
};

/** The places near the ship, nearest first. */
export function siteTags(w: World): SiteTag[] {
  const b = w.bk;
  if (!b || w.phase === 'over') return [];
  const s = w.ship, out: SiteTag[] = [];
  const near = (x: number, z: number) => dhypot(x - s.x, z - s.z) < TAG_R;
  if (b.port && near(b.port.x, b.port.z) && !b.def.first) {
    const shut = w.portMood === 'shut';
    out.push({ x: b.port.x + 17, z: b.port.z - 6, y: 6, name: b.port.name, line: shut ? t('Shield up · fight at the ring') : t(HOLDER_LINE[portStyleOf(b.def.holder)]), warn: shut });
  }
  if (b.audit && !lockLifted(w.flags) && near(b.audit.x, b.audit.z)) out.push({ x: b.audit.x, z: b.audit.z, y: 6, name: b.audit.name, line: t('Company checkpoint · ships are inspected'), warn: true });
  const g = w.gantry;
  if (g && near(g.x, g.z)) {
    const line = g.state === 'working' ? t('Mending · hold still on the pad')
      : g.state === 'spent' ? t('Spent · no mends left')
        : g.state === 'shut' ? t('Locked · fight in range')
          : g.state === 'refuses' ? t('Won’t mend a wanted ship')
            : g.state === 'full' ? t('Plating full · nothing to mend')
              : t('Stop on the pad · mends a plate ({n} left)', { n: String(g.uses) });
    out.push({ x: g.x, z: g.z, y: 3, name: t('Repair gantry'), line, warn: g.state === 'shut' || g.state === 'refuses' });
  }
  const m = w.market;
  if (m && near(m.x, m.z)) {
    const on = dhypot(w.ship.x - m.x, w.ship.z - m.z) < MARKET_R;
    const line = m.state === 'sold' ? t('Sold out') : m.state === 'shut' ? t('Stalls shut · fight near')
      : on && m.asked ? t('Fly off and back to trade again') : on && m.dwell > 0 ? t('Hold still · the stalls are calling') : t('Slow down on the deck to trade');
    out.push({ x: m.x, z: m.z, y: 3, name: t('Dust Market'), line, warn: m.state === 'shut' });
  }
  const bg = w.barge;
  if (bg && near(bg.x, bg.z)) out.push({ x: bg.x, z: bg.z, y: 3, name: t('Refinery barge'), line: bg.mood === 'fleeing' ? t('Running from the fight') : t('Grinds rock · spills Cyrite for you'), warn: bg.mood === 'fleeing' });
  const dn = w.den;
  if (dn && dn.seen && dn.state !== 'moving' && near(dn.x, dn.z)) out.push({ x: dn.x, z: dn.z, y: 5, name: t('Raider den'), line: dn.state === 'awake' ? t('Launching raiders · shoot the dock') : t('Raider nest · wakes if you come close'), warn: true });
  const sd = w.thrSeed;
  if (sd && sd.state !== 'dead' && near(sd.x, sd.z)) {
    const line = sd.state === 'studied' ? t('Studied · leave it or burn it') : sd.state === 'quiet' ? t('Quiet · stay still to study it') : t('Thren growth · hold still near it to study');
    out.push({ x: sd.x, z: sd.z, y: sd.r, name: t('Thren seed'), line });
  }
  const rp = w.traffic?.relayPost;
  if (rp && near(rp.x, rp.z)) {
    const off = w.runTime < rp.jammedUntil;
    out.push({ x: rp.x, z: rp.z, y: 4, name: t('Custody lookout'), line: off ? t('Offline · jammed') : t('Reports wanted ships · get close to jam it'), warn: !off });
  }
  // a story place whose beat has played: still there, and it says what came of it (owner, 17 December 2026: interacted objects stay, in
  // a state that fits), never while the place is live (its own mark names it then)
  const live = w.storyPlace?.def, liveId = live ? (live.as ?? live.id) : null;
  for (const sp of w.spentPlaces) {
    if (sp.id === liveId || !near(sp.x, sp.z)) continue;
    const def = STORY_PLACES.filter((p) => (p.id === sp.id || p.as === sp.id) && w.flags.has(p.done)).pop();
    if (def?.spent) out.push({ x: sp.x, z: sp.z, y: 4, name: t(def.name), line: t(def.spent) });
  }
  // a hub's scenery with a story in it (content/hubs.ts sights): what it shows, close by (never while it is the place she is sent to)
  for (const g of b.sights ?? []) if (g.tag && live?.sight !== g.id && near(g.x, g.z)) out.push({ x: g.x, z: g.z, y: 4, name: t(g.tag.name), line: t(g.lit && !w.flags.has(g.lit) ? 'Not lit yet' : g.tag.line) });
  // Calloway's ship, where it is there to see and never fought (sim/patience.ts): whose it is, and what it is doing
  const p = w.patience;
  if (p && dhypot(p.x - s.x, p.z - s.z) < PATIENCE_TAG_R) { const [name = '', line = ''] = t(p.label ?? 'The Patience · watching').split(' · '); out.push({ x: p.x, z: p.z, y: 5, name, line, warn: !p.aside }); }
  // at the last gate, whoever has just flown in to be with her (sim/gathering.ts)
  for (const f of w.gathering?.named(w) ?? []) out.push({ x: f.ship.x, z: f.ship.z, y: f.ship.y + 3, name: t(f.tag), line: '', must: true });
  // the dead gate (sim/scars.ts): one of the gates shut on Severance night
  const dead = w.severance.dead;
  if (dead && near(dead.x, dead.z)) out.push({ x: dead.x, z: dead.z, y: 2, name: t('Dead Jump Gate'), line: t('Shut since the lockdown') });
  return out.sort((p, q) => dhypot(p.x - s.x, p.z - s.z) - dhypot(q.x - s.x, q.z - s.z));
}
