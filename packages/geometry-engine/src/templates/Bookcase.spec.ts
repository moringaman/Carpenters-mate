import { AssemblyModel } from '@carpenters-mate/shared-types';
import { Bookcase } from './Bookcase';
import { cutLength, cutListFromModel } from '../assembly';
import { InputError } from '../inputs';
import { checkModel } from '../__tests__/modelChecks';

const inputs = { H: 1800, W: 900, D: 300, timberThickness: 25, skirtHeight: 150, platformHeight: 50, shelfCount: 4 };

const configs: [string, Record<string, number>, Record<string, string>][] = [
  ['default', inputs, {}],
  ['pocket-screwed carcass, mortise and tenon frame', inputs, { carcassJoints: 'pocket-screw', frameJoints: 'mortise-tenon' }],
  ['screwed carcass, dowelled frame, top facia only', { ...inputs, shelfCount: 3 }, { carcassJoints: 'screw', frameJoints: 'dowel', facia: 'top' }],
  ['no platform, no skirting, no facia, no shelves', { ...inputs, platformHeight: 0, skirtHeight: 0, shelfCount: 0 }, { facia: 'none', frameJoints: 'screw' }],
  ['low and wide, skirting lower than the platform', { H: 900, W: 1600, D: 350, timberThickness: 18, skirtHeight: 80, platformHeight: 100, shelfCount: 2, topBottomThickness: 18, shelfThickness: 18 }, {}],
  ['tall, thin sides, deep skirting', { H: 2400, W: 600, D: 250, timberThickness: 15, skirtHeight: 250, platformHeight: 120, shelfCount: 7, stileWidth: 30 }, { carcassJoints: 'pocket-screw' }],
];

describe.each(configs)('Bookcase.model (%s)', (_label, inp, selects) => {
  const t = new Bookcase();
  let m: AssemblyModel;
  beforeAll(() => { m = t.model(inp, selects); });

  it('passes the shared model checks', () => checkModel(m));

  it('carcass and face-frame corners use the chosen joins', () => {
    const carcass = selects.carcassJoints ?? 'dowel';
    const frame = selects.frameJoints ?? 'pocket-screw';
    const cj = m.joints.filter((j) => /^j-(case-top|case-bottom|shelf-fixed)-[lr]$/.test(j.id));
    expect(cj.length).toBe((inp.shelfCount >= 3 ? 3 : 2) * 2);
    expect(cj.every((j) => j.type === carcass && j.fixings!.length >= 2)).toBe(true);
    const ff = m.joints.filter((j) => /^j-face-rail-(top|bottom)-[lr]$/.test(j.id));
    expect(ff).toHaveLength(4);
    expect(ff.every((j) => j.type === frame)).toBe(true);
    const rail = m.parts.find((p) => p.id === 'face-rail-top')!;
    expect(rail.features.filter((f) => f.type === 'tenon')).toHaveLength(frame === 'mortise-tenon' ? 2 : 0);
  });

  it('has every shelf, a platform and skirting only when asked for', () => {
    expect(m.parts.filter((p) => p.group === 'shelves' && p.category !== 'hardware' && !p.id.endsWith('-lip'))).toHaveLength(inp.shelfCount);
    expect(m.parts.some((p) => p.group === 'platform')).toBe(inp.platformHeight > 0);
    expect(m.parts.some((p) => p.group === 'skirting')).toBe(inp.skirtHeight > 0);
  });

  it('cutListFromModel matches build().cutList', () => {
    expect(cutListFromModel(m)).toEqual(t.build(inp, selects).cutList);
  });
});

describe('Bookcase cut list', () => {
  const t = new Bookcase();

  it('default', () => {
    const rows = t.build(inputs, {}).cutList.map((p) => [p.id, p.qty, p.length, p.width, p.thickness]);
    expect(rows).toEqual([
      ['platform-rail', 2, 900, 50, 25],
      ['platform-side', 2, 250, 50, 25],
      ['case-side', 2, 1750, 300, 25],
      ['case-bottom', 1, 850, 294, 25],
      ['case-top', 1, 850, 294, 25],
      ['case-back', 1, 1750, 850, 6],
      ['shelf', 3, 848, 282, 25],
      ['shelf-fixed', 1, 850, 282, 25],
      ['shelf-lip', 3, 848, 25, 12],
      ['shelf-fixed-lip', 1, 850, 25, 12],
      ['face-stile', 2, 1800, 40, 25],
      ['face-rail-top', 1, 820, 40, 25],
      ['face-rail-bottom', 1, 820, 75, 25],
      ['skirt-front', 1, 936, 150, 18],
      ['skirt-side', 2, 325, 150, 18],
      ['facia-top', 1, 900, 30, 12],
      // carcass: bottom, top and fixed shelf × 2 ends × 3 dowels; face frame: 1 + 2 pocket screws per corner pair
      ['dowel-8x40', 18, 40, 8, 8],
      ['pocket-screw-38', 6, 38, 4, 4],
    ]);
  });

  it('a mortise-and-tenon face frame adds a tenon to each rail end', () => {
    const m = t.model(inputs, { frameJoints: 'mortise-tenon' });
    const rail = m.parts.find((p) => p.id === 'face-rail-top')!;
    expect(cutLength(rail)).toBe(820 + 2 * 30);
    expect(m.parts.find((p) => p.id === 'face-stile-l')!.features.filter((f) => f.type === 'mortise')).toHaveLength(2);
  });

  it('facia options', () => {
    const ids = (facia: string) => t.build(inputs, { facia }).cutList.map((p) => p.id);
    expect(ids('full')).toEqual(expect.arrayContaining(['facia-top', 'shelf-lip']));
    expect(ids('top')).toContain('facia-top');
    expect(ids('top')).not.toContain('shelf-lip');
    expect(ids('none').some((id) => id.startsWith('facia') || id.includes('lip'))).toBe(false);
  });

  it('clear errors for impossible sizes', () => {
    const err = (inp: Record<string, number>) => {
      try { t.model({ ...inputs, ...inp }, {}); } catch (e) { return (e as InputError).key; }
      return null;
    };
    expect(err({ stileWidth: 25, timberThickness: 30 })).toBe('stileWidth');
    expect(err({ W: 300, stileWidth: 80 })).toBe('stileWidth');
    expect(err({ shelfCount: 12, H: 900 })).toBe('shelfCount');
    expect(err({ H: 600, platformHeight: 300, topBottomThickness: 40, railWidth: 100, shelfCount: 0 })).toBe('railWidth');
    expect(err({ H: 0 })).toBe('H');
  });
});
