import { SHALL_I, TOLD_OREN } from '../content/endings';
import { authoredEnd, choices, choose, needsOf, type Choice } from '../sim/endings';
import type { Journey } from '../sim/journey';
import { artImg } from './art';
import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { t } from '../i18n';

// ── the Threshold ─────────────────────────────────────────────────────────
// Through the last lane, the file is still aboard. Ada's last memory is read
// first, on the page of the others (ui/close.ts). Then the First Sentinel's
// question is hers to answer: the panel shows all four endings, the open ones
// to choose (a number key, a tap, or the arrows and Enter), the shut ones with
// what they would have needed. A choice turns the panel to its epilogue, and
// the way on closes it.

/** The arrows read down a page of words longer than the window (an epilogue on a phone). */
const READ: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };
const read = (e: KeyboardEvent): boolean => {
  const d = READ[e.code];
  if (d) $('ending').scrollBy({ top: d * 90 });
  return !!d;
};

/** How many endings stand in a row: one on a desktop, two on a phone (main.css `.ends`). */
const across = (): number => getComputedStyle($('en-l')).gridTemplateColumns.split(' ').length;

export class EndingPanel {
  private off: (() => void) | null = null;
  private opened = 0;
  private sel = 0;
  private list: Choice[] = [];
  private onDone: (() => void) | null = null;
  private onFlyOn: (() => void) | null = null;
  private j: Journey | null = null;

  get open(): boolean {
    return !$('ending').hidden;
  }

  /** The choice. `onDone` runs once the epilogue has been read. */
  show(j: Journey, onDone: () => void, onFlyOn: (() => void) | null = null): void {
    this.close();
    this.j = j;
    this.onDone = onDone;
    this.onFlyOn = onFlyOn;
    this.opened = performance.now();
    this.list = choices(j);
    this.sel = Math.max(0, this.list.findIndex((c) => c.open));
    this.ask(j);
  }

  /** The four endings, open and shut. */
  private ask(j: Journey): void {
    this.off?.();
    this.off = null;
    this.opened = performance.now();
    $('en-k').textContent = `${t('The Threshold')} · ${t('day {n}', { n: Math.floor(j.day) + 1 })}`;
    // on the road it is the First Sentinel that asks, and it has heard what she told Oren it was all for
    const told = authoredEnd(j) ? TOLD_OREN.find((o) => j.carry.flags.includes(o.flag)) : undefined;
    $('en-t').textContent = t(authoredEnd(j) ? 'The First Sentinel’s waiting' : 'What do you tell them?');
    $('en-s').textContent = authoredEnd(j) ? `“${[told && t(told.text), t(SHALL_I)].filter(Boolean).join(' ')}”` : t('You’re through, and you’ve still got the file. It’s up to you now.');
    $('en-go').hidden = true;
    $('en-keys').hidden = false;
    $('en-epi').replaceChildren();
    $('ending').hidden = false;
    $('ending').scrollTop = 0;
    this.render();
    this.off = keys((e) => {
      const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(e.code);
      if (i >= 0) return this.pick(i), true;
      if (e.code === 'ArrowUp') return this.move(-across()), true;
      if (e.code === 'ArrowDown') return this.move(across()), true;
      if (e.code === 'ArrowLeft') return this.move(-1), true;
      if (e.code === 'ArrowRight' || e.code === 'Tab') return this.move(1), true;
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return this.pick(this.sel), true;
      return ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyF', 'Escape'].includes(e.code);
    }, ['ArrowUp', 'ArrowDown']);
  }

  close(): void {
    this.off?.();
    this.off = null;
    $('en-on').hidden = true;
    $('ending').hidden = true;
  }

  padInput(p: PadEdges): void {
    if (!this.open || performance.now() - this.opened < GUARD) return;
    if (!$('en-go').hidden) { if (p.a) this.onFlyOn ? this.flyOn() : this.done(); else if (p.b && this.onFlyOn) this.done(); return; }
    if (p.up) this.move(-across());
    else if (p.down) this.move(across());
    else if (p.left) this.move(-1);
    else if (p.right) this.move(1);
    else if (p.a) this.pick(this.sel);
  }

  private render(): void {
    $('en-l').replaceChildren(...this.list.map((c, i) => {
      const li = h('li', `${c.open ? 'on' : 'shut'}${i === this.sel ? ' sel' : ''}`, '',
        h('b', '', `${i + 1} · ${t(c.def.name)}`), h('span', 'kind', t(c.open ? 'open' : 'shut')),
        h('p', '', t(c.def.pitch)), c.open || !this.j ? null : h('p', 'need', needsOf(this.j, c.def)),
        // ADA-1's word under an ending, on the road while she is aboard 
        c.def.core && this.j && authoredEnd(this.j) && !this.j.carry.flags.includes('implant_burned') ? h('p', 'core', `${t('ADA-1')}: ${t(c.def.core)}`) : null);
      if (c.open) {
        li.setAttribute('role', 'button');
        li.onclick = guarded(this.opened, () => this.pick(i));
        li.onpointerdown = (e) => e.stopPropagation();
      }
      return li;
    }));
  }

  private move(d: number): void {
    const n = this.list.length;
    for (let k = 1; k <= n; k++) {
      const i = (((this.sel + d * k) % n) + n) % n;
      if (this.list[i]?.open) { this.sel = i; break; }
    }
    this.render();
  }

  private pick(i: number): void {
    const c = this.list[i];
    if (!c?.open || !this.j) return;
    const lines = choose(this.j, c.def.id);
    if (!lines) return;
    this.off?.();
    this.opened = performance.now();
    $('en-k').textContent = t('Epilogue');
    $('en-t').textContent = t(c.def.name);
    // (not the words of the answer she has just picked, over again)
    $('en-s').textContent = '';
    $('en-l').replaceChildren();
    $('en-epi').replaceChildren(...[artImg('ending', c.def.id, 'en-pic')].filter((x): x is HTMLImageElement => !!x), ...lines.map((l) => h('p', '', t(l))));
    const go = $('en-go');
    go.hidden = false;
    $('en-keys').hidden = true;
    go.textContent = t(this.onFlyOn ? 'End the journey here' : 'Go on');
    go.onclick = guarded(this.opened, () => this.done());
    go.onpointerdown = (e) => e.stopPropagation();
    // fly on past the ending into the Expanse (sim/expanse.ts): the same ship, no end
    const on = $('en-on');
    on.hidden = !this.onFlyOn;
    on.textContent = t('Fly on · the Expanse');
    on.onclick = guarded(this.opened, () => this.flyOn());
    on.onpointerdown = (e) => e.stopPropagation();
    $('ending').scrollTop = 0;
    this.off = keys((e) => {
      if (e.code === 'KeyF' && this.onFlyOn) return this.flyOn(), true;
      if (e.code === 'KeyE' && this.onFlyOn) return this.done(), true;
      // the ship flies on by default: the ending is already told
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return this.onFlyOn ? this.flyOn() : this.done(), true;
      return read(e) || ['ArrowLeft', 'ArrowRight', 'Tab', 'Escape'].includes(e.code);
    }, Object.keys(READ));
  }

  private flyOn(): void {
    const fn = this.onFlyOn;
    this.onDone = null;
    this.onFlyOn = null;
    this.close();
    fn?.();
  }

  private done(): void {
    const fn = this.onDone;
    this.onDone = null;
    this.close();
    fn?.();
  }
}
