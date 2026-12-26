import { $, GUARD, h, keys, type PadEdges } from './dom';
import { BEAT_REST, INTRO, lineHold, type IntroBeat } from '../content/intro';
import { t } from '../i18n';

// ── the intro: the cold open before a new Story's first flight (content/intro.ts) ──
// Over the game, on a dark pool down the left, while she flies herself round Cerro (main.ts, World.cruise). Each beat's lines come in one at a time on their own
// clock; a key, a tap or the pad's A brings the next line at once (or the next beat when all are in), and Skip ends it.
// Reduced motion shows each beat whole, still. The world is held round her until it is done.

export class IntroPanel {
  private off: (() => void) | null = null;
  private onDone: (() => void) | null = null;
  private beat = 0;
  private shown = 0;
  private timer = 0;
  private opened = 0;

  constructor(private readonly still: () => boolean) {}

  get open(): boolean { return !$('intro').hidden; }

  show(onDone: () => void): void {
    this.off?.();
    clearTimeout(this.timer);
    this.onDone = onDone;
    this.opened = performance.now();
    this.beat = 0;
    const root = $('intro');
    root.hidden = false;
    root.onpointerdown = (e) => { e.stopPropagation(); if ((e.target as HTMLElement).id !== 'in-skip') this.next(); };
    const skip = $('in-skip');
    skip.onclick = (e) => { e.stopPropagation(); this.done(); };
    this.off = keys((e) => {
      if (e.code === 'Escape') return this.done(), true;
      this.next();
      return true;
    });
    this.draw();
  }

  padInput(p: PadEdges): void {
    if (!this.open || performance.now() - this.opened < GUARD) return;
    if (p.b || p.back) this.done();
    else if (p.a) this.next();
  }

  /** The next line now, or the next beat once every line is in. */
  private next(): void {
    if (performance.now() - this.opened < GUARD) return;
    const b = INTRO[this.beat]!;
    if (this.shown < b.lines.length) { this.shown = b.lines.length; this.reveal(b); return; }
    this.advance();
  }

  private advance(): void {
    this.beat++;
    if (this.beat >= INTRO.length) return this.done();
    this.draw();
  }

  private draw(): void {
    const b = INTRO[this.beat]!;
    const card = $('in-card');
    card.className = `in-card in-${b.voice}`;
    // the government's broadcast breaks up as the Night Shift takes the band
    card.classList.toggle('in-break', b.voice === 'lantern' && INTRO[this.beat - 1]?.voice === 'cps');
    $('in-k').textContent = t(b.kick);
    $('in-lines').replaceChildren(...b.lines.map((l, i) => h(b.voice === 'her' && i === 0 ? 'h2' : 'p', 'in-line', t(l))));
    // the rebels' mark (three strokes in a ring: the Promise's three rules, inside a gate) under Doris's sign-off
    // (an svg has no `hidden` property: a class shows it)
    $('in-mark').classList.toggle('on', b.voice === 'lantern' && INTRO[this.beat + 1]?.voice !== 'lantern');
    this.shown = this.still() ? b.lines.length : 1;
    this.reveal(b);
  }

  /** Show the lines that are in, and time the next one (or the next beat). */
  private reveal(b: IntroBeat): void {
    const lines = $('in-lines').children;
    for (let i = 0; i < lines.length; i++) lines[i]!.classList.toggle('in', i < this.shown);
    clearTimeout(this.timer);
    // a still beat shows every line at once, so it waits as long as all of them would have
    const all = b.lines.reduce((s, l) => s + lineHold(l), 0);
    const wait = this.shown < b.lines.length ? lineHold(b.lines[this.shown - 1]!) : (this.still() ? all : lineHold(b.lines[b.lines.length - 1]!)) + BEAT_REST;
    this.timer = window.setTimeout(() => {
      if (this.shown < b.lines.length) { this.shown++; this.reveal(b); } else this.advance();
    }, wait * 1000);
  }

  private done(): void {
    clearTimeout(this.timer);
    this.off?.();
    this.off = null;
    $('intro').hidden = true;
    const f = this.onDone;
    this.onDone = null;
    f?.();
  }
}
