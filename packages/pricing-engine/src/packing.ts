/**
 * Simple, predictable packing used to work out how much stock to buy.
 * Not an optimiser: first-fit decreasing, which is what a joiner does by hand
 * and is usually within one length / sheet of optimal.
 */

export interface PackingOptions {
  /** Saw kerf between cuts, mm. */
  kerf: number;
  /** Lost at the ends of each length (splits, checks, squaring), mm. */
  endTrim: number;
  /** Lost round the edge of each sheet (factory edges, squaring), mm. */
  edgeTrim: number;
}

export const DEFAULT_PACKING: PackingOptions = { kerf: 3, endTrim: 25, edgeTrim: 5 };

// ---------------------------------------------------------------------------
// Lengths
// ---------------------------------------------------------------------------

export interface LengthOption {
  lengthMm: number;
  price: number;
}

export interface LengthPlan {
  /** One entry per length bought: which stock length and what's cut from it. */
  lengths: { stock: LengthOption; pieces: number[]; usedMm: number; indices: number[] }[];
  /** Pieces longer than the longest stock length (need a joint or special order). */
  tooLong: number[];
  total: number;
}

/**
 * Cut `pieces` (mm) from stock lengths. Packs into the longest length first
 * (first-fit decreasing, with kerf between cuts and end trim per length),
 * then buys the cheapest stock length each pack fits in.
 */
export function packLengths(
  pieces: number[],
  options: LengthOption[],
  opts: PackingOptions = DEFAULT_PACKING,
): LengthPlan {
  const valid = options.filter((o) => o.lengthMm > 0 && o.price > 0);
  if (valid.length === 0) return { lengths: [], tooLong: [...pieces], total: 0 };

  const longest = Math.max(...valid.map((o) => o.lengthMm));
  const capacity = longest - opts.endTrim;
  const tooLong = pieces.filter((p) => p > capacity);
  // Sort by length, keeping each piece's index so callers can label the cuts.
  const sorted = pieces
    .map((len, index) => ({ len, index }))
    .filter((p) => p.len <= capacity)
    .sort((a, b) => b.len - a.len || a.index - b.index);

  const bins: { pieces: number[]; indices: number[]; used: number }[] = [];
  for (const { len: piece, index } of sorted) {
    const bin = bins.find((b) => b.used + opts.kerf + piece <= capacity);
    if (bin) {
      bin.pieces.push(piece);
      bin.indices.push(index);
      bin.used += opts.kerf + piece;
    } else {
      bins.push({ pieces: [piece], indices: [index], used: piece });
    }
  }

  const lengths = bins.map((bin) => {
    const needed = bin.used + opts.endTrim;
    const fits = valid.filter((o) => o.lengthMm >= needed).sort((a, b) => a.price - b.price || a.lengthMm - b.lengthMm);
    return { stock: fits[0], pieces: bin.pieces, indices: bin.indices, usedMm: bin.used };
  });

  return { lengths, tooLong, total: round2(lengths.reduce((s, l) => s + l.stock.price, 0)) };
}

// ---------------------------------------------------------------------------
// Sheets
// ---------------------------------------------------------------------------

export interface Rect {
  length: number;
  width: number;
}

export interface SheetPlan {
  sheets: number;
  /** Parts that don't fit on the sheet either way round. */
  oversize: Rect[];
  /** Fraction of the bought sheet area used by parts (0-1). */
  yield: number;
  /** Where each part sits on each sheet, for a cutting diagram. */
  layouts: SheetLayout[];
}

export interface PlacedRect {
  /** Index of the part in the `parts` passed in. */
  index: number;
  /** Offset from the trimmed corner of the sheet, along its length / width, mm. */
  x: number;
  y: number;
  /** Size as laid on the sheet (along its length, along its width), mm. */
  length: number;
  width: number;
}

export interface SheetLayout {
  parts: PlacedRect[];
}

/**
 * Nest rectangles onto sheets with shelf (guillotine) packing, rotating
 * parts when that helps. Grain direction is ignored, which is fine for MDF
 * and most plywood.
 */
export function packSheets(parts: Rect[], sheet: Rect, opts: PackingOptions = DEFAULT_PACKING): SheetPlan {
  const L = sheet.length - 2 * opts.edgeTrim;
  const W = sheet.width - 2 * opts.edgeTrim;
  const oversize: Rect[] = [];

  // Orient each part so its shorter side is the shelf height, if it fits that way.
  const placed: { len: number; h: number; index: number }[] = [];
  parts.forEach((p, index) => {
    const long = Math.max(p.length, p.width);
    const short = Math.min(p.length, p.width);
    if (long <= L && short <= W) placed.push({ len: long, h: short, index });
    else if (short <= L && long <= W) placed.push({ len: short, h: long, index });
    else oversize.push(p);
  });
  placed.sort((a, b) => b.h - a.h || b.len - a.len);

  type Shelf = { y: number; h: number; x: number };
  const sheets: Shelf[][] = [];
  const sheetTop: number[] = [];
  const layouts: SheetLayout[] = [];

  for (const part of placed) {
    let done = false;
    const put = (s: number, x: number, y: number) =>
      layouts[s].parts.push({ index: part.index, x, y, length: part.len, width: part.h });
    for (let s = 0; s < sheets.length && !done; s++) {
      for (const shelf of sheets[s]) {
        const gap = shelf.x === 0 ? 0 : opts.kerf;
        if (part.h <= shelf.h && shelf.x + gap + part.len <= L) {
          put(s, shelf.x + gap, shelf.y);
          shelf.x += gap + part.len;
          done = true;
          break;
        }
      }
      if (!done) {
        const y = sheetTop[s] === 0 ? 0 : sheetTop[s] + opts.kerf;
        if (y + part.h <= W) {
          sheets[s].push({ y, h: part.h, x: part.len });
          sheetTop[s] = y + part.h;
          put(s, 0, y);
          done = true;
        }
      }
    }
    if (!done) {
      sheets.push([{ y: 0, h: part.h, x: part.len }]);
      sheetTop.push(part.h);
      layouts.push({ parts: [] });
      put(sheets.length - 1, 0, 0);
    }
  }

  const partArea = placed.reduce((s, p) => s + p.len * p.h, 0);
  const sheetArea = sheets.length * sheet.length * sheet.width;
  return { sheets: sheets.length, oversize, yield: sheetArea ? partArea / sheetArea : 0, layouts };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
