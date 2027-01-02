import { EXPANSES, FEATURES, type ExpanseId } from '../content/features';
import {
  EXPANSE_NAME, HUBS, HUB_PLAN, HUB_WELCOME, RAID_BROKEN, RAID_FIRST, RAIDERS, SECTORS, SECTOR_LANE, WILD,
} from '../content/expanse';
import { BASE_PRICES } from '../content/systems';
import { t as tr } from '../i18n';
import { NO_NEMESIS } from './calloway';
import { QUIET } from './notice';
import { Rng } from './rng';
import type { SortieDef } from './breakout';
import type { Space } from './space';
import type { World } from './world';
import type { Journey, Outcome } from './journey';
import type { SortieResult } from './breakout';
import { dcos, dhypot, dsin } from '../core/dmath';

// ── the Expanse ───────────────────────────────────────────────────────────
// The story ends at the Threshold; the ship does not. From the epilogue the
// player can fly on into the Expanse (the owner, 1 December 2026: "I dislike
// the ending... a super open world map with a few supply hubs, natural
// features, enemies attacking constantly with respite to resupply").
//
//   a sector · one wide sortie (SECTOR_LANE units): three supply hubs, wild
//              features scattered off the line, the Jump Gate at the far end.
//   the raids · Raids (below) sends hulls every half minute or so, bigger the
//              deeper the sector; nothing comes while she is at a hub, and a
//              broken raid pays.
//   the gate  · leads to the next sector: new hubs, new sky, harder raids.
//   a wreck   · never the end: a tug puts her back at the sector's start,
//              half the Cyrite poorer.
//
// The journey keeps `expanse` (the sector, the raids broken, the hubs found).

export interface ExpanseState {
  /** The sector flown now, from 1. */
  sector: number;
  /** Raids broken so far, across every sector. */
  raids: number;
  /** Wrecks in the Expanse. */
  wrecks: number;
  /** Hubs found, by name. */
  hubs: string[];
}

/** Fly on from the Threshold. Called once the ending has been chosen. */
export function startExpanse(j: Journey): void {
  j.expanse = { sector: 1, raids: 0, wrecks: 0, hubs: [] };
  j.status = 'sortie';
  j.end = null;
  j.dest = null;
  j.log.push({ day: Math.round(j.day * 10) / 10, text: tr('Flew on into the Expanse') });
}

const hash = (n: number, s: number): number => { let h = (n * 2654435761 + s * 40503) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h ^ (h >>> 13)) >>> 0; };

/** The sector's name: the list first, then numbered. */
export const sectorName = (n: number): string => (n <= SECTORS.length ? SECTORS[n - 1]! : `${SECTORS[(n - 1) % SECTORS.length]!} ${Math.floor((n - 1) / SECTORS.length) + 1}`);

/** The sector's three hubs, drawn by its seed. */
export function hubNames(seed: number, sector: number): string[] {
  const pool = [...HUBS];
  const rng = new Rng(hash(seed, sector));
  const out: string[] = [];
  for (let i = 0; i < HUB_PLAN.length; i++) out.push(pool.splice(rng.int(pool.length), 1)[0]!);
  return out;
}

/** How tough the hulls are in a sector: the Threshold's depth (sim/journey.ts DEPTH) and a little more each sector, to a cap. A ship built through the story is made for the first. */
export const expanseThreat = (sector: number): number => Math.min(14, 8 + (sector - 1) * 0.5);

/** The sortie of the sector the journey is in. */
export function expanseDef(j: Journey): SortieDef {
  const x = j.expanse!;
  const names = hubNames(j.seed, x.sector);
  const sector = x.sector;
  return {
    survival: j.survival, threat: expanseThreat(sector), pay: 2.5 + sector * 0.2, system: `expanse_${sector}`, region: 2, sky: (sector + 4) % 10, name: sectorName(sector), kind: 'mining',
    dest: tr('the next sector'), jumpCost: 1, lane: SECTOR_LANE, port: { name: names[0]!, prices: BASE_PRICES },
    heat: 0, heatRate: 0, rich: 0.14, density: 1, gutter: 0, calls: 1, quiet: true, calm: false, safe: false,
    blockade: false, netted: false, calloway: Infinity, behind: Infinity, home: false, notice: QUIET, nemesis: NO_NEMESIS,
    expanse: { sector, seed: j.seed, hubs: names.map((name, i) => ({ name, ...HUB_PLAN[i]! })), found: x.hubs.filter((h) => names.includes(h)) },
  };
}

/**
 * Lay a sector's space: three broad expanses (the sky the player reads at a distance) and a handful of wild features, never on the start,
 * the gate or a hub, a few of them hazards (never more than two, and none close to a hub).
 */
export function layExpanse(space: Space, def: SortieDef, from: { x: number; z: number }, to: { x: number; z: number }, hubs: Array<{ x: number; z: number }>, seed: number): void {
  const sector = def.expanse!.sector;
  const rng = new Rng(hash(seed, sector * 7 + 1));
  const dx = to.x - from.x, dz = to.z - from.z, len = dhypot(dx, dz) || 1;
  const fx = dx / len, fz = dz / len, rx = -fz, rz = fx;
  const at = (along: number, off: number) => ({ x: from.x + fx * len * along + rx * off, z: from.z + fz * len * along + rz * off });
  const kinds: ExpanseId[] = ['open', 'scrap', 'veil', 'front', 'shoals', 'yards', 'hush'];
  const pick = () => kinds[rng.int(kinds.length)]!;
  // broad skies: near the start the dark is calm
  space.addExpanse('open', from.x + fx * 500, from.z + fz * 500, { r: 1300, deal: false });
  for (const [a, o] of [[0.45, 500], [0.7, -600], [0.55, -1200]] as const) {
    const p = at(a, o), id = pick();
    space.addExpanse(id, p.x, p.z, { r: (EXPANSES[id].radius[0] + EXPANSES[id].radius[1]) / 2, deal: false });
  }
  const taken = [
    { x: from.x, z: from.z, r: 420 }, { x: to.x, z: to.z, r: 420 },
    ...hubs.map((h) => ({ x: h.x, z: h.z, r: 380 })),
  ];
  let hazards = 0;
  const want = 7 + Math.min(3, sector);
  for (let k = 0, placed = 0; k < 60 && placed < want; k++) {
    const w = WILD[rng.int(WILD.length)]!;
    if (w.hazard && hazards >= 2) continue;
    const d = FEATURES[w.id], r = rng.range(d.size[0], d.size[1]);
    const p = at(rng.range(0.08, 0.95), rng.range(-1900, 1900));
    if (taken.some((q) => dhypot(q.x - p.x, q.z - p.z) < q.r + r + 120)) continue;
    space.place(w.id, p.x, p.z, { r, still: true });
    taken.push({ x: p.x, z: p.z, r });
    if (w.hazard) hazards++;
    placed++;
  }
}

/** How near a hub shows on the scope before it is found. */
export const HUB_SIGHT = 1500;
/** How close to a hub the raids hold off: inside it is respite. */
export const HUB_REACH = 380;
/** Seconds before the first raid, and the shortest gap between two. */
export const RAID_FIRST_AT = 30;
export const RAID_GAP_MIN = 22;
/** After a raid is broken, at least this long before the next. */
export const RAID_BREATH = 10;
/** Raiders spawn this far out (inside the cull range, sim/enemies.ts CULL 210), and the most at once. */
export const RAID_FROM = [150, 190] as const;
export const RAID_MAX = 7;

/** What a hull costs against a raid's budget. */
const COST: Record<string, number> = { scout: 1, raptor: 1, lancer: 2, stalker: 2, warbird: 2, enforcer: 3, interdictor: 3 };

/** The budget of the nth raid of a sector. */
export const raidBudget = (sector: number, n: number): number => Math.min(14, 2 + sector + Math.floor(n / 2));
/** The gap before the next raid, in seconds (before the dice). */
export const raidGap = (sector: number, n: number): number => Math.max(RAID_GAP_MIN, 46 - sector * 2.5 - n * 0.7);

/** The hulls of a raid: drawn from what the sector sends, until the budget is spent. */
export function raidHulls(sector: number, n: number, rng: Rng): string[] {
  const pool = RAIDERS.filter((r) => r.from <= sector);
  const total = pool.reduce((a, r) => a + r.weight, 0);
  const out: string[] = [];
  let left = raidBudget(sector, n);
  while (left > 0 && out.length < RAID_MAX) {
    let roll = rng.next() * total, v = pool[0]!;
    for (const r of pool) { roll -= r.weight; if (roll <= 0) { v = r; break; } }
    const c = COST[v.variant] ?? 1;
    if (c > left && out.length) break;
    out.push(v.variant);
    left -= c;
  }
  return out;
}

/** A raid on the scope: its hulls, and how many have gone down. */
interface Raid { ids: Map<number, number>; size: number; downed: number }
/** A hull last seen this far from the ship, or further, when it vanished, was left behind (the world culls at 210), not shot down. */
const LEFT_BEHIND = 170;
/** The most hostile hulls on her at once: raids stop stacking past this. */
export const RAID_CROWD = 10;

/** The raids and the hubs of a sector, as the world runs them. */
export class Raids {
  /** When the next raid comes (run time). */
  next = RAID_FIRST_AT;
  /** Raids still in the sky. */
  private on: Raid[] = [];
  /** Raids sent in this sector. */
  n = 0;
  private rng: Rng;
  private at: string | null = null;
  private welcomed = 0;
  private said = false;
  /** Hubs found (by name), and this sector's raids broken. */
  found = new Set<string>();
  broken = 0;

  constructor(seed: number, private sector: number, known: readonly string[] = []) {
    this.rng = new Rng(hash(seed, sector * 13 + 5));
    for (const k of known) this.found.add(k);
  }

  /** Hulls of the raids on now still in the fight. */
  get live(): number { return this.on.reduce((a, r) => a + r.ids.size, 0); }
  /** Seconds to the next raid (0 while one is on). */
  eta(now: number): number { return this.live ? 0 : Math.max(0, this.next - now); }

  /** Nearest hub and its distance. */
  nearest(w: World): { name: string; d: number; x: number; z: number } | null {
    const hubs = w.bk?.hubs;
    if (!hubs?.length) return null;
    const s = w.ship;
    let best = hubs[0]!, d = Infinity;
    for (const h of hubs) { const k = dhypot(h.x - s.x, h.z - s.z); if (k < d) { d = k; best = h; } }
    return { name: best.name, d, x: best.x, z: best.z };
  }

  step(w: World, dt: number): void {
    void dt;
    const b = w.bk;
    if (!b?.def.expanse || !w.alive || w.phase !== 'play') return;
    const now = w.runTime, near = this.nearest(w), s = w.ship;
    const inReach = !!near && near.d < HUB_REACH;
    // a hub found: told once, and it stays on the scope
    if (near && near.d < 260 && !this.found.has(near.name)) {
      this.found.add(near.name);
      w.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Hub found', reason: near.name, main: true });
    }
    // at a hub: a word on arriving, and no raid until she is clear of it
    if (inReach && near!.name !== this.at) {
      this.at = near!.name;
      if (now - this.welcomed > 90) { this.welcomed = now; w.radioLines('hub_welcome', near!.name, 'frontier', [tr(HUB_WELCOME[this.rng.int(HUB_WELCOME.length)]!)], 2.5); }
    } else if (!inReach) this.at = null;
    // (nor while she is at a job off a hub's board: what it brings is enough, sim/postings.ts)
    if (inReach || w.jobBoard.on(w)) this.next = Math.max(this.next, now + 12);
    // the raids on now: a hull gone from the sky was shot down, or left behind
    if (this.on.length) {
      const alive = new Map(w.aliens.filter((a) => !a.fleeing).map((a) => [a.id, a]));
      for (const r of this.on) {
        for (const [id, last] of [...r.ids]) {
          const a = alive.get(id);
          if (a) { r.ids.set(id, dhypot(a.x - s.x, a.z - s.z)); continue; }
          r.ids.delete(id);
          if (last < LEFT_BEHIND) r.downed++;
        }
      }
      for (const r of this.on.filter((x) => !x.ids.size)) this.settle(w, r, now);
      this.on = this.on.filter((x) => x.ids.size);
    }
    const crowd = w.aliens.filter((a) => !a.ward && !a.fleeing && w.committed(a)).length;
    if (now < this.next || inReach || crowd >= RAID_CROWD) return;
    this.launch(w, now);
  }

  /** A raid with no hull left: broken if half of it was shot down, else it lost her. */
  private settle(w: World, r: Raid, now: number): void {
    if (r.downed < Math.ceil(r.size / 2)) { w.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Raiders lost you', main: true }); return; }
    this.broken++;
    const pay = 4 * r.size + 8 * this.sector;
    w.applyOutcome({ text: '', krail: pay, score: 100 * this.sector }, 0, []);
    w.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Raid broken', reason: tr('+{n} Cyrite', { n: Math.round(pay / 5) }), main: true });
    if (this.broken === 1 || this.broken % 3 === 0) w.radioLines('raid_broken', tr('Hub Control'), 'frontier', [tr(RAID_BROKEN[this.rng.int(RAID_BROKEN.length)]!)], 3);
    this.next = Math.max(this.next, now + RAID_BREATH);
  }

  private launch(w: World, now: number): void {
    const s = w.ship;
    const hulls = raidHulls(this.sector, this.n, this.rng);
    const a0 = this.rng.range(0, Math.PI * 2);
    const ids = new Map<number, number>();
    hulls.forEach((v, i) => {
      const a = a0 + (i - hulls.length / 2) * 0.22 + this.rng.range(-0.08, 0.08);
      const d = this.rng.range(RAID_FROM[0], RAID_FROM[1]);
      ids.set(w.spawnHostile(v, { x: s.x + dcos(a) * d, y: this.rng.range(-2, 6), z: s.z - dsin(a) * d }).id, d);
    });
    this.on.push({ ids, size: hulls.length, downed: 0 });
    this.n++;
    w.events.push({ type: 'storyNotice', tone: 'amber', headline: 'Raiders inbound', reason: tr('{n} ships', { n: hulls.length }), main: true });
    if (!this.said) { this.said = true; w.radioLines('raid_first', tr('Hub Control'), 'frontier', [tr(RAID_FIRST)], 2.5); }
    this.next = now + raidGap(this.sector, this.n);
  }
}

/** The Expanse's end of a sortie: a sector jumped, or a wreck. Never the end of the journey. */
export function endExpanse(j: Journey, res: SortieResult): Outcome {
  const x = j.expanse!;
  const lines: string[] = [];
  x.raids += res.expanse?.raids ?? 0;
  for (const h of res.expanse?.hubs ?? []) if (!x.hubs.includes(h)) x.hubs.push(h);
  j.score += res.run.score;
  j.day += res.time / 60;
  const c = { ...res.carry };
  if (res.ended === 'destroyed') {
    j.wrecks++;
    x.wrecks++;
    j.carry = { ...c, cyrite: Math.floor(c.cyrite * 0.5), supplies: Math.max(4, Math.floor(c.supplies * 0.5)), fuel: Math.max(1, c.fuel), plates: 2, stock: { shield: 0, yield: 0 } };
    j.legs.push({ system: `expanse_${x.sector}`, name: sectorName(x.sector), day: Math.round(j.day * 10) / 10, cyriteIn: c.cyrite, cyriteOut: j.carry.cyrite, time: Math.round(res.time), ended: 'destroyed', cards: 0, kills: res.run.kills, calloway: false, score: res.run.score });
    lines.push(tr('A hub tug found the wreck and towed her back to the start of the sector.'), tr('The fee: half your Cyrite and supplies.'));
    j.log.push({ day: Math.round(j.day * 10) / 10, text: tr('Wrecked in {name} · towed back', { name: tr(sectorName(x.sector)) }) });
    j.status = 'sortie';
    return { kind: 'adrift', lines };
  }
  // through the gate: the next sector, the jump wearing the stores a little
  c.supplies = Math.max(0, c.supplies - 1);
  j.carry = c;
  j.legs.push({ system: `expanse_${x.sector}`, name: sectorName(x.sector), day: Math.round(j.day * 10) / 10, cyriteIn: c.cyrite, cyriteOut: c.cyrite, time: Math.round(res.time), ended: 'jumped', cards: 0, kills: res.run.kills, calloway: false, score: res.run.score });
  x.sector++;
  j.log.push({ day: Math.round(j.day * 10) / 10, text: tr('Jumped on · {name}', { name: tr(sectorName(x.sector)) }) });
  lines.push(`${tr(EXPANSE_NAME)} · ${tr(sectorName(x.sector))}`);
  j.status = 'sortie';
  return { kind: 'jumped', lines };
}
