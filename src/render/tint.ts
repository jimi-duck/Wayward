import { Float32BufferAttribute, Mesh, type BufferGeometry, type Color, type Group, type Material, type MeshBasicMaterial, type MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ── parts in different colours of one material, drawn as one ──────────────
// A kit hull or station is one mesh per coat (hull, paint, dark, lamps...), and the coats of a kind differ mostly in
// colour: the same shader, map and glow. Where nobody sees each coat's own roughness or grain (a rival sixty units off,
// the dead hulks under the race's lane, a station round a bend), coats that are alike become one mesh with each coat's
// colour on its vertices, drawn in a copy of the first coat's material with vertex colours on. The race uses this
// (render/enemies.ts HullLod, render/sky.ts Parallax, render/bake.ts); the open game does not.

type Coloured = Material & { color?: Color; emissive?: Color; map?: { uuid: string } | null; fog?: boolean };

const MAPS = ['map', 'emissiveMap', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'envMap', 'lightMap'] as const;
const FEEL = ['roughness', 'metalness', 'envMapIntensity'] as const;

/**
 * What two materials must share to be drawn as one with vertex colours: the program, the blend, the glow and the maps.
 * `strict` (parts seen close, render/bake.ts) also asks for the same feel, roughness and metalness to a tenth.
 */
export function alikeKey(mat: Material, strict = false): string {
  const m = mat as Coloured & Record<string, unknown>;
  const maps = MAPS.map((k) => (m[k] as { uuid?: string } | null | undefined)?.uuid ?? '');
  const feel = strict ? FEEL.map((k) => (typeof m[k] === 'number' ? Math.round((m[k] as number) * 10) : '')) : [];
  return [m.type, m.customProgramCacheKey(), m.transparent, m.blending, m.side, m.toneMapped, m.depthWrite, m.depthTest, m.fog,
    m.opacity, m.emissive?.getHexString() ?? '', ...maps, ...feel, JSON.stringify(m.defines ?? {})].join('|');
}

/** True when a material can carry its colour on vertices instead: it has a colour and no vertex colours of its own. */
export function tintable(mat: Material): boolean {
  return !!(mat as Coloured).color && !mat.vertexColors;
}

/** A copy of a material that takes its colour from the vertices: the same shader (and so the same program), white. */
export function tinted(first: Material): Material {
  const mat = first.clone() as Coloured;
  mat.onBeforeCompile = first.onBeforeCompile;
  mat.customProgramCacheKey = first.customProgramCacheKey;
  mat.defines = { ...first.defines };
  mat.userData = { ...first.userData };
  mat.vertexColors = true;
  mat.color!.setRGB(1, 1, 1);
  return mat;
}

/** Write one colour to every vertex of a geometry. */
export function paint(g: BufferGeometry, c: Color): void {
  const n = g.attributes.position!.count, rgb = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) { rgb[v * 3] = c.r; rgb[v * 3 + 1] = c.g; rgb[v * 3 + 2] = c.b; }
  g.setAttribute('color', new Float32BufferAttribute(rgb, 3));
}

/** Give each geometry the attributes any of the others has (zeros where it lacked one: a turning rate), so they merge. */
export function alignAttributes(geos: BufferGeometry[]): void {
  for (const g of geos) for (const o of geos) for (const [k, a] of Object.entries(o.attributes)) {
    if (!g.attributes[k]) g.setAttribute(k, new Float32BufferAttribute(new Float32Array(g.attributes.position!.count * a.itemSize), a.itemSize));
  }
}

/**
 * One draw for a set of a hull's coats (by name), those alike the first listed coat the hull has. Null when fewer than
 * two would merge.
 */
export function farPart(src: Mesh[], names: string[]): { geo: BufferGeometry; mat: Material; names: Set<string> } | null {
  const named = src.filter((m) => names.includes(m.name) && !Array.isArray(m.material) && tintable(m.material as Material));
  const lead = names.map((n) => named.find((m) => m.name === n)).find(Boolean);
  if (!lead) return null;
  const key = alikeKey(lead.material as Material);
  const parts = named.filter((m) => alikeKey(m.material as Material) === key && !!m.geometry.index === !!lead.geometry.index);
  if (parts.length < 2) return null;
  const geos = parts.map((m) => { const g = m.geometry.clone(); m.updateMatrix(); g.applyMatrix4(m.matrix); return g; });
  alignAttributes(geos);
  geos.forEach((g, i) => paint(g, (parts[i]!.material as MeshStandardMaterial | MeshBasicMaterial).color));
  const geo = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  if (!geo) return null;
  geo.computeBoundingSphere();
  return { geo, mat: tinted(lead.material as Material), names: new Set(parts.map((m) => m.name)) };
}

/**
 * Merge a still group's own meshes that are alike (alikeKey) into one mesh each, their colours on the vertices; a mesh
 * with children, or one in a material that is not tintable, is left. Returns how many draws it saved.
 */
export function mergeAlike(g: Group, strict = false): number {
  const by = new Map<string, Mesh[]>();
  for (const o of g.children) {
    const m = o as Mesh;
    if (!m.isMesh || (m as { isInstancedMesh?: boolean }).isInstancedMesh || m.children.length || Array.isArray(m.material) || !tintable(m.material as Material)) continue;
    const key = `${alikeKey(m.material as Material, strict)}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}|${m.frustumCulled}|${m.visible}`;
    const list = by.get(key) ?? [];
    list.push(m);
    by.set(key, list);
  }
  let saved = 0;
  for (const list of by.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => { m.updateMatrix(); const c = m.geometry.clone().applyMatrix4(m.matrix); return c.index ? c.toNonIndexed() : c; });
    alignAttributes(geos);
    geos.forEach((c, i) => paint(c, (list[i]!.material as MeshStandardMaterial).color));
    const geo = mergeGeometries(geos);
    for (const c of geos) c.dispose();
    if (!geo) continue;
    const first = list[0]!, mesh = new Mesh(geo, tinted(first.material as Material));
    mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; mesh.renderOrder = first.renderOrder; mesh.frustumCulled = first.frustumCulled;
    mesh.name = 'tinted';
    for (const m of list) m.removeFromParent();
    g.add(mesh);
    saved += list.length - 1;
  }
  return saved;
}

/** Merge a built hull's coats in place, each set of names into one mesh (farPart). */
export function mergeParts(g: Group, sets: string[][]): void {
  for (const names of sets) {
    const src = g.children.filter((o): o is Mesh => (o as Mesh).isMesh && !(o as { isInstancedMesh?: boolean }).isInstancedMesh);
    const part = farPart(src, names);
    if (!part) continue;
    for (const m of src) if (part.names.has(m.name)) m.removeFromParent();
    const mesh = new Mesh(part.geo, part.mat);
    mesh.name = 'far';
    g.add(mesh);
  }
}
