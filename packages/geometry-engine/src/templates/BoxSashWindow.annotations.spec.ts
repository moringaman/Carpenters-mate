import { worldBox } from '../assembly';
import { partDimensions } from '../annotations';
import { BoxSashWindow } from './BoxSashWindow';

const t = new BoxSashWindow();
const base = { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 };

describe('BoxSashWindow annotations', () => {
  const configs: [string, Record<string, string>][] = [
    ['default', {}],
    ['6 over 6, 24 mm units', { pattern: '6-6', glazing: 'dgu-24' }],
    ['dowelled', { joints: 'dowel' }],
  ];

  it.each(configs)('every annotation points at a real part and measures something (%s)', (_l, selects) => {
    const m = t.model(base, selects);
    const a = m.annotations!;
    const ids = new Set(m.parts.map((p) => p.id));
    expect(a.dimensions.length).toBeGreaterThan(4);
    expect(a.callouts.length).toBeGreaterThan(4);
    for (const d of [...a.dimensions, ...a.callouts]) if (d.partId) expect(ids).toContain(d.partId);
    for (const d of a.dimensions) {
      expect(Math.hypot(...d.to.map((v, i) => v - d.from[i]))).toBeGreaterThan(1);
      expect(d.label).toMatch(/^\d/);
    }
    expect(new Set(a.callouts.map((c) => c.id)).size).toBe(a.callouts.length);
    for (const x of [...a.dimensions, ...a.callouts]) {
      if (!x.range) continue;
      expect(x.range[0]).toBeLessThan(x.range[1]);
    }
  });

  it('overall sizes follow the entered width and height', () => {
    const m = t.model({ ...base, W: 1040, H: 1650 }, {});
    const labels = m.annotations!.dimensions.map((d) => d.label);
    expect(labels).toContain('1040 overall width');
    expect(labels).toContain('1650 overall height');
    expect(labels).toContain(`${m.overall.depth} overall depth`);
  });

  it('callouts sit on (or very near) the part they point at', () => {
    const m = t.model(base, {});
    for (const c of m.annotations!.callouts) {
      const p = m.parts.find((x) => x.id === c.partId)!;
      const { min, max } = worldBox(p);
      const slack = 100; // horns and tenons stick out past the body
      c.at.forEach((v, i) => {
        expect(v).toBeGreaterThanOrEqual(min[i] - slack);
        expect(v).toBeLessThanOrEqual(max[i] + slack);
      });
    }
  });

  it('only labels a tenon when the sashes are mortise and tenoned', () => {
    const mt = t.model(base, {}).annotations!;
    const dw = t.model(base, { joints: 'dowel' }).annotations!;
    expect(mt.dimensions.some((d) => d.label.endsWith('tenon'))).toBe(true);
    expect(dw.dimensions.some((d) => d.label.endsWith('tenon'))).toBe(false);
    expect(dw.callouts.find((c) => c.id === 'c-corner')!.label).toBe('Dowels corner');
  });

  it('partDimensions gives a part its three sizes', () => {
    const m = t.model(base, {});
    const stile = m.parts.find((p) => p.id === 'ts-stile-l')!;
    const labels = partDimensions(stile).map((d) => Number(d.label)).sort((a, b) => a - b);
    expect(labels).toEqual([stile.size.thickness, stile.size.width, stile.size.length].sort((a, b) => a - b));
  });
});
