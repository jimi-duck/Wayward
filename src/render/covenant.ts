import { Box3, BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, Raycaster, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ── the rebels' mark ───────────────────────────────────────────────────────
// docs/LORE.md: three short strokes inside a ring, the Covenant's three rules
// inside a gate. Scratched on hull plates, dock walls and the backs of permits;
// owning it is a crime. Drawn by hand, so a little crooked, never a logo.
// The Sentinel's own lit one is in render/sentinel.ts.

/** Scratch the mark onto a canvas: centre, radius, ink; `rnd` makes each hand a little different. */
export function scratchMark(g: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string, rnd: () => number = Math.random): void {
  g.save();
  g.strokeStyle = ink;
  g.lineCap = 'round';
  g.lineWidth = Math.max(1.5, r * 0.16);
  g.translate(x, y);
  g.rotate((rnd() - 0.5) * 0.25);
  // the ring, in two strokes that do not quite meet
  const a0 = rnd() * Math.PI * 2;
  g.beginPath(); g.ellipse(0, 0, r, r * (0.94 + rnd() * 0.08), 0, a0, a0 + Math.PI * 1.08); g.stroke();
  g.beginPath(); g.ellipse(0, 0, r * (0.97 + rnd() * 0.05), r, 0, a0 + Math.PI * 1.02, a0 + Math.PI * 2.04); g.stroke();
  // three strokes, upright, a little uneven
  for (const k of [-1, 0, 1]) {
    const sx = k * r * 0.38 + (rnd() - 0.5) * r * 0.06, h = r * (0.52 + rnd() * 0.1);
    g.beginPath(); g.moveTo(sx + (rnd() - 0.5) * r * 0.08, -h); g.lineTo(sx + (rnd() - 0.5) * r * 0.08, h); g.stroke();
  }
  g.restore();
}

let paint: MeshStandardMaterial | null = null;
const paintMat = (): MeshStandardMaterial => (paint ??= new MeshStandardMaterial({ color: new Color(0.17, 0.16, 0.14), roughness: 0.95, metalness: 0.3 }));

/** The mark as one geometry, `size` across, facing +Z (no child transforms: instanced hull batches draw children's geometry only). */
function markGeometry(size: number): BufferGeometry {
  const r = 0.5 * size;
  const parts: BufferGeometry[] = [new TorusGeometry(r, r * 0.07, 4, 28).toNonIndexed()];
  for (const x of [-0.38, 0, 0.38]) parts.push(new BoxGeometry(r * 0.12, r * 1.08, r * 0.04).translate(x * r, 0, 0).toNonIndexed());
  return mergeGeometries(parts)!;
}

/**
 * Paint the mark on both flanks of a hull built round the origin (nose +X): sized from its length, on the plating a little aft
 * of the middle, found by a ray from each side. Added as plain meshes so a hull batch draws it with the rest.
 */
export function markHull(root: Group): void {
  const box = new Box3().setFromObject(root);
  if (box.isEmpty()) return;
  const len = box.max.x - box.min.x, size = len * 0.07;
  const solids = root.children.filter((c) => (c as Mesh).isMesh && c.name !== 'lamp');
  const ray = new Raycaster();
  // a little aft of the middle, at the waterline of the hull: find the plating there from each side
  const x = box.min.x + len * 0.45;
  for (const side of [1, -1]) {
    ray.set(new Vector3(x, 0, side * (Math.abs(side > 0 ? box.max.z : box.min.z) + 1)), new Vector3(0, 0, -side));
    const hit = ray.intersectObjects(solids, false)[0];
    if (!hit) continue;
    const g = markGeometry(size);
    if (side < 0) g.rotateY(Math.PI);
    g.translate(hit.point.x, hit.point.y, hit.point.z + side * 0.004);
    const m = new Mesh(g, paintMat());
    m.name = 'covenant_mark';
    root.add(m);
  }
}

/** The mark as paint on a hull, one unit across, facing +Z: a dull bone-white, lit by the scene like the plating under it. */
export function markMesh(size = 1): Group {
  const g = new Group();
  g.name = 'covenant_mark';
  const r = 0.5 * size;
  g.add(new Mesh(new TorusGeometry(r, r * 0.07, 4, 28), paintMat()));
  for (const x of [-0.38, 0, 0.38]) {
    const bar = new Mesh(new BoxGeometry(r * 0.12, r * 1.08, r * 0.04), paintMat());
    bar.position.x = x * r;
    g.add(bar);
  }
  return g;
}
