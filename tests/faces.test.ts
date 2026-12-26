import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/content/cards';
import { faceOf } from '../src/content/faces';
import { artOf } from '../src/ui/comms';

// One person, one face (owner, 26 December 2026: "make sure that all elements of a story has been properly introduced"). The Governor's card
// at the Tollgate had a picture drawn for the card, of a man, until then.

const card = (id: string) => CARDS.find((c) => c.id === id)!;
const nameOf = (from: string) => from.split(' · ')[0]!;

describe('faces', () => {
  it('shows the person a card says is calling', () => {
    for (const c of CARDS) {
      const own = faceOf(c.from);
      if (own) expect(artOf(c).portrait, c.id).toEqual(own);
    }
    expect(artOf(card('story_tollgate')).portrait).toEqual(['captain', 'calloway']);
    expect(artOf(card('narrows_checkpoint')).portrait).toEqual(['captain', 'ashgrove']);
    expect(artOf(card('seam_sam')).portrait).toEqual(['contact', 'story_sam']);
  });

  it('never gives two people the same picture, and has the picture', () => {
    const who = new Map<string, string>();
    for (const c of CARDS) {
      const p = artOf(c).portrait;
      if (!p) continue;
      const file = `src/art/${p[0]}s/${p[1]}.webp`, first = nameOf(c.from).split(' ')[0]!;
      expect(existsSync(file), `${c.id}: ${file}`).toBe(true);
      expect(who.get(file) ?? first, `${c.id}: ${file}`).toBe(first);
      who.set(file, first);
    }
  });
});
