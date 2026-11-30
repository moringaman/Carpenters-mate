import type { CutPart, StockItem } from '@carpenters-mate/shared-types';
import { BoxSashWindow, GLAZING } from '@carpenters-mate/geometry-engine';
import { estimateCost } from '../estimate';
import { buildShoppingList } from '../shopping';
import { GLAZING_RATES, SPECIES_RATES, estimateSpeciesStock, glazingRateFor, panePrice, speciesRate } from '../rates';
import savoy from './fixtures/savoy-stock.json';

const stock = savoy as StockItem[];
const part = (o: Partial<CutPart>): CutPart => ({ id: 'p', name: 'Part', category: 'solid', qty: 1, length: 1000, width: 44, thickness: 32, ...o });

describe('species estimates', () => {
  const oak = speciesRate('oak')!;

  it('has a rate for every hardwood species the templates offer', () => {
    expect(SPECIES_RATES.map((r) => r.species).sort()).toEqual(['accoya', 'oak', 'sapele']);
    for (const r of SPECIES_RATES) expect(r.multiplier).toBeGreaterThan(1);
  });

  it('scales every redwood length by the multiplier and labels it an estimate', () => {
    const redwood = stock.filter((s) => s.category === 'redwood' && s.kind === 'solid');
    const est = estimateSpeciesStock(stock, oak);
    expect(est).toHaveLength(redwood.length);
    const [a, b] = [redwood[0], est[0]];
    expect(b).toMatchObject({ category: 'oak', kind: 'solid', lengthMm: a.lengthMm, widthMm: a.widthMm, source: 'estimate', estimateBasis: '3.5 × redwood' });
    expect(b.price).toBeCloseTo(a.price * 3.5, 2);
    expect(b.name).not.toMatch(/redwood/i);
    expect(b.id).not.toBe(a.id);
  });

  it('prices oak parts from the estimated stock, with a note saying how', () => {
    const all = [...stock, ...estimateSpeciesStock(stock, oak)];
    const cut = [part({ qty: 2, length: 1500 })];
    const red = estimateCost(cut, all, { sheetMaterial: 'mdf', solidMaterial: 'redwood' });
    const est = estimateCost(cut, all, { sheetMaterial: 'mdf', solidMaterial: 'oak' });
    expect(est.lines[0].material).toBe('Oak');
    expect(est.total).toBeCloseTo(red.total * 3.5, 0);
    expect(est.lines[0].estimate).toMatch(/3\.5 × redwood/);
    expect(est.usesEstimates).toBe(true);
    expect(red.usesEstimates).toBe(false);
    // an estimate is a price, not an unpriced line
    expect(est.unpriced).toBe(0);
    const sl = buildShoppingList(est);
    expect(sl.lines[0].items.every((i) => i.total !== null)).toBe(true);
    expect(sl.lines[0].note).toMatch(/3\.5 × redwood/);
  });
});

describe('glazing estimates', () => {
  it('has a rate for every glazing option on the box sash', () => {
    for (const g of GLAZING) {
      expect(GLAZING_RATES.find((r) => r.value === g.value)?.buildUp).toBe(g.buildUp.join('-'));
    }
  });

  it('finds the rate from the order spec, or treats plain thin glass as single', () => {
    expect(glazingRateFor({ spec: '4-20-4 double-glazed sealed unit (28 mm)', thickness: 28 })?.value).toBe('dgu-28');
    expect(glazingRateFor({ spec: '4-12-4-12-4 triple-glazed sealed unit (36 mm)', thickness: 36 })?.value).toBe('triple-36');
    expect(glazingRateFor({ spec: '4 mm float glass', thickness: 4 })?.value).toBe('single');
    expect(glazingRateFor({ thickness: 4 })?.value).toBe('single');
    expect(glazingRateFor({ thickness: 24 })).toBeNull();
  });

  it('prices by area with a minimum per pane', () => {
    const dgu = GLAZING_RATES.find((r) => r.value === 'dgu-24')!;
    expect(panePrice(1000, 1000, dgu)).toBe(80);
    expect(panePrice(200, 200, dgu)).toBe(35);
  });

  it('prices every pane or unit in a box sash, for each glazing option and bar pattern', () => {
    const t = new BoxSashWindow();
    let last = 0;
    // 1 over 1 so each option has the same panes; then 6 over 6 single (12 small panes, each at the minimum or more)
    for (const [glazing, pattern] of [['single', '1-1'], ['dgu-24', '1-1'], ['triple-44', '1-1'], ['single', '6-6']]) {
      const cut = t.build({ ...t.defaults, W: 1200, H: 1800 }, { glazing, pattern }).cutList;
      const est = estimateCost(cut, stock, { sheetMaterial: 'mdf', solidMaterial: 'redwood' });
      const line = est.lines.find((l) => l.group === 'glass')!;
      const panes = cut.filter((p) => p.category === 'glass').reduce((s, p) => s + p.qty, 0);
      expect(line.stock.reduce((s, x) => s + x.count, 0)).toBe(panes);
      if (pattern === '1-1') expect(line.total).toBeGreaterThan(last);
      else expect(line.total).toBeGreaterThanOrEqual(panes * 15);
      expect(line.estimate).toMatch(/glazier/);
      last = line.total!;
    }
  });

  it('uses the rates it is given (e.g. from the API)', () => {
    const cut = [part({ category: 'glass', length: 1000, width: 500, thickness: 4, spec: '4 mm float glass' })];
    const rates = GLAZING_RATES.map((r) => (r.value === 'single' ? { ...r, perM2: 100 } : r));
    expect(estimateCost(cut, [], { sheetMaterial: 'mdf', solidMaterial: 'redwood', glazingRates: rates }).total).toBe(50);
  });
});

describe('spacer bars', () => {
  it('adds a fixed sum per sealed unit with spacer bars inside it', () => {
    const t = new BoxSashWindow();
    const plain = estimateCost(t.build(t.defaults, { glazing: 'dgu-24', pattern: '1-1' }).cutList, [], { sheetMaterial: 'mdf', solidMaterial: 'redwood' });
    const barred = estimateCost(t.build(t.defaults, { glazing: 'dgu-24', pattern: '6-6' }).cutList, [], { sheetMaterial: 'mdf', solidMaterial: 'redwood' });
    const glass = (e: typeof plain) => e.lines.find((l) => l.group === 'glass')!;
    expect(glass(barred).total! - glass(plain).total!).toBeCloseTo(2 * 20, 2);
    expect(glass(barred).estimate).toMatch(/spacer bars/);
    expect(glass(plain).estimate).not.toMatch(/spacer bars/);
  });
});
