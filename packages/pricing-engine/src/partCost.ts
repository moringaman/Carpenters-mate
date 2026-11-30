import type { CutPart } from '@carpenters-mate/shared-types';
import type { CostEstimate, CostLine } from './estimate';

/** What one piece of a cut list costs, as its share of the stock it is cut from. */
export interface PartCost {
  /** Price of one piece, £. */
  each: number;
  /** The line it was priced on (section, stock bought, line total). */
  line: CostLine;
  /** How the share was worked out, e.g. "share of 2 x 2.4 m lengths, 69 x 44 mm (75x50 PAR)". */
  basis: string;
}

type Piece = Pick<CutPart, 'name' | 'length' | 'width' | 'thickness'>;

const same = (a: Piece, b: Piece) =>
  a.name === b.name && a.length === b.length && a.width === b.width && a.thickness === b.thickness;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Price of one piece from a cost estimate. Glass is priced per pane, so a pane
 * gets its own price. Timber and sheet lines buy whole lengths or sheets for
 * several parts, so each piece takes a share of the line in proportion to its
 * length (timber) or area (sheet), offcuts included. Null when the piece's
 * line isn't priced, or for hardware and fixings (bought in packs).
 */
export function partCost(estimate: CostEstimate, piece: Piece): PartCost | null {
  const line = estimate.lines.find((l) => l.parts.some((p) => same(p, piece)));
  if (!line || line.total === null || line.group === 'hardware') return null;

  if (line.group === 'glass') {
    const size = `${piece.length} x ${piece.width} mm`;
    const pane = line.stock.find((s) => s.size === size);
    if (!pane) return null;
    return { each: round2(pane.unitPrice), line, basis: `${pane.name}, priced per ${/-/.test(pane.name) ? 'unit' : 'pane'}` };
  }

  const measure = (p: Piece) => (line.group === 'solid' ? p.length : p.length * p.width);
  const all = line.parts.reduce((s, p) => s + measure(p) * p.qty, 0);
  if (all <= 0) return null;
  const bought = line.stock.map((s) => `${s.count} x ${s.size}`).join(' + ');
  const what = line.group === 'solid' ? `${line.material} ${line.section}` : `${line.section} ${line.material}`;
  return {
    each: round2((line.total * measure(piece)) / all),
    line,
    basis: `share of ${bought} ${what}`,
  };
}
