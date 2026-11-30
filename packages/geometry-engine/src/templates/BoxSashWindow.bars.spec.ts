import { BoxSashWindow } from './BoxSashWindow';
import { BAR_PATTERNS, cellSizes } from '../glazing';
import { worldBox } from '../assembly';

const inputs = { H: 1800, W: 1120, timberThickness: 44, boxLiningThickness: 18 };
const t = new BoxSashWindow();
const panes = (selects: Record<string, string>) => t.model(inputs, selects).parts.filter((p) => p.category === 'glass');
const barParts = (selects: Record<string, string>) => t.model(inputs, selects).parts.filter((p) => p.id.includes('-bar-'));

describe('BoxSashWindow glazing bars', () => {
  it('offers period patterns, defaulting to 1 over 1', () => {
    const sel = t.selects.find((s) => s.key === 'pattern')!;
    expect(sel.default).toBe('1-1');
    expect(sel.options.map((o) => o.value)).toEqual(BAR_PATTERNS.map((p) => p.value));
  });

  it('1 over 1 adds no bars and keeps one pane per sash', () => {
    expect(barParts({})).toEqual([]);
    expect(panes({}).map((p) => p.id)).toEqual(['glass-top', 'glass-bot']);
  });

  it.each([
    ['2-2', 4], ['4-4', 8], ['6-6', 12], ['8-8', 16], ['6-1', 7], ['6-2', 8], ['marginal', 18],
  ])('%s single glazing has %i panes in total', (pattern, n) => {
    expect(panes({ pattern })).toHaveLength(n);
    expect(t.build(inputs, { pattern }).glass!.panes).toBe(n);
  });

  it('Georgian 6 over 6: two vertical bars and three horizontal pieces per sash, panes in equal openings', () => {
    const bars = barParts({ pattern: '6-6' });
    expect(bars.filter((b) => b.id.startsWith('ts-bar-v'))).toHaveLength(2);
    expect(bars.filter((b) => b.id.startsWith('ts-bar-h'))).toHaveLength(3);
    const cut = t.build(inputs, { pattern: '6-6' }).cutList;
    const v = cut.find((p) => p.id === 'sash-top-bar-v')!;
    expect(v).toMatchObject({ qty: 2, width: 22, thickness: 44 });
    // corner, edge and middle panes differ only by the deeper frame rebate
    const top = cut.filter((p) => p.category === 'glass' && p.id.startsWith('glass-top'));
    expect(top.reduce((n, p) => n + p.qty, 0)).toBe(6);
    const widths = [...new Set(top.map((p) => p.width))].sort((a, b) => a - b);
    expect(widths).toHaveLength(2);
    expect(widths[1] - widths[0]).toBeCloseTo(12 - 8, 6); // frame rebate 12 vs bar rebate (22 - 6) / 2
  });

  it('bars sit in the openings and panes sit in their rebates', () => {
    const m = t.model(inputs, { pattern: '6-6' });
    const bar = worldBox(m.parts.find((p) => p.id === 'ts-bar-v1')!);
    const stile = worldBox(m.parts.find((p) => p.id === 'ts-stile-l')!);
    expect(bar.min[2]).toBeCloseTo(stile.min[2], 6);
    expect(bar.max[2]).toBeCloseTo(stile.max[2], 6);
    // every pane is glazed into at least one bar
    const paneJ = m.joints.filter((j) => j.type === 'glazing');
    for (const p of m.parts.filter((x) => x.category === 'glass')) {
      expect(paneJ.some((j) => j.parts[0] === p.id && j.parts[1].includes('-bar-'))).toBe(true);
    }
  });

  it('6 over 1 bars only the top sash', () => {
    const bars = barParts({ pattern: '6-1' });
    expect(bars.length).toBeGreaterThan(0);
    expect(bars.every((b) => b.id.startsWith('ts-'))).toBe(true);
  });

  it('marginal panes are narrow margins round a large centre', () => {
    const top = panes({ pattern: 'marginal' }).filter((p) => p.id.startsWith('glass-top'));
    const centre = top.find((p) => p.id === 'glass-top-2-2')!;
    const corner = top.find((p) => p.id === 'glass-top-1-1')!;
    expect(centre.size.width).toBeGreaterThan(3 * corner.size.width);
    expect(corner.size.width).toBeLessThan(130);
  });

  it('slimline units are truly divided with bars at least 30 mm wide', () => {
    const cut = t.build(inputs, { pattern: '6-6', glazing: 'slim-14' }).cutList;
    expect(cut.find((p) => p.id === 'sash-top-bar-v')!.width).toBe(30);
    expect(cut.filter((p) => p.category === 'glass').every((p) => p.spec === '4-6-4 double-glazed sealed unit (14 mm)')).toBe(true);
    expect(cut.filter((p) => p.category === 'glass').reduce((n, p) => n + p.qty, 0)).toBe(12);
  });

  it('beaded double glazing keeps one unit per sash with astragal bars stuck on both faces', () => {
    const r = t.build(inputs, { pattern: '6-6', glazing: 'dgu-24' });
    const glass = r.cutList.filter((p) => p.category === 'glass');
    expect(glass.map((p) => p.id)).toEqual(['glass-top', 'glass-bot']);
    expect(glass[0].spec).toBe('4-16-4 double-glazed sealed unit (24 mm), spacer bars to a 6-pane pattern');
    const out = r.cutList.find((p) => p.id === 'sash-top-bar-v-out')!;
    const inn = r.cutList.find((p) => p.id === 'sash-top-bar-v-in')!;
    expect(out).toMatchObject({ qty: 2, width: 22, thickness: 12 });
    expect(inn).toMatchObject({ qty: 2, width: 22, thickness: 57 - 12 - 24 });
    // astragal bars go on after glazing
    const glaze = t.model(inputs, { pattern: '6-6', glazing: 'dgu-24' }).steps.find((s) => s.title === 'Glaze the sashes')!;
    expect(glaze.adds).toEqual(expect.arrayContaining(['ts-bar-v1-out', 'ts-bar-v1-in']));
  });

  it('bars add weight, so the counterweights grow', () => {
    expect(t.build(inputs, { pattern: '6-6' }).weights!.totalWeight).toBeGreaterThan(t.build(inputs, {}).weights!.totalWeight);
  });

  it('refuses panes smaller than 60 mm', () => {
    expect(() => t.model({ ...inputs, W: 600, H: 900 }, { pattern: '8-8', glazing: 'slim-14' })).toThrow(/too small/);
  });

  it('cellSizes splits a span evenly or into margins', () => {
    expect(cellSizes(300, 1, 22)).toEqual([300]);
    expect(cellSizes(344, 3, 22)).toEqual([100, 100, 100]);
    expect(cellSizes(600, 3, 20, 80)).toEqual([80, 400, 80]);
  });
});
