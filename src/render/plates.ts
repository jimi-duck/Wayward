import { LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, TextureLoader, type Texture } from 'three';

// ── painted nebula plates ─────────────────────────────────────────────────
// One painted great nebula per sky palette (owner 2026-12-05, brief "Wayward art brief: painted nebula plates"): a
// 1536 x 1024 picture on black, painted into the sky bake where the drawn great nebula would sit (sky.ts `hero`). A
// palette with no plate keeps the drawn one. Plates load on first use, one region at a time, and the sky is baked again
// once its plate is in (environment.ts).

const FILES = import.meta.glob('../assets/nebulae/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** The plate's file id for each palette (sky.ts PALETTES): the story regions, then the arcade's two extras. */
export const PLATE_IDS: Readonly<Record<number, string>> = {
  0: 'reach', 1: 'marches', 2: 'hollows', 3: 'arcade-peach', 4: 'arcade-indigo',
  5: 'belt', 6: 'deep', 7: 'yards', 8: 'freeports', 9: 'lastlanes',
};

const URLS = new Map<string, string>();
for (const [path, url] of Object.entries(FILES)) {
  const m = /\/([^/]+)\.webp$/.exec(path);
  if (m) URLS.set(m[1]!, url);
}

/** The url of a palette's plate, or null when it has none. */
export function plateUrl(palette: number | undefined): string | null {
  const id = palette === undefined ? undefined : PLATE_IDS[palette];
  return id ? URLS.get(id) ?? null : null;
}

const loaded = new Map<string, Texture>();
const loading = new Map<string, Promise<Texture | null>>();

/** A palette's plate if it is already loaded (null if it has none or it is still on its way). */
export function plateNow(palette: number | undefined): Texture | null {
  const url = plateUrl(palette);
  return url ? loaded.get(url) ?? null : null;
}

/** Load a palette's plate (null if it has none, or the file fails). */
export function loadPlate(palette: number | undefined): Promise<Texture | null> {
  const url = plateUrl(palette);
  if (!url) return Promise.resolve(null);
  const have = loaded.get(url);
  if (have) return Promise.resolve(have);
  let p = loading.get(url);
  if (!p) {
    p = new TextureLoader().loadAsync(url).then((t) => {
      t.colorSpace = SRGBColorSpace;
      // mips, so the bake can read the plate's local average (where its dark dust sits against bright gas)
      t.generateMipmaps = true;
      t.minFilter = LinearMipmapLinearFilter;
      t.magFilter = LinearFilter;
      loaded.set(url, t);
      return t;
    }, () => null);
    loading.set(url, p);
  }
  return p;
}
