import { t } from '../i18n';
import { survivalOf } from '../content/survival';
import type { Device } from '../input/types';
import { here, type Journey, type Outcome } from '../sim/journey';
import { artUrl } from './art';
import { regionName, storeCells } from './chart';
import { $, GUARD, guarded, h, keys, type PadEdges } from './dom';
import { paintTip, pickTip, tipsFor } from './tipcard';

// ── after a wreck (owner, 29 November 2026) ────────────────────────────────────────────────────────────────────────────
// Once the drift scene ends: the pause menu's look over the wreck's picture (src/art/debrief/adrift or lost; the world
// stays in view without one). The stores the tug left her top right (no jump fluid), one panel on the left with what happened, how many
// wrecks the region has left, and the way on (Fly on, or Save & exit), and a tip along the foot. No chart: there is
// nothing to choose here. Adrift is caution (dull gold); a total loss is threat (red).

export type WreckKind = 'adrift' | 'lost' | 'held';

export class WreckScreen {
  private off: (() => void) | null = null;
  private opened = 0;
  private onGo: (() => void) | null = null;

  get open(): boolean {
    return !$('wreck').hidden;
  }

  show(j: Journey, out: Outcome & { kind: WreckKind }, device: Device, onGo: () => void): void {
    this.close();
    this.opened = performance.now();
    this.onGo = onGo;
    const lost = out.kind === 'lost';
    const box = $('wreck');
    box.classList.toggle('lost', lost);
    const rn = regionName(j.chart, j.at);
    const V = survivalOf(j.survival).voyage;
    // held: Calloway took her aboard and let her go (content/capture.ts); it is not a wreck the region counts
    const held = out.kind === 'held';
    box.classList.toggle('held', held);
    $('wk-k').textContent = (lost || held ? [rn] : [t('Wreck {n} of {of}', { n: j.lost, of: V.wrecks }), rn]).filter(Boolean).join(' · ');
    $('wk-t').textContent = t(lost ? 'Total loss' : held ? 'Held aboard the Patience' : 'Adrift');
    $('wk-s').textContent = lost ? t('Too many wrecks in this region · restart the region') : held ? `${here(j).name} · ${t('Let go a day later, back where she was taken.')}` : `${here(j).name} · ${t('She flies again from here, a day later. A share of the stores gone.')}`;
    // what happened, as the journey told it; the wrecks-left line becomes the rule under it
    const left = V.wrecks - j.lost;
    const leftLine = t('Wrecks left in this region · {n}', { n: left });
    $('wk-l').replaceChildren(...out.lines.filter((l) => l !== leftLine).map((l) => h('li', '', l)));
    const rule = $('wk-rule');
    rule.hidden = lost || held;
    rule.classList.toggle('last', left <= 1);
    rule.textContent = left > 1 ? leftLine : t('The next wreck in this region will end the journey · restart the region to continue');
    // Cyrite, supplies and hull: jump fluid is the chart's business, not the wreck's (owner, 29 November 2026)
    $('wk-res').replaceChildren(...storeCells(j, false).slice(1));
    $('wk-go-t').textContent = t(lost ? 'Restart this region' : 'Fly on');
    const url = held ? null : artUrl('debrief', out.kind);
    const art = $('wk-art');
    art.style.backgroundImage = url ? `url("${url}")` : '';
    box.classList.toggle('pic', !!url);
    const tip = pickTip(tipsFor('breakout', device), null);
    $('wk-tip').hidden = !tip;
    if (tip) paintTip(tip, device, $('wk-key'), $('wk-cat'), $('wk-line'));
    box.hidden = false;
    const go = $('wk-go');
    go.onclick = guarded(this.opened, () => this.go());
    // the journey is already saved as it stands: leaving is a reload to the title, where Continue picks it up
    $('wk-exit').onclick = guarded(this.opened, () => location.reload());
    for (const b of [go, $('wk-exit')]) b.onpointerdown = (e) => e.stopPropagation();
    box.onpointerdown = (e) => e.stopPropagation();
    go.focus({ preventScroll: true });
    this.off = keys((e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') return this.go(), true;
      return ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code);
    });
  }

  padInput(p: PadEdges): void {
    if (this.open && p.a && performance.now() - this.opened >= GUARD) this.go();
  }

  close(): void {
    this.off?.();
    this.off = null;
    $('wreck').hidden = true;
  }

  private go(): void {
    const fn = this.onGo;
    this.onGo = null;
    this.close();
    fn?.();
  }
}
