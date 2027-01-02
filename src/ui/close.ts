import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { artImg, faceImg } from './art';
import { HUB_REGION, MAP_PINS, REGION_ORDER } from '../content/art';
import type { ChapterView, PageView } from '../content/chapters';
import type { MemoryView } from '../content/memories';
import { t } from '../i18n';

// ── the page between two systems ─────────────────────────────────────────
// One page as she leaves, and one button: fly on. Out of a big system it is
// the region's close (content/chapters.ts): what she told its Sentinel, who
// stood with her, where the road goes next. Out of a small one it is the
// piece of Ada's story its Sentinel kept (content/memories.ts), beside the
// picture of it. The Seam's opens on the same page in flight, and the last of
// them once she is through the last gate: Juno answers that one.

export class ClosePanel {
  private off: (() => void) | null = null;
  private opened = 0;
  private onDone: (() => void) | null = null;

  get open(): boolean { return !$('close').hidden; }

  show(v: PageView, onDone: () => void): void {
    this.close();
    this.onDone = onDone;
    this.opened = performance.now();
    const memory = v.kind === 'memory';
    $('close').classList.toggle('memory', memory);
    for (const id of ['cc-kept', 'cc-mem']) $(id).hidden = !memory;
    $('cc-stood-s').hidden = memory;
    // what is behind the card: the region's plate, dim (art delivery of 6 December 2026), or Ada's picture, as it is
    $('close').querySelector('.cc-plate')?.remove();
    const plate = memory ? artImg('memory', `${v.n}`, 'cc-plate') : HUB_REGION[v.stop] ? artImg('opener', HUB_REGION[v.stop]!, 'cc-plate') : null;
    if (plate) $('close').prepend(plate);
    if (v.kind === 'memory') this.memory(v);
    else this.chapter(v);
    $('cc-next').hidden = !v.next;
    $('cc-n').textContent = v.next && t(v.next);
    $('cc-nq').textContent = v.nextQuestion && t(v.nextQuestion);
    const go = $('cc-go');
    go.textContent = t((v.kind === 'memory' && v.answer) || 'Fly on');
    go.onclick = guarded(this.opened, () => this.done());
    go.onpointerdown = (e) => e.stopPropagation();
    $('close').hidden = false;
    $('close').scrollTop = 0;
    this.off = keys((e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return this.done(), true;
      return ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyF', 'KeyQ', 'Escape'].includes(e.code);
    });
  }

  /** A piece of Ada's story, in her own words. */
  private memory(v: MemoryView): void {
    $('cc-k').textContent = t('Ada’s memory {n} of 8', { n: v.n });
    $('cc-q').textContent = t(v.title);
    $('cc-kept').textContent = v.keptLine ? t(v.keptLine) : t(v.spoken ? 'Her own voice, kept safe by {who}' : 'Kept safe by {who}', { who: t(v.kept) });
    $('cc-mem').replaceChildren(...v.lines.map((l) => h('p', '', t(l))));
    $('cc-told-s').hidden = $('cc-map').hidden = true;
  }

  private chapter(v: ChapterView): void {
    $('cc-k').textContent = `${t('Chapter close')} · ${t(v.region)}`;
    $('cc-q').textContent = t(v.question);
    $('cc-told-s').hidden = !v.told.length;
    $('cc-told').replaceChildren(...v.told.map((a) => h('li', a.right ? 'right' : 'wrong', '',
      h('span', 'cc-said', t(a.said)), h('span', 'cc-took', t(a.right ? '{name} believed you' : '{name} called Custody', { name: t(v.sentinel) })))));
    $('cc-stood').replaceChildren(...(v.stood.length
      ? v.stood.map((s) => h('li', '', '', faceImg(s.who, 'cc-face') ?? h('i', 'cc-blank', t(s.who).replace(/^The /, '').slice(0, 1)),
        h('p', '', '', h('b', '', t(s.who)), document.createTextNode(` ${t(s.did)}`))))
      : [h('li', 'none', '', h('p', '', t(v.alone)))]));
    // where the road has got to on the frontier map: the region she leaves, and the one ahead (art delivery, 15 December 2026)
    const here = HUB_REGION[v.stop], ahead = here ? REGION_ORDER[REGION_ORDER.indexOf(here as never) + 1] : undefined;
    const map = here ? artImg('map', 'frontier', 'cc-map-img') : null;
    const pin = (region: string | undefined, cls: string) => {
      const at = region ? MAP_PINS[region] : undefined;
      if (!at) return [];
      const i = h('i', cls);
      i.style.left = `${at[0]}%`; i.style.top = `${at[1]}%`;
      return [i];
    };
    $('cc-map').replaceChildren(...(map ? [map, ...pin(here, 'cc-pin was'), ...pin(ahead, 'cc-pin next')] : []));
    $('cc-map').hidden = !map;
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
