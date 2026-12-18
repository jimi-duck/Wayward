import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';
import { LEGS, GATES, REACH_RELAYS, LEG_RELAYS, LEG_CHASES } from '../src/content/road';
import { SCRIPT } from '../src/content/script';
import { STORY_PLACES } from '../src/content/script/places';
import { CARD_BY_ID, type CardDef, type Outcome } from '../src/sim/comms';
import { MISSIONS } from '../src/content/missions';
import { SITUATION_BY_ID } from '../src/content/situations';
import { ENDINGS } from '../src/content/endings';
import { THREADS } from '../src/sim/threads';

// The story audit (docs/archive/STORY_ROUTE_AUDIT.md, STORY_FLAG_AUDIT.md, STORY_CONTENT_AUDIT.md). Reads the live content
// tables and the source text and writes plain JSON to AUDIT_OUT (default /tmp/story-audit). It changes nothing.
// Run:  AUDIT_OUT=/tmp/story-audit npx vitest run --config tools/vitest.config.ts tools/story-audit.pilot.ts

const OUT = process.env.AUDIT_OUT ?? '/tmp/story-audit';
const LEG_NAMES = ['The Reach', 'The Marches', 'The Salvage Belt', 'The Drift Deep', 'The Breaker Yards', 'The Free Ports', 'The Hollows', 'The Last Lanes'];

type Site = { where: string };
const sets = new Map<string, Set<string>>();
const reads = new Map<string, Set<string>>();
const add = (m: Map<string, Set<string>>, flag: unknown, where: string) => {
  for (const f of [flag].flat()) if (typeof f === 'string' && f) { if (!m.has(f)) m.set(f, new Set()); m.get(f)!.add(where); }
};

function outcomeFlags(o: Outcome | undefined, where: string) {
  if (!o) return;
  add(sets, o.flag, where);
  if (o.follow) add(reads, `card:${o.follow.card}`, where);
}
function condFlags(c: any, where: string) {
  if (!c) return;
  add(reads, c.flag, where); add(reads, c.noFlag, where);
}

function walkCard(def: CardDef) {
  const w = `card ${def.id}`;
  condFlags(def.when, `${w} when`);
  for (const l of def.lines ?? []) condFlags(l.if, `${w} line`);
  condFlags(def.boost?.if, `${w} boost`);
  for (const tr of def.truths ?? []) condFlags(tr.boost?.if, `${w} truth`);
  for (const ch of def.choices ?? []) {
    const cw = `${w}/${ch.id}`;
    condFlags(ch.show, `${cw} show`);
    if (ch.needs) add(reads, ch.needs.flag, `${cw} needs`);
    if (ch.odds?.flags) add(reads, Object.keys(ch.odds.flags), `${cw} odds`);
    outcomeFlags(ch.win, `${cw} win`); outcomeFlags(ch.lose, `${cw} lose`);
    add(sets, ch.win?.unflag, `${cw} win (clears)`); add(sets, ch.lose?.unflag, `${cw} lose (clears)`);
  }
}

function scan(dir: string, files: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) scan(p, files); else if (p.endsWith('.ts')) files.push(p);
  }
  return files;
}

it('story audit', () => {
  mkdirSync(OUT, { recursive: true });
  const cards = Object.values(CARD_BY_ID) as CardDef[];
  for (const c of cards) walkCard(c);

  // script rows
  const stopRows: Record<string, any[]> = {};
  for (const r of SCRIPT) {
    const o = r.on as any;
    if (o.on === 'flag') add(reads, o.flag, `script ${r.id} (on)`);
    if (o.on === 'after') add(reads, `row:${o.row}`, `script ${r.id}`);
    for (const f of r.if?.has ?? []) add(reads, f, `script ${r.id} (if has)`);
    for (const f of r.if?.not ?? []) add(reads, f, `script ${r.id} (if not)`);
    if (r.wall) add(sets, r.wall, `script ${r.id} (wall)`);
    const d = r.do as any;
    if ('wall' in d) add(sets, d.wall, `script ${r.id} (wall row)`);
    if ('pursuit' in d) add(sets, `pursuit_${d.pursuit}`, `script ${r.id} (pursuit)`);
    (stopRows[r.stop] ??= []).push({
      id: r.id, on: r.on, if: r.if, main: !!r.main, urgent: !!r.urgent, wall: r.wall,
      kind: 'radio' in d ? 'radio' : 'notice' in d ? 'notice' : 'objective' in d ? 'objective' : 'card' in d ? 'card' : 'wall' in d ? 'wall' : 'pursuit' in d ? 'pursuit' : 'chase',
      from: d.radio?.from, caller: d.radio?.caller, text: d.radio?.text ?? d.notice?.headline ?? d.objective?.main ?? d.objective?.quiet, reason: d.notice?.reason, card: d.card, wallFlag: d.wall,
    });
  }
  // places
  for (const p of STORY_PLACES) {
    add(sets, p.done, `place ${p.id} (done)`);
    add(reads, p.show, `place ${p.id} (show)`); add(reads, p.skip, `place ${p.id} (skip)`);
  }
  // missions
  for (const m of MISSIONS) {
    const w = `job ${m.id}`;
    for (const k of ['win', 'lose', 'ignore'] as const) outcomeFlags((m as any)[k], `${w} ${k}`);
    for (const [k, v] of Object.entries((m as any).after ?? {})) outcomeFlags(v as Outcome, `${w} after.${k}`);
    for (const a of (m as any).actors ?? []) { if (a.when) add(reads, a.when, `${w} actor when`); }
    add(sets, (m as any).seen, `${w} seen`);
    // a road job leaves job_<id>_<result> and job_<id>_<answer> (sim/stage.ts thread): the results, and each answer of its call card
    for (const r of ['won', 'lost', 'declined', 'ignored']) add(sets, `job_${m.id}_${r}`, `${w} (sim/stage.ts result)`);
    for (const cid of [m.card, ...(m.also ?? [])]) for (const ch of (cid ? CARD_BY_ID[cid]?.choices : undefined) ?? []) add(sets, `job_${m.id}_${ch.id}`, `${w} (sim/stage.ts answer, card ${cid})`);
    if ((m as any).fleet) for (const k of ['whole', 'cost']) add(sets, `${m.id}_${k}`, `${w} (sim/mission.ts fleet)`);
  }
  // situations (scenes) outside missions
  const situ = Object.values(SITUATION_BY_ID as Record<string, any>);
  for (const s of situ) {
    if (MISSIONS.some((m) => m.id === s.id)) continue;
    const w = `scene ${s.id}`;
    for (const k of ['win', 'lose', 'ignore']) outcomeFlags(s[k], `${w} ${k}`);
    for (const [k, v] of Object.entries(s.after ?? {})) outcomeFlags(v as Outcome, `${w} after.${k}`);
    add(sets, s.seen, `${w} seen`);
    for (const a of s.actors ?? []) if (a.when) add(reads, a.when, `${w} actor when`);
  }
  // flags built by code: relays (sim/relaywake.ts, breakout.ts relayKey), counts (sim/evidence.ts)
  for (const g of GATES) add(sets, `relay_${g.script}`, 'sim: Sentinel woken (relayKey)');
  for (const k of [...Object.keys(REACH_RELAYS), ...Object.keys(LEG_RELAYS)]) add(sets, `relay_${k}`, 'sim: Sentinel woken (relayKey)');
  add(sets, 'relay_first', 'sim: first Sentinel (relayKey)'); add(sets, 'relay_broadcast', 'sim: Narrows Sentinel (evidence.ts)');
  for (let n = 1; n <= GATES.length; n++) add(sets, `relays_${n}`, 'sim/evidence.ts derive');
  for (const t of THREADS) for (let n = 1; n <= t.jobs.length; n++) add(sets, `thread_${t.id}_${n}`, 'sim/evidence.ts derive');
  // endings
  const end: any[] = [];
  for (const e of ENDINGS as any[]) {
    const w = `ending ${e.id}`;
    const flags: string[] = [];
    const walk = (x: any, path: string) => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach((y, i) => walk(y, `${path}[${i}]`)); return; }
      for (const [k, v] of Object.entries(x)) {
        if ((k === 'flags' || k === 'has' || k === 'not' || k === 'noFlags') && Array.isArray(v)) { for (const f of v as string[]) { add(reads, f, `${w} ${path}.${k}`); flags.push(f); } }
        else walk(v, `${path}.${k}`);
      }
    };
    walk(e, '');
    end.push({ id: e.id, name: e.name, ways: e.ways, flags: [...new Set(flags)] });
  }

  // source scan for hard-coded flags
  const files = scan(join(__dirname, '..', 'src'));
  const consts: Record<string, string> = {};
  const src: Record<string, string> = {};
  for (const f of files) src[f] = readFileSync(f, 'utf8');
  for (const [f, text] of Object.entries(src)) for (const m of text.matchAll(/(?:export )?const ([A-Z][A-Z0-9_]+)(?:: *string)? *= *'([a-z][a-z0-9_:]*)'/g)) consts[m[1]!] = m[2]!;
  const codeSet = new Map<string, Set<string>>(), codeRead = new Map<string, Set<string>>();
  for (const [f, text] of Object.entries(src)) {
    const rel = f.replace(/^.*\/src\//, 'src/');
    if (rel.startsWith('src/content/') || rel.startsWith('src/i18n/')) continue; // data is walked above
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      const where = `${rel}:${i + 1}`;
      for (const m of line.matchAll(/(?:flags|f|has|fl)\.(add|delete)\(\s*(?:'([a-z][a-z0-9_:`${}]*)'|([A-Z][A-Z0-9_]+))/g)) {
        const flag = m[2] ?? consts[m[3]!]; if (flag) add(codeSet, flag, `${where} ${m[1]}`);
      }
      for (const m of line.matchAll(/(?:flags|f|has|fl|carry\.flags)\.(has|includes)\(\s*(?:'([a-z][a-z0-9_:]*)'|([A-Z][A-Z0-9_]+))/g)) {
        const flag = m[2] ?? consts[m[3]!]; if (flag) add(codeRead, flag, `${where}`);
      }
      for (const m of line.matchAll(/\bhas\(\s*'([a-z][a-z0-9_]*)'\s*\)/g)) add(codeRead, m[1], where);
      for (const m of line.matchAll(/flags\.push\(\s*'([a-z][a-z0-9_]*)'/g)) add(codeSet, m[1], `${where} push`);
    });
  }

  const all = new Set([...sets.keys(), ...reads.keys(), ...codeSet.keys(), ...codeRead.keys()]);
  const flagTable = [...all].filter((f) => !f.startsWith('card:') && !f.startsWith('row:')).sort().map((f) => ({
    flag: f,
    dataSet: [...(sets.get(f) ?? [])], codeSet: [...(codeSet.get(f) ?? [])],
    dataRead: [...(reads.get(f) ?? [])], codeRead: [...(codeRead.get(f) ?? [])],
  }));

  // ── what the road can reach ──
  // Cards a road run can open: the script's rows, the cards of the jobs and scenes pinned to a stop, what those follow into, and the few the
  // world code deals itself (opening, registry, Narrows, gate checks, the Tollgate). Chance cards are off on the road (sim/world.ts, `road`).
  // Calloway's offers (`offer_*`, sim/calloway.ts offerFor) and her hunt card are dealt by the world with the road's gates: listed apart.
  const roadStops = LEGS.flat();
  const reach = new Set<string>();
  for (const r of SCRIPT) if ('card' in (r.do as any)) reach.add((r.do as any).card);
  for (const st of roadStops) {
    for (const id of [st.job, st.scene]) {
      const m: any = id ? (SITUATION_BY_ID as any)[id] : undefined;
      if (m) for (const c of [m.card, ...(m.also ?? [])]) if (c) reach.add(c);
    }
  }
  for (const c of ['story_bay', 'story_raiders', 'story_seized', 'story_breach', 'story_sam', 'story_wake', 'story_registry', 'story_core_catchup',
    'story_calloway_narrows', 'story_tollgate', 'rift_checkpoint', 'scrapgate_pickets', 'breaker_lockdown', 'calloway_last', 'depot_hail', 'audit_hail']) reach.add(c);
  for (let grew = true; grew;) { grew = false; for (const id of [...reach]) for (const ch of CARD_BY_ID[id]?.choices ?? []) for (const o of [ch.win, ch.lose]) if (o?.follow && !reach.has(o.follow.card)) { reach.add(o.follow.card); grew = true; } }
  const roadSets = new Map<string, Set<string>>();
  for (const id of reach) for (const ch of CARD_BY_ID[id]?.choices ?? []) for (const o of [ch.win, ch.lose]) add(roadSets, o?.flag, `card ${id}/${ch.id}`);
  for (const st of roadStops) {
    const m: any = st.job ? (SITUATION_BY_ID as any)[st.job] : st.scene ? (SITUATION_BY_ID as any)[st.scene] : undefined;
    if (!m) continue;
    for (const k of ['win', 'lose', 'ignore']) add(roadSets, m[k]?.flag, `scene ${m.id} ${k}`);
    for (const v of Object.values(m.after ?? {}) as any[]) add(roadSets, v?.flag, `scene ${m.id} after`);
    add(roadSets, m.seen, `scene ${m.id} seen`);
  }
  for (const [f, w] of sets) for (const where of w) if (/^script |^place /.test(where)) add(roadSets, f, where);
  for (const [f, w] of codeSet) for (const where of w) add(roadSets, f, where);
  writeFileSync(join(OUT, 'road-reach.json'), JSON.stringify({ cards: [...reach].sort(), flagsSetOnRoad: Object.fromEntries([...roadSets].map(([k, v]) => [k, [...v]])) }, null, 1));

  writeFileSync(join(OUT, 'flags.json'), JSON.stringify(flagTable, null, 1));
  writeFileSync(join(OUT, 'endings.json'), JSON.stringify(end, null, 1));

  // route
  const routeRows: any[] = [];
  const scriptCards = new Set<string>();
  LEGS.forEach((leg, li) => {
    leg.forEach((s, si) => {
      const rows = stopRows[s.script] ?? [];
      const cardRows = rows.filter((r) => r.kind === 'card');
      for (const r of cardRows) scriptCards.add(r.card);
      const job = s.job ? (MISSIONS.find((m) => m.id === s.job) as any) : undefined;
      const scene = s.scene ? (SITUATION_BY_ID as any)[s.scene] : undefined;
      const places = STORY_PLACES.filter((p) => p.stop === s.script).map((p) => p.id);
      routeRows.push({
        leg: LEG_NAMES[li], n: routeRows.length + 1, name: s.name, script: s.script, kind: s.kind, holder: s.holder, role: s.role, quiet: !!s.quiet,
        purpose: s.purpose, brief: s.brief, job: s.job, jobName: job?.name, scene: s.scene, sceneName: scene?.name,
        relay: (REACH_RELAYS[s.script] ?? LEG_RELAYS[s.script]) ? ((REACH_RELAYS[s.script] ?? LEG_RELAYS[s.script])!.twist ?? 'plain') : null,
        chase: LEG_CHASES[s.script] ? LEG_CHASES[s.script]!.who.join('+') : null,
        cards: cardRows.map((r) => `${r.card}${r.main ? '*' : ''}`), places,
        speakers: [...new Set(rows.filter((r) => r.kind === 'radio').map((r) => r.from))],
        counts: Object.fromEntries(['radio', 'notice', 'objective', 'card', 'wall', 'pursuit', 'chase'].map((k) => [k, rows.filter((r) => r.kind === k).length])),
        walls: rows.filter((r) => r.wall || r.kind === 'wall').map((r) => r.wall ?? r.wallFlag),
      });
    });
    const g = GATES[li];
    if (g) {
      const rows = stopRows[g.script] ?? [];
      const cardRows = rows.filter((r) => r.kind === 'card');
      for (const r of cardRows) scriptCards.add(r.card);
      routeRows.push({
        leg: LEG_NAMES[li], gate: true, n: routeRows.length + 1, name: `Gate: ${g.script}`, script: g.script, purpose: g.purpose, brief: g.brief,
        relay: (LEG_RELAYS[g.script] ?? {}).twist ?? 'plain (handshake)', chase: LEG_CHASES[g.script] ? LEG_CHASES[g.script]!.who.join('+') : null,
        cards: cardRows.map((r) => `${r.card}${r.main ? '*' : ''}`), speakers: [...new Set(rows.filter((r) => r.kind === 'radio').map((r) => r.from))],
        counts: Object.fromEntries(['radio', 'notice', 'objective', 'card', 'wall', 'pursuit', 'chase'].map((k) => [k, rows.filter((r) => r.kind === k).length])),
        walls: rows.filter((r) => r.wall || r.kind === 'wall').map((r) => r.wall ?? r.wallFlag),
      });
    }
  });
  writeFileSync(join(OUT, 'route.json'), JSON.stringify(routeRows, null, 1));
  writeFileSync(join(OUT, 'script-rows.json'), JSON.stringify(stopRows, null, 1));

  // cards: who can reach them
  const scenes = Object.values(SITUATION_BY_ID as Record<string, any>);
  const cardUse = cards.map((c) => {
    const via: string[] = [];
    if (scriptCards.has(c.id)) via.push('script row');
    for (const s of scenes) if (s.card === c.id || (s.cards ?? []).includes?.(c.id)) via.push(`situation ${s.id}`);
    for (const k of Object.values(CARD_BY_ID) as CardDef[]) for (const ch of k.choices ?? []) for (const o of [ch.win, ch.lose]) if (o?.follow?.card === c.id) via.push(`follow from ${k.id}`);
    return { id: c.id, kind: c.kind, trigger: c.trigger ?? 'chance', from: c.from, caller: c.caller, title: c.title, via, words: c.text.split(/\s+/).length, flagsSet: [...new Set((c.choices ?? []).flatMap((ch) => [ch.win?.flag, ch.lose?.flag].flat().filter(Boolean)))] };
  });
  writeFileSync(join(OUT, 'cards.json'), JSON.stringify(cardUse, null, 1));

  // jobs
  const jobs = MISSIONS.map((m: any) => {
    const stop = LEGS.flat().find((s) => s.job === m.id);
    const thread = THREADS.find((t) => t.jobs.includes(m.id));
    const answers = (CARD_BY_ID[m.card]?.choices ?? []).map((ch) => ch.id);
    return { id: m.id, name: m.name, stop: stop?.name ?? null, script: stop?.script ?? null, thread: thread?.id ?? null, answers, card: m.card, group: m.group, win: m.win?.text, winFlags: [m.win?.flag].flat().filter(Boolean), afterFlags: Object.fromEntries(Object.entries(m.after ?? {}).map(([k, v]: any) => [k, v.flag ?? null])) };
  });
  writeFileSync(join(OUT, 'jobs.json'), JSON.stringify(jobs, null, 1));
  writeFileSync(join(OUT, 'counts.json'), JSON.stringify({ legs: LEGS.map((l) => l.length), gates: GATES.length, jobs: MISSIONS.length, cards: cards.length, scriptRows: SCRIPT.length, places: STORY_PLACES.length }));
});
