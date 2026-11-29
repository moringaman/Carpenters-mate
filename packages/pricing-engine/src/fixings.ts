import type { CutPart } from '@carpenters-mate/shared-types';

/** A pack of fixings at a typical UK price (GBP inc. VAT). */
export interface FixingPack {
  name: string;
  packSize: number;
  price: number;
}

/**
 * Typical DIY-store pack prices for the fixings a join method adds (dowels,
 * pocket screws, wood screws), late 2026. These are estimates, not a live
 * supplier price: the cost card says so.
 */
export const FIXINGS_SOURCE = 'typical price (not a supplier quote)';

/** The pack to buy for a cut-list line, or null when the line isn't a known fixing. */
export function fixingPack(part: CutPart): FixingPack | null {
  let m = /^dowel-(\d+)x(\d+)$/.exec(part.id);
  if (m) {
    const d = Number(m[1]);
    const [packSize, price] = d <= 6 ? [100, 3.5] : d <= 8 ? [100, 4.5] : [50, 4];
    return { name: `Fluted beech dowels ${d} × ${m[2]} mm`, packSize, price };
  }
  m = /^pocket-screw-(\d+)$/.exec(part.id);
  if (m) {
    const l = Number(m[1]);
    const [packSize, price] = l <= 32 ? [100, 6.5] : l <= 38 ? [100, 7] : l <= 50 ? [100, 8.5] : [50, 8];
    return { name: `Pocket-hole screws ${l} mm`, packSize, price };
  }
  m = /^screw-(\d+)x(\d+)$/.exec(part.id);
  if (m) {
    const g = Number(m[1]), l = Number(m[2]);
    const [packSize, price] = l > 100 ? [50, 6.5] : g <= 4 ? (l <= 50 ? [200, 4.5] : [100, 5]) : l <= 60 ? [100, 5] : [100, 6.5];
    return { name: `Wood screws ${g.toFixed(1)} × ${l} mm`, packSize, price };
  }
  return null;
}
