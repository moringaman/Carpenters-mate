import type { CutPart, StockItem } from '@carpenters-mate/shared-types';
import { BoxSashWindow, Cabinet } from '@carpenters-mate/geometry-engine';
import { estimateCost, solidMaterialForSpecies } from '../estimate';
import { packLengths, packSheets } from '../packing';
import { COMMON_STOCK_LENGTHS, buildShoppingList, nominalSection, shoppingListText } from '../shopping';
import savoy from './fixtures/savoy-stock.json';

const stock = savoy as StockItem[];
const NO_TRIM = { kerf: 3, endTrim: 0, edgeTrim: 0 };
const part = (o: Partial<CutPart>): CutPart => ({ id: 'p', name: 'Part', category: 'solid', qty: 1, length: 1000, width: 44, thickness: 32, ...o });
const list = (cut: CutPart[], solid = 'redwood', sheet = 'mdf') =>
  buildShoppingList(estimateCost(cut, stock, { sheetMaterial: sheet, solidMaterial: solid }));

describe('cutting plans from packing', () => {
  it('packLengths says which piece went on which length', () => {
    const plan = packLengths([500, 2000, 700], [{ lengthMm: 2400, price: 4 }], NO_TRIM);
    expect(plan.lengths.map((l) => l.indices)).toEqual([[1], [2, 0]]);
  });

  it('packSheets places every part without overlap', () => {
    const parts = Array.from({ length: 6 }, () => ({ length: 800, width: 400 }));
    const plan = packSheets(parts, { length: 2440, width: 1220 }, NO_TRIM);
    const placed = plan.layouts.flatMap((l) => l.parts);
    expect(placed.map((p) => p.index).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    for (const layout of plan.layouts) {
      for (const a of layout.parts) {
        expect(a.x + a.length).toBeLessThanOrEqual(2440);
        expect(a.y + a.width).toBeLessThanOrEqual(1220);
        for (const b of layout.parts) {
          if (a === b) continue;
          const overlap = a.x < b.x + b.length && b.x < a.x + a.length && a.y < b.y + b.width && b.y < a.y + a.width;
          expect(overlap).toBe(false);
        }
      }
    }
  });
});

it('common stock lengths run 1.8 m to 6.0 m in 300 mm steps', () => {
  expect(COMMON_STOCK_LENGTHS[0]).toBe(1800);
  expect(COMMON_STOCK_LENGTHS[COMMON_STOCK_LENGTHS.length - 1]).toBe(6000);
});

describe('nominalSection', () => {
  it('matches Savoy PAR finished sizes', () => {
    expect(nominalSection(69, 44)).toEqual({ width: 75, thickness: 50, parWidth: 69, parThickness: 44 });
    expect(nominalSection(144, 20)).toEqual(expect.objectContaining({ width: 150, thickness: 25 }));
    expect(nominalSection(44, 12)).toEqual(expect.objectContaining({ width: 50, thickness: 16 }));
  });

  it('works either way round and picks the smallest section', () => {
    expect(nominalSection(40, 65)).toEqual(expect.objectContaining({ width: 75, thickness: 50 }));
    expect(nominalSection(32, 32)).toEqual(expect.objectContaining({ width: 38, thickness: 38 }));
  });

  it('returns null past the widest standard board', () => {
    expect(nominalSection(400, 20)).toBeNull();
  });
});

describe('buildShoppingList', () => {
  it('lists priced boards with a cutting plan naming each part', () => {
    const sl = list([part({ name: 'Stile', qty: 2, length: 1500 }), part({ name: 'Rail', qty: 2, length: 600 })]);
    const solid = sl.lines.find((l) => l.group === 'solid')!;
    expect(solid.heading).toMatch(/^Redwood \(pine\) \d+ x \d+ mm \(\d+x\d+ PAR\)$/);
    const cuts = solid.boards!.flatMap((b) => b.cuts.map((c) => c.name)).sort();
    expect(cuts).toEqual(['Rail', 'Rail', 'Stile', 'Stile']);
    const bought = solid.items.reduce((s, i) => s + i.qty, 0);
    expect(bought).toBe(solid.boards!.length);
    expect(sl.total).toBeGreaterThan(0);
  });

  it('still plans boards for a species with no prices, on common lengths', () => {
    const sl = list([part({ name: 'Stile', qty: 2, length: 2000 })], 'oak');
    const solid = sl.lines.find((l) => l.group === 'solid')!;
    expect(solid.items.every((i) => i.unitPrice === null)).toBe(true);
    // 2 x 2000 + kerf + 25 mm trim each end fits on one 4.2 m length
    expect(solid.items).toEqual([expect.objectContaining({ qty: 1, size: '4.2 m' })]);
    expect(solid.note).toMatch(/No prices for Oak/);
    expect(sl.unpriced).toBe(1);
    expect(solid.heading).toBe('Oak 50 x 38 nominal, planed to 44 x 32 mm');
  });

  it('lays sheet parts out on the sheets bought', () => {
    const sl = list([part({ name: 'Side', category: 'sheet', qty: 2, length: 700, width: 500, thickness: 18 })]);
    const sheet = sl.lines.find((l) => l.group === 'sheet')!;
    expect(sheet.items[0]).toEqual(expect.objectContaining({ qty: 1, unit: 'sheet' }));
    expect(sheet.sheets![0].cuts.map((c) => c.name)).toEqual(['Side', 'Side']);
  });

  it('lists glass panes and hardware as items to buy', () => {
    const sl = list([
      part({ name: 'Top pane', category: 'glass', length: 800, width: 500, thickness: 4 }),
      part({ id: 'dowel-8x40', name: 'Dowels', category: 'hardware', qty: 16 }),
      part({ id: 'hinge', name: 'Hinge', category: 'hardware', qty: 4 }),
    ]);
    expect(sl.lines.map((l) => l.heading)).toEqual(['Glass (0.40 m²)', 'Fixings', 'Hardware']);
    expect(sl.lines[2].items[0]).toEqual(expect.objectContaining({ qty: 4, description: 'Hinge' }));
  });

  it('double-glazed box sash: lists sealed units with their build-up, and the glazing beads in the cutting plan', () => {
    const t = new BoxSashWindow();
    const cut = t.build(t.defaults, { glazing: 'dgu-28' }).cutList;
    const sl = list(cut, solidMaterialForSpecies('pine'));
    const glass = sl.lines.find((l) => l.group === 'glass')!;
    expect(glass.heading).toMatch(/^Glass \(\d+\.\d\d m², 4-20-4 double-glazed sealed unit \(28 mm\)\)$/);
    expect(glass.items.map((i) => [i.qty, i.unit, i.description])).toEqual([
      [1, 'unit', 'Top sash sealed unit: 4-20-4 double-glazed sealed unit (28 mm)'],
      [1, 'unit', 'Bottom sash sealed unit: 4-20-4 double-glazed sealed unit (28 mm)'],
    ]);
    expect(glass.items[0].size).toMatch(/ x 28 mm$/);
    expect(glass.note).toMatch(/4-20-4/);
    // priced per unit at the estimated sealed-unit rate
    expect(glass.items.every((i) => i.total !== null && i.total >= 38)).toBe(true);
    expect(glass.note).toMatch(/Estimated at £85\/m²/);
    const cuts = sl.lines.filter((l) => l.group === 'solid').flatMap((l) => l.boards ?? []).flatMap((b) => b.cuts.map((c) => c.name));
    expect(cuts.filter((n) => /glazing beads/.test(n))).toHaveLength(8);
    expect(shoppingListText(sl, 'Box sash')).toMatch(/4-20-4/);
  });

  it('box sash window: every solid part appears once in the cutting plan', () => {
    const t = new BoxSashWindow();
    const cut = t.build(t.defaults, { woodSpecies: 'pine' }).cutList;
    const sl = list(cut, solidMaterialForSpecies('pine'));
    const planned = sl.lines.filter((l) => l.group === 'solid').flatMap((l) => l.boards ?? []).flatMap((b) => b.cuts).length;
    const wanted = cut.filter((p) => p.category === 'solid').reduce((s, p) => s + p.qty, 0);
    expect(planned).toBe(wanted);
    // the 218 x 70 sill has no redwood PAR section: still planned, unpriced, with the reason
    const sill = sl.lines.find((l) => /planed to 218 x 70/.test(l.heading))!;
    expect(sill.note).toMatch(/No Redwood \(pine\) PAR section/);
    // 225 planes to 219, 75 only to 69, so the next thickness up
    expect(sill.heading).toMatch(/225 x 100 nominal/);
    expect(sill.note).toMatch(/Buy 225 x 100 nominal \(about 219 x 94 PAR\)/);
  });

  it('shares as plain text with checkboxes and the cutting plan', () => {
    const t = new Cabinet();
    const text = shoppingListText(list(t.build(t.defaults, {}).cutList), 'Cabinet');
    expect(text).toMatch(/^Shopping list: Cabinet/);
    expect(text).toMatch(/\[ \] \d+ x 2440 x 1220 mm sheet/);
    expect(text).toMatch(/CUTTING PLAN/);
    expect(text).toMatch(/Sheet 1 \(2440 x 1220\)/);
    expect(shoppingListText(list(t.build(t.defaults, {}).cutList), 'Cabinet', { cuttingPlan: false })).not.toMatch(/CUTTING PLAN/);
  });
});
