import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { artImg, faceImg } from './art';
import { HUB_BERTH } from '../content/art';
import type { BerthAnswer, BerthDef } from '../content/berths';
import { t } from '../i18n';

// ── a berth: the cast face to face (content/berths.ts) ────────────────────
// On her way out of a hub's port (the shop comes first, ui/port.ts), or with a
// boat alongside that came out to her (World.stepBoat), the people there talk to
// Juno, one line at a time, while the world waits. Each line stays on the page
// above the next, so it reads as a conversation, not a stream. Juno's own lines
// are the button: the player says them. The last button is the way out, and
// where the last word is hers (what she says to the favour she is asked), saying
// it is.
//
// Where the host asks her something, her answers are the buttons, one under the
// other. What she says goes on the page as hers, with what they make of it and
// whatever they say next, so a question is one press. A lamp by the host's name
// lights for each one she has answered (Oren's three lights, the Last Toll).

/** Seconds after a question comes up before it takes an answer: the press that brought it is not one. */
const ASK_GUARD = 0.35;

export class BerthPanel {
  private off: (() => void) | null = null;
  private opened = 0;
  private at = 0;
  private def: BerthDef | null = null;
  private boat = false;
  private onDone: ((picks: readonly number[]) => void) | null = null;
  /** What she has said to each question so far, by place in its list. */
  private picks: number[] = [];
  /** The question up now: its answers, the one marked, and when it came up. */
  private asks: BerthAnswer[] | null = null;
  private sel = 0;
  private askedAt = 0;

  get open(): boolean { return !$('berth').hidden; }

  /** `place` is the port, or the boat alongside when `boat` is set. `onDone` gets her answers, in order (World.berthSeen). */
  show(def: BerthDef, place: string, onDone: (picks: readonly number[]) => void, boat = false): void {
    this.close();
    this.def = def;
    this.onDone = onDone;
    this.at = 0;
    this.boat = boat;
    this.picks = [];
    this.opened = performance.now();
    $('bt-k').textContent = `${t(boat ? 'Alongside' : 'Berth')} · ${t(place)}`;
    $('bt-t').textContent = def.cast.map((c) => t(c)).join(' · ');
    const host = def.cast[0] ? faceImg(def.cast[0], 'bt-host') : null;
    $('bt-back').replaceChildren(...(host ? [host] : []));
    // the dock behind the panel, dim and soft (art delivery of 6 December 2026)
    const dock = HUB_BERTH[def.stop] && !boat ? artImg('berth', HUB_BERTH[def.stop]!, 'bt-dock') : null;
    $('berth').querySelector('.bt-dock')?.remove();
    if (dock) $('berth').prepend(dock);
    $('bt-lines').replaceChildren();
    const questions = def.lines.filter((l) => l.ask).length;
    $('bt-lamps').hidden = !questions;
    $('bt-lamps').replaceChildren(...Array.from({ length: questions }, () => h('i')));
    const go = $('bt-go');
    go.onclick = guarded(this.opened, () => this.next());
    go.onpointerdown = (e) => e.stopPropagation();
    $('berth').hidden = false;
    this.next();
    this.off = keys((e) => {
      if (this.asks) {
        const n = ['1', '2', '3'].indexOf(e.code.replace(/^(Digit|Numpad)/, ''));
        if (n >= 0) return this.answer(n), true;
        if (['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'].includes(e.code)) return this.mark(this.sel - 1), true;
        if (['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'].includes(e.code)) return this.mark(this.sel + 1), true;
      }
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return this.press(), true;
      return ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyF', 'KeyQ', 'Escape'].includes(e.code);
    });
  }

  close(): void {
    this.off?.();
    this.off = null;
    this.ask(null);
    $('berth').hidden = true;
  }

  padInput(p: PadEdges): void {
    if (!this.open || performance.now() - this.opened < GUARD) return;
    if (this.asks && (p.up || p.left)) this.mark(this.sel - 1);
    else if (this.asks && (p.down || p.right)) this.mark(this.sel + 1);
    else if (p.a) this.press();
  }

  private press(): void { if (this.asks) this.answer(this.sel); else this.next(); }

  /** Say the lines up to Juno's next one (or the end); the button then says hers, or leaves. */
  private next(): void {
    const d = this.def;
    if (!d || this.asks) return;
    const list = $('bt-lines'), from = list.childElementCount;
    // the button said Juno's line: it goes on the page as hers
    if (this.at < d.lines.length && d.lines[this.at]!.who === 'Juno' && from) list.append(this.row(d.lines[this.at++]!.who, d.lines[this.at - 1]!.text));
    if (this.at >= d.lines.length) return this.done();
    // the others' lines until Juno speaks: one a press, each one under the last
    this.say(from);
  }

  /** The next line, unless it is Juno's: on the page, with what is new since `from` lit, and the button or the answers set for what follows. */
  private say(from: number): void {
    const d = this.def!, list = $('bt-lines'), line = d.lines[this.at];
    if (line && line.who !== 'Juno') { list.append(this.row(line.who, line.text)); this.at++; }
    [...list.children].forEach((li, i) => li.classList.toggle('now', i >= from));
    this.ask(line?.who !== 'Juno' ? line?.ask ?? null : null);
    list.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const nextLine = d.lines[this.at], go = $('bt-go');
    go.textContent = nextLine?.who === 'Juno' ? t(nextLine.text) : nextLine ? t('Continue') : t(this.boat ? 'Fly on' : 'Cast off');
    go.classList.toggle('juno', nextLine?.who === 'Juno');
  }

  /** Put a question's answers up in place of the button, or take them down. */
  private ask(asks: BerthAnswer[] | null): void {
    this.asks = asks;
    this.sel = 0;
    this.askedAt = performance.now();
    $('bt-asks').hidden = !asks;
    $('bt-go').hidden = !!asks;
    $('berth').classList.toggle('asking', !!asks);
    $('bt-asks').replaceChildren(...(asks ?? []).map((a, i) => {
      const b = h('button', `bt-a${i ? '' : ' sel'}`, '', h('kbd', '', String(i + 1)), h('span', '', t(a.text)));
      b.setAttribute('type', 'button');
      b.onclick = guarded(this.opened, () => this.answer(i));
      b.onpointerdown = (e) => e.stopPropagation();
      return b;
    }));
  }

  private mark(i: number): void {
    const all = [...$('bt-asks').children];
    this.sel = (i + all.length) % all.length;
    all.forEach((b, k) => b.classList.toggle('sel', k === this.sel));
  }

  /** She says it: it goes on the page as hers, with what the host makes of it, and what they say next under that. */
  private answer(i: number): void {
    const a = this.asks?.[i], d = this.def;
    if (!a || !d || performance.now() - this.askedAt < ASK_GUARD * 1000) return;
    const list = $('bt-lines'), from = list.childElementCount, host = d.lines[this.at - 1]!.who;
    this.picks.push(i);
    $('bt-lamps').children[this.picks.length - 1]?.classList.add('on');
    list.append(this.row('Juno', a.text), this.row(host, a.reply));
    this.say(from);
  }

  private row(who: string, text: string): HTMLElement {
    // the same speaker again: no second name or face, the words run on under the last
    const prev = $('bt-lines').lastElementChild as HTMLElement | null;
    const kind = who === 'Juno' ? 'juno' : who === 'ADA-1' ? 'core' : 'cast';
    if (prev?.dataset.who === who) { const li = h('li', `bt-l ${kind} cont`, '', h('div', 'bt-say', '', h('p', '', t(text)))); li.dataset.who = who; return li; }
    // someone not yet drawn keeps the face's place with their initial, so the words stay in their column
    const face = kind !== 'cast' ? null : faceImg(who, 'bt-face') ?? h('i', 'bt-face bt-blank', t(who).slice(0, 1));
    const mark = kind === 'core' ? h('i', 'core-pulse') : null;
    const li = h('li', `bt-l ${kind}`, '', face, h('div', 'bt-say', '', h('b', 'bt-who', '', mark, document.createTextNode(t(who))), h('p', '', t(text))));
    li.dataset.who = who;
    return li;
  }

  private done(): void {
    if (performance.now() - this.opened < GUARD) return;
    const f = this.onDone, picks = this.picks;
    this.onDone = null;
    this.def = null;
    this.close();
    f?.(picks);
  }
}
