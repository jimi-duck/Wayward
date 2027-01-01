import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { artImg } from './art';
import { HUB_BERTH } from '../content/art';
import { FACE_OF } from '../content/faces';
import type { BerthDef } from '../content/berths';
import { t } from '../i18n';

// ── a berth: the cast face to face (content/berths.ts) ────────────────────
// On her way out of a hub's port (the shop comes first, ui/port.ts), or with a
// boat alongside that came out to her (World.stepBoat), the people there talk to
// Juno, one line at a time, while the world waits. Each line stays on the page
// above the next, so it reads as a conversation, not a stream. Juno's own lines
// are the button: the player says them. The last button is the way out, and
// where the last word is hers (what she says to the favour she is asked), saying
// it is.

export class BerthPanel {
  private off: (() => void) | null = null;
  private opened = 0;
  private at = 0;
  private def: BerthDef | null = null;
  private boat = false;
  private onDone: (() => void) | null = null;

  get open(): boolean { return !$('berth').hidden; }

  /** `place` is the port, or the boat alongside when `boat` is set. */
  show(def: BerthDef, place: string, onDone: () => void, boat = false): void {
    this.close();
    this.def = def;
    this.onDone = onDone;
    this.at = 0;
    this.boat = boat;
    this.opened = performance.now();
    $('bt-k').textContent = `${t(boat ? 'Alongside' : 'Berth')} · ${t(place)}`;
    $('bt-t').textContent = def.cast.map((c) => t(c)).join(' · ');
    const face = def.cast[0] && FACE_OF[def.cast[0]] ? artImg('contact', FACE_OF[def.cast[0]]!, 'bt-host') : null;
    $('bt-back').replaceChildren(...(face ? [face] : []));
    // the dock behind the panel, dim and soft (art delivery of 6 December 2026)
    const dock = HUB_BERTH[def.stop] && !boat ? artImg('berth', HUB_BERTH[def.stop]!, 'bt-dock') : null;
    $('berth').querySelector('.bt-dock')?.remove();
    if (dock) $('berth').prepend(dock);
    $('bt-lines').replaceChildren();
    const go = $('bt-go');
    go.onclick = guarded(this.opened, () => this.next());
    go.onpointerdown = (e) => e.stopPropagation();
    $('berth').hidden = false;
    this.next();
    this.off = keys((e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return this.next(), true;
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
    if (p.a) this.next();
  }

  /** Say the lines up to Juno's next one (or the end); the button then says hers, or leaves. */
  private next(): void {
    const d = this.def;
    if (!d) return;
    const list = $('bt-lines');
    // the button said Juno's line: it goes on the page as hers
    if (this.at < d.lines.length && d.lines[this.at]!.who === 'Juno' && list.childElementCount) list.append(this.row(d.lines[this.at++]!.who, d.lines[this.at - 1]!.text));
    if (this.at >= d.lines.length) return this.done();
    // the others' lines until Juno speaks: one a press, each one under the last
    if (this.at < d.lines.length && d.lines[this.at]!.who !== 'Juno') list.append(this.row(d.lines[this.at]!.who, d.lines[this.at++]!.text));
    for (const li of list.children) li.classList.remove('now');
    list.lastElementChild?.classList.add('now');
    list.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const nextLine = d.lines[this.at], go = $('bt-go');
    go.textContent = nextLine?.who === 'Juno' ? t(nextLine.text) : nextLine ? t('Continue') : t(this.boat ? 'Fly on' : 'Cast off');
    go.classList.toggle('juno', nextLine?.who === 'Juno');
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

  private done(): void {
    if (performance.now() - this.opened < GUARD) return;
    const f = this.onDone;
    this.onDone = null;
    this.def = null;
    this.close();
    f?.();
  }
}
