import type { StockItem } from '@carpenters-mate/shared-types';
import { BoxSashWindow, Cabinet } from '@carpenters-mate/geometry-engine';
import { estimateCost, solidMaterialForSpecies } from '../estimate';
import { partCost } from '../partCost';
import savoy from './fixtures/savoy-stock.json';

const stock = savoy as StockItem[];

describe('partCost', () => {
  const cabinet = new Cabinet().build(new Cabinet().defaults, {}).cutList;
  const sash = new BoxSashWindow().build(new BoxSashWindow().defaults, { woodSpecies: 'pine' }).cutList;
  const est = (cutList: typeof cabinet) => estimateCost(cutList, stock, { sheetMaterial: 'mdf', solidMaterial: solidMaterialForSpecies('pine') });

  it.each([['cabinet', cabinet], ['box sash', sash]] as const)('%s: piece prices add up to each priced line', (_, cutList) => {
    const e = est(cutList);
    for (const line of e.lines.filter((l) => l.total !== null && l.group !== 'hardware')) {
      const sum = line.parts.reduce((s, p) => s + partCost(e, p)!.each * p.qty, 0);
      expect(sum).toBeCloseTo(line.total!, 0);
    }
  });

  it('a longer piece on the same timber line costs more', () => {
    const e = est(sash);
    const line = e.lines.find((l) => l.group === 'solid' && l.total !== null && new Set(l.parts.map((p) => p.length)).size > 1)!;
    const [short, long] = [...line.parts].sort((a, b) => a.length - b.length).filter((_, i, a) => i === 0 || i === a.length - 1);
    expect(partCost(e, long)!.each).toBeGreaterThan(partCost(e, short)!.each);
    expect(partCost(e, long)!.basis).toMatch(/^share of \d+ x \d\.\d m/);
  });

  it('prices a glass pane at its own per-pane price', () => {
    const e = est(sash);
    const pane = sash.find((p) => p.category === 'glass')!;
    const line = e.lines.find((l) => l.group === 'glass')!;
    expect(partCost(e, pane)!.each).toBe(line.stock.find((s) => s.size === `${pane.length} x ${pane.width} mm`)!.unitPrice);
  });

  it('returns null for hardware, unpriced lines and unknown pieces', () => {
    const e = est(sash);
    const hw = sash.find((p) => p.category === 'hardware');
    if (hw) expect(partCost(e, hw)).toBeNull();
    expect(partCost(e, { name: 'Nope', length: 1, width: 1, thickness: 1 })).toBeNull();
    const noPrices = estimateCost(cabinet, [], { sheetMaterial: 'mdf', solidMaterial: 'redwood' });
    expect(partCost(noPrices, cabinet[0])).toBeNull();
  });
});
