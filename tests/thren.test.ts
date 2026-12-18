import { describe, expect, it } from 'vitest';
import { THREN_ROWS } from '../src/content/script/thren';
import { SCRIPT } from '../src/content/script';
import { SWARM_DRAWN, swarmGap } from '../src/sim/breakout';
import { spawnAlien } from '../src/sim/enemies';
import { World } from '../src/sim/world';

// The rising Thren (docs/archive/STORY_DIRECTION.md §3): mining draws them, and gunfire draws more.
describe('the rising Thren', () => {
  it('brings the next knot sooner after gunfire than any swarm gap would', () => {
    for (const thren of [0.3, 0.6, 1]) expect(SWARM_DRAWN).toBeLessThan(swarmGap(thren));
  });

  it('draws one knot at a time: firing on, it brings no more until the Thren are gone', () => {
    const w = new World(3, { mode: 'breakout' });
    const b = w.bk!;
    b.def = { ...b.def, thren: 1, quiet: false };
    const m = spawnAlien('scout', w.ship, 0, w.rng, { x: w.ship.x + 20, y: 0, z: w.ship.z }, { variant: 'mote' });
    w.aliens.push(m);
    const draw = (t: number) => (w as unknown as { gunfireDraws(t: number): void }).gunfireDraws(t);
    b.nextSwarm = 1000;
    draw(10);
    expect(b.nextSwarm).toBe(10 + SWARM_DRAWN);
    b.nextSwarm = 1000;
    draw(20);
    expect(b.nextSwarm).toBe(1000);
    // the field clears, and the next fight can draw again
    w.aliens.length = 0;
    draw(30);
    w.aliens.push(m);
    draw(40);
    expect(b.nextSwarm).toBe(40 + SWARM_DRAWN);
  });
});
