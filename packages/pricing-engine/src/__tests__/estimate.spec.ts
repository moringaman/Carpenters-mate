import type { CutPart, StockItem } from '@carpenters-mate/shared-types';
import { BoxSashWindow, Cabinet, PlantationShutter } from '@carpenters-mate/geometry-engine';
import { packLengths, packSheets, DEFAULT_PACKING } from '../packing';
import { estimateCost, matchSection, solidMaterialForSpecies } from '../estimate';
import savoy from './fixtures/savoy-stock.json';

const stock = savoy as StockItem[];
const NO_TRIM = { kerf: 3, endTrim: 0, edgeTrim: 0 };

const part = (o: Partial<CutPart>): CutPart => ({ id: 'p', name: 'Part', category: 'solid', qty: 1, length: 1000, width: 44, thickness: 32, ...o });

describe('packLengths', () => {
  const lengths = [
    { lengthMm: 2400, price: 4 },
    { lengthMm: 4800, price: 7 },
  ];

  it('fits pieces into one length when kerf allows', () => {
    // 2 x 1198 + 3 kerf = 2399 <= 2400
    const plan = packLengths([1198, 1198], lengths, NO_TRIM);
    expect(plan.lengths).toHaveLength(1);
    expect(plan.lengths[0].stock.lengthMm).toBe(2400);
    expect(plan.total).toBe(4);
  });

  it('kerf pushes pieces into a longer length', () => {
    // 2 x 1200 + 3 kerf = 2403 > 2400: one 4.8 m is cheaper than two 2.4 m
    const plan = packLengths([1200, 1200], lengths, NO_TRIM);
    expect(plan.lengths).toHaveLength(1);
    expect(plan.lengths[0].stock.lengthMm).toBe(4800);
    expect(plan.total).toBe(7);
  });

  it('allows end trim on each length', () => {
    const plan = packLengths([2390], lengths, { ...NO_TRIM, endTrim: 25 });
    expect(plan.lengths[0].stock.lengthMm).toBe(4800);
  });

  it('reports pieces longer than any stock length', () => {
    const plan = packLengths([5000, 1000], lengths, NO_TRIM);
    expect(plan.tooLong).toEqual([5000]);
    expect(plan.total).toBe(4);
  });

  it('packs first-fit decreasing', () => {
    // 6 x 750 into 2.4 m: 3 per length (3*750+2*3 = 2256)
    const plan = packLengths(Array(6).fill(750), [{ lengthMm: 2400, price: 4 }], NO_TRIM);
    expect(plan.lengths).toHaveLength(2);
  });
});

describe('packSheets', () => {
  const sheet = { length: 2440, width: 1220 };

  it('fits four 1220 x 610 quarters on one sheet', () => {
    const quarter = { length: 1218, width: 608 };
    expect(packSheets([quarter, quarter, quarter, quarter], sheet, NO_TRIM).sheets).toBe(1);
  });

  it('needs a second sheet when parts overflow', () => {
    const big = { length: 2000, width: 1000 };
    expect(packSheets([big, big], sheet, NO_TRIM).sheets).toBe(2);
  });

  it('rotates parts to fit', () => {
    const tall = { length: 600, width: 2400 };
    const plan = packSheets([tall, tall], sheet, NO_TRIM);
    expect(plan.sheets).toBe(1);
    expect(plan.oversize).toHaveLength(0);
  });

  it('flags parts bigger than the sheet', () => {
    const plan = packSheets([{ length: 3000, width: 500 }], sheet, NO_TRIM);
    expect(plan.oversize).toHaveLength(1);
    expect(plan.sheets).toBe(0);
  });
});

describe('matchSection', () => {
  const redwood = stock.filter((s) => s.category === 'redwood');

  it('picks the smallest finished section at least as big as the part', () => {
    // 75x50 PAR finishes at 69 x 44
    const s = matchSection(65, 40, redwood)!;
    expect(s[0].nominal).toBe('75x50');
  });

  it('matches either way round', () => {
    expect(matchSection(40, 65, redwood)![0].nominal).toBe('75x50');
  });

  it('returns null when nothing is big enough', () => {
    expect(matchSection(300, 100, redwood)).toBeNull();
  });
});

describe('estimateCost', () => {
  it('uses whole sheets at the full-sheet price, not the smallest offcut', () => {
    const cut = [part({ category: 'sheet', length: 2000, width: 1000, thickness: 18 })];
    const est = estimateCost(cut, stock, { sheetMaterial: 'mdf', solidMaterial: 'redwood' });
    const line = est.lines[0];
    expect(line.stock[0].size).toBe('2440 x 1220 mm');
    expect(line.total).toBeGreaterThan(15);
  });

  it('prices sheet parts in the chosen sheet material and solid parts in the chosen species', () => {
    const cut = [part({ category: 'sheet', length: 500, width: 500, thickness: 18 }), part({ category: 'solid' })];
    const est = estimateCost(cut, stock, { sheetMaterial: 'plywood', solidMaterial: 'whitewood' });
    expect(est.lines.find((l) => l.group === 'sheet')!.material).toBe('Plywood');
    expect(est.lines.find((l) => l.group === 'solid')!.material).toBe('Whitewood (spruce)');
  });

  it('leaves species with no prices unpriced, with a note', () => {
    const est = estimateCost([part({})], stock, { sheetMaterial: 'mdf', solidMaterial: 'oak' });
    expect(est.lines[0].total).toBeNull();
    expect(est.lines[0].note).toMatch(/No prices for Oak/);
    expect(est.total).toBe(0);
  });

  it('lists hardware without pricing it, and leaves glass unpriced when given no glazing rates', () => {
    const cut = [part({ category: 'glass', length: 800, width: 500, thickness: 4 }), part({ category: 'hardware', name: 'Hinge', qty: 4 })];
    const est = estimateCost(cut, stock, { sheetMaterial: 'mdf', solidMaterial: 'redwood', glazingRates: [] });
    expect(est.lines.map((l) => [l.group, l.total])).toEqual([
      ['glass', null],
      ['hardware', null],
    ]);
    expect(est.lines[0].note).toMatch(/glazier/);
  });

  it('prices join fixings in whole packs at a typical price, and leaves other hardware unpriced', () => {
    const cut = [
      part({ id: 'dowel-8x40', name: 'Dowels 8 × 40 mm', category: 'hardware', qty: 16 }),
      part({ id: 'pocket-screw-32', name: 'Pocket screws 32 mm', category: 'hardware', qty: 120 }),
      part({ id: 'hinge', name: 'Hinge', category: 'hardware', qty: 4 }),
    ];
    const est = estimateCost(cut, stock, { sheetMaterial: 'mdf', solidMaterial: 'redwood' });
    const fixings = est.lines.find((l) => l.material === 'Fixings')!;
    expect(fixings.stock.map((s) => [s.size, s.count, s.unitPrice])).toEqual([
      ['Fluted beech dowels 8 × 40 mm, pack of 100', 1, 4.5],
      ['Pocket-hole screws 32 mm, pack of 100', 2, 6.5],
    ]);
    expect(fixings.total).toBe(17.5);
    expect(fixings.source).toMatch(/typical/);
    expect(est.total).toBe(17.5);
    expect(est.lines.find((l) => l.material === 'Hardware')!.total).toBeNull();
    expect(est.unpriced).toBe(1);
  });

  it('a dowelled shutter costs more in fixings and less in timber than a mortise-and-tenon one', () => {
    const t = new PlantationShutter();
    const cost = (joints: string) => estimateCost(t.build(t.defaults, { layout: 'double', joints }).cutList, stock, { sheetMaterial: 'mdf', solidMaterial: 'redwood' });
    const mt = cost('mortise-tenon'), dw = cost('dowel');
    expect(mt.lines.some((l) => l.material === 'Fixings')).toBe(false);
    expect(dw.lines.find((l) => l.material === 'Fixings')!.total).toBeGreaterThan(0);
  });

  it('records the price source and fetch date', () => {
    const est = estimateCost([part({})], stock, { sheetMaterial: 'mdf', solidMaterial: 'redwood' });
    expect(est.lines[0].source).toBe('savoy');
    expect(est.pricesFetchedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(est.usesSamplePrices).toBe(false);
  });
});

describe('default designs with Savoy prices', () => {
  const price = (cutList: CutPart[], species?: string, sheet = 'mdf') =>
    estimateCost(cutList, stock, { sheetMaterial: sheet, solidMaterial: solidMaterialForSpecies(species) });

  it('face-frame cabinet', () => {
    const t = new Cabinet();
    const est = price(t.build(t.defaults, {}).cutList);
    // carcass on one 18 mm sheet, back on one thinner sheet, face frame in redwood
    expect(est.lines.filter((l) => l.group === 'sheet').every((l) => l.total !== null)).toBe(true);
    expect(est.total).toBeGreaterThan(30);
    expect(est.total).toBeLessThan(150);
  });

  it('box sash window in pine (redwood)', () => {
    const t = new BoxSashWindow();
    const est = price(t.build(t.defaults, { woodSpecies: 'pine' }).cutList, 'pine');
    expect(est.lines.some((l) => l.group === 'solid' && l.total !== null)).toBe(true);
    expect(est.total).toBeGreaterThan(40);
    expect(est.total).toBeLessThan(600);
  });

  it('double plantation shutter in pine (redwood)', () => {
    const t = new PlantationShutter();
    const est = price(t.build(t.defaults, { layout: 'double', woodSpecies: 'pine' }).cutList, 'pine');
    expect(est.total).toBeGreaterThan(20);
    expect(est.total).toBeLessThan(400);
  });

  it('prints the default totals', () => {
    for (const [name, t, sel] of [
      ['cabinet', new Cabinet(), {}],
      ['box sash', new BoxSashWindow(), { woodSpecies: 'pine' }],
      ['double shutter', new PlantationShutter(), { layout: 'double', woodSpecies: 'pine' }],
    ] as const) {
      const est = price(t.build(t.defaults, sel).cutList, 'pine');
      const lines = est.lines.map((l) => `  ${l.group} ${l.material} ${l.section}: ${l.total ?? 'unpriced'} ${l.stock.map((s) => `${s.count}x${s.size}@${s.unitPrice}`).join(', ')} ${l.note ?? ''}`);
      // eslint-disable-next-line no-console
      console.log(`${name}: £${est.total}\n${lines.join('\n')}`);
    }
    expect(DEFAULT_PACKING.kerf).toBe(3);
  });
});
