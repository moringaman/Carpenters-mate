import { BoardPlan, CostEstimate, CostLine, SheetCutPlan, boardPlans, sheetPlans } from './estimate';
import { DEFAULT_PACKING, PackingOptions, packLengths, packSheets, round2 } from './packing';

/**
 * Common UK stock lengths for PAR / sawn timber (1.8 m to 6.0 m in 300 mm
 * steps). Used to plan boards for species we have no supplier prices for.
 */
export const COMMON_STOCK_LENGTHS = Array.from({ length: 15 }, (_, i) => 1800 + i * 300);

/** Standard UK nominal (sawn) thicknesses and widths, mm. */
export const NOMINAL_THICKNESSES = [16, 19, 22, 25, 32, 38, 44, 50, 63, 75, 100];
export const NOMINAL_WIDTHS = [25, 32, 38, 50, 63, 75, 100, 125, 150, 175, 200, 225, 250, 300];

/**
 * Typical finished size of a nominal dimension once planed all round:
 * about 6 mm off from 32 mm up (75 -> 69, 50 -> 44), 5 mm off 25 mm, 4 mm off thinner.
 */
export function parSize(nominal: number): number {
  return nominal < 25 ? nominal - 4 : nominal === 25 ? 20 : nominal - 6;
}

export interface NominalSection {
  /** Nominal width x thickness, mm. */
  width: number;
  thickness: number;
  /** Typical PAR finished size. */
  parWidth: number;
  parThickness: number;
}

/**
 * Smallest standard nominal section that planes to at least width x
 * thickness (either way round), or null when nothing standard is big enough.
 */
export function nominalSection(width: number, thickness: number): NominalSection | null {
  const [big, small] = [Math.max(width, thickness), Math.min(width, thickness)];
  let best: NominalSection | null = null;
  for (const w of NOMINAL_WIDTHS) {
    for (const t of [...NOMINAL_THICKNESSES, ...NOMINAL_WIDTHS].filter((n, i, a) => n <= w && a.indexOf(n) === i)) {
      if (parSize(w) < big || parSize(t) < small) continue;
      if (!best || w * t < best.width * best.thickness) best = { width: w, thickness: t, parWidth: parSize(w), parThickness: parSize(t) };
    }
  }
  return best;
}
/** Standard full sheet, used when we have no sheet prices. */
export const COMMON_SHEET = { length: 2440, width: 1220 };

export interface ShoppingItem {
  qty: number;
  /** What's counted: "length", "sheet", "pack", "pane", "item". */
  unit: string;
  description: string;
  /** Stock length or sheet size, e.g. "4.8 m" or "2440 x 1220 mm". */
  size?: string;
  unitPrice: number | null;
  total: number | null;
}

/** One thing to go and buy (a section of timber, a sheet thickness, glass, fixings) with its cutting plan. */
export interface ShoppingLine {
  group: CostLine['group'];
  heading: string;
  items: ShoppingItem[];
  boards?: BoardPlan[];
  sheets?: SheetCutPlan[];
  note?: string;
}

export interface ShoppingList {
  lines: ShoppingLine[];
  /** Sum of the priced items. */
  total: number;
  /** Items with no price (hardware, species or glass we have no prices for). */
  unpriced: number;
}

const plural = (n: number, unit: string) => (n === 1 ? unit : `${unit}s`);

/**
 * Turn a cost estimate into a list to take to the timber merchant: how many
 * of each stock length / sheet to buy, plus a cutting plan saying which parts
 * come out of which board or sheet. Solid sections and sheets we have no
 * prices for are still planned, against common stock sizes, so the list is
 * useful for any species.
 */
export function buildShoppingList(estimate: CostEstimate, packing: PackingOptions = DEFAULT_PACKING): ShoppingList {
  const lines: ShoppingLine[] = [];

  // ---- Solid timber: priced sections ------------------------------------
  for (const line of estimate.lines.filter((l) => l.group === 'solid' && l.stock.length)) {
    lines.push({
      group: 'solid',
      heading: `${line.material} ${line.section}`,
      items: line.stock
        .slice()
        .sort((a, b) => parseFloat(b.size) - parseFloat(a.size))
        .map((s) => ({ qty: s.count, unit: 'length', description: `${line.material} ${line.section}`, size: s.size, unitPrice: s.unitPrice, total: round2(s.count * s.unitPrice) })),
      boards: line.boards,
      note: [line.note, line.estimate].filter(Boolean).join(' ') || undefined,
    });
  }

  // ---- Solid timber: no stock to match, plan against common lengths ------
  const unmatched = new Map<string, { material: string; reason?: string; parts: CostLine['parts'] }>();
  for (const line of estimate.lines.filter((l) => l.group === 'solid' && !l.stock.length)) {
    const key = `${line.material}|${line.section}`;
    const entry = unmatched.get(key) ?? { material: line.material, reason: line.note, parts: [] };
    entry.parts.push(...line.parts);
    unmatched.set(key, entry);
  }
  for (const [key, { material, reason, parts }] of unmatched) {
    const section = key.split('|')[1];
    const pieces = parts.flatMap((p) => Array.from({ length: p.qty }, () => ({ name: p.name, length: p.length })));
    // price = length, so each board is the shortest common length that fits its cuts
    const plan = packLengths(pieces.map((p) => p.length), COMMON_STOCK_LENGTHS.map((l) => ({ lengthMm: l, price: l })), packing);
    const counts = new Map<number, number>();
    for (const l of plan.lengths) counts.set(l.stock.lengthMm, (counts.get(l.stock.lengthMm) ?? 0) + 1);
    const [w, t] = (section.match(/\d+(\.\d+)?/g) ?? []).map(Number);
    const nominal = w && t ? nominalSection(w, t) : null;
    const description = nominal
      ? `${material} ${nominal.width} x ${nominal.thickness} nominal, planed to ${section}`
      : `${material}, planed to ${section}`;
    lines.push({
      group: 'solid',
      heading: description,
      items: [...counts]
        .sort((a, b) => b[0] - a[0])
        .map(([len, count]): ShoppingItem => ({ qty: count, unit: 'length', description, size: `${(len / 1000).toFixed(1)} m`, unitPrice: null, total: null })),
      boards: boardPlans(plan, pieces),
      note: [
        `${reason ?? `No prices for ${material}`}: planned on common lengths.`,
        nominal
          ? `Buy ${nominal.width} x ${nominal.thickness} nominal (about ${nominal.parWidth} x ${nominal.parThickness} PAR) and plane to ${section}.`
          : `Wider or thicker than standard sections: glue up from narrower boards or order a special size.`,
        plan.tooLong.length ? `${plan.tooLong.length} piece(s) longer than ${Math.max(...COMMON_STOCK_LENGTHS) / 1000} m need a special order or a joint.` : '',
      ].filter(Boolean).join(' '),
    });
  }

  // ---- Sheets ------------------------------------------------------------
  for (const line of estimate.lines.filter((l) => l.group === 'sheet')) {
    const heading = `${line.material} ${line.section}`;
    if (line.stock.length) {
      lines.push({
        group: 'sheet',
        heading,
        items: line.stock.map((s) => ({ qty: s.count, unit: 'sheet', description: `${heading} sheet`, size: s.size, unitPrice: s.unitPrice, total: round2(s.count * s.unitPrice) })),
        sheets: line.sheets,
        note: line.note,
      });
      continue;
    }
    const rects = line.parts.flatMap((p) => Array.from({ length: p.qty }, () => ({ name: p.name, length: p.length, width: p.width })));
    const plan = packSheets(rects, COMMON_SHEET, packing);
    lines.push({
      group: 'sheet',
      heading,
      items: [{ qty: plan.sheets, unit: 'sheet', description: `${heading} sheet`, size: `${COMMON_SHEET.length} x ${COMMON_SHEET.width} mm`, unitPrice: null, total: null }],
      sheets: sheetPlans(plan, rects, COMMON_SHEET.length, COMMON_SHEET.width),
      note: [
        `No ${line.material} prices: planned on full ${COMMON_SHEET.length} x ${COMMON_SHEET.width} sheets.`,
        plan.oversize.length ? `${plan.oversize.length} part(s) bigger than a full sheet.` : '',
      ].filter(Boolean).join(' '),
    });
  }

  // ---- Glass -------------------------------------------------------------
  for (const line of estimate.lines.filter((l) => l.group === 'glass')) {
    lines.push({
      group: 'glass',
      heading: `Glass (${line.section})`,
      // when priced, line.stock has one entry per part, in the same order
      items: line.parts.map((p, i) => ({
        qty: p.qty,
        unit: p.spec && /sealed unit/.test(p.spec) ? 'unit' : 'pane',
        description: p.spec ? `${p.name}: ${p.spec}` : p.name,
        size: `${p.length} x ${p.width} x ${p.thickness} mm`,
        unitPrice: line.stock[i]?.unitPrice ?? null,
        total: line.stock[i] ? round2(line.stock[i].count * line.stock[i].unitPrice) : null,
      })),
      note: [
        line.parts.some((p) => p.spec && /sealed unit/.test(p.spec))
          ? 'Order sealed units made to size from a glazier, quoting the build-up (e.g. 4-20-4); check rebate sizes before ordering.'
          : 'Order cut to size from a glazier; check rebate sizes before ordering.',
        line.estimate,
      ].filter(Boolean).join(' '),
    });
  }

  // ---- Fixings (packs) and other hardware -------------------------------
  for (const line of estimate.lines.filter((l) => l.group === 'hardware')) {
    if (line.stock.length) {
      lines.push({
        group: 'hardware',
        heading: 'Fixings',
        items: line.stock.map((s) => ({ qty: s.count, unit: 'pack', description: s.size, unitPrice: s.unitPrice, total: round2(s.count * s.unitPrice) })),
        note: `Packs at a ${line.source ?? 'typical price'}.`,
      });
    } else {
      lines.push({
        group: 'hardware',
        heading: 'Hardware',
        items: line.parts.map((p): ShoppingItem => ({ qty: p.qty, unit: 'item', description: p.name, unitPrice: null, total: null })),
      });
    }
  }

  const items = lines.flatMap((l) => l.items);
  return {
    lines,
    total: round2(items.reduce((s, i) => s + (i.total ?? 0), 0)),
    unpriced: items.filter((i) => i.total === null).length,
  };
}

/** "A, A, B" -> "2 x A, B" (same label next to each other). */
function groupCuts(labels: string[]): string[] {
  const out: { label: string; n: number }[] = [];
  for (const label of labels) {
    const last = out[out.length - 1];
    if (last && last.label === label) last.n++;
    else out.push({ label, n: 1 });
  }
  return out.map(({ label, n }) => (n > 1 ? `${n} x ${label}` : label));
}

const money = (n: number) => `£${n.toFixed(2)}`;

/** Plain-text shopping list and cutting plan, for sharing or printing. */
export function shoppingListText(list: ShoppingList, title: string, options: { cuttingPlan?: boolean } = {}): string {
  const out: string[] = [`Shopping list: ${title}`, ''];
  for (const line of list.lines) {
    out.push(`## ${line.heading}`);
    for (const i of line.items) {
      const what = line.group === 'solid' || line.group === 'sheet' ? `${i.size}` : `${i.description}${i.size ? `, ${i.size}` : ''}`;
      const price = i.total === null ? '' : `  ${money(i.total)}`;
      out.push(`[ ] ${i.qty} x ${what}${line.group === 'solid' ? ` ${plural(i.qty, 'length')}` : line.group === 'sheet' ? ` ${plural(i.qty, 'sheet')}` : ''}${price}`);
    }
    if (line.note) out.push(`    ${line.note}`);
    out.push('');
  }
  if (list.total > 0) out.push(`Estimated total: ${money(list.total)}${list.unpriced ? ` (+ ${list.unpriced} unpriced item(s))` : ''}`, '');

  if (options.cuttingPlan !== false) {
    const planned = list.lines.filter((l) => l.boards?.length || l.sheets?.length);
    if (planned.length) out.push('CUTTING PLAN (mm)', '');
    for (const line of planned) {
      out.push(`## ${line.heading}`);
      line.boards?.forEach((b, n) => {
        const cuts = groupCuts(b.cuts.map((c) => `${c.name} ${c.length}`)).join(', ');
        out.push(`  Board ${n + 1} (${(b.lengthMm / 1000).toFixed(1)} m): ${cuts}; offcut ${b.offcutMm} mm`);
      });
      line.sheets?.forEach((s, n) => {
        const cuts = groupCuts(s.cuts.map((c) => `${c.name} ${c.length} x ${c.width}`)).join(', ');
        out.push(`  Sheet ${n + 1} (${s.lengthMm} x ${s.widthMm}): ${cuts}`);
      });
      out.push('');
    }
  }
  return out.join('\n').trimEnd() + '\n';
}
