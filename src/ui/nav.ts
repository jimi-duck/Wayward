import type { World } from '../sim/world';
import { navPlaces, setCourse, type NavPlace, type NavSym } from '../sim/nav';
import { guideTarget, storyTarget } from '../sim/guide';
import { topSpeed } from '../sim/ship';
import { svg } from './chart';
import { t } from '../i18n';
import { range } from './targeting';
import { RGB, rgba } from './palette';

// ── the Navigation screen ─────────────────────────────────────────────────
// The owner's HUD & Navigation brief (4 December 2026): she picks where she is going here, and the
// flight HUD only shows her how to get to that one place. A face of the pause menu: on the left the
// places in the system (the course first), on the right the system map (a painted backdrop, a fine
// ring with degree ticks, a few bold markers, her ship in the middle and the course as a line from
// it), the selected place's card and Set course. Opened by M in flight, the Navigation row under
// Resume, or Set course on the pause card's objective. The selection starts on the course, so a
// player who does not care can close it again. The symbols are sim/nav.ts's; the key teaches them.

const $ = (id: string) => document.getElementById(id)!;
const W = 640, H = 400, CX = W / 2, CY = H / 2 + 6, R = 172;

/** Units as the HUD says them. */
const km = range;

/** A symbol as SVG, centred on 0,0. */
export function symShape(sym: NavSym, size: number, cls = ''): SVGElement {
  const c = `ns ${sym}${cls ? ` ${cls}` : ''}`;
  if (sym === 'hostile') return svg('path', { d: `M0,${-size} L${size * 0.95},${size * 0.72} L${-size * 0.95},${size * 0.72} Z`, class: c });
  if (sym === 'signal') return svg('circle', { r: size * 0.78, class: c });
  return svg('path', { d: `M0,${-size} L${size},0 L0,${size} L${-size},0 Z`, class: c });
}

export class NavScreen {
  private sel: string | null = null;
  private list: NavPlace[] = [];
  private w: World | null = null;

  /** Fill the screen for this world; the selection starts on the course (or the story's objective). */
  open(w: World): void {
    this.w = w;
    this.list = navPlaces(w);
    this.sel = w.navCourse && this.list.some((p) => p.id === w.navCourse) ? w.navCourse : this.list.find((p) => p.objective)?.id ?? this.list[0]?.id ?? null;
    this.render();
  }

  get selected(): NavPlace | null { return this.list.find((p) => p.id === this.sel) ?? null; }

  /** ↑ ↓ through the places. */
  move(d: number): void {
    if (!this.list.length) return;
    const i = Math.max(0, this.list.findIndex((p) => p.id === this.sel));
    this.sel = this.list[(i + d + this.list.length) % this.list.length]!.id;
    this.render();
    (document.querySelector(`#nav-list [data-id="${CSS.escape(this.sel)}"]`) as HTMLElement | null)?.focus({ preventScroll: false });
  }

  select(id: string): void { this.sel = id; this.render(); }

  /** Set the course for the selected place: the story's objective clears any course. */
  go(): void {
    const w = this.w, p = this.selected;
    if (!w || !p) return;
    setCourse(w, p.objective ? null : p.id);
    this.render();
  }

  private render(): void {
    const w = this.w;
    if (!w) return;
    const s = w.ship, lead = guideTarget(w), story = storyTarget(w);
    const onCourse = (p: NavPlace) => !!lead && Math.abs(lead.x - p.x) < 0.5 && Math.abs(lead.z - p.z) < 0.5;
    const dist = (p: NavPlace) => Math.hypot(p.x - s.x, p.z - s.z);
    $('nav-sub').textContent = `${t(w.bk?.def.name ?? '')} // ${t(this.list.length === 1 ? '1 location' : '{n} locations', { n: this.list.length })}`;
    $('nav-sys').textContent = t(w.bk?.def.name ?? '');

    // the list
    const rows = this.list.map((p) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `nav-row${p.id === this.sel ? ' sel' : ''}${p.sym === 'story' && !p.objective && !onCourse(p) ? ' later' : ''}`;
      b.dataset.id = p.id;
      const tag = onCourse(p) ? `<em class="tag course">${t('On course')}</em>` : p.sym === 'hostile' ? `<em class="tag hostile">${t('Hostile')}</em>` : p.sym === 'story' && !p.objective ? `<em class="tag later">${t('Later')}</em>` : '';
      b.innerHTML = `<i class="sym ${p.sym}${p.objective || onCourse(p) ? ' on' : ''}"></i><span class="nr-n"><b>${esc(t(p.name))}</b>${tag}</span><span class="nr-d">${km(dist(p))}</span><span class="nr-l">${esc(lineOf(p, w))}</span>`;
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); this.select(p.id); });
      b.addEventListener('dblclick', (e) => { e.stopPropagation(); this.select(p.id); this.go(); });
      li.append(b);
      return li;
    });
    $('nav-list').replaceChildren(...rows);

    // the map: north up, her ship in the middle, everything inside the ring
    const far = Math.max(300, ...this.list.map(dist));
    const k = (R * 0.84) / far;
    // a square-root scale: the near places spread out, the far ones still sit inside the ring
    const at = (x: number, z: number) => {
      const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
      const f = d > 1 ? (R * 0.84 * Math.sqrt(d / far)) / d : k;
      return { x: CX + dx * f, y: CY + dz * f };
    };
    const root = $('nav-svg') as unknown as SVGSVGElement;
    const kids: SVGElement[] = [];
    const defs = svg('defs', {});
    const grad = svg('radialGradient', { id: 'nav-hz' });
    grad.append(svg('stop', { offset: '0', 'stop-color': rgba(RGB.red, 0.34) }), svg('stop', { offset: '1', 'stop-color': rgba(RGB.red, 0) }));
    defs.append(grad);
    kids.push(defs);
    // hostile zones under everything
    for (const p of this.list) if (p.zone) { const q = at(p.x, p.z); kids.push(svg('circle', { cx: q.x, cy: q.y, r: Math.max(30, p.zone * k * 1.6), fill: 'url(#nav-hz)' })); }
    // the ring: a fine circle with degree ticks, the four bearings named, a fainter one inside
    kids.push(svg('circle', { cx: CX, cy: CY, r: R, class: 'nv-ring' }), svg('circle', { cx: CX, cy: CY, r: R * 0.5, class: 'nv-ring in' }));
    for (let d = 0; d < 360; d += 5) {
      const a = (d * Math.PI) / 180, long = d % 30 === 0, l = long ? 9 : d % 10 === 0 ? 5 : 3;
      kids.push(svg('line', { x1: CX + Math.sin(a) * R, y1: CY - Math.cos(a) * R, x2: CX + Math.sin(a) * (R + l), y2: CY - Math.cos(a) * (R + l), class: long ? 'nv-tick long' : 'nv-tick' }));
    }
    for (const d of [0, 90, 180, 270]) {
      const a = (d * Math.PI) / 180;
      kids.push(svg('text', { x: CX + Math.sin(a) * (R + 20), y: CY - Math.cos(a) * (R + 20) + 3, 'text-anchor': 'middle', class: 'nv-deg' }, String(d).padStart(3, '0')));
    }
    // the course from her ship (amber, dashed), and the selected place if it is another (cyan)
    const me = at(s.x, s.z);
    if (lead) { const q = at(lead.x, lead.z); kids.push(svg('line', { x1: me.x, y1: me.y, x2: q.x, y2: q.y, class: 'nv-course' })); }
    const sp = this.selected;
    if (sp && !onCourse(sp)) { const q = at(sp.x, sp.z); kids.push(svg('line', { x1: me.x, y1: me.y, x2: q.x, y2: q.y, class: 'nv-sel' })); }
    // the places
    // on a phone the map is small and its words twice the size (nav.css), so they keep further apart
    const big = matchMedia('(max-height: 520px)').matches ? 2 : 1, dn = 16 + 10 * big, up = -8 - 10 * big;
    const clash = (x: number, y: number) => labels.some((l) => Math.abs(l.x - x) < 90 * big && Math.abs(l.y - y) < 14 * big);
    const labels: { x: number; y: number }[] = big === 1 ? [{ x: me.x, y: me.y + 24 }] : [];
    for (const p of this.list) {
      const q = at(p.x, p.z), g = svg('g', { class: `nv-m${p.id === this.sel ? ' sel' : ''}${p.objective || onCourse(p) ? ' on' : ''}${p.sym === 'story' && !p.objective && !onCourse(p) ? ' later' : ''}`, transform: `translate(${q.x.toFixed(1)},${q.y.toFixed(1)})` });
      const bx = 17 + 7 * (big - 1);
      if (p.id === this.sel) g.append(svg('path', { d: `M0,${-bx} L${bx},0 L0,${bx} L${-bx},0 Z`, class: 'nv-selbox' }));
      g.append(symShape(p.sym, 9 + 5 * (big - 1), p.objective || onCourse(p) ? 'on' : ''));
      // on a phone only the selection, the course and the objective are named: the list beside it names the rest
      const named = big === 1 || p.id === this.sel || p.objective || onCourse(p);
      // a name under the marker, or over it when another name already sits there
      if (named) {
        const ly = !clash(q.x, q.y + dn) || clash(q.x, q.y + up) ? dn : up;
        labels.push({ x: q.x, y: q.y + ly });
        g.append(svg('text', { y: ly, 'text-anchor': 'middle', class: 'nv-name' }, t(p.name).toUpperCase()));
      }
      g.addEventListener('pointerdown', (e) => e.stopPropagation());
      g.addEventListener('click', (e) => { e.stopPropagation(); this.select(p.id); });
      kids.push(g);
    }
    // her ship: an arrow on her heading (the compass's: 0 is up, 90 to the right)
    const deg = 90 - (s.heading * 180) / Math.PI;
    kids.push(svg('path', { d: 'M0,-11 L7,8 L0,4 L-7,8 Z', transform: `translate(${me.x.toFixed(1)},${me.y.toFixed(1)}) rotate(${deg.toFixed(1)})`, class: 'nv-you' }));
    if (big === 1) kids.push(svg('text', { x: me.x, y: me.y + 24, 'text-anchor': 'middle', class: 'nv-youl' }, t('You')));
    root.replaceChildren(...kids);

    // the card and Set course
    const go = $('nav-go') as HTMLButtonElement;
    if (!sp) { $('nav-card').hidden = true; go.hidden = true; return; }
    $('nav-card').hidden = false; go.hidden = false;
    $('nav-c-sym').className = `sym ${sp.sym}${sp.objective || onCourse(sp) ? ' on' : ''}`;
    $('nav-c-name').textContent = t(sp.name);
    const d = dist(sp), secs = d / Math.max(1, topSpeed(w.hull) * 0.8);
    $('nav-c-d').textContent = `${km(d)} · ~${secs < 90 ? `${Math.ceil(secs / 5) * 5} s` : `${Math.round(secs / 60)} min`}`;
    $('nav-c-line').textContent = lineOf(sp, w);
    const here = onCourse(sp);
    go.disabled = here;
    $('nav-go-t').textContent = t(here ? 'On course' : 'Set course');
    // what happens to the story's objective
    $('nav-go-s').textContent = story && !sp.objective ? t('{name} stays your objective', { name: t(story.name) }) : '';
  }
}

/** A place's line, with the gate's reason after it. */
const lineOf = (p: NavPlace, w: World): string => (p.why ? `${t(p.line)} · ${t(p.why, { who: w.gateWho })}` : t(p.line));

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const esc = (s: string): string => s.replace(/[&<>]/g, (c) => ESC[c]!);
