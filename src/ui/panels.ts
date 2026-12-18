import { COSMETICS, UNLOCKS } from '../content/unlocks';
import { SURVIVAL, SURVIVALS, survivalOf, type SurvivalId } from '../content/survival';
import { ENDING_BY_ID, ENDINGS } from '../content/endings';
import { FRAGMENTS_ALL } from '../content/story';
import { OBSERVATIONS } from '../content/situations';
import { FEATURES, FEATURE_ORDER, metFlag } from '../content/features';
import { bestsOf, grants, type Profile, type Recorded } from '../meta/profile';
import { identity } from '../sim/build';
import { artImg, artUrl } from './art';
import { paintTip, pickTip, tipsFor } from './tipcard';
import type { Device } from '../input/types';
import { HUB_REGION, REGION_NAME, UNLOCK_SPEC, type SlotId } from '../content/art';
import { ECHOES, echoFlag } from '../content/echoes';
import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { VARIANTS } from '../sim/enemies';
import type { RunStats } from '../sim/run';
import { num, plural, t } from '../i18n';

// ── the panels ────────────────────────────────────────────────────────────
// The run report (the refit cards are ui/refit.ts, comms cards and the hail
// ui/comms.ts, the port ui/port.ts) and the start screen's options. Each stop is a modal sheet that
// the world waits on. Every panel ignores input for its first moments and
// never answers a held key: a hail opens with the trigger down, and a run
// ends with keys held.

export const mmss = (s: number) => { const r = Math.max(0, Math.round(s)); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
const fmt = num;

// ── the run report ────────────────────────────────────────────────────────

/** What hurt, in words: "rock", "fire:scout" or "ram:raptor" to a phrase. */
export function damageWord(src: string): string {
  const [kind, who, how] = src.split(':');
  const name = () => t((who && VARIANTS[who]?.label) || 'Enemy');
  switch (kind) {
    case 'fire': return who === 'plasma' ? t('Plasma torpedoes') : who === 'capital' ? t('Capital ship fire') : t('{name} fire', { name: name() });
    case 'ram': return who === 'capital' ? t('Rammed by a capital ship') : t('Rammed by: {name}', { name: name() });
    case 'beam': return who === 'capital' ? t('Capital ship beams') : t('{name} beams', { name: name() });
    default: return t(DAMAGE_WORD[kind ?? ''] ?? cap(kind ?? src));
  }
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const DAMAGE_WORD: Record<string, string> = {
  rock: 'Rock', bulwark: 'Bulwarks', web: 'Thren webs', volatile: 'Volatile rock', blast: 'Blasts', lightning: 'Lightning', artillery: 'Shells', anomaly: 'The anomaly',
};

/** A picture beside a found entry in the Archive, if the build has one. Entries not yet found show nothing, so nothing is given away. */
function pictured(li: HTMLElement, slot: SlotId, id: string, got: boolean): HTMLElement {
  const img = got ? artImg(slot, id, 'ar-pic') : null;
  if (img) { li.classList.add('pic'); li.prepend(img); }
  return li;
}

export class SummaryPanel {
  private off: (() => void) | null = null;
  private pad: { opened: number; go: () => void } | null = null;
  /** Where the pause menu's settings face lives, to give it back. */
  private home: { parent: Node; next: Node | null } | null = null;

  constructor() {
    // the settings face's own Back returns to the run's numbers while it is lent here
    $('p-back').addEventListener('click', () => { if (this.setOpen) this.settings(false); });
  }

  get setOpen(): boolean {
    return $('summary').classList.contains('set-on');
  }

  show(r: RunStats, rec: Recorded, onAgain: () => void, device: Device = 'keyboard'): void {
    this.close();
    const opened = performance.now();
    const p = rec.previous;
    const breakout = r.mode === 'breakout';
    const box = $('summary');
    box.classList.toggle('alert', !r.escaped);
    $('sum-k').textContent = t(r.escaped ? 'Escaped' : 'Hull breach');
    // the wrecked Wayward behind a breach; the calm cast-off after an escape
    const url = artUrl('debrief', r.escaped ? 'castoff' : 'breach');
    $('sum-art').style.backgroundImage = url ? `url("${url}")` : '';
    box.classList.toggle('pic', !!url);
    $('sum-t').textContent = t(r.escaped ? 'Through the gate' : breakout ? 'Caught in the home system' : rec.newBest ? 'New best' : 'Run complete');
    // what did it: the kicker already says hull breach
    $('sum-s').textContent = r.escaped ? t('Escaped with {n} Cyrite remaining', { n: r.cyriteLeft }) : damageWord(r.cause || 'rock');
    // the Arcade's score is only ever compared with its own difficulty: the light top right says which
    $('sum-state-p').hidden = breakout;
    $('sum-state').textContent = breakout ? '' : t(survivalOf(r.survival).name);
    $('sum-score').textContent = fmt(r.score);
    // the best to beat: the one before this run (this run, if it is the new one)
    $('sum-pb').textContent = rec.newBest ? fmt(r.score) : p.score > 0 ? fmt(p.score) : '—';
    $('sum-new').hidden = !rec.newBest;
    $('sum-best').classList.toggle('up', rec.newBest);
    const dot = () => h('i', 'dot', '·');
    $('sum-line').replaceChildren(
      h('span', '', `${mmss(r.time)} ${t(r.escaped ? 'to the lane' : 'survived')}`), dot(),
      h('span', '', plural(r.refit, '{n} refit', '{n} refits')), dot(),
      h('span', '', plural(r.kills, '{n} kill', '{n} kills')),
    );
    $('sum-ship').textContent = t(r.identity);

    const un = $('sum-unlocks');
    un.replaceChildren();
    if (rec.unlocked.length) {
      un.append(h('span', 'k', `${t('Unlocked')} · ${rec.unlocked.length}`));
      for (const u of rec.unlocked) un.append(h('p', '', '', h('b', '', `${t(u.name)}. `), document.createTextNode(t(u.text))));
    }
    const tip = pickTip(tipsFor(breakout ? 'breakout' : 'arcade', device), null);
    $('sum-tip').hidden = !tip;
    if (tip) paintTip(tip, device, $('sum-key'), $('sum-cat'), $('sum-tline'));

    box.hidden = false;
    box.onpointerdown = (e) => e.stopPropagation();
    const again = $<HTMLButtonElement>('again');
    const go = () => { this.close(); onAgain(); };
    this.pad = { opened, go };
    again.onclick = guarded(opened, go);
    $('sum-set').onclick = guarded(opened, () => this.settings(true));
    // the Arcade keeps nothing to save: leaving is the title again
    $('sum-exit').onclick = guarded(opened, () => location.reload());
    for (const id of ['again', 'sum-set', 'sum-exit']) $(id).onpointerdown = (e) => e.stopPropagation();
    setTimeout(() => again.focus({ preventScroll: true }), GUARD);
    this.off = keys((e) => {
      if (this.setOpen) {
        if (e.code === 'Escape' || e.code === 'Backspace') return this.settings(false), true;
        return false;
      }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        // Enter answers the button in focus; with none of the others in focus, it plays again
        const f = document.activeElement;
        if (f instanceof HTMLButtonElement && f !== again && box.contains(f)) return f.click(), true;
        return go(), true;
      }
      if (e.code === 'Tab') return false;
      // Space would click the focused button on keyup, with the trigger still held from the run: swallow it
      return e.code === 'Space' || e.code.startsWith('Arrow') || e.code.startsWith('Digit') || e.code.startsWith('Key');
    });
  }

  /** Lend the pause menu's settings face to this screen, or give it back. */
  private settings(on: boolean): void {
    const face = $('settings');
    const box = $('summary');
    if (on && !this.home) {
      this.home = { parent: face.parentNode!, next: face.nextSibling };
      $('sum-setface').append(face);
    } else if (!on && this.home) {
      this.home.parent.insertBefore(face, this.home.next);
      this.home = null;
    }
    box.classList.toggle('set-on', on);
    (on ? $('p-back') : $('sum-set')).focus({ preventScroll: true });
  }

  close(): void {
    this.off?.();
    this.off = null;
    this.pad = null;
    if (this.home) this.settings(false);
    $('summary').hidden = true;
  }

  /** A gamepad: A plays again (after a longer guard: a run ends with buttons held); B leaves the settings. */
  padInput(p: PadEdges): void {
    const pad = this.pad;
    if (this.setOpen) { if (p.b) this.settings(false); return; }
    if (pad && p.a && performance.now() - pad.opened >= GUARD * 2) pad.go();
  }
}

// ── the start screen: records, the survival mode, the language; the Archive ─
// The Archive replaces the logbook: the file (the endings reached, and what
// the Archive kept of it), the journeys, the people met, and the unlocks.
// The title no longer has a button for it; logbook(true) still opens it.

/** What each survival mode is as a difficulty, under its name. */
const LEVEL: Record<SurvivalId, string> = { drifter: 'Easy', prospector: 'Normal', raider: 'Hard' };

export class StartOptions {
  /** The difficulty step is choosing for the Arcade (its own, remembered apart from the Story's). */
  arcade = false;

  constructor(private readonly profile: Profile, private readonly onChange: () => void) {
    $('logbook-x').addEventListener('click', () => this.logbook(false));
    $('logbook').addEventListener('pointerdown', (e) => e.stopPropagation());
    this.render();
  }

  get logbookOpen(): boolean {
    return !$('logbook').hidden;
  }

  render(): void {
    const p = this.profile;
    const rec = $('records');
    rec.replaceChildren();
    if (p.life.runs) {
      // the Arcade's records at its last difficulty, named, so a best is never read against another difficulty
      const { best } = bestsOf(p, p.arcadeSurvival);
      rec.append(h('span', '', t('Best · {mode}', { mode: t(survivalOf(p.arcadeSurvival).name) }), h('b', '', fmt(best.score))), h('span', '', t('Longest'), h('b', '', mmss(best.time))), h('span', '', t('Runs'), h('b', '', String(p.life.runs))));
    }
    // the survival mode: Drifter, Prospector or Raider, with what the one picked means and how it differs, written under it
    const mods = $('mods');
    const cur = (): SurvivalId => (this.arcade ? p.arcadeSurvival : p.survival);
    mods.replaceChildren(...SURVIVALS.map((m) => {
      const b = h('button', 'st-row dif', '', h('span', 'st-t', t(m.name)), h('span', 'st-s', t(LEVEL[m.id]))) as HTMLButtonElement;
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(cur() === m.id));
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (cur() !== m.id) {
          if (this.arcade) p.arcadeSurvival = m.id;
          else p.survival = m.id;
          this.render();
          this.onChange();
          // the pick keeps the focus after the rows are drawn again, so the keys carry on from it
          document.querySelector<HTMLElement>(`#mods .dif:nth-child(${SURVIVALS.indexOf(m) + 1})`)?.focus({ preventScroll: true });
        }
        // choosing a difficulty only chooses it: Start is the way in (owner, 18 December 2026), so a pick never replaces a save
      });
      // what a row means shows while it is under the pointer or the focus, and settles back on the pick when they leave
      b.addEventListener('pointerenter', () => this.preview(m.id));
      b.addEventListener('focus', () => this.preview(m.id));
      return b;
    }));
    mods.onpointerleave = () => this.preview(cur());
    this.preview(cur());
    const paint = $('paint');
    paint.replaceChildren();
    const owned = ['engine-stock', ...grants(p).filter((g) => COSMETICS[g])];
    if (owned.length > 1) {
      for (const id of owned) {
        const b = h('button', '', t(COSMETICS[id]!.name)) as HTMLButtonElement;
        b.type = 'button';
        b.setAttribute('aria-pressed', String(p.cosmetic === id));
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', (e) => { e.stopPropagation(); p.cosmetic = id; this.render(); this.onChange(); });
        paint.append(b);
      }
    }
  }

  /** The difficulty's preview: its line, the three pips and, in Story, what a wreck costs. */
  private preview(id: SurvivalId): void {
    const K = SURVIVAL[id];
    const pic = artImg('survival', id, 'sv-img');
    $('sv-pic').hidden = !pic;
    $('sv-pic').replaceChildren(...(pic ? [pic] : []));
    $('sv-t').textContent = t(K.tag);
    $('diff-s').textContent = t(K.text);
    const pips = (n: number, cls: string) => h('i', cls, '', ...[1, 2, 3].map((k) => h('s', k <= n ? 'on' : '')));
    $('sv-scale').replaceChildren(
      h('span', 'sv-c sky', '', h('em', '', t('Skies')), pips(K.scale.sky, 'sky')),
      h('span', 'sv-c', '', h('em', '', t('Mining')), pips(K.scale.mining, '')),
      h('span', 'sv-c', '', h('em', '', t('Wrecks')), pips(K.scale.wrecks, '')),
    );
    $('sv-rule').textContent = t('Wrecked? You drift on, a share of your stores gone. {n} wrecks in one region and you fly it again.', { n: K.voyage.wrecks });
  }

  logbook(on: boolean): void {
    const p = this.profile;
    if (on) {
      const a = p.archive;
      $('ar-e').replaceChildren(...ENDINGS.map((e) => {
        const got = a.endings.includes(e.id);
        return pictured(h('li', got ? 'on' : '', '', h('b', '', got ? t(e.name) : '???'), h('span', 'kind', t(got ? 'reached' : 'ending')), h('p', '', t(got ? e.file : e.pitch))), 'ending', e.id, got);
      }));
      $('ar-s').replaceChildren(...FRAGMENTS_ALL.map((f) => {
        const got = a.records.includes(f.flag);
        return pictured(h('li', got ? 'on' : '', '', h('b', '', got ? t(f.name) : '???'), h('span', 'kind', t(got ? 'found' : 'missing')), h('p', '', t(got ? f.line : f.where))), 'file', f.flag, got);
      }));
      $('ar-o').replaceChildren(...OBSERVATIONS.map((o) => {
        const got = (a.sightings ?? []).includes(o.flag);
        return pictured(h('li', got ? 'on' : '', '', h('b', '', got ? t(o.name) : '???'), h('span', 'kind', t(got ? 'seen' : 'unseen')), h('p', '', got ? `${t(o.line)} ${t(o.theory)}` : t('Somewhere out there.'))), 'sighting', o.flag, got);
      }));
      // the nights the Sentinels kept (content/echoes.ts), once one has played back round her
      $('ar-x').replaceChildren(...ECHOES.map((e) => {
        const got = (a.sightings ?? []).includes(echoFlag(e.stop)), region = HUB_REGION[e.stop] ?? '';
        return pictured(h('li', got ? 'on' : '', '', h('b', '', got ? t(REGION_NAME[region] ?? region) : '???'), h('span', 'kind', t(got ? 'played' : 'unheard')), h('p', '', t(got ? e.line : 'A Sentinel kept that night. Wake it to see it.'))), 'echo', region, got);
      }));
      // the night the gates went dark, across the top (art delivery, 15 December 2026)
      const key = artImg('key', 'severance', 'ar-key');
      $('ar-key').replaceChildren(...(key ? [key] : []));
      $('ar-key').hidden = !key;
      $('ar-f').replaceChildren(...FEATURE_ORDER.map((id) => {
        const got = (a.sightings ?? []).includes(metFlag(id)), d = FEATURES[id];
        return pictured(h('li', got ? 'on' : '', '', h('b', '', got ? t(d.name) : '???'), h('span', 'kind', t(got ? 'met' : 'not met')), h('p', '', t(got ? d.blurb : 'Not met yet.'))), 'phenomenon', id, got);
      }));
      $('ar-j').replaceChildren(...a.journeys.slice(0, 12).map((r) => h('li', r.end === 'through' ? '' : 'lost', '',
        h('b', '', t(r.ending ? ENDING_BY_ID[r.ending].name : r.end === 'through' ? 'Through' : r.end === 'captured' ? 'Taken' : 'Lost')),
        h('span', '', [plural(r.jumps, '{n} jump', '{n} jumps'), plural(r.days, '{n} day', '{n} days'), plural(r.wrecks, '{n} wreck', '{n} wrecks'), r.hardcore ? t('hardcore') : ''].filter(Boolean).join(' · ')))));
      $('ar-p').textContent = a.people.map((p) => t(p)).join(' · ');
      const list = $('logbook-l');
      list.replaceChildren(...UNLOCKS.map((u) => {
        const got = p.earned.includes(u.id);
        const spec = UNLOCK_SPEC[u.id];
        return pictured(h('li', got ? 'on' : '', '', h('b', '', got ? t(u.name) : '???'), h('span', 'kind', t(u.kind)), h('p', '', t(got ? u.text : u.hint))), spec ? 'spec' : 'unlock', spec ?? u.id, got);
      }));
      $('logbook-s').textContent = [plural(a.journeys.length, '{n} journey', '{n} journeys'), t('{n} of {of} endings', { n: a.endings.length, of: ENDINGS.length }), t('{n} of {of} pieces of the Severance', { n: a.records.length, of: FRAGMENTS_ALL.length }), t('{n} of {of} sightings', { n: (a.sightings ?? []).filter((x) => OBSERVATIONS.some((o) => o.flag === x)).length, of: OBSERVATIONS.length }), t('{n} of {of} unlocks', { n: p.earned.length, of: UNLOCKS.length }), t('none of it makes the ship stronger')].join(' · ');
    }
    $('logbook').hidden = !on;
  }
}

export { identity };
