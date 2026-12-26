import { describe, expect, it } from 'vitest';
import { newShot, RACE_CAM, RaceCam, type RaceShot } from '../src/render/racecam';

// The race camera (docs/RACE.md "Camera"): the lens with speed, the lean into a drift, the pull on a boost and the look
// behind, and all of it still with reduced motion.

const shot = (over: Partial<RaceShot> = {}): RaceShot => ({ ...newShot(), ...over });
function settle(cam: RaceCam, s: RaceShot, reduce: boolean, secs = 2): void {
  for (let k = 0; k < secs * 60; k++) cam.update(s, 1 / 60, reduce);
}

describe('race camera', () => {
  it('widens from 60 to 72 degrees with speed and to 78 in a boost; with reduced motion it holds at 64', () => {
    expect(RaceCam.lens(shot({ speedFrac: 0 }), false)).toBe(60);
    expect(RaceCam.lens(shot({ speedFrac: 1 }), false)).toBe(72);
    expect(RaceCam.lens(shot({ speedFrac: 1, boost: true }), false)).toBe(78);
    for (const s of [shot(), shot({ speedFrac: 1 }), shot({ speedFrac: 1, boost: true })]) expect(RaceCam.lens(s, true)).toBe(RACE_CAM.fov.still);
    const cam = new RaceCam();
    cam.resize(1280, 720);
    settle(cam, shot({ speedFrac: 1, boost: true }), false);
    expect(cam.camera.fov).toBeCloseTo(78, 0);
  });

  it('leans 6 degrees into a drift, and not at all with reduced motion', () => {
    const cam = new RaceCam();
    cam.resize(1280, 720);
    settle(cam, shot({ drift: -1, speedFrac: 1 }), false);
    expect(cam.lean).toBeCloseTo(-RACE_CAM.lean, 2);
    expect(Math.abs(cam.lean * 180 / Math.PI)).toBeCloseTo(6, 1);
    const still = new RaceCam();
    still.resize(1280, 720);
    settle(still, shot({ drift: -1, speedFrac: 1, yawRate: 2 }), true);
    expect(still.lean).toBe(0);
  });

  it('falls back a moment on a boost kick (not with reduced motion), then comes back', () => {
    const at = (reduce: boolean, punch: boolean, after = 0.15): number => {
      const cam = new RaceCam();
      cam.resize(1280, 720);
      const s = shot();
      cam.snap(s);
      settle(cam, s, reduce, 1);
      if (punch) cam.punch(1);
      settle(cam, s, reduce, after);
      return Math.hypot(cam.camera.position.x - s.x, cam.camera.position.z - s.z);
    };
    expect(at(false, true)).toBeGreaterThan(at(false, false) * 1.08);
    expect(at(true, true)).toBeCloseTo(at(true, false), 5);
    expect(at(false, true, 3)).toBeCloseTo(at(false, false, 3), 2);
  });

  it('stands low behind the ship, and in front of it looking back while asked', () => {
    const cam = new RaceCam();
    cam.resize(1280, 720);
    const s = shot({ x: 100, z: 50, heading: 0 });
    cam.snap(s);
    settle(cam, s, false, 1);
    // heading 0 is +x: behind is lower x
    expect(cam.camera.position.x).toBeLessThan(100);
    expect(cam.camera.position.y).toBeCloseTo(RACE_CAM.up, 5);
    settle(cam, { ...s, behind: true }, false, 0.02);
    expect(cam.camera.position.x).toBeGreaterThan(100);
  });
});
