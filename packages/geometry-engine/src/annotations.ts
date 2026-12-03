import type { Callout, Dimension, ExplodeRange, PartInstance, Vec3 } from '@carpenters-mate/shared-types';
import { worldBox } from './assembly';

/**
 * Helpers for the measurements and labels a model can carry for the viewer
 * (`AssemblyModel.annotations`). Any template can use them: give the viewer
 * dimensions (with an offset so they sit clear of the work, like a drawing)
 * and callouts that point at parts.
 */

/** Explode ranges for a two-stage model: together, sub-assemblies out, everything apart. */
export const TOGETHER: ExplodeRange = [0, 0.08];
export const SUBASSEMBLIES_OUT: ExplodeRange = [0.2, 0.55];
export const APART: ExplodeRange = [0.7, 1];

/**
 * A point on a part's box, from fractions of its world extents: [0, 0, 0] is
 * the bottom-left-front corner, [0.5, 0.5, 0] the middle of its front face.
 */
export function pointOn(part: PartInstance, f: Vec3): Vec3 {
  const { min, max } = worldBox(part);
  return [0, 1, 2].map((i) => min[i] + (max[i] - min[i]) * f[i]) as Vec3;
}

/** A callout pointing at a spot on a part (see `pointOn`); it follows the part as the model explodes. */
export function calloutOn(
  part: PartInstance,
  label: string,
  opts: { at?: Vec3; detail?: string; range?: ExplodeRange; id?: string } = {},
): Callout {
  return {
    id: opts.id ?? `c-${part.id}`,
    at: pointOn(part, opts.at ?? [0.5, 0.5, 0]),
    label,
    partId: part.id,
    ...(opts.detail ? { detail: opts.detail } : {}),
    ...(opts.range ? { range: opts.range } : {}),
  };
}

const r = (n: number) => Math.round(n * 10) / 10;

/**
 * Width, height and depth of a box (world mm), drawn like a drawing's overall
 * sizes: width above the top front edge, height up the left front edge, depth
 * along the bottom right edge, each `gap` mm clear of the work.
 */
export function boxDimensions(
  min: Vec3,
  max: Vec3,
  opts: { gap: number; names?: { width?: string; height?: string; depth?: string }; partId?: string; range?: ExplodeRange },
): Dimension[] {
  const { gap, names = {}, partId, range } = opts;
  const extra = { ...(partId ? { partId } : {}), ...(range ? { range } : {}) };
  const label = (v: number, name?: string) => (name ? `${r(v)} ${name}` : `${r(v)}`);
  const out: Dimension[] = [];
  const [w, h, d] = [0, 1, 2].map((i) => max[i] - min[i]);
  if (w >= 1) out.push({ from: [min[0], max[1], min[2]], to: [max[0], max[1], min[2]], offset: [0, gap, 0], label: label(w, names.width), ...extra });
  if (h >= 1) out.push({ from: [min[0], min[1], min[2]], to: [min[0], max[1], min[2]], offset: [-gap, 0, 0], label: label(h, names.height), ...extra });
  if (d >= 1) out.push({ from: [max[0], min[1], min[2]], to: [max[0], min[1], max[2]], offset: [gap, 0, 0], label: label(d, names.depth), ...extra });
  return out;
}

/** The sizes of one part (its world box), e.g. for the part tapped in the viewer. */
export function partDimensions(part: PartInstance): Dimension[] {
  const { min, max } = worldBox(part);
  const big = Math.max(...[0, 1, 2].map((i) => max[i] - min[i]));
  return boxDimensions(min, max, { gap: Math.min(80, Math.max(20, big * 0.12)), partId: part.id });
}
