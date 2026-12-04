import { t } from '../i18n';
import { AHEAD, BEHIND, fix, guideTarget, inFight, sayBearing } from '../sim/guide';
import type { World } from '../sim/world';
import { navPlaces, symOf } from '../sim/nav';

// ── the heading ───────────────────────────────────────────────────────────
// The compass tape at the top centre, as it was, with the objective on it:
// an amber diamond slides along the tape at the objective's bearing and
// pins to the end as a chevron when it is further round than the tape shows
// (behind you, it sits at the end you turn toward). Either side of the
// heading number, how far off the nose it is ("30° left") and how far away.
// It also tells the rest of the HUD whether this is travel or a fight
// (`data-focus` on the HUD): the edge pointers and chevrons weigh by it.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Pixels of tape per degree, as the tape's own scale. */
const PX_PER_DEG = 2;
/** The fight keeps the HUD's emphasis this long after the last gun was in reach (s). */
const HOLD = 2;

function text(el: HTMLElement, s: string): void {
  if (el.textContent !== s) el.textContent = s;
}

/** "30° left", "ahead", "behind", in the player's language. */
function bearingText(rel: number): string {
  const b = sayBearing(rel);
  if (b.word === 'ahead') return t('Ahead');
  if (b.word === 'behind') return t('Behind');
  return t(b.word === 'left' ? '{n}° to the left' : '{n}° to the right', { n: b.deg });
}

export class Heading {
  private readonly hud = $('hud');
  private readonly obj = $('hdg-obj');
  private readonly tape = $('heading');
  private hold = 0;
  private combat = false;
  private half = 80;
  private tick = 0;

  private readonly syms = $('hdg-syms');
  /** The Story's other places on the tape: a symbol each where its bearing is on the tape, none where it is not. */
  private places(world: World, heading: number, live: boolean): void {
    const list = live && world.mode === 'breakout' && world.bk ? navPlaces(world) : [];
    const lead = live ? guideTarget(world) : null;
    const s = world.ship;
    const kids: HTMLElement[] = [];
    for (const p of list) {
      if (lead && Math.abs(lead.x - p.x) < 0.5 && Math.abs(lead.z - p.z) < 0.5) continue;
      const f = fix(s.x, s.z, heading, p.x, p.z);
      const off = -((f.rel * 180) / Math.PI) * PX_PER_DEG;
      if (Math.abs(off) > this.half) continue;
      const i = document.createElement('i');
      i.className = `sym ${p.sym}`;
      i.style.transform = `translateX(${off.toFixed(1)}px)`;
      kids.push(i);
    }
    this.syms.replaceChildren(...kids);
  }

  /** True while the fight has the HUD, for the scope. */
  get fighting(): boolean { return this.combat; }

  update(world: World, heading: number, dt: number): void {
    const live = world.alive && world.phase !== 'over';
    if (live && inFight(world)) this.hold = HOLD;
    else this.hold = Math.max(0, this.hold - dt);
    const combat = live && this.hold > 0;
    if (combat !== this.combat) {
      this.combat = combat;
      this.hud.dataset.focus = combat ? 'combat' : 'nav';
    }

    // the compass number and tape, as they always were
    const deg = (((90 - (heading * 180) / Math.PI) % 360) + 360) % 360;
    text($('hdg'), String(Math.round(deg) % 360).padStart(3, '0'));
    $('hdg-tape').style.setProperty('--o', `${(-deg * 2).toFixed(1)}px`);

    // the Story's places on the tape at their bearing, each its symbol (sim/nav.ts); the course is the amber one below
    if (this.tick % 6 === 0) this.places(world, heading, live);
    // the objective on the tape, a few times a second is plenty for the words
    const lead = live ? guideTarget(world) : null;
    if (this.obj.hidden !== !lead) this.obj.hidden = !lead;
    if (!lead) { text($('hdg-rel'), ''); return; }
    const s = world.ship, f = fix(s.x, s.z, heading, lead.x, lead.z);
    if (this.tick++ % 20 === 0) this.half = Math.max(40, this.tape.offsetWidth / 2 - 6);
    const off = -((f.rel * 180) / Math.PI) * PX_PER_DEG;
    const x = Math.max(-this.half, Math.min(this.half, off));
    this.obj.style.transform = `translateX(${x.toFixed(1)}px)`;
    const side = off < -this.half ? 'l' : off > this.half ? 'r' : '';
    if (this.obj.dataset.edge !== side) this.obj.dataset.edge = side;
    this.obj.classList.toggle('on', Math.abs(f.rel) <= AHEAD * 1.5);
    this.obj.classList.toggle('rear', Math.abs(f.rel) >= BEHIND);
    const sym = world.mode === 'breakout' && world.bk ? symOf(lead) : '';
    if ((this.obj.dataset.sym ?? '') !== sym) { if (sym) this.obj.dataset.sym = sym; else delete this.obj.dataset.sym; }
    const inside = f.dist <= lead.r;
    text($('hdg-rel'), inside ? t('Inside') : bearingText(f.rel));
  }
}
