import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene, Vector3 } from 'three';
import { BREAK_LIFE, HullBreaks, splitModel } from '../src/render/breakup';

function hull(): Group {
  const g = new Group();
  g.add(new Mesh(new BoxGeometry(4, 1, 2, 8, 1, 1).toNonIndexed(), new MeshStandardMaterial()));
  g.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()));
  // a lit slit: goes dark with the hull, so it is not in the halves
  g.add(new Mesh(new BoxGeometry(0.2, 0.2, 0.2), new MeshBasicMaterial()));
  return g;
}

describe('a hull breaking in two', () => {
  it('cuts every triangle of the hull into one half or the other, and leaves the lamps out', () => {
    const g = hull();
    const { parts, cut } = splitModel(g);
    expect(parts).toHaveLength(2);
    const tris = (m: Mesh) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position!.count) / 3;
    parts.forEach((p, i) => expect((p.fore.attributes.position!.count + p.aft.attributes.position!.count) / 3).toBe(tris(g.children[i] as Mesh)));
    const xs = Array.from(parts[0]!.fore.attributes.position!.array).filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs)).toBeGreaterThan(cut);
    // every attribute comes across
    expect(Object.keys(parts[0]!.fore.attributes).sort()).toEqual(Object.keys((g.children[0] as Mesh).geometry.attributes).sort());
  });

  it('drifts the halves apart, then lets them go, three at most at once', () => {
    const scene = new Scene(), b = new HullBreaks(scene), g = hull();
    let pops = 0;
    const fx = { burn: () => {}, pop: () => { pops++; } };
    for (let i = 0; i < 4; i++) b.spawn(g, new Matrix4(), 2, new Vector3(5, 0, 0), () => 0.5);
    expect(b.count).toBe(3);
    for (let t = 0; t < BREAK_LIFE + 0.1; t += 0.05) b.update(0.05, fx);
    expect(b.count).toBe(0);
    expect(pops).toBe(6);
    // and they are reused
    expect(b.spawn(g, new Matrix4(), 2, new Vector3(), () => 0.5)).toBe(true);
  });
});
