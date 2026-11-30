import type { CutPart, StockItem } from '@carpenters-mate/shared-types';
import { DEFAULT_PACKING, LengthPlan, PackingOptions, SheetPlan, packLengths, packSheets, round2 } from './packing';
import { FIXINGS_SOURCE, FixingPack, fixingPack } from './fixings';
import { ESTIMATE_SOURCE, GLAZING_RATES, GlazingRate, glazingRateFor, hasSpacerBars, panePrice } from './rates';

export interface EstimateOptions {
  /** Material for sheet parts, e.g. "mdf" or "plywood". */
  sheetMaterial: string;
  /** Material for solid parts, e.g. "redwood", "whitewood", "oak". */
  solidMaterial: string;
  packing?: PackingOptions;
  /** Glass prices per m² (from the API). Defaults to the built-in rates; [] leaves glass unpriced. */
  glazingRates?: GlazingRate[];
}

export interface CostLineStock {
  name: string;
  /** Stock length (solid) or sheet size label (sheet). */
  size: string;
  count: number;
  unitPrice: number;
}

/** One stock length and the parts cut from it, longest first. */
export interface BoardPlan {
  lengthMm: number;
  cuts: { name: string; length: number }[];
  /** Left over after the cuts and kerfs (includes end trim), mm. */
  offcutMm: number;
}

/** One sheet and where each part is cut from it (offsets from the trimmed corner). */
export interface SheetCutPlan {
  lengthMm: number;
  widthMm: number;
  cuts: { name: string; x: number; y: number; length: number; width: number }[];
}

export interface CostLine {
  group: 'solid' | 'sheet' | 'glass' | 'hardware';
  material: string;
  /** Finished section or sheet thickness that was bought, e.g. "69 x 44 mm (75x50 PAR)". */
  section: string;
  parts: { name: string; qty: number; length: number; width: number; thickness: number; spec?: string }[];
  stock: CostLineStock[];
  /** null when the line couldn't be priced. */
  total: number | null;
  source?: string;
  sourceUrl?: string | null;
  fetchedAt?: string | null;
  note?: string;
  /** Set when the price is an estimate, not a supplier price: says how it was worked out. */
  estimate?: string;
  /** Cutting plan: solid lines list each board bought, sheet lines each sheet. */
  boards?: BoardPlan[];
  sheets?: SheetCutPlan[];
}

export interface CostEstimate {
  lines: CostLine[];
  total: number;
  /** Lines with no price (no matching stock, glass, hardware...). */
  unpriced: number;
  /** Oldest fetch date among the prices used (ISO), if any. */
  pricesFetchedAt: string | null;
  /** True when any price used is sample (stub) data, not a real supplier price. */
  usesSamplePrices: boolean;
  /** True when any line is priced from an estimate (a species derived from redwood, glass). */
  usesEstimates: boolean;
}

const MATERIAL_LABELS: Record<string, string> = {
  mdf: 'MDF',
  plywood: 'Plywood',
  redwood: 'Redwood (pine)',
  whitewood: 'Whitewood (spruce)',
  oak: 'Oak',
  sapele: 'Sapele',
  accoya: 'Accoya',
};

export function materialLabel(material: string): string {
  return MATERIAL_LABELS[material] ?? material;
}

/** Template species select -> stock material. Pine is sold as redwood (Scots pine). */
export function solidMaterialForSpecies(species: string | undefined): string {
  if (!species || species === 'pine') return 'redwood';
  return species;
}

type PartDims = Pick<CutPart, 'name' | 'qty' | 'length' | 'width' | 'thickness' | 'spec'>;
const dims = (p: CutPart): PartDims => ({ name: p.name, qty: p.qty, length: p.length, width: p.width, thickness: p.thickness, ...(p.spec ? { spec: p.spec } : {}) });

/**
 * Smallest finished section that a part (width x thickness) can be planed
 * from, either way round. Ties go to the cheaper section per metre.
 */
export function matchSection(width: number, thickness: number, stock: StockItem[]): StockItem[] | null {
  const sections = new Map<string, StockItem[]>();
  for (const s of stock) {
    if (s.kind !== 'solid') continue;
    const key = `${s.widthMm}x${s.thicknessMm}`;
    sections.set(key, [...(sections.get(key) ?? []), s]);
  }
  const fits = [...sections.values()].filter(([s]) => {
    const [a, b] = [Math.max(s.widthMm, s.thicknessMm), Math.min(s.widthMm, s.thicknessMm)];
    const [pa, pb] = [Math.max(width, thickness), Math.min(width, thickness)];
    return a >= pa && b >= pb;
  });
  if (fits.length === 0) return null;
  const perMetre = (items: StockItem[]) => Math.min(...items.map((i) => i.price / (i.lengthMm / 1000)));
  fits.sort((x, y) => x[0].widthMm * x[0].thicknessMm - y[0].widthMm * y[0].thicknessMm || perMetre(x) - perMetre(y));
  return fits[0];
}

/** Label each cut in a length plan with the part it's for. */
export function boardPlans(plan: LengthPlan, pieces: { name: string; length: number }[]): BoardPlan[] {
  return plan.lengths.map((l) => ({
    lengthMm: l.stock.lengthMm,
    cuts: l.indices.map((i) => pieces[i]),
    offcutMm: l.stock.lengthMm - l.usedMm,
  }));
}

/** Label each part placed on each sheet. */
export function sheetPlans(plan: SheetPlan, rects: { name: string }[], lengthMm: number, widthMm: number): SheetCutPlan[] {
  return plan.layouts.map((layout) => ({
    lengthMm,
    widthMm,
    cuts: layout.parts.map((r) => ({ name: rects[r.index].name, x: r.x, y: r.y, length: r.length, width: r.width })),
  }));
}

function oldest(dates: (string | null | undefined)[]): string | null {
  const valid = dates.filter((d): d is string => !!d).sort();
  return valid[0] ?? null;
}

/**
 * Price a cut list the way a joiner buys timber:
 * - solid parts from PAR lengths of the chosen species, nested into stock
 *   lengths with kerf and end trim;
 * - sheet parts nested onto whole sheets of the chosen material, choosing
 *   the sheet size that comes out cheapest;
 * - fixings from the join method (dowels, screws) in whole packs at a typical price;
 * - glass per pane or sealed unit at an estimated rate per m², with a minimum per pane;
 * - other hardware listed but not priced.
 */
export function estimateCost(cutList: CutPart[], stock: StockItem[], options: EstimateOptions): CostEstimate {
  const packing = options.packing ?? DEFAULT_PACKING;
  const lines: CostLine[] = [];
  const used: StockItem[] = [];

  // ---- Solid timber ------------------------------------------------------
  const solidStock = stock.filter((s) => s.kind === 'solid' && s.category === options.solidMaterial);
  const solidLabel = materialLabel(options.solidMaterial);
  const bySection = new Map<string, { items: StockItem[]; parts: CutPart[] }>();
  for (const part of cutList.filter((p) => p.category === 'solid')) {
    const section = solidStock.length ? matchSection(part.width, part.thickness, solidStock) : null;
    if (!section) {
      lines.push({
        group: 'solid',
        material: solidLabel,
        section: `${part.width} x ${part.thickness} mm`,
        parts: [dims(part)],
        stock: [],
        total: null,
        note: solidStock.length
          ? `No ${solidLabel} PAR section of at least ${part.width} x ${part.thickness} mm`
          : `No prices for ${solidLabel} yet`,
      });
      continue;
    }
    const key = section[0].nominal;
    const entry = bySection.get(key) ?? { items: section, parts: [] };
    entry.parts.push(part);
    bySection.set(key, entry);
  }

  for (const [nominal, { items, parts }] of bySection) {
    const labelled = parts.flatMap((p) => Array.from({ length: p.qty }, () => ({ name: p.name, length: p.length })));
    const plan = packLengths(labelled.map((p) => p.length), items.map((i) => ({ lengthMm: i.lengthMm, price: i.price })), packing);
    const counts = new Map<number, number>();
    for (const l of plan.lengths) counts.set(l.stock.lengthMm, (counts.get(l.stock.lengthMm) ?? 0) + 1);
    const stockLines = [...counts].map(([lengthMm, count]) => {
      const item = items.find((i) => i.lengthMm === lengthMm)!;
      used.push(item);
      return { name: item.name, size: `${(lengthMm / 1000).toFixed(1)} m`, count, unitPrice: item.price };
    });
    const first = items[0];
    lines.push({
      group: 'solid',
      material: solidLabel,
      section: `${first.widthMm} x ${first.thicknessMm} mm (${nominal} PAR)`,
      parts: parts.map(dims),
      stock: stockLines,
      boards: boardPlans(plan, labelled),
      total: plan.lengths.length ? plan.total : null,
      source: first.source,
      sourceUrl: first.sourceUrl,
      fetchedAt: oldest(items.map((i) => i.fetchedAt)),
      estimate: first.source === ESTIMATE_SOURCE
        ? `Estimated at ${first.estimateBasis ?? 'a multiple of redwood'} prices; hardwood prices vary, so get a merchant's quote.`
        : undefined,
      note: plan.tooLong.length
        ? `${plan.tooLong.length} piece(s) longer than the longest stock length (${Math.max(...items.map((i) => i.lengthMm)) / 1000} m): not priced`
        : undefined,
    });
  }

  // ---- Sheet materials ---------------------------------------------------
  const sheetStock = stock.filter((s) => s.kind === 'sheet' && s.category === options.sheetMaterial);
  const sheetLabel = materialLabel(options.sheetMaterial);
  const byThickness = new Map<number, CutPart[]>();
  for (const part of cutList.filter((p) => p.category === 'sheet')) {
    byThickness.set(part.thickness, [...(byThickness.get(part.thickness) ?? []), part]);
  }
  for (const [thickness, parts] of [...byThickness].sort((a, b) => b[0] - a[0])) {
    const sizes = sheetStock.filter((s) => s.thicknessMm === thickness);
    const rects = parts.flatMap((p) => Array.from({ length: p.qty }, () => ({ name: p.name, length: p.length, width: p.width })));
    let best: { item: StockItem; sheets: number; cost: number; oversize: number; plan: SheetPlan } | null = null;
    for (const item of sizes) {
      const plan = packSheets(rects, { length: item.lengthMm, width: item.widthMm }, packing);
      const cost = plan.sheets * item.price;
      // Prefer the cheapest option that fits everything; then fewest oversize parts.
      if (!best || plan.oversize.length < best.oversize || (plan.oversize.length === best.oversize && cost < best.cost)) {
        best = { item, sheets: plan.sheets, cost, oversize: plan.oversize.length, plan };
      }
    }
    if (!best || best.sheets === 0) {
      lines.push({
        group: 'sheet',
        material: sheetLabel,
        section: `${thickness} mm`,
        parts: parts.map(dims),
        stock: [],
        total: null,
        note: sheetStock.length ? `No ${thickness} mm ${sheetLabel} sheets listed` : `No prices for ${sheetLabel} yet`,
      });
      continue;
    }
    used.push(best.item);
    lines.push({
      group: 'sheet',
      material: sheetLabel,
      section: `${thickness} mm`,
      parts: parts.map(dims),
      stock: [{ name: best.item.name, size: `${best.item.lengthMm} x ${best.item.widthMm} mm`, count: best.sheets, unitPrice: best.item.price }],
      sheets: sheetPlans(best.plan, rects, best.item.lengthMm, best.item.widthMm),
      total: round2(best.cost),
      source: best.item.source,
      sourceUrl: best.item.sourceUrl,
      fetchedAt: best.item.fetchedAt,
      note: best.oversize ? `${best.oversize} part(s) larger than a ${best.item.lengthMm} x ${best.item.widthMm} sheet: not priced` : undefined,
    });
  }

  // ---- Glass: each pane or unit at an estimated rate per m² ---------------
  const glass = cutList.filter((p) => p.category === 'glass');
  if (glass.length) {
    const m2 = glass.reduce((s, p) => s + (p.length * p.width * p.qty) / 1e6, 0);
    const specs = [...new Set(glass.map((p) => p.spec).filter(Boolean))];
    const glazingRates = options.glazingRates ?? GLAZING_RATES;
    const rated = glass.map((p) => ({ part: p, rate: glazingRateFor(p, glazingRates) }));
    const allRated = rated.every((r) => r.rate);
    const stockLines: CostLineStock[] = allRated
      ? rated.map(({ part, rate }) => ({ name: part.spec ?? rate!.label, size: `${part.length} x ${part.width} mm`, count: part.qty, unitPrice: panePrice(part.length, part.width, rate!, hasSpacerBars(part.spec)) }))
      : [];
    const usedRates = [...new Set(rated.map((r) => r.rate).filter((r): r is GlazingRate => !!r))];
    lines.push({
      group: 'glass',
      material: 'Glass',
      section: specs.length ? `${m2.toFixed(2)} m², ${specs.join(' + ')}` : `${m2.toFixed(2)} m²`,
      parts: glass.map(dims),
      stock: stockLines,
      total: allRated ? round2(stockLines.reduce((s, l) => s + l.count * l.unitPrice, 0)) : null,
      source: allRated ? ESTIMATE_SOURCE : undefined,
      estimate: allRated
        ? `Estimated at ${usedRates.map((r) => `£${r.perM2}/m² (min £${r.minPerPane} a ${/-/.test(r.buildUp) ? 'unit' : 'pane'})`).join(', ')}${
          rated.some((r) => hasSpacerBars(r.part.spec) && r.rate!.barsPerUnit) ? ` + £${usedRates.find((r) => r.barsPerUnit)!.barsPerUnit} a unit for spacer bars` : ''
        }, typical UK made-to-measure price. Get a glazier's quote before ordering.`
        : undefined,
      note: allRated ? undefined : 'No glass price for this spec yet: get a quote from a glazier',
    });
  }
  // fixings from the join method (dowels, screws) are bought in packs at a typical price
  const fixings = cutList.filter((p) => p.category === 'hardware' && fixingPack(p));
  if (fixings.length) {
    const need = new Map<string, { pack: FixingPack; qty: number }>();
    for (const p of fixings) {
      const pack = fixingPack(p)!;
      const key = `${pack.name}, pack of ${pack.packSize}`;
      need.set(key, { pack, qty: (need.get(key)?.qty ?? 0) + p.qty });
    }
    const stockLines: CostLineStock[] = [...need].map(([size, { pack, qty }]) => (
      { name: pack.name, size, count: Math.ceil(qty / pack.packSize), unitPrice: pack.price }
    ));
    lines.push({
      group: 'hardware',
      material: 'Fixings',
      section: `${fixings.reduce((s, p) => s + p.qty, 0)} items`,
      parts: fixings.map(dims),
      stock: stockLines,
      total: round2(stockLines.reduce((s, l) => s + l.count * l.unitPrice, 0)),
      source: FIXINGS_SOURCE,
    });
  }
  const hardware = cutList.filter((p) => p.category === 'hardware' && !fixingPack(p));
  if (hardware.length) {
    lines.push({
      group: 'hardware',
      material: 'Hardware',
      section: `${hardware.reduce((s, p) => s + p.qty, 0)} items`,
      parts: hardware.map(dims),
      stock: [],
      total: null,
      note: 'Hardware is not priced yet',
    });
  }

  const priced = lines.filter((l) => l.total !== null);
  return {
    lines,
    total: round2(priced.reduce((s, l) => s + (l.total ?? 0), 0)),
    unpriced: lines.filter((l) => l.total === null || l.note).length,
    pricesFetchedAt: oldest(used.map((u) => u.fetchedAt)),
    usesSamplePrices: used.some((u) => u.source === 'stub'),
    usesEstimates: lines.some((l) => l.total !== null && !!l.estimate),
  };
}
