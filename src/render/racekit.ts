import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, type Material, OctahedronGeometry, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { KitId } from '../content/race';
import { metal } from './kit';

// ── a cup's kit: the lane's furniture in the cup's own materials ───────────
// (content/race.ts KitId, docs/RACE.md "Kits".) Every track's rails, pylons, checkpoint arches and buoys are the same
// few instanced pieces; a cup gives them its own shape and material: clean dock steel for the Dock Cup, scarred
// Sentinel iron for the Frontier, bone and a faint glow for the Deep, gilded freeport brass for the Crown. The lamps
// on them stay teal (information) and the bends' boards gold (caution), whatever the kit. A kit costs the same draws
// as any other: one each for the pylons, the rail, the arches and the buoys.

export interface KitParts {
  /** A pylon standing on the lane's edge, its foot below the lane, and the height of the lamp on its top. */
  pylon: BufferGeometry;
  lampY: number;
  /** The rail along both edges: its material, height (top) and depth. */
  rail: { y0: number; y1: number; w: number };
  /** A checkpoint arch of radius R, facing +Z. */
  arch(R: number): BufferGeometry;
  /** A buoy floating off the lane on the straights, and the height of its lamp. */
  buoy: BufferGeometry;
  buoyLampY: number;
  /** The kit's materials: the pylons, rail and buoys share `body`; the arches are `frame`. */
  body: Material;
  frame: Material;
}

const flat = (list: BufferGeometry[]): BufferGeometry => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))!;

/** A ring of `n` pieces made by `piece(angle)`, round a circle of radius R in the XY plane. */
function ring(n: number, piece: (a: number, k: number) => BufferGeometry[]): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let k = 0; k < n; k++) parts.push(...piece((k / n) * Math.PI * 2, k));
  return flat(parts);
}

const at = (g: BufferGeometry, a: number, R: number, z = 0): BufferGeometry => g.rotateZ(a).translate(Math.cos(a) * R, Math.sin(a) * R, z);

function dock(): KitParts {
  const steel = metal({ tint: 0x687280, roughness: 0.36, metalness: 0.78, scale: 1.2 });
  return {
    // a slim tapered post with a fin and a cap
    pylon: flat([
      new CylinderGeometry(0.16, 0.32, 1.9, 6).translate(0, -0.3, 0),
      new BoxGeometry(0.08, 1.1, 0.7).translate(0, -0.1, 0),
      new CylinderGeometry(0.26, 0.2, 0.18, 6).translate(0, 0.72, 0),
    ]),
    lampY: 0.72,
    rail: { y0: -0.62, y1: -0.36, w: 0.16 },
    // the segmented hoop: ten arcs with a block between each
    arch: (R) => ring(10, (a) => {
      const arc = (Math.PI * 2) / 10;
      return [new TorusGeometry(R, 0.42, 6, 8, arc * 0.8).rotateZ(a), at(new BoxGeometry(0.5, 1.3, 1.3), a + arc * 0.9, R)];
    }),
    buoy: flat([
      new CylinderGeometry(0.42, 0.55, 1.1, 8).translate(0, 0, 0),
      new CylinderGeometry(0.08, 0.42, 0.5, 8).translate(0, 0.8, 0),
      new TorusGeometry(0.58, 0.08, 4, 12).rotateX(Math.PI / 2).translate(0, -0.2, 0),
    ]),
    buoyLampY: 1.15,
    body: steel, frame: steel,
  };
}

function frontier(): KitParts {
  const iron = metal({ tint: 0x4f4239, roughness: 0.84, metalness: 0.52, worn: 0.6, bump: 0.009, scale: 1.1 });
  return {
    // a square iron post on a base plate, a crossbar and a cap
    pylon: flat([
      new BoxGeometry(0.42, 1.9, 0.42).translate(0, -0.3, 0),
      new BoxGeometry(0.95, 0.18, 0.95).translate(0, -1.15, 0),
      new BoxGeometry(0.14, 0.14, 0.95).translate(0, 0.3, 0),
      new BoxGeometry(0.56, 0.16, 0.56).translate(0, 0.66, 0),
    ]),
    lampY: 0.78,
    rail: { y0: -0.7, y1: -0.3, w: 0.22 },
    // eight heavy beams in an octagon, a bolted block at each corner
    arch: (R) => ring(8, (a) => {
      const side = 2 * R * Math.sin(Math.PI / 8);
      return [at(new BoxGeometry(0.9, side * 0.86, 0.9), a + Math.PI / 8, R * Math.cos(Math.PI / 8)), at(new BoxGeometry(1.4, 1.4, 1.4), a, R)];
    }),
    buoy: flat([
      new CylinderGeometry(0.6, 0.6, 1.0, 8),
      new TorusGeometry(0.62, 0.09, 4, 10).rotateX(Math.PI / 2).translate(0, 0.32, 0),
      new TorusGeometry(0.62, 0.09, 4, 10).rotateX(Math.PI / 2).translate(0, -0.32, 0),
      new BoxGeometry(0.3, 0.3, 0.3).translate(0, 0.62, 0),
    ]),
    buoyLampY: 0.92,
    body: iron, frame: iron,
  };
}

function deep(): KitParts {
  const bone = metal({ tint: 0xc9bea5, roughness: 0.72, metalness: 0.04, scale: 0.8, emissive: new Color(0.012, 0.05, 0.055) });
  // a horn: tapering pieces each leaning a little further back against the way round
  const horn = (h: number, r0: number): BufferGeometry[] => {
    const parts: BufferGeometry[] = [];
    let x = 0, y = -1.25, lean = 0;
    for (let j = 0; j < 5; j++) {
      const r = r0 * (1 - j / 5.5), r1 = r0 * (1 - (j + 1) / 5.5), len = h / 5;
      const g = new CylinderGeometry(r1, r, len, 6).translate(0, len / 2, 0).rotateZ(lean).translate(x, y, 0);
      parts.push(g);
      x -= Math.sin(lean) * len; y += Math.cos(lean) * len;
      lean += 0.12;
    }
    return parts;
  };
  return {
    pylon: flat([...horn(2.1, 0.34), new IcosahedronGeometry(0.42, 0).scale(1.2, 0.7, 1.2).translate(0, -1.1, 0)]),
    lampY: 0.74,
    rail: { y0: -0.66, y1: -0.42, w: 0.2 },
    // a ribcage: twelve ribs, thick at the root, with a knuckle between each
    arch: (R) => ring(12, (a, k) => {
      const arc = (Math.PI * 2) / 12;
      return [new TorusGeometry(R, k % 2 ? 0.34 : 0.48, 5, 7, arc * 0.72).rotateZ(a), at(new IcosahedronGeometry(0.62, 0), a + arc * 0.86, R)];
    }),
    buoy: flat([new IcosahedronGeometry(0.62, 1).scale(1, 1.45, 1), new CylinderGeometry(0.05, 0.16, 0.7, 5).translate(0, 1.1, 0)]),
    buoyLampY: 0.1,
    body: bone, frame: bone,
  };
}

function crown(): KitParts {
  const brass = metal({ tint: 0xb8924f, roughness: 0.3, metalness: 0.9, scale: 1.1 });
  return {
    // a slender four-sided obelisk with a collar and a finial
    pylon: flat([
      new CylinderGeometry(0.14, 0.3, 1.8, 4).rotateY(Math.PI / 4).translate(0, -0.35, 0),
      new CylinderGeometry(0.34, 0.34, 0.1, 8).translate(0, 0.5, 0),
      new OctahedronGeometry(0.16, 0).translate(0, 0.66, 0),
    ]),
    lampY: 0.86,
    rail: { y0: -0.58, y1: -0.4, w: 0.12 },
    // two fine rings, spokes between them, four ornaments at the diagonals
    arch: (R) => ring(16, (a, k) => {
      const out = [at(new BoxGeometry(0.14, 0.14, 1.3), a, R)];
      if (k === 0) out.push(new TorusGeometry(R, 0.16, 5, 64).translate(0, 0, 0.6), new TorusGeometry(R, 0.16, 5, 64).translate(0, 0, -0.6));
      if (k % 4 === 2) out.push(at(new OctahedronGeometry(0.85, 0), a, R));
      return out;
    }),
    buoy: flat([
      new OctahedronGeometry(0.62, 0).scale(1, 1.3, 1),
      new CylinderGeometry(0.04, 0.04, 0.6, 4).translate(0, 1.05, 0),
      new TorusGeometry(0.5, 0.05, 4, 12).rotateX(Math.PI / 2),
    ]),
    buoyLampY: 0,
    body: brass, frame: brass,
  };
}

const BUILD: Record<KitId, () => KitParts> = { dock, frontier, deep, crown };

/** The kit's pieces, made for one race (a race's scene disposes what it drew when it ends). */
export function kitParts(id: KitId): KitParts {
  return BUILD[id]();
}
