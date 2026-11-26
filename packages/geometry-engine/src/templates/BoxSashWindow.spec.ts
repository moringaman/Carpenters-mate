import { BoxSashWindow } from './BoxSashWindow';

const inputs = { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 };

describe('BoxSashWindow', () => {
  let t: BoxSashWindow;
  beforeEach(() => { t = new BoxSashWindow(); });

  it('has id box-sash', () => expect(t.id).toBe('box-sash'));
  it('returns ≥10 cut parts', () => expect(t.build(inputs, {}).cutList.length).toBeGreaterThanOrEqual(10));
  it('all parts have positive dimensions', () => {
    for (const p of t.build(inputs, {}).cutList) {
      expect(p.length).toBeGreaterThan(0);
      expect(p.width).toBeGreaterThan(0);
      expect(p.thickness).toBeGreaterThan(0);
    }
  });
  it('glass has positive dimensions', () => {
    const r = t.build(inputs, {});
    expect(r.glass!.height).toBeGreaterThan(0);
    expect(r.glass!.width).toBeGreaterThan(0);
  });
  it('totalWeight > 0', () => expect(t.build(inputs, {}).weights!.totalWeight).toBeGreaterThan(0));
  it('counterweightPerSide = totalWeight/2', () => {
    const r = t.build(inputs, {});
    expect(r.weights!.counterweightPerSide).toBeCloseTo(r.weights!.totalWeight / 2, 1);
  });
  it('heavier species gives heavier sashes (oak > pine > accoya)', () => {
    const w = (species?: string) => t.build(inputs, species ? { species } : {}).weights!.totalWeight;
    expect(w('oak')).toBeGreaterThan(w('pine'));
    expect(w('pine')).toBeGreaterThan(w('accoya'));
  });
  it('defaults to pine when no or unknown species is selected', () => {
    const pine = t.build(inputs, { species: 'pine' }).weights!.totalWeight;
    expect(t.build(inputs, {}).weights!.totalWeight).toBeCloseTo(pine, 6);
    expect(t.build(inputs, { species: 'balsa' }).weights!.totalWeight).toBeCloseTo(pine, 6);
  });
  it('offers a species select defaulting to pine', () => {
    const sel = t.selects.find((s) => s.key === 'species');
    expect(sel?.default).toBe('pine');
  });
  it('throws on H=0', () => expect(() => t.build({ ...inputs, H: 0 }, {})).toThrow());
  it('throws on W=0', () => expect(() => t.build({ ...inputs, W: 0 }, {})).toThrow());
});
