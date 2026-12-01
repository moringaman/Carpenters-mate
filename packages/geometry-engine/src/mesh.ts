import type { Feature, PartInstance } from '@carpenters-mate/shared-types';

/**
 * Solid board geometry with its rebates, grooves and housings cut out, so the
 * 3D viewers can show them as real recesses rather than painted strips.
 *
 * Works in the part's local frame (mm, centred on the origin): length along
 * x, width along y, thickness along z, the same frame as `PartInstance`.
 * Each cut is a box-shaped notch that opens onto one face of the board. The
 * board is split along x wherever a cut starts or ends, and its cross-section
 * (y, z) on a grid made from every cut's edges. Faces are emitted only where
 * solid meets empty, so the mesh is closed, has no T-junctions and every
 * triangle edge is shared exactly, which keeps edge outlines clean.
 *
 * Pure TypeScript (no three.js): viewers turn the arrays into a buffer.
 */

/** Cuts shown as recesses. Others (mortises, holes, pockets) stay as markers. */
export const CUT_FEATURES: ReadonlySet<Feature['type']> = new Set(['rebate', 'groove', 'housing']);

export interface Notch {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

export interface BoardMesh {
  /** Triangle vertex positions, x y z per vertex (mm, part-local). */
  positions: number[];
  /** Flat normals, one per vertex. */
  normals: number[];
  /** Indices into the part's `features` that were cut into the mesh. */
  cut: number[];
}

const EPS = 1e-6;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The box a cut feature removes, clamped to the board, or null when it removes nothing (or everything). */
export function notchFor(part: Pick<PartInstance, 'size'>, f: Feature): Notch | null {
  if (!CUT_FEATURES.has(f.type)) return null;
  const L = part.size.length, W = part.size.width, T = part.size.thickness;
  const { length: fl, width: fw, depth: fd } = f.dims;
  if (!(fl > 0 && fw > 0 && fd > 0)) return null;
  const x0 = -L / 2 + (f.offset ?? (L - fl) / 2);
  const x: [number, number] = [clamp(x0, -L / 2, L / 2), clamp(x0 + fl, -L / 2, L / 2)];
  const across = f.across ?? 0;
  let y: [number, number], z: [number, number];
  switch (f.face) {
    case 'edge-top':
    case 'edge-bottom': {
      y = f.face === 'edge-top' ? [W / 2 - fd, W / 2] : [-W / 2, -W / 2 + fd];
      // a rebate opens onto the outside (-z) face; grooves and housings sit where `across` puts them
      z = f.type === 'rebate' ? [-T / 2, -T / 2 + fw] : [across - fw / 2, across + fw / 2];
      break;
    }
    case 'face':
    case 'back': {
      z = f.face === 'face' ? [T / 2 - fd, T / 2] : [-T / 2, -T / 2 + fd];
      y = [across - fw / 2, across + fw / 2];
      break;
    }
    default:
      return null;
  }
  y = [clamp(y[0], -W / 2, W / 2), clamp(y[1], -W / 2, W / 2)];
  z = [clamp(z[0], -T / 2, T / 2), clamp(z[1], -T / 2, T / 2)];
  if (x[1] - x[0] < EPS || y[1] - y[0] < EPS || z[1] - z[0] < EPS) return null;
  // a notch through the whole section would cut the board in two: leave it as a marker
  if (y[1] - y[0] > W - EPS && z[1] - z[0] > T - EPS) return null;
  return { x, y, z };
}

const breaks = (lo: number, hi: number, cuts: [number, number][]) => {
  const v = [lo, hi, ...cuts.flat()].sort((a, b) => a - b);
  return v.filter((n, i) => i === 0 || n - v[i - 1] > EPS);
};

/**
 * The board as a closed triangle mesh with its cut features removed, or null
 * when the part has no cut to show (draw a plain box instead).
 */
export function boardMesh(part: Pick<PartInstance, 'size' | 'features'>): BoardMesh | null {
  const cut: number[] = [];
  const notches: Notch[] = [];
  part.features.forEach((f, i) => {
    const n = notchFor(part, f);
    if (n) { notches.push(n); cut.push(i); }
  });
  if (!notches.length) return null;
  const L = part.size.length, W = part.size.width, T = part.size.thickness;
  const xs = breaks(-L / 2, L / 2, notches.map((n) => n.x));
  const ys = breaks(-W / 2, W / 2, notches.map((n) => n.y));
  const zs = breaks(-T / 2, T / 2, notches.map((n) => n.z));
  const nx = xs.length - 1, ny = ys.length - 1, nz = zs.length - 1;

  // solid[a][j][k]: is cell (x segment a, y cell j, z cell k) wood?
  const solid = (a: number, j: number, k: number): boolean => {
    if (a < 0 || a >= nx || j < 0 || j >= ny || k < 0 || k >= nz) return false;
    const cx = (xs[a] + xs[a + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2, cz = (zs[k] + zs[k + 1]) / 2;
    return !notches.some((n) => cx > n.x[0] && cx < n.x[1] && cy > n.y[0] && cy < n.y[1] && cz > n.z[0] && cz < n.z[1]);
  };

  const positions: number[] = [];
  const normals: number[] = [];
  type P = [number, number, number];
  /** A quad a-b-c-d wound so its normal is `n`. */
  const quad = (a: P, b: P, c: P, d: P, n: P) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const flip = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] < 0;
    const tris = flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
    for (const p of tris) { positions.push(...p); normals.push(...n); }
  };

  for (let a = 0; a < nx; a++) {
    for (let j = 0; j < ny; j++) {
      for (let k = 0; k < nz; k++) {
        if (!solid(a, j, k)) continue;
        const [x0, x1, y0, y1, z0, z1] = [xs[a], xs[a + 1], ys[j], ys[j + 1], zs[k], zs[k + 1]];
        if (!solid(a - 1, j, k)) quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [-1, 0, 0]);
        if (!solid(a + 1, j, k)) quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);
        if (!solid(a, j - 1, k)) quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
        if (!solid(a, j + 1, k)) quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
        if (!solid(a, j, k - 1)) quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]);
        if (!solid(a, j, k + 1)) quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
      }
    }
  }
  return { positions, normals, cut };
}
