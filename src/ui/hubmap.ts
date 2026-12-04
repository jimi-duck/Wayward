import type { HubMap, HubMark } from '../sim/hubmap';
import { svg } from './chart';
import { t } from '../i18n';

// ── the hub system's map, on the pause card ───────────────────────────────
// sim/hubmap.ts says what is where; this draws it from above, turned so she
// came in on the left and the Jump Gate is on the right: her track in steel
// blue with her ship at its end, the places in teal (hollow until she has been
// there), the gate dim while it is dark and teal once it is open, a job or a
// story place in gold. No legend: every mark carries its own name.

const W = 560, H = 230, PAD = 30;

/** Fill `host` with the map, or empty and hide it when there is none. */
export function drawHubMap(host: HTMLElement, m: HubMap | null): void {
  host.replaceChildren();
  host.hidden = !m;
  if (!m) return;
  // the axis: from where she came in to the gate
  const dx = m.gate.x - m.from.x, dz = m.gate.z - m.from.z, len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  const along = (x: number, z: number) => (x - m.from.x) * ux + (z - m.from.z) * uz;
  const across = (x: number, z: number) => (x - m.from.x) * -uz + (z - m.from.z) * ux;
  // fit everything, with the line through the middle: a plan, not a chart, so the long axis fills the width and the
  // short one the height (never stretched more than twice)
  const pts: Array<[number, number]> = [[0, 0], [len, 0], ...m.marks.map((k) => [along(k.x, k.z), across(k.x, k.z)] as [number, number]), ...m.track.map(([x, z]) => [along(x, z), across(x, z)] as [number, number]), [along(m.ship.x, m.ship.z), across(m.ship.x, m.ship.z)]];
  const minA = Math.min(...pts.map((p) => p[0])), maxA = Math.max(...pts.map((p) => p[0]));
  const half = Math.max(1, ...pts.map((p) => Math.abs(p[1])));
  const kA = (W - PAD * 2) / Math.max(1, maxA - minA);
  const kC = Math.min((H / 2 - 24) / half, kA * 2);
  const X = (a: number) => PAD + (a - minA) * kA;
  const Y = (c: number) => H / 2 + c * kC;
  const at = (x: number, z: number) => ({ x: X(along(x, z)), y: Y(across(x, z)) });

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'hm', role: 'img', 'aria-label': t('System map') });
  // the line to the gate, faint
  root.append(svg('line', { x1: X(0), y1: Y(0), x2: X(len), y2: Y(0), class: 'hm-line' }));
  // her track
  if (m.track.length > 1) root.append(svg('polyline', { points: [...m.track, [m.ship.x, m.ship.z] as [number, number]].map(([x, z]) => { const p = at(x, z); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' '), class: 'hm-track' }));
  // where she came in
  root.append(svg('circle', { cx: X(0), cy: Y(0), r: 2.5, class: 'hm-from' }));
  for (const mk of m.marks) root.append(mark(mk, at(mk.x, mk.z)));
  // her ship: a small arrowhead on her heading, turned into the map's frame
  const s = at(m.ship.x, m.ship.z);
  const hx = Math.cos(m.ship.heading), hz = -Math.sin(m.ship.heading);
  const deg = (Math.atan2((hx * -uz + hz * ux) * kC, (hx * ux + hz * uz) * kA) * 180) / Math.PI;
  root.append(svg('path', { d: 'M7,0 L-5,-4.5 L-2.5,0 L-5,4.5 Z', transform: `translate(${s.x.toFixed(1)},${s.y.toFixed(1)}) rotate(${deg.toFixed(1)})`, class: 'hm-ship' }));
  host.append(root);
}

function mark(k: HubMark, p: { x: number; y: number }): SVGElement {
  const g = svg('g', { class: `hm-m ${k.kind}${k.done ? ' done' : ''}`, transform: `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})` });
  if (k.kind === 'gate') g.append(svg('circle', { r: 7, class: 'hm-ring' }));
  else if (k.kind === 'port') g.append(svg('rect', { x: -5, y: -5, width: 10, height: 10, class: 'hm-sym' }));
  else g.append(svg('path', { d: 'M0,-6 L6,0 L0,6 L-6,0 Z', class: 'hm-sym' }));
  // names above the mark; the relay's and a job's below it (the relay stands by the gate); never off the map's edge
  const under = k.kind === 'relay' || k.kind === 'job' || k.kind === 'story' || p.y < 26;
  const name = k.kind === 'gate' ? `${t('Jump Gate')} · ${t(k.done ? 'open' : 'dark')}` : t(k.name);
  const half = name.length * 3.3;
  const dx = p.x - half < 4 ? 4 + half - p.x : p.x + half > W - 4 ? W - 4 - half - p.x : 0;
  g.append(svg('text', { x: dx.toFixed(1), y: under ? 20 : -12, 'text-anchor': 'middle', class: 'hm-t' }, name));
  return g;
}
