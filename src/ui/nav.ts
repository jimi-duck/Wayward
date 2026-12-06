import type { World } from '../sim/world';
import { navPlaces, setCourse, type NavPlace, type NavSym } from '../sim/nav';
import { guideTarget, storyTarget } from '../sim/guide';
import { topSpeed } from '../sim/ship';
import { svg } from './chart';
import { artImg } from './art';
import { t } from '../i18n';
import { range } from './targeting';
import { metres } from '../sim/world';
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
const W = 640, H = 400, CX = W / 2, CY = H / 2 + 4, R = 160;
/** Scale rings, in metres: the one that gives two to four rings inside the map is drawn. */
const STEPS = [250, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];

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
      b.className = `nav-row${p.id === this.sel ? ' sel' : ''}${onCourse(p) ? ' course' : ''}${p.sym === 'story' && !p.objective && !onCourse(p) ? ' later' : ''}`;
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

    // the map: north up, her ship in the middle, true distances (owner's review, 4 December 2026), with scale rings to read them by
    const far = Math.max(300, ...this.list.map(dist)) * 1.06;
    const k = (R * 0.94) / far;
    const at = (x: number, z: number) => ({ x: CX + (x - s.x) * k, y: CY + (z - s.z) * k });
    const root = $('nav-svg') as unknown as SVGSVGElement;
    const kids: SVGElement[] = [];
    const defs = svg('defs', {});
    const grad = svg('radialGradient', { id: 'nav-hz' });
    grad.append(svg('stop', { offset: '0', 'stop-color': rgba(RGB.red, 0.34) }), svg('stop', { offset: '1', 'stop-color': rgba(RGB.red, 0) }));
    defs.append(grad);
    kids.push(defs);
    // a dark disc under the ring: the painted backdrop stays at the edges, the markers sit on calm
    kids.push(svg('circle', { cx: CX, cy: CY, r: R, class: 'nv-calm' }));
    // hostile zones under everything
    for (const p of this.list) if (p.zone) { const q = at(p.x, p.z); kids.push(svg('circle', { cx: q.x, cy: q.y, r: Math.max(18, p.zone * k * 1.6), fill: 'url(#nav-hz)' })); }
    // the ring: a fine circle with degree ticks, the four bearings named
    kids.push(svg('circle', { cx: CX, cy: CY, r: R, class: 'nv-ring' }));
    for (let d = 0; d < 360; d += 5) {
      const a = (d * Math.PI) / 180, long = d % 30 === 0, l = long ? 8 : d % 10 === 0 ? 5 : 3;
      kids.push(svg('line', { x1: CX + Math.sin(a) * R, y1: CY - Math.cos(a) * R, x2: CX + Math.sin(a) * (R + l), y2: CY - Math.cos(a) * (R + l), class: long ? 'nv-tick long' : 'nv-tick' }));
    }
    for (const d of [0, 90, 180, 270]) {
      const a = (d * Math.PI) / 180;
      kids.push(svg('text', { x: CX + Math.sin(a) * (R + 17), y: CY - Math.cos(a) * (R + 17) + 3, 'text-anchor': 'middle', class: 'nv-deg' }, String(d).padStart(3, '0')));
    }
    // scale rings: two to four, each with its range on it
    const farM = metres(far), step = STEPS.find((m) => farM / m <= 4) ?? STEPS[STEPS.length - 1]!, unitsPerM = far / Math.max(1, farM);
    for (let m = step; m * unitsPerM * k < R * 0.97; m += step) {
      const r = m * unitsPerM * k;
      kids.push(svg('circle', { cx: CX, cy: CY, r, class: 'nv-ring in' }));
      kids.push(svg('text', { x: CX + r * 0.71 + 3, y: CY + r * 0.71 + 10, class: 'nv-scale' }, range(m * unitsPerM)));
    }
    // the course from her ship (amber, dashed), and the selected place if it is another (cyan)
    const me = at(s.x, s.z);
    if (lead) { const q = at(lead.x, lead.z); kids.push(svg('line', { x1: me.x, y1: me.y, x2: q.x, y2: q.y, class: 'nv-course' })); }
    const sp = this.selected;
    if (sp && !onCourse(sp)) { const q = at(sp.x, sp.z); kids.push(svg('line', { x1: me.x, y1: me.y, x2: q.x, y2: q.y, class: 'nv-sel' })); }
    // the places, with their names kept apart: each name tries below, above, right and left of its marker, clear of every
    // marker and every name already placed, and goes when none is free (the list beside it names every place)
    // on a phone the map is small and its words twice the size (nav.css)
    const big = matchMedia('(max-height: 520px)').matches ? 2 : 1;
    const pts = this.list.map((p) => ({ p, q: at(p.x, p.z) }));
    const boxes: Array<{ l: number; r: number; t: number; b: number }> = [{ l: me.x - 9, r: me.x + 9, t: me.y - 12, b: me.y + 10 }];
    for (const { q } of pts) boxes.push({ l: q.x - 11 * big, r: q.x + 11 * big, t: q.y - 11 * big, b: q.y + 11 * big });
    // the four bearings keep their place too
    for (const d of [0, 90, 180, 270]) {
      const a = (d * Math.PI) / 180, x = CX + Math.sin(a) * (R + 17), y = CY - Math.cos(a) * (R + 17);
      boxes.push({ l: x - 12 * big, r: x + 12 * big, t: y - 6 * big, b: y + 6 * big });
    }
    const free = (b: { l: number; r: number; t: number; b: number }) => b.l > 2 && b.r < W - 2 && b.t > 2 && b.b < H - 2 && !boxes.some((o) => !(b.r < o.l || b.l > o.r || b.b < o.t || b.t > o.b));
    // the course and the selection name themselves first, so theirs are never the names that give way
    const order = [...pts].sort((a, b) => Number(onCourse(b.p) || b.p.id === this.sel) - Number(onCourse(a.p) || a.p.id === this.sel));
    const nameAt = new Map<string, { x: number; y: number; anchor: string }>();
    for (const { p, q } of order) {
      const label = t(p.name).toUpperCase(), lw = label.length * 8.2 * big + 4, lh = 11 * big, gap = 15 * big;
      const tries = [
        { x: q.x, y: q.y + gap + lh * 0.7, anchor: 'middle', b: { l: q.x - lw / 2, r: q.x + lw / 2, t: q.y + gap - 2, b: q.y + gap + lh } },
        { x: q.x, y: q.y - gap, anchor: 'middle', b: { l: q.x - lw / 2, r: q.x + lw / 2, t: q.y - gap - lh, b: q.y - gap + 2 } },
        { x: q.x + gap, y: q.y + lh * 0.35, anchor: 'start', b: { l: q.x + gap - 2, r: q.x + gap + lw, t: q.y - lh / 2, b: q.y + lh / 2 } },
        { x: q.x - gap, y: q.y + lh * 0.35, anchor: 'end', b: { l: q.x - gap - lw, r: q.x - gap + 2, t: q.y - lh / 2, b: q.y + lh / 2 } },
      ];
      const hit = tries.find((c) => free(c.b));
      if (hit) { boxes.push(hit.b); nameAt.set(p.id, { x: hit.x - q.x, y: hit.y - q.y, anchor: hit.anchor }); }
    }
    for (const { p, q } of pts) {
      const g = svg('g', { class: `nv-m${p.id === this.sel ? ' sel' : ''}${p.objective || onCourse(p) ? ' on' : ''}${p.sym === 'story' && !p.objective && !onCourse(p) ? ' later' : ''}`, transform: `translate(${q.x.toFixed(1)},${q.y.toFixed(1)})` });
      const bx = 15 + 7 * (big - 1);
      if (p.id === this.sel) g.append(svg('path', { d: `M0,${-bx} L${bx},0 L0,${bx} L${-bx},0 Z`, class: 'nv-selbox' }));
      g.append(symShape(p.sym, 8 + 5 * (big - 1), p.objective || onCourse(p) ? 'on' : ''));
      const n = nameAt.get(p.id);
      if (n) g.append(svg('text', { x: n.x, y: n.y, 'text-anchor': n.anchor, class: 'nv-name' }, t(p.name).toUpperCase()));
      g.addEventListener('pointerdown', (e) => e.stopPropagation());
      g.addEventListener('click', (e) => { e.stopPropagation(); this.select(p.id); });
      kids.push(g);
    }
    // her ship: an arrow on her heading (the compass's: 0 is up, 90 to the right)
    const deg = 90 - (s.heading * 180) / Math.PI;
    kids.push(svg('path', { d: 'M0,-10 L6.5,7 L0,3.5 L-6.5,7 Z', transform: `translate(${me.x.toFixed(1)},${me.y.toFixed(1)}) rotate(${deg.toFixed(1)})`, class: 'nv-you' }));
    root.replaceChildren(...kids);
    // the key names only the symbols on this map
    const syms = new Set(this.list.map((p) => p.sym));
    for (const li of document.querySelectorAll<HTMLElement>('#nav-key li')) li.hidden = !syms.has(li.dataset.sym as NavSym);
    // the left column's foot: the objective, and where the course takes her
    $('nav-goal-t').textContent = document.getElementById('obj-t')?.textContent || (story ? t(story.name) : '');
    const cp = this.list.find(onCourse);
    $('nav-goal-c').textContent = cp ? `${t(cp.name)} · ${km(dist(cp))}` : '';
    $('nav-goal').hidden = !story && !cp;

    // the card and Set course
    const go = $('nav-go') as HTMLButtonElement;
    if (!sp) { $('nav-card').hidden = true; go.hidden = true; $('nav-k-enter').textContent = t('Set course'); return; }
    $('nav-card').hidden = false; go.hidden = false;
    $('nav-c-sym').className = `sym ${sp.sym}${sp.objective || onCourse(sp) ? ' on' : ''}`;
    $('nav-c-name').textContent = t(sp.name);
    const d = dist(sp), secs = d / Math.max(1, topSpeed(w.hull) * 0.8);
    $('nav-c-d').textContent = `${km(d)} · ~${secs < 90 ? `${Math.ceil(secs / 5) * 5} s` : `${Math.round(secs / 60)} min`}`;
    $('nav-c-line').textContent = lineOf(sp, w);
    // its picture, once it is known (content/art.ts; the build has none for some)
    const pic = sp.pic ? artImg(sp.pic.slot, sp.pic.id, 'nav-pic-img') : null;
    $('nav-c-pic').hidden = !pic;
    $('nav-c-pic').replaceChildren(...(pic ? [pic] : []));
    // the cursor and the course are two things: Enter on the course says so, on another place it changes the course
    const here = onCourse(sp), verb = here ? 'Already on course' : lead ? 'Change course' : 'Set course';
    go.disabled = here;
    $('nav-go-t').textContent = t(verb);
    $('nav-k-enter').textContent = t(verb);
    // what happens to the story's objective
    $('nav-go-s').textContent = story && !sp.objective ? t('{name} stays your objective', { name: t(story.name) }) : '';
  }
}

/** A place's line, with the gate's reason after it. */
const lineOf = (p: NavPlace, w: World): string => (p.why ? `${t(p.line)} · ${t(p.why, { who: w.gateWho })}` : t(p.line));

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const esc = (s: string): string => s.replace(/[&<>]/g, (c) => ESC[c]!);
