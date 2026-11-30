import type { AssemblyModel, CutPart, PartInstance, Vec3 } from '@carpenters-mate/shared-types';

/**
 * Which world axis each local board axis (length, width, thickness) lies along.
 * Read as "<axis for length><axis for width><axis for thickness>".
 */
export type Orientation = 'XYZ' | 'YXZ' | 'XZY' | 'ZYX' | 'YZX' | 'ZXY';

/** Euler XYZ rotations (degrees) that map local L/W/T onto the named world axes. */
const ORIENTATIONS: Record<Orientation, Vec3> = {
  XYZ: [0, 0, 0], // flat face to the front, length horizontal (rails, doors laid landscape)
  YXZ: [0, 0, 90], // face to the front, length vertical (stiles, doors)
  XZY: [90, 0, 0], // lying flat, length left-right (tops, bottoms, shelves)
  ZYX: [0, 90, 0], // face to the side, length front-back, width vertical
  YZX: [0, 90, 90], // face to the side, length vertical (cabinet sides)
  ZXY: [90, 0, 90], // lying flat, length front-back
};

export function rotationFor(o: Orientation): Vec3 {
  return [...ORIENTATIONS[o]] as Vec3;
}

const rad = (d: number) => (d * Math.PI) / 180;

/** Rotate a vector by Euler XYZ degrees (three.js order: R = Rx · Ry · Rz). */
export function rotate(v: Vec3, [ax, ay, az]: Vec3): Vec3 {
  const [x0, y0, z0] = v;
  // Rz
  const cz = Math.cos(rad(az)), sz = Math.sin(rad(az));
  const x1 = x0 * cz - y0 * sz, y1 = x0 * sz + y0 * cz, z1 = z0;
  // Ry
  const cy = Math.cos(rad(ay)), sy = Math.sin(rad(ay));
  const x2 = x1 * cy + z1 * sy, y2 = y1, z2 = -x1 * sy + z1 * cy;
  // Rx
  const cx = Math.cos(rad(ax)), sx = Math.sin(rad(ax));
  return [x2, y2 * cx - z2 * sx, y2 * sx + z2 * cx];
}

/** Axis-aligned world bounding box of a part (min and max corners, mm). */
export function worldBox(p: PartInstance): { min: Vec3; max: Vec3 } {
  const half: Vec3 = [p.size.length / 2, p.size.width / 2, p.size.thickness / 2];
  const axes = [
    rotate([half[0], 0, 0], p.rotation),
    rotate([0, half[1], 0], p.rotation),
    rotate([0, 0, half[2]], p.rotation),
  ];
  const ext = [0, 1, 2].map((i) => axes.reduce((s, a) => s + Math.abs(a[i]), 0)) as Vec3;
  return {
    min: [p.position[0] - ext[0], p.position[1] - ext[1], p.position[2] - ext[2]],
    max: [p.position[0] + ext[0], p.position[1] + ext[1], p.position[2] + ext[2]],
  };
}

/**
 * Build a part instance from its world-space min corner and orientation.
 * Saves templates from computing centres and rotations by hand.
 */
export function placePart(
  base: Omit<PartInstance, 'position' | 'rotation'>,
  min: Vec3,
  orientation: Orientation,
): PartInstance {
  const rotation = rotationFor(orientation);
  const dims = { X: 0, Y: 0, Z: 0 } as Record<'X' | 'Y' | 'Z', number>;
  dims[orientation[0] as 'X' | 'Y' | 'Z'] = base.size.length;
  dims[orientation[1] as 'X' | 'Y' | 'Z'] = base.size.width;
  dims[orientation[2] as 'X' | 'Y' | 'Z'] = base.size.thickness;
  const position: Vec3 = [min[0] + dims.X / 2, min[1] + dims.Y / 2, min[2] + dims.Z / 2];
  return { ...base, position, rotation };
}

/** Features that stick out past the ends of a board and so add to its cut length. */
const END_FEATURES = new Set(['tenon', 'horn']);

/** Length to cut a part to: the body plus any tenons or horns on its ends. */
export function cutLength(p: PartInstance): number {
  return p.size.length + p.features
    .filter((f) => END_FEATURES.has(f.type) && (f.face === 'end-left' || f.face === 'end-right'))
    .reduce((sum, f) => sum + f.dims.length, 0);
}

/** Recessed features (cut into a board) that another part may legitimately occupy. */
export const RECESS_FEATURES = new Set(['mortise', 'rebate', 'groove', 'housing', 'pocket', 'hole']);

/**
 * Derive a cut list from an assembly model: one line per partSpecId (in first
 * appearance order), qty = number of instances. All instances of a spec must
 * share the same size; mismatches throw because they would silently mis-cut.
 */
export function cutListFromModel(model: AssemblyModel): CutPart[] {
  const lines = new Map<string, CutPart>();
  for (const p of model.parts) {
    const existing = lines.get(p.partSpecId);
    if (existing) {
      const { width, thickness } = p.size;
      const length = cutLength(p);
      if (existing.length !== length || existing.width !== width || existing.thickness !== thickness) {
        throw new Error(`Part ${p.id} differs in size from other ${p.partSpecId} parts`);
      }
      existing.qty += 1;
      continue;
    }
    lines.set(p.partSpecId, {
      id: p.partSpecId,
      name: p.specName ?? p.name,
      category: p.category,
      qty: 1,
      length: cutLength(p),
      width: p.size.width,
      thickness: p.size.thickness,
      ...(p.notes ? { notes: p.notes } : {}),
      ...(p.spec ? { spec: p.spec } : {}),
    });
  }
  return [...lines.values()];
}
