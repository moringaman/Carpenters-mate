import { BoxSashWindow } from './BoxSashWindow';
import { GLAZING, glazingSpec, minSashThickness, sealedRebateWidth, unitThickness } from '../glazing';

const inputs = { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 };
const t = new BoxSashWindow();
const part = (glazing: string, id: string, extra: Record<string, number> = {}) =>
  t.model({ ...inputs, ...extra }, { glazing }).parts.find((p) => p.id === id)!;
const rebateOf = (glazing: string, extra: Record<string, number> = {}) =>
  part(glazing, 'ts-stile-l', extra).features.find((f) => f.type === 'rebate')!.dims;

describe('BoxSashWindow glazing', () => {
  it('offers single, slimline, double and triple glazing, defaulting to single', () => {
    const sel = t.selects.find((s) => s.key === 'glazing')!;
    expect(sel.default).toBe('single');
    expect(sel.options.map((o) => o.value)).toEqual(['single', 'slim-14', 'slim-18', 'dgu-20', 'dgu-24', 'dgu-28', 'triple-36', 'triple-44']);
  });

  it('unit thicknesses match the UK build-ups', () => {
    expect(Object.fromEntries(GLAZING.map((g) => [g.value, unitThickness(g)]))).toEqual({
      single: 4, 'slim-14': 14, 'slim-18': 18, 'dgu-20': 20, 'dgu-24': 24, 'dgu-28': 28, 'triple-36': 36, 'triple-44': 44,
    });
  });

  it('choosing single glass changes nothing from the default plan', () => {
    expect(t.build(inputs, { glazing: 'single' })).toEqual({ ...t.build(inputs, {}), selects: { glazing: 'single' } });
  });

  it('thicker units need thicker sash stock (24 mm units in 57 mm sashes)', () => {
    expect(GLAZING.map((g) => [g.value, minSashThickness(g)])).toEqual([
      ['single', 0], ['slim-14', 44], ['slim-18', 44], ['dgu-20', 50], ['dgu-24', 57], ['dgu-28', 63], ['triple-36', 68], ['triple-44', 75],
    ]);
    expect(part('dgu-24', 'ts-stile-l').size.thickness).toBe(57);
    expect(part('dgu-28', 'bs-rail-bot').size.thickness).toBe(63);
  });

  it('keeps a sash thickness that is already thick enough', () => {
    expect(part('dgu-24', 'ts-stile-l', { timberThickness: 63 }).size.thickness).toBe(63);
  });

  it('a thicker sash makes the box deeper', () => {
    const depth = (g: string) => t.model(inputs, { glazing: g }).overall.depth;
    expect(depth('dgu-24') - depth('single')).toBe(2 * (57 - 44));
  });

  it('rebate is cut for the unit: front cover + unit + bedding wide, deep enough to hide the edge seal', () => {
    expect(rebateOf('single')).toMatchObject({ width: 17, depth: 12 });
    expect(rebateOf('dgu-28')).toMatchObject({ width: sealedRebateWidth(glazingSpec('dgu-28')), depth: 16 });
    expect(rebateOf('dgu-28').width).toBe(12 + 28 + 3);
    expect(rebateOf('triple-44').depth).toBe(18);
    // a deeper rebate the joiner asked for is kept
    expect(rebateOf('dgu-24', { rebateDepth: 20 }).depth).toBe(20);
  });

  it('glass part is the unit thickness and carries its order spec', () => {
    const r = t.build(inputs, { glazing: 'dgu-28' });
    expect(r.glass).toMatchObject({ thickness: 28, spec: '4-20-4 double-glazed sealed unit (28 mm)', panes: 2 });
    const line = r.cutList.find((p) => p.id === 'glass-top')!;
    expect(line).toMatchObject({ category: 'glass', thickness: 28, spec: '4-20-4 double-glazed sealed unit (28 mm)' });
    expect(t.build(inputs, { glazing: 'triple-36' }).glass!.spec).toBe('4-12-4-12-4 triple-glazed sealed unit (36 mm)');
  });

  it('sealed units are cut 6 mm under the rebate size', () => {
    const single = t.build(inputs, {}).glass!;
    const slim = t.build(inputs, { glazing: 'slim-14' }).glass!;
    // slimline: rebate 2 mm deeper each side, 3 mm more clearance
    expect(slim.width - single.width).toBe(2 * (14 - 12) - (6 - 3));
  });

  it('beaded units get four glazing beads per sash, sized to fill the rebate in front of the unit', () => {
    const cut = t.build(inputs, { glazing: 'dgu-24' }).cutList;
    const beads = cut.filter((p) => /bead/.test(p.id) && p.id.startsWith('sash-'));
    expect(beads.map((b) => [b.id, b.qty, b.width, b.thickness])).toEqual([
      ['sash-top-bead-side', 2, 16, 12], ['sash-top-bead-end', 2, 16, 12],
      ['sash-bot-bead-side', 2, 16, 12], ['sash-bot-bead-end', 2, 16, 12],
    ]);
  });

  it('single glass and slimline are puttied, with no beads', () => {
    for (const g of ['single', 'slim-18']) {
      expect(t.model(inputs, { glazing: g }).parts.filter((p) => p.id.includes('-bead-') && /^(ts|bs)/.test(p.id))).toEqual([]);
    }
  });

  it('double glazing makes the sashes heavier, and the weights follow (glass only, not the cavity)', () => {
    const w = (g: string) => t.build(inputs, { glazing: g }).weights!;
    expect(w('dgu-24').topSashWeight).toBeGreaterThan(w('single').topSashWeight);
    // same sash thickness, same glass weight: slimline 14 and 18 only differ in cavity
    expect(w('slim-14').totalWeight).toBeCloseTo(w('slim-18').totalWeight, 6);
  });

  it('build steps say how to glaze with units', () => {
    const steps = t.model(inputs, { glazing: 'dgu-24' }).steps;
    expect(steps[0].tip).toMatch(/57mm thick \(not 44mm\)/);
    const glaze = steps.find((s) => s.title === 'Glaze the sashes')!;
    expect(glaze.tools).toContain('Setting blocks');
    expect(glaze.tip).toMatch(/4-16-4/);
    expect(glaze.adds).toEqual(expect.arrayContaining(['ts-bead-l', 'bs-bead-b']));
  });

  it('an unknown glazing value falls back to single glass', () => {
    expect(t.build(inputs, { glazing: 'quad' }).glass!.thickness).toBe(4);
  });
});

describe('BoxSashWindow glazing openings', () => {
  it('gives the rebate-to-rebate opening for every pane: the glass plus the clearance each way', () => {
    const r = t.build({ ...inputs, H: 1500 }, { glazing: 'single', pattern: '6-6' });
    const glass = r.cutList.filter((p) => p.category === 'glass');
    expect(r.glass!.clearance).toBe(3);
    expect(r.glass!.openings).toHaveLength(glass.length);
    r.glass!.openings!.forEach((o, i) => {
      expect(o.qty).toBe(glass[i].qty);
      expect(o.height).toBeCloseTo(glass[i].length + 3, 1);
      expect(o.width).toBeCloseTo(glass[i].width + 3, 1);
    });
    expect(r.glass!.openings!.reduce((n, o) => n + o.qty, 0)).toBe(12);
  });

  it('reports the rebate the glass sits in, matching the stiles', () => {
    for (const g of ['single', 'dgu-24']) {
      const r = t.build(inputs, { glazing: g });
      const reb = rebateOf(g);
      expect(r.glass!.rebate).toEqual({ depth: reb.depth, width: reb.width });
    }
  });

  it('opens sealed units 6 mm over the unit size', () => {
    const r = t.build(inputs, { glazing: 'dgu-24' });
    expect(r.glass!.clearance).toBe(6);
    const o = r.glass!.openings![0];
    expect(o.height - r.glass!.height).toBeCloseTo(6, 1);
  });
});
