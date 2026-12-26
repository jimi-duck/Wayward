import type { ItemId } from '../content/race';

// The items' marks for the HUD slot and the phone's item button: line drawings on a 24 grid, in the text's colour.

const PATHS: Record<ItemId, string> = {
  // a bolt
  cell: '<path d="M13.5 2.5 5 13.5h6l-1 8 8.5-11h-6z"/>',
  // a ball with spikes
  mine: '<circle cx="12" cy="12" r="4.5"/><path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21M5.6 5.6l2.5 2.5M15.9 15.9l2.5 2.5M5.6 18.4l2.5-2.5M15.9 8.1l2.5-2.5"/>',
  // a shield
  shield: '<path d="M12 2.8 19.5 5.6v5.6c0 4.6-3.2 8.2-7.5 10-4.3-1.8-7.5-5.4-7.5-10V5.6z"/>',
  // an arrow with a tail
  seeker: '<path d="M3 12h13M12 6.5l6 5.5-6 5.5M3 8.5l3 3.5-3 3.5"/>',
  // rings and spokes
  web: '<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="7.5"/>',
  // a cloud
  smoke: '<path d="M7 18a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6-1.3A4.2 4.2 0 0 1 17.5 18z"/>',
  // two hulls and the line between
  tether: '<circle cx="5.5" cy="12" r="2.8"/><circle cx="18.5" cy="12" r="2.8"/><path d="M8.3 12h7.4" stroke-dasharray="2 1.6"/>',
  // two chevrons
  skip: '<path d="M4.5 6l6 6-6 6M12.5 6l6 6-6 6"/>',
  // a shot glancing off two walls
  bolt: '<path d="M3 20h18M3 4h18"/><path d="M4 17.5 9 6.5l6 11 5-9"/><circle cx="20" cy="8.5" r="1.6"/>',
  // one chevron and the air streaming past it
  overdrive: '<path d="M11 5l7 7-7 7"/><path d="M3 8.5h5M2 12h6.5M3 15.5h5"/>',
};

export function itemIcon(id: ItemId): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[id]}</svg>`;
}
