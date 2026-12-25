// ── icons ─────────────────────────────────────────────────────────────────
// The HUD's line icons for the ship's systems (the sprite in index.html),
// shared by the HUD and the refit bay.

export function icon(id: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'ico');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

/** Parts with no glyph of their own borrow the closest one: each Mark the part it grew from, the new tabs the old ones. */
const ICON_ALIAS: Record<string, string> = {
  mk_guns: 'ph_emitters', mk_ordnance: 'tp_yield', mk_drive: 'mo_impulse', mk_defence: 'df_shield', mk_hull: 'df_armour', mk_rig: 'ut_tractor',
  tab_guns: 'tab_weapons', tab_drive: 'tab_engines', tab_rig: 'tab_utility',
  // the rework's new mods borrow the nearest glyph until they have their own
  gn_ditch: 'alert', hl_blowout: 'md_plate', hl_salvage: 'md_shop', rg_scrambler: 'md_jammer', rg_decoy: 'md_projector',
};

/** A module's own glyph (public/icons/node, cut by tools/cut-bay-icons.py): a mask, so it takes the colour around it. */
export function nodeIcon(raw: string): HTMLElement {
  const id = ICON_ALIAS[raw] ?? raw;
  const el = document.createElement('span');
  el.className = 'ico-img';
  // resolved here: a url() in a custom property is read against the stylesheet, not the page
  el.style.setProperty('--img', `url(${new URL(`${import.meta.env.BASE_URL}icons/node/${id}.png`, document.baseURI).href})`);
  return el;
}

/** A painted glyph that stands where a line icon would: it takes the `.ico` size and colour rules of its place. */
export function paint(id: string): HTMLElement {
  const el = nodeIcon(id);
  el.classList.add('ico');
  return el;
}
