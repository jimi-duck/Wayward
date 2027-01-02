import { $, h } from './dom';
import { t } from '../i18n';
import type { Journey } from '../sim/journey';
import { storySoFar } from '../sim/sofar';
import { wallRegion } from '../sim/wall';
import { viewOf } from '../sim/chart';
import { scriptKey } from '../sim/road';
import { SENTINEL_NAME } from '../content/sentinels';
import { wholeNote } from './note';

// ── the pause card's Story so far face (sim/sofar.ts; owner, 11 December 2026) ──
// What the game is about, for a player back after a week: the world in three lines, the Sentinels, what she knows, who
// is after her. Read only; Back or Backspace returns to the plate.

const STATE: Record<string, string> = { awake: 'Awake', dark: 'Forced · dark', asleep: 'Offline' };

export function fillSoFar(j: Journey): void {
  const c = j.chart;
  const set = c.regionSet ?? 'three';
  const name = (script: string): string => {
    if (script === 'first') return t('Your first gate');
    const sys = c.systems.find((s) => scriptKey(c, s) === script);
    return sys ? sys.name : t('A gate ahead');
  };
  const v = storySoFar(j.carry.flags, name, wallRegion(j.trail.length, viewOf(c, j.at), set), set);
  $('sf-world').replaceChildren(...v.world.map((l) => h('p', '', t(l))));
  const sent = $('sf-sent');
  $('sf-sent-s').hidden = !v.sentinels.length;
  $('sf-count').textContent = t('{n} of {of} awake', { n: v.awake, of: v.of });
  // one she has woken goes by its own name: the government took the names, and she gives them back (content/sentinels.ts)
  const who = (s: { script: string; name: string; state: string }) => (s.state === 'awake' && SENTINEL_NAME[s.script] ? `${t(SENTINEL_NAME[s.script]!)} · ${s.name}` : s.name);
  sent.replaceChildren(...v.sentinels.map((s) => h('li', s.state, '', h('span', 'k', who(s)), h('span', 'v', t(STATE[s.state]!)))));
  const known = $('sf-known');
  known.replaceChildren(...(v.known.length ? v.known.map((l) => h('li', '', t(l))) : [h('li', 'none', t('Nothing proved yet.'))]));
  $('sf-lead').textContent = v.lead;
  $('sf-ada-s').hidden = !v.memories.length;
  $('sf-ada-n').textContent = t('{n} of {of}', { n: v.memories.length, of: 8 });
  $('sf-ada').replaceChildren(...v.memories.map((m) => wholeNote(m, `${m.n} · ${t(m.title)}`)));
  $('sf-hunt-s').hidden = !v.hunters.length;
  $('sf-hunt').replaceChildren(...v.hunters.map((l) => h('li', '', t(l))));
}
