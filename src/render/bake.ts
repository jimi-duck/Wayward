import { Matrix4, Mesh, Object3D, Vector3, type BufferAttribute, type BufferGeometry, type Color, type Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { alignAttributes, alikeKey, paint, tintable, tinted } from './tint';

// ── still meshes baked into a few ──────────────────────────────────────────
// A race track's dressing (stations, haulers, signs, the gantry) is hundreds of small meshes that never move, each a draw
// call of its own. `bakeStill` merges them: every still mesh under a root that shares a material (and the same shadow
// settings and attributes) and stands in the same cell of the ground becomes one mesh, its parts baked where they stood.
// A cell is a section of the track, so a section behind the camera is still culled whole. Parts that move (a station's
// turning ring, its craft) are named in `keep` and left as they are; a material that changes colour still works, since
// the baked mesh keeps the material itself. Sprites, points and lines are left alone.
// With `tint`, parts in materials that differ only in colour share a mesh too, their colours on the vertices
// (render/tint.ts); a material named in `tint.own` (one that changes at runtime: a strobe, a flickering panel) keeps
// its own mesh.

/** What one baked part needs to match to share a mesh. */
function keyOf(m: Mesh, cell: string, own: ReadonlySet<Material> | null): string {
  const g = m.geometry, mat = m.material as Material;
  const look = own && !own.has(mat) && tintable(mat) ? `tint:${alikeKey(mat, true)}` : mat.uuid;
  const attrs = Object.keys(g.attributes).sort().map((k) => {
    const a = g.attributes[k] as BufferAttribute;
    return `${k}${a.itemSize}${a.normalized ? 'n' : ''}`;
  }).join(',');
  return `${look}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}|${m.renderOrder}|${g.index ? 'i' : 'n'}|${attrs}|${cell}`;
}

/** A mirrored part (negative scale) is wound the other way once baked: turn its triangles back. */
function unmirror(g: BufferGeometry): void {
  if (g.index) {
    const a = g.index.array;
    for (let i = 0; i + 2 < a.length; i += 3) { const t = a[i + 1]!; a[i + 1] = a[i + 2]!; a[i + 2] = t; }
    g.index.needsUpdate = true;
    return;
  }
  for (const k of Object.keys(g.attributes)) {
    const at = g.attributes[k] as BufferAttribute, n = at.itemSize, arr = at.array as Float32Array;
    for (let v = 0; v + 2 < at.count; v += 3) {
      for (let c = 0; c < n; c++) { const i1 = (v + 1) * n + c, i2 = (v + 2) * n + c, t = arr[i1]!; arr[i1] = arr[i2]!; arr[i2] = t; }
    }
    at.needsUpdate = true;
  }
}

/**
 * Merge the still meshes under `root` (which itself stays still) by material and by `cell`-sized squares of the ground.
 * Meshes under anything in `keep` are left as they are. Returns how many draws it saved.
 */
export function bakeStill(root: Object3D, cell: number, keep: ReadonlySet<Object3D> = new Set(), tint: { own: ReadonlySet<Material> } | null = null): number {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<string, Mesh[]>();
  const c = new Vector3();
  const visit = (o: Object3D): void => {
    if (keep.has(o) || !o.visible) return;
    const m = o as Mesh;
    if (m.isMesh && !(m as { isInstancedMesh?: boolean }).isInstancedMesh && !(m as { isSkinnedMesh?: boolean }).isSkinnedMesh && !Array.isArray(m.material) && !m.geometry.morphAttributes.position && m.onBeforeRender === Object3D.prototype.onBeforeRender) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      c.copy(m.geometry.boundingSphere!.center).applyMatrix4(m.matrixWorld);
      const key = keyOf(m, `${Math.floor(c.x / cell)},${Math.floor(c.z / cell)}`, tint?.own ?? null);
      const list = groups.get(key) ?? [];
      list.push(m);
      groups.set(key, list);
    }
    for (const ch of o.children) visit(ch);
  };
  for (const ch of root.children) visit(ch);
  let saved = 0;
  const rel = new Matrix4();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const parts = list.map((m) => {
      const g = m.geometry.clone();
      rel.multiplyMatrices(toRoot, m.matrixWorld);
      g.applyMatrix4(rel);
      if (rel.determinant() < 0) unmirror(g);
      return g;
    });
    const mats = new Set(list.map((m) => m.material as Material));
    // parts in several colours of one material: each part's colour on its vertices, one white copy of the material
    if (mats.size > 1) { alignAttributes(parts); parts.forEach((g, i) => paint(g, (list[i]!.material as Material & { color: Color }).color)); }
    const merged = mergeGeometries(parts, false);
    if (!merged) continue;
    const first = list[0]!;
    const baked = new Mesh(merged, mats.size > 1 ? tinted(first.material as Material) : first.material);
    baked.castShadow = first.castShadow;
    baked.receiveShadow = first.receiveShadow;
    baked.renderOrder = first.renderOrder;
    baked.name = 'baked';
    root.add(baked);
    for (const m of list) m.removeFromParent();
    for (const g of parts) g.dispose();
    saved += list.length - 1;
  }
  return saved;
}
