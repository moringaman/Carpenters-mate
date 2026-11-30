import { AssemblyModel } from '@carpenters-mate/shared-types';
import { KitchenBaseUnit } from './KitchenBaseUnit';
import { cutListFromModel, worldBox } from '../assembly';
import { InputError } from '../inputs';
import { checkModel } from '../__tests__/modelChecks';

const inputs = { W: 600, H: 720, D: 560, timberThickness: 18, legHeight: 150, shelfCount: 1 };

const configs: [string, Record<string, number>, Record<string, string>][] = [
  ['600 door unit', inputs, {}],
  ['1000 door unit, pair of doors, pocket screws', { ...inputs, W: 1000 }, { carcassJoints: 'pocket-screw' }],
  ['500 drawer over door, screwed', { ...inputs, W: 500 }, { unitType: 'drawerline', carcassJoints: 'screw' }],
  ['800 drawer over door pair', { ...inputs, W: 800, shelfCount: 0 }, { unitType: 'drawerline' }],
  ['600 3-drawer pan unit', inputs, { unitType: 'drawers' }],
  ['300 3-drawer pan unit, pocket screws', { ...inputs, W: 300 }, { unitType: 'drawers', carcassJoints: 'pocket-screw' }],
  ['1000 3-drawer pan unit, screwed', { ...inputs, W: 1000 }, { unitType: 'drawers', carcassJoints: 'screw' }],
  ['1000 sink unit', { ...inputs, W: 1000 }, { unitType: 'sink' }],
  ['600 sink unit, no plinth', inputs, { unitType: 'sink', plinth: 'no' }],
  ['300 door unit, 2 shelves, no plinth', { ...inputs, W: 300, shelfCount: 2 }, { plinth: 'no' }],
  ['tall legs, deep carcass, thin board', { ...inputs, legHeight: 200, D: 600, timberThickness: 15, shelfCount: 3, H: 870 }, { unitType: 'drawerline', doors: 'double' }],
];

describe.each(configs)('KitchenBaseUnit.model (%s)', (_label, inp, selects) => {
  const t = new KitchenBaseUnit();
  let m: AssemblyModel;
  beforeAll(() => { m = t.model(inp, selects); });

  it('passes the shared model checks', () => checkModel(m));

  it('cutListFromModel matches build().cutList', () => {
    expect(cutListFromModel(m)).toEqual(t.build(inp, selects).cutList);
  });

  it('carcass corners use the chosen join', () => {
    const join = selects.carcassJoints ?? 'dowel';
    const cj = m.joints.filter((j) => /^j-(bottom|rail-front|rail-back)-[lr]$/.test(j.id));
    expect(cj).toHaveLength(6);
    expect(cj.every((j) => j.type === join && j.fixings!.length >= 2)).toBe(true);
  });

  it('stands on legs with the carcass on top and the worktop at the usual height', () => {
    const legs = m.parts.filter((p) => p.group === 'legs');
    expect(legs).toHaveLength(inp.W >= 800 ? 6 : 4);
    legs.forEach((l) => expect(worldBox(l).min[1]).toBe(0));
    const side = worldBox(m.parts.find((p) => p.id === 'kb-side-l')!);
    expect(side.min[1]).toBe(inp.legHeight);
    expect(m.overall.height).toBe(inp.legHeight + inp.H);
  });

  it('fronts cover the carcass, full overlay, with even gaps', () => {
    const fronts = m.parts.filter((p) => p.group === 'fronts' && p.category !== 'hardware');
    const area = fronts.reduce((s, p) => s + p.size.length * p.size.width, 0);
    const type = selects.unitType ?? 'door';
    const g = 3;
    const rows = type === 'drawers' ? 3 : type === 'drawerline' ? 2 : 1;
    const pair = fronts.filter((p) => p.partSpecId === 'kb-door').length === 2;
    const doorRows = type === 'drawers' ? 0 : 1;
    // gaps: 5 mm off the height, g between rows, g/2 at each side, g between a pair of doors
    const expected = inp.W * (inp.H - 5) - (inp.H - 5) * g - (rows - 1) * g * (inp.W - g) - (pair ? g * (fronts.find((p) => p.partSpecId === 'kb-door')!.size.length) : 0);
    expect(area).toBeCloseTo(expected, 3);
    expect(doorRows).toBe(fronts.some((p) => p.partSpecId === 'kb-door') ? 1 : 0);
  });

  it('sink units have no back panel and no shelves', () => {
    const sink = selects.unitType === 'sink';
    expect(m.parts.some((p) => p.id === 'kb-back')).toBe(!sink);
    if (sink || selects.unitType === 'drawers') expect(m.parts.some((p) => p.group === 'shelves')).toBe(false);
  });
});

describe('KitchenBaseUnit cut list', () => {
  const t = new KitchenBaseUnit();
  const rows = (inp: Record<string, number>, sel: Record<string, string> = {}) =>
    t.build(inp, sel).cutList.map((p) => [p.id, p.qty, p.length, p.width, p.thickness]);

  it('600 door unit: UK standard 597 × 715 door', () => {
    expect(rows(inputs)).toEqual([
      ['kb-side', 2, 720, 560, 18],
      ['kb-bottom', 1, 564, 554, 18],
      // bottom: 5 dowels each end; rails: 2 each end
      ['dowel-6x30', 18, 30, 6, 6],
      ['kb-rail', 2, 564, 100, 18],
      ['kb-back', 1, 720, 564, 6],
      ['leg-150', 4, 150, 40, 40],
      ['kb-door', 1, 715, 597, 18],
      ['hinge-35', 2, 35, 35, 13],
      ['kb-shelf', 1, 562, 534, 18],
      ['kb-plinth', 1, 600, 150, 18],
    ]);
  });

  it('1000 door unit takes a pair of 497 doors and six legs', () => {
    const r = rows({ ...inputs, W: 1000 });
    expect(r).toContainEqual(['kb-door', 2, 715, 497, 18]);
    expect(r).toContainEqual(['leg-150', 6, 150, 40, 40]);
    expect(r).toContainEqual(['hinge-35', 4, 35, 35, 13]);
  });

  it('drawer over door: 140 drawer front over a 572 door', () => {
    const r = rows({ ...inputs, W: 500 }, { unitType: 'drawerline' });
    expect(r).toContainEqual(['kb-drawer-front', 1, 497, 140, 18]);
    expect(r).toContainEqual(['kb-door', 1, 572, 497, 18]);
    expect(r).toContainEqual(['runner-500', 2, 500, 35, 13]);
    // box: 464 inside - 2 × 13 runner clearance = 438 wide, 90 high with a 6 mm bottom
    expect(r).toContainEqual(['kb-drawer-top-side', 2, 500, 84, 15]);
    expect(r).toContainEqual(['kb-drawer-top-end', 2, 408, 84, 15]);
    expect(r).toContainEqual(['kb-drawer-top-bottom', 1, 438, 500, 6]);
  });

  it('3-drawer pan unit: 140 top front over two 284.5 pan fronts', () => {
    const r = rows(inputs, { unitType: 'drawers' });
    expect(r).toContainEqual(['kb-drawer-front', 1, 597, 140, 18]);
    expect(r).toContainEqual(['kb-pan-front', 2, 597, 284.5, 18]);
    expect(r).toContainEqual(['runner-500', 6, 500, 35, 13]);
    expect(r.some(([id]) => id === 'kb-door' || id === 'hinge-35' || id === 'kb-shelf')).toBe(false);
  });

  it('sink unit: full-depth bottom, rear rail on edge, no back', () => {
    const r = rows(inputs, { unitType: 'sink' });
    expect(r).toContainEqual(['kb-bottom', 1, 564, 560, 18]);
    expect(r).toContainEqual(['kb-rail', 1, 564, 100, 18]);
    expect(r).toContainEqual(['kb-rail-back-upright', 1, 564, 100, 18]);
    expect(r.some(([id]) => id === 'kb-back')).toBe(false);
  });

  it('clear errors for impossible sizes', () => {
    const err = (inp: Record<string, number>, sel: Record<string, string> = {}) => {
      try { t.model({ ...inputs, ...inp }, sel); } catch (e) { return (e as InputError).key; }
      return null;
    };
    expect(err({ W: 300 }, { doors: 'double' })).toBe('W');
    expect(err({ D: 300, railWidth: 150 })).toBe('railWidth');
    expect(err({ H: 500, drawerLineHeight: 250 }, { unitType: 'drawers' })).toBe('drawerLineHeight');
    expect(err({ shelfCount: 3, H: 500, drawerLineHeight: 230, timberThickness: 25 }, { unitType: 'drawerline' })).toBe('shelfCount');
    expect(err({ W: 0 })).toBe('W');
  });
});
