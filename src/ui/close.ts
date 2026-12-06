import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { artImg } from './art';
import { HUB_REGION } from '../content/art';
import { FACE_OF } from '../content/faces';
import type { ChapterView } from '../content/chapters';
import { t } from '../i18n';

// ── a chapter close: the last page of a region (content/chapters.ts) ─────
// Shown once a hub's dark Jump Gate is awake and the sky is calm. The world
// waits. It reads back what she did: her answers to the relay, the people who
// stood with her, and where the road goes next. One button: fly on.

export class ClosePanel {
  private off: (() => void) | null = null;
  private opened = 0;
  private onDone: (() => void) | null = null;

  get open(): boolean { return !$('close').hidden; }

  show(v: ChapterView, onDone: () => void): void {
    this.close();
    this.onDone = onDone;
    this.opened = performance.now();
    $('cc-k').textContent = `${t('Chapter close')} · ${t(v.region)}`;
    $('cc-q').textContent = t(v.question);
    $('cc-told-s').hidden = !v.told.length;
    $('cc-told').replaceChildren(...v.told.map((a) => h('li', a.right ? 'right' : 'wrong', '',
      h('span', 'cc-said', t(a.said)), h('span', 'cc-took', t(a.right ? 'It believed you' : 'It shouted')))));
    $('cc-stood').replaceChildren(...(v.stood.length
      ? v.stood.map((s) => h('li', '', '', FACE_OF[s.who] ? artImg('contact', FACE_OF[s.who]!, 'cc-face') : h('i', 'cc-blank', t(s.who).slice(0, 1)),
        h('p', '', '', h('b', '', t(s.who)), document.createTextNode(` ${t(s.did)}`))))
      : [h('li', 'none', '', h('p', '', t(v.alone)))]));
    $('cc-n').textContent = t(v.next);
    $('cc-nq').textContent = t(v.nextQuestion);
    const go = $('cc-go');
    go.onclick = guarded(this.opened, () => this.done());
    go.onpointerdown = (e) => e.stopPropagation();
    // the region's plate behind the card, dim (art delivery of 6 December 2026)
    $('close').querySelector('.cc-plate')?.remove();
    const plate = HUB_REGION[v.stop] ? artImg('opener', HUB_REGION[v.stop]!, 'cc-plate') : null;
    if (plate) $('close').prepend(plate);
    $('close').hidden = false;
    this.off = keys((e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return this.done(), true;
      return ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyF', 'KeyQ', 'Escape'].includes(e.code);
    });
  }

  close(): void {
    this.off?.();
    this.off = null;
    $('close').hidden = true;
  }

  padInput(p: PadEdges): void {
    if (this.open && performance.now() - this.opened >= GUARD && p.a) this.done();
  }

  private done(): void {
    if (performance.now() - this.opened < GUARD) return;
    const f = this.onDone;
    this.onDone = null;
    this.close();
    f?.();
  }
}
