import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BERTHS } from '../src/content/berths';
import { BOARDS, SEEN } from '../src/content/board';
import { CARDS } from '../src/content/cards';
import { CHAPTERS } from '../src/content/chapters';
import { ECHOES } from '../src/content/echoes';
import { FAVOURS } from '../src/content/favours';
import { ROLE_OF } from '../src/content/faces';
import { FEATS } from '../src/content/feats';
import { GATE_RESIDENTS, HUBS } from '../src/content/hubs';
import { INTRO } from '../src/content/intro';
import { JUNO_LOG } from '../src/content/log';
import { ADAS_MEMORIES, memoryFlag, pageOf, wholeOf } from '../src/content/memories';
import { MISSIONS } from '../src/content/missions';
import { ROAD_POSTINGS } from '../src/content/postings';
import { GATES, LEGS } from '../src/content/road';
import { SCRIPT } from '../src/content/script';
import { CORE_FIRST, CORE_SHIPS } from '../src/content/script/core';
import { STORY_PLACES } from '../src/content/script/places';
import { SHORT } from '../src/content/script/short';
import { MEMORY, SENTINEL_NAME, VERDICT, WORD, rollCall } from '../src/content/sentinels';
import { SITUATIONS } from '../src/content/situations';
import { TRAVEL } from '../src/content/travel';
import { COVER } from '../src/content/waves';
import { weightOf } from '../src/sim/floor';
import { SENTINEL_REFUSE, THREN_FIRST } from '../src/sim/uplink';

// The owner, 26 December 2026: "I just want to make sure that all elements of a story has been properly introduced." Everything a
// player is shown is gathered here system by system, in the order of the road (a person's radio line as its short version, which is
// all most players read). Each name and idea has a row below: the first system it may turn up in, and the words that say who or what
// it is. Used any earlier, or with those words gone, and this fails. A new name in the story needs a row.

/** The systems of the road, in order, by script key. */
const ROAD_ORDER = ['cerro', 'audit', 'halden', 'narrows', 'm_kessel', 'rift', 'b_kessler', 'scrapgate', 'd_lantern', 'slowdoor', 'y_nine', 'breaker', 'tollgate', 'h_forge', 'seam', 'l_toll', 'l_wane'] as const;
type Sys = (typeof ROAD_ORDER)[number];

interface Shown { sys: number; where: string; text: string }

/** Keys that never reach the screen (ids, flags, art), or do so as something else. */
const UNSEEN = new Set(['id', 'flag', 'flags', 'has', 'not', 'art', 'face', 'caller', 'kind', 'tone', 'script', 'stop', 'sym', 'look', 'variant', 'at', 'on', 'if', 'job', 'good', 'dark', 'until', 'wall', 'weight', 'trigger', 'needs', 'odds', 'cards', 'sets', 'gift', 'holder', 'role', 'also', 'glass', 'status']);

/** Every line in a piece of content, as it is shown in flight. */
function lines(x: unknown, out: string[] = []): string[] {
  if (typeof x === 'string') { if (/[A-Z“ ]/.test(x) && x.length > 2) out.push(SHORT[x] ?? x); return out; }
  if (Array.isArray(x)) { for (const v of x) lines(v, out); return out; }
  if (!x || typeof x !== 'object') return out;
  const o = x as Record<string, unknown>;
  // a radio line with a short version: the whole of it is only in the log (a card's own `gist` is not one)
  if (typeof o.gist === 'string' && !o.choices) { lines(o.from, out); out.push(o.gist); return out; }
  for (const [k, v] of Object.entries(o)) if (!UNSEEN.has(k)) lines(v, out);
  return out;
}

const card = (id: string) => CARDS.find((c) => c.id === id);
/** The cards the simulation opens itself, not a script row or a job (sim/tutor.ts, sim/postjump.ts, sim/narrows.ts, sim/journey.ts). */
const STAGED: Partial<Record<Sys, string[]>> = {
  cerro: ['story_bay', 'story_raiders'], audit: ['story_breach', 'story_sam', 'story_wake', 'sentinel_covenant'], narrows: ['story_calloway_narrows'],
  rift: ['rift_checkpoint'], breaker: ['breaker_lockdown'], tollgate: ['story_tollgate'],
};
const hubAt = (sys: string) => Object.values(HUBS).find((h) => h.stop === sys);
const stops = LEGS.flat();
/** The scripts that play in a system: its own, and those of the old stops a hub folds in. */
const scriptsOf = (sys: string): string[] => {
  const h = hubAt(sys);
  return h ? [sys, ...h.areas.map((a) => a.script), ...stops.filter((s) => s.name && h.absorbed.includes(s.name)).map((s) => s.script)] : [sys];
};
const spoken = (file: string): string[] => [...readFileSync(file, 'utf8').matchAll(/“[^”\n]+”/g)].map((m) => m[0]);

function gather(): Shown[] {
  const shown: Shown[] = [];
  const add = (sys: number, where: string, x: unknown): void => { for (const text of lines(x)) shown.push({ sys, where, text }); };
  // the opening and the first Sentinel are staged in code, not in rows
  add(0, 'intro', INTRO);
  add(0, 'lessons', spoken('src/sim/tutor.ts'));
  add(1, 'yard', spoken('src/sim/postjump.ts'));
  add(1, 'first Sentinel', [CORE_SHIPS, CORE_FIRST]);
  add(2, 'Sentinel', SENTINEL_REFUSE);
  // (the first Thren she meets: a swarm can come from Kessel Hold on)
  add(ROAD_ORDER.indexOf('m_kessel'), 'first Thren', THREN_FIRST);
  // (the patrol that tells her to stop: no card, three lines on the radio)
  add(ROAD_ORDER.indexOf('scrapgate'), 'patrol', spoken('src/sim/standoff.ts'));
  for (const [sys, ids] of Object.entries(STAGED)) for (const id of ids) add(ROAD_ORDER.indexOf(sys as Sys), id, card(id));
  ROAD_ORDER.forEach((sys, i) => {
    const mine = scriptsOf(sys);
    const cards = new Set<string>();
    // (the government's broadcasts are a call sign in flight, and their words only in the log)
    for (const r of SCRIPT) if (mine.includes(r.stop) && !r.id.startsWith('cps_')) { add(i, r.id, r.do); if ('card' in r.do) cards.add(r.do.card); }
    for (const s of stops.filter((x) => mine.includes(x.script))) {
      add(i, 'pause card', [s.name, s.port, s.purpose, s.brief]);
      for (const id of [s.job, s.scene]) {
        const job = id ? [...MISSIONS, ...SITUATIONS].find((x) => x.id === id) : undefined;
        if (job) { add(i, job.id, job); if (job.card) cards.add(job.card); }
      }
    }
    for (const id of cards) add(i, id, card(id));
    // the favour she is asked at the dock (content/favours.ts), flown between the dock and the Sentinel
    for (const f of FAVOURS.filter((x) => x.stop === sys)) add(i, f.sit, SITUATIONS.find((x) => x.id === f.sit));
    // the notes on the board at its dock (content/postings.ts), and the jobs they are
    for (const p of ROAD_POSTINGS[sys] ?? []) add(i, `posting ${p.id}`, [p.who, p.note, { ...p.scene, blurb: undefined }]);
    const hub = hubAt(sys);
    // (her line under the system's name as she arrives, between the big systems: ui/hud.ts titleCard)
    if (!hub) add(i, 'title card', [JUNO_LOG[sys]]);
    if (hub) { add(i, 'hub', { ...hub, needs: undefined }); add(i, 'hub', hub.needs.map((n) => [n.why, n.step])); }
    add(i, 'residents', GATE_RESIDENTS[sys]);
    add(i, 'pause card', GATES.find((g) => g.script === sys));
    for (const b of BERTHS.filter((x) => x.stop === sys)) add(i, b.id, b);
    for (const id of BOARDS.filter((x) => x.stop === sys).flatMap((b) => b.cards)) add(i, id, card(id));
    for (const b of (TRAVEL[sys] ?? []).filter((x) => x.caller !== 'office')) add(i, b.id, b);
    for (const p of STORY_PLACES.filter((x) => mine.includes(x.stop))) add(i, p.id, p);
    add(i, 'echo', ECHOES.filter((e) => e.stop === sys).map((e) => e.line));
    add(i, 'close', CHAPTERS.filter((c) => c.stop === sys).map((c) => ({ ...c, next: undefined })));
    // Ada's memory, on the page as she leaves; the rest of her note is in the evidence file, for anybody who opens it
    for (const m of ADAS_MEMORIES.filter((x) => x.stop === sys)) { add(i, memoryFlag(m.n), [m.title, m.kept, ...pageOf(m), m.next.line, m.next.question]); add(i, `${memoryFlag(m.n)}, whole`, wholeOf(m)); }
    add(i, 'cover', COVER.filter((c) => mine.includes(c.stop)));
    add(i, 'feat', FEATS.filter((f) => mine.includes(f.stop)));
    add(i, 'Sentinel', [SEEN[sys], MEMORY[sys], WORD[sys], VERDICT[sys], SENTINEL_NAME[sys]]);
  });
  return shown;
}

const SHOWN = gather();

/** Who or what it is, the word for it, the first system it may turn up in, and where in it, in what words, it is explained. */
const INTRODUCED: Array<[what: string, word: RegExp, sys: Sys, where: string, says: RegExp]> = [
  // ── the world ──
  ['Cyrite', /Cyrite/, 'cerro', 'lessons', /purple rock.*That’s Cyrite\. Everything runs on it/],
  ['Kellern', /Kellern/, 'cerro', 'intro', /Owned by Kellern Mining/],
  ['Varo', /Varo\b/, 'cerro', 'intro', /ran Varo’s gate.*Forty thousand died/],
  ['the Thren', /Thren/, 'cerro', 'intro', /alien swarm: the Thren/],
  ['a Sentinel', /Sentinel/, 'cerro', 'intro', /machine that ran Varo’s gate, a Sentinel/],
  ['the Night Shift and Doris', /Night Shift|Doris/, 'cerro', 'intro', /Doris here, on the Night Shift: the station the government can’t find/],
  ['a Sentinel, again in the letter', /Sentinel/, 'cerro', 'story_wake', /Every Jump Gate has a Sentinel: a machine that thinks/],
  ['ADA-1', /ADA-1/, 'audit', 'story_wake', /I’m ADA-1, your ship’s computer/],
  ['the Thren, as the first one comes', /Thren/, 'cerro', 'first Thren', /Thren! The aliens from Varo/],
  ['Ada Aster', /\bAda\b(?!-)/, 'audit', 'story_wake', /I flew with your gran, Ada Aster, right up to the day she didn’t come back/],
  ['a Warden', /\bWardens?\b/, 'halden', 'halden_dock', /She was a Warden: she looked after one of the Sentinels/],
  ['Custody', /Custody/, 'audit', 'first Sentinel', /That’s Custody.*police/],
  ['the Promise', /\bPromise\b/, 'audit', 'sentinel_covenant', /We made a promise.*If you come in peace, you can come through/s],
  ['a Charter', /Charter/, 'halden', 'story_order', /a gate pass, called a Charter/],
  ['the outer systems', /outer systems/, 'narrows', 'story_calloway_narrows', /I run the outer systems/],
  ['the Drift', /the Drift\b/, 'halden', 'hub', /Families with nowhere to land/],
  ['the Drift, on the way everybody goes', /the Drift\b/, 'halden', 'warden_note_1', /Find the Drift next: the families nobody would let land/],
  ['the core', /\bthe core\b/, 'rift', 'warden_note_2', /the core that night: the rich worlds in the middle/],
  // (on a free port's screens, an emptied station and the Seam as well, until 1 January 2027: it is met once, at home)
  ['the Voice', /\b[Tt]he Voice\b/, 'h_forge', 'forge_voice', /WE ARE THE VOICE\. WE ARE THE FACTORY\. WE MADE THE SENTINELS/],
  ['a gate breaker, up close', /\b[Bb]reakers?\b/, 'halden', 'feat', /a gate breaker, a machine for shutting gates/],
  ['a gate breaker, on the way everybody goes', /\b[Bb]reakers?\b/, 'halden', 'warden_note_4', /the gate breakers: the machines that shut the gates/],
  ['the forty', /\b[Tt]he forty\b|\b[Ff]orty names\b/, 'y_nine', 'story_witnesses', /forty people sat in a room/],
  ['the First Sentinel', /First Sentinel/, 'h_forge', 'sc_ring', /the First Sentinel, the one all the others listen to/],
  ['the last gate, and the First Sentinel at it', /Threshold/, 'seam', 'warden_note_7', /The last gate’s called the Threshold\. The First Sentinel’s there, and all the others listen to it/],
  // ── the people ──
  ['Sam', /\bSam\b/, 'cerro', 'lessons', /Sam here, down the yard/],
  ['Ned', /\bNed\b/, 'audit', 'story_sam', /Go to Ned’s yard\. He owes me a favour/],
  ['Ilse Marrow', /Marrow/, 'audit', 'hr_ilse', /I was a Warden, with Ada/],
  // (Ilse's, since 1 January 2027: it was Owen Pike's, who only has notes on the boards now)
  ['the Quiet Line', /Quiet Line/, 'halden', 'story_order', /I run the Quiet Line: we help folk slip past the gates/],
  ['Adam Brook', /\bBrook\b/, 'audit', 'ml_hail', /Adam Brook, from Kellern accounts/],
  ['Hester', /\bHester\b/, 'halden', 'sc_toll', /I’m Hester\. I look after the mining crews/],
  ['Inspector Ashgrove', /Ashgrove/, 'rift', 'rift_checkpoint', /Inspector Ashgrove, Custody/],
  ['Governor Calloway', /Calloway/, 'narrows', 'story_calloway_narrows', /I’m Governor Calloway\. I run the outer systems/],
  ['the Patience', /the Patience\b/, 'narrows', 'story_calloway_narrows', /Governor Idris Calloway · aboard the Patience/],
  ['Councillor Oduya and Kessel Hold', /Oduya/, 'm_kessel', 'kessel_oduya', /I’m Councillor Oduya\. When the government shut the gates, Kessel said no/],
  ['Ma Saffi', /Saffi/, 'm_kessel', 'story_drift', /I’m Ma Saffi\. These are the Drift: families halfway home when the gates shut/],
  ['Dov Kessler', /\bDov\b/, 'b_kessler', 'belt_dov', /Dov Kessler, scrapper/],
  // (nobody from it is met any more: only Ada's whole note speaks of it)
  ['the Survey Office', /Survey Office/, 'b_kessler', 'warden_note_5, whole', /The Survey Office, the government’s scientists/],
  ['Dunne', /\bDunne\b/, 'b_kessler', 'sc_long_walk', /Dunne here\. I’ve got one engine working/],
  ['Tarik Silva', /Tarik/, 'b_kessler', 'pause card', /Tarik Silva draws the old gate routes by hand/],
  // (on the boards at the docks: who pinned it up says what they do)
  ['Quill', /\bQuill\b/, 'halden', 'posting needle', /Quill · racing pilot/],
  ['Owen Pike', /\bPike\b/, 'm_kessel', 'posting keep_distance', /Owen Pike · the Quiet Line/],
  ['Ossie Raine', /\bOssie\b/, 'd_lantern', 'deep_ossie', /Ossie Raine\. I run the ferry/],
  ['Ben Anand', /Anand/, 'y_nine', 'yards_anand', /Ben Anand\. I do the paperwork here/],
  ['Old Mirren', /Mirren/, 'y_nine', 'story_witnesses', /I’m Mirren.*my mother took the notes/],
  // (two initials until the Tollgate: Ben Anand said the name at Yard Nine until 1 January 2027, two systems early)
  ['L. C.', /L\. C\./, 'halden', 'halden_dock', /Every payment that night was signed off by an L\. C\. I don’t know who that is/],
  ['Lucan Calloway', /Lucan/, 'tollgate', 'tg_sentinel', /L\. C\.\? Lucan Calloway\. That’s his daughter, the Governor/],
  ['Halvard Brook, another Warden', /Halvard/, 'tollgate', 'warden_note_6, whole', /Halvard Brook and I were the only two Wardens/],
  ['Echo', /\bEcho\b/, 'h_forge', 'story_echo_sable', /I’m Echo\. I used to be part of the Voice/],
  ['Sable', /\bSable\b/, 'h_forge', 'story_echo_sable', /I’m Sable\. Born in the Drift, brought up by the Thren/],
  ['Noor Haddad', /\bNoor\b/, 'h_forge', 'sc_ring', /Noor Haddad\. I work for the Governor/],
  ['Oren Lisle', /\bOren\b/, 'l_toll', 'last_oren', /Oren Lisle\. I look after the Last Toll/],
  // ── a Sentinel’s name is its own to give, or a neighbour’s ──
  ['Maud', /\bMaud\b/, 'audit', 'sentinel_covenant', /used to call me Maud/],
];

describe('introductions', () => {
  it('says who or what each name is, where a player meets it', () => {
    const gone = INTRODUCED.filter(([, , , where, says]) => !SHOWN.some((x) => x.where === where && says.test(x.text))).map(([what, , , where, says]) => `${what}: ${where} does not say ${says}`);
    expect(gone).toEqual([]);
  });

  it('uses no name before the system that introduces it', () => {
    const early: string[] = [];
    for (const [what, word, sys] of INTRODUCED) {
      for (const x of SHOWN) if (x.sys < ROAD_ORDER.indexOf(sys) && word.test(x.text)) early.push(`${what}, in ${ROAD_ORDER[x.sys]} (${x.where}): ${x.text.slice(0, 120)}`);
    }
    expect(early).toEqual([]);
  });

  // The three twists (the calmer story, step 4, 1 January 2027): each was given away by somebody else first.
  it('keeps each twist for the one who tells it', () => {
    // (`own`: her own system may say it too, after her. The Tollgate's script holds the Governor's call for Norman: tests/storyflow.test.ts)
    const before = (sys: Sys, where: string, re: RegExp, own = false) => {
      const at = ROAD_ORDER.indexOf(sys);
      return SHOWN.filter((x) => (x.sys < at || (!own && x.sys === at && !x.where.startsWith(where))) && re.test(x.text)).map((x) => `${ROAD_ORDER[x.sys]} (${x.where}): ${x.text.slice(0, 120)}`);
    };
    // 1. Ada helped shut the gates: she says it herself, at the Narrows. (Until then she is a good Warden who never came back)
    expect(before('narrows', 'warden_note_1', /\b(Ada|[Ss]he)\b[^.]*\b(helped|locked|switched|shut)\b[^.]*\b(gate|gates|Sentinel|Sentinels|her off|them off|them down)\b/)).toEqual([]);
    // 2. L. C. is the Governor's father: two letters until Norman says so, as she looks at the Governor's ship (the word for it covers the name)
    expect(before('tollgate', 'tg_sentinel', /father signed|Lucan/, true)).toEqual([]);
    // (nor does she say it herself as she arrives, ten seconds before him: "She wants to talk about her dad", until 2 January 2027)
    expect(JUNO_LOG.tollgate).not.toMatch(/Lucan|\b(dad|father)\b/);
    // 3. the Thren come for Cyrite: Wren's warning at Kessel Hold, and nobody says what it meant at Varo until Hollowforge
    expect(before('m_kessel', 'walk_rule', /Thren[^.]*\b(follow|come for|after)\b[^.]*Cyrite|Cyrite[^.]*Thren[^.]*\b(follow|come)/)).toEqual([]);
    expect(before('h_forge', '', /\b(led|lured|brought)\b[^.]*\bThren\b[^.]*Varo|Thren[^.]*\b(were led|was led)\b/)).toEqual([]);
  });

  it('shows who is calling, beside every name on the radio', () => {
    // the Governor's title is in her name, and a name that ends small is what they do ("Settlement steward")
    const known = (from: string): boolean => from.includes(' · ') || !!ROLE_OF[from] || from.startsWith('Governor ') || /^[a-z]/.test(from.split(' ').at(-1)!);
    const nameless = new Set(SCRIPT.flatMap((r) => ('radio' in r.do && weightOf({ id: `story_${r.id}`, caller: r.do.radio.caller }) === 'story' && !known(r.do.radio.from) ? [r.do.radio.from] : [])));
    expect([...nameless]).toEqual([]);
  });

  it('reads the whole roll of Sentinels at the last gate in one breath', () => {
    const all = rollCall(Object.keys(SENTINEL_NAME));
    expect(all.split(/\s+/).length).toBeLessThanOrEqual(32);
    for (const name of Object.values(SENTINEL_NAME)) expect(all).toContain(name);
  });
});
