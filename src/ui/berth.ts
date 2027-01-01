import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { artImg } from './art';
import { HUB_BERTH } from '../content/art';
import { FACE_OF } from '../content/faces';
import type { BerthDef } from '../content/berths';
import { t } from '../i18n';

// ── a berth: the cast face to face (content/berths.ts) ────────────────────
// Docked at a hub's port, the people present talk to Juno, one line at a time,
// while the world waits. Each line stays on the page above the next, so it
// reads as a conversation, not a stream. Juno's own lines are the button: the
// player says them. The last button goes back to the dock; or, when the host
// asks a favour (BerthDef.ask), the last two are her yes and her no.

export class BerthPanel {
  private off: (() => void) | null = null;
  private opened = 0;
  private at = 0;
  private def: BerthDef | null = null;
  private onDone: ((yes: boolean) => void) | null = null;
  /** The favour is on the table since then: her yes and her no are up (0: not yet). */
  private askedAt = 0;
  /** Which of the two the keys and the pad stand on. */
  private yes = true;

  get open(): boolean { return !$('berth').hidden; }

  /** `onDone`: what she said to the favour it asked (true where it asked none). */
  show(def: BerthDef, place: string, onDone: (yes: boolean) => void): void {
    this.close();
    this.def = def;
    this.onDone = onDone;
    this.at = 0;
    this.askedAt = 0;
    this.opened = performance.now();
    $('bt-k').textContent = `${t('Berth')} · ${t(place)}`;
    $('bt-t').textContent = def.cast.map((c) => t(c)).join(' · ');
    const face = def.cast[0] && FACE_OF[def.cast[0]] ? artImg('contact', FACE_OF[def.cast[0]]!, 'bt-host') : null;
    $('bt-back').replaceChildren(...(face ? [face] : []));
    // the dock behind the panel, dim and soft (art delivery of 6 December 2026)
    const dock = HUB_BERTH[def.stop] ? artImg('berth', HUB_BERTH[def.stop]!, 'bt-dock') : null;
    $('berth').querySelector('.bt-dock')?.remove();
    if (dock) $('berth').prepend(dock);
    $('bt-lines').replaceChildren();
    const go = $('bt-go');
    go.onclick = guarded(this.opened, () => (this.askedAt ? this.answer(true) : this.next()));
    go.onpointerdown = (e) => e.stopPropagation();
    const no = $('bt-no');
    no.hidden = true;
    no.onclick = guarded(this.opened, () => this.answer(false));
    no.onpointerdown = (e) => e.stopPropagation();
    $('berth').hidden = false;
    this.next();
    this.off = keys((e) => {
      if (this.askedAt) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') return this.answer(true), true;
        if (e.code === 'Digit2' || e.code === 'Numpad2') return this.answer(false), true;
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'Tab'].includes(e.code)) return this.stand(!this.yes), true;
      }
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return (this.askedAt ? this.answer(this.yes) : this.next()), true;
      return ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyF', 'KeyQ', 'Escape'].includes(e.code);
    });
  }

  close(): void {
    this.off?.();
    this.off = null;
    $('berth').hidden = true;
  }

  padInput(p: PadEdges): void {
    if (!this.open || performance.now() - this.opened < GUARD) return;
    if (this.askedAt && (p.left || p.right || p.up || p.down)) this.stand(!this.yes);
    else if (this.askedAt && p.b) this.answer(false);
    else if (p.a) { if (this.askedAt) this.answer(this.yes); else this.next(); }
  }

  /** Her yes or her no to the favour; not in the moment the two come up, so a run of taps through the talk answers nothing. */
  private answer(yes: boolean): void {
    if (performance.now() - this.askedAt < GUARD) return;
    this.done(yes);
  }

  /** The keys' and the pad's mark on one of the two. */
  private stand(yes: boolean): void {
    this.yes = yes;
    $('bt-go').classList.toggle('on', yes);
    $('bt-no').classList.toggle('on', !yes);
  }

  /** Say the lines up to Juno's next one (or the end); the button then says hers, or leaves. */
  private next(): void {
    const d = this.def;
    if (!d) return;
    const list = $('bt-lines');
    // the button said Juno's line: it goes on the page as hers
    if (this.at < d.lines.length && d.lines[this.at]!.who === 'Juno' && list.childElementCount) list.append(this.row(d.lines[this.at++]!.who, d.lines[this.at - 1]!.text));
    else if (this.at >= d.lines.length) return this.done(true);
    // the others' lines until Juno speaks: one a press, each one under the last
    if (this.at < d.lines.length && d.lines[this.at]!.who !== 'Juno') list.append(this.row(d.lines[this.at]!.who, d.lines[this.at++]!.text));
    for (const li of list.children) li.classList.remove('now');
    list.lastElementChild?.classList.add('now');
    list.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const nextLine = d.lines[this.at], ask = nextLine ? undefined : d.ask;
    const go = $('bt-go'), no = $('bt-no');
    go.textContent = nextLine?.who === 'Juno' ? t(nextLine.text) : nextLine ? t('Continue') : ask ? t(ask.yes) : t('Back to the dock');
    go.classList.toggle('juno', nextLine?.who === 'Juno' || !!ask);
    no.hidden = !ask;
    if (!ask) { go.classList.remove('on'); return; }
    no.textContent = t(ask.no.text);
    this.askedAt = performance.now();
    this.stand(true);
  }

  private row(who: string, text: string): HTMLElement {
    // the same speaker again: no second name or face, the words run on under the last
    const prev = $('bt-lines').lastElementChild as HTMLElement | null;
    if (prev?.dataset.who === who) { const li = h('li', `bt-l ${who === 'Juno' ? 'juno' : who === 'ADA-1' ? 'core' : 'cast'} cont`, '', h('div', 'bt-say', '', h('p', '', t(text)))); li.dataset.who = who; return li; }
    const kind = who === 'Juno' ? 'juno' : who === 'ADA-1' ? 'core' : 'cast';
    // someone not yet drawn keeps the face's place with their initial, so the words stay in their column
    const face = kind !== 'cast' ? null : FACE_OF[who] ? artImg('contact', FACE_OF[who]!, 'bt-face') : h('i', 'bt-face bt-blank', t(who).slice(0, 1));
    const mark = kind === 'core' ? h('i', 'core-pulse') : null;
    const li = h('li', `bt-l ${kind}`, '', face, h('div', 'bt-say', '', h('b', 'bt-who', '', mark, document.createTextNode(t(who))), h('p', '', t(text))));
    li.dataset.who = who;
    return li;
  }

  private done(yes: boolean): void {
    if (performance.now() - this.opened < GUARD) return;
    const f = this.onDone;
    this.onDone = null;
    this.def = null;
    this.close();
    f?.(yes);
  }
}
