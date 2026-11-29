import { AssemblyModel, CutPart } from '@carpenters-mate/shared-types';
import { BoxSashWindow } from './BoxSashWindow';
import { Cabinet } from './Cabinet';
import { PlantationShutter } from './PlantationShutter';
import { cutLength, cutListFromModel } from '../assembly';
import { InputError, advancedDefaults, checkInput, resolveInputs, validateInputs } from '../inputs';
import type { Template } from '../Template';

const part = (m: AssemblyModel, id: string) => {
  const p = m.parts.find((x) => x.id === id);
  if (!p) throw new Error(`no part ${id}`);
  return p;
};
const cut = (list: CutPart[], name: RegExp) => list.find((c) => name.test(c.name));

/** The cut list from build() is the one derived from the model, so the two always agree. */
function expectConsistent(t: Template, inputs: Record<string, number>, selects: Record<string, string> = {}) {
  const m = t.model!(inputs, selects);
  expect(t.build(inputs, selects).cutList).toEqual(cutListFromModel(m));
  return m;
}

describe('input helpers', () => {
  const inputs = new BoxSashWindow().inputs;

  it('resolveInputs fills defaults for missing advanced values', () => {
    const v = resolveInputs(inputs, { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 });
    expect(v.stileWidth).toBe(44);
    expect(v.hornLength).toBe(75);
  });

  it('out-of-range values throw an InputError naming the input', () => {
    try {
      resolveInputs(inputs, { H: 1200, W: 900, stileWidth: 5 });
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(InputError);
      expect((e as InputError).key).toBe('stileWidth');
      expect((e as Error).message).toBe('Sash Stile Width must be between 30 and 100 mm (got 5)');
    }
  });

  it('validateInputs lists every problem; NaN reads as "enter a number"', () => {
    const problems = validateInputs(inputs, { H: 100, W: NaN, cillSlope: 45 });
    expect(problems.map((p) => p.key)).toEqual(['H', 'W', 'cillSlope']);
    expect(problems[1].message).toMatch(/enter a number/);
  });

  it('checkInput accepts the bounds themselves', () => {
    const sw = inputs.find((i) => i.key === 'stileWidth')!;
    expect(checkInput(sw, 30)).toBeNull();
    expect(checkInput(sw, 100)).toBeNull();
  });

  it.each([new BoxSashWindow(), new Cabinet(), new PlantationShutter()])('%s: advanced defaults match the template defaults and sit inside their ranges', (t) => {
    const adv = advancedDefaults(t.inputs);
    expect(Object.keys(adv).length).toBeGreaterThan(4);
    for (const [k, v] of Object.entries(adv)) expect((t.defaults as Record<string, number>)[k]).toBe(v);
    expect(validateInputs(t.inputs, Object.fromEntries(t.inputs.map((i) => [i.key, i.default])))).toEqual([]);
  });

  it.each([new BoxSashWindow(), new Cabinet(), new PlantationShutter()])('%s: passing the advanced defaults explicitly changes nothing', (t) => {
    const main = Object.fromEntries(t.inputs.filter((i) => !i.advanced).map((i) => [i.key, i.default]));
    expect(t.model!({ ...main, ...advancedDefaults(t.inputs) }, {})).toEqual(t.model!(main, {}));
  });
});

describe('BoxSashWindow advanced inputs', () => {
  const t = new BoxSashWindow();
  const base = { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 };
  const m0 = t.model(base, {});
  const c0 = t.build(base, {}).cutList;

  it('stile width: wider stiles, shorter rails and narrower glass', () => {
    const m = expectConsistent(t, { ...base, stileWidth: 57 });
    expect(part(m, 'ts-stile-l').size.width).toBe(57);
    expect(part(m, 'ts-rail-top').size.length).toBe(part(m0, 'ts-rail-top').size.length - 26);
    expect(part(m, 'glass-top').size.width).toBe(part(m0, 'glass-top').size.width - 26);
    expect(cut(t.build({ ...base, stileWidth: 57 }, {}).cutList, /Top sash stiles/)!.width).toBe(57);
  });

  it('meeting rail width', () => {
    const m = expectConsistent(t, { ...base, meetingRailWidth: 70 });
    expect(part(m, 'ts-rail-meet').size.width).toBe(70);
    expect(part(m, 'bs-rail-meet').size.width).toBe(70);
  });

  it('horn length changes the stile cut length; 0 removes the horns', () => {
    const m = expectConsistent(t, { ...base, hornLength: 100 });
    expect(cutLength(part(m, 'ts-stile-l'))).toBe(cutLength(part(m0, 'ts-stile-l')) + 25);
    const none = expectConsistent(t, { ...base, hornLength: 0 });
    expect(part(none, 'ts-stile-l').features.some((f) => f.type === 'horn')).toBe(false);
  });

  it('tenon length changes rail cut lengths and the joint', () => {
    const m = expectConsistent(t, { ...base, tenonLength: 30 });
    expect(cutLength(part(m, 'ts-rail-top'))).toBe(cutLength(part(m0, 'ts-rail-top')) - 16);
    expect(m.joints.find((j) => j.id === 'j-ts-rail-top-ts-stile-l')!.dims.tenonLength).toBe(30);
  });

  it('cill thickness, slope, pulley stile and bead sizes', () => {
    const m = expectConsistent(t, { ...base, cillThickness: 80, cillSlope: 12, pulleyStileThickness: 28, partingBeadWidth: 25, staffBeadWidth: 30, staffBeadThickness: 18 });
    expect(part(m, 'cill').size.thickness).toBe(80);
    expect(part(m, 'cill').features.find((f) => f.type === 'bevel')!.angle).toBe(12);
    expect(part(m, 'ps-l').size.thickness).toBe(28);
    expect(part(m, 'pb-l').size.width).toBe(25);
    expect(part(m, 'sb-l').size).toMatchObject({ width: 30, thickness: 18 });
  });

  it('clearances: glass clearance shrinks the glass, running clearance deepens the box', () => {
    const g = expectConsistent(t, { ...base, clearance: 5 });
    expect(part(g, 'glass-top').size.width).toBe(part(m0, 'glass-top').size.width - 2);
    const r = expectConsistent(t, { ...base, sashClearance: 3 });
    expect(r.overall.depth).toBe(m0.overall.depth + 4);
  });

  it('rebate depth changes the glass size', () => {
    const m = expectConsistent(t, { ...base, rebateDepth: 14 });
    expect(part(m, 'glass-top').size.width).toBe(part(m0, 'glass-top').size.width + 4);
  });

  it('changing an advanced value changes the cut list', () => {
    expect(t.build({ ...base, railWidth: 60 }, {}).cutList).not.toEqual(c0);
  });

  it('clear errors for impossible combinations', () => {
    expect(() => t.model({ ...base, tenonLength: 50 }, {})).toThrow("Tenon length (50 mm) can't be longer than the stile width (44 mm)");
    expect(() => t.model({ ...base, rebateDepth: 25 }, {})).toThrow(/Rebate depth/);
    expect(() => t.model({ ...base, W: 450, stileWidth: 100 }, {})).toThrow(/too narrow.*needs at least \d+ mm/);
  });
});

describe('Cabinet advanced inputs', () => {
  const t = new Cabinet();
  const base = { H: 720, W: 600, D: 580, timberThickness: 18, shelfCount: 2 };
  const m0 = t.model(base, {});

  it('face frame stile and rail widths', () => {
    const m = expectConsistent(t, { ...base, stileWidth: 60, railWidth: 40 });
    expect(part(m, 'cab-stile-l').size.width).toBe(60);
    expect(part(m, 'cab-rail-top').size).toMatchObject({ length: 480, width: 40 });
    expect(part(m, 'cab-door-l').size.length).toBe(part(m0, 'cab-door-l').size.length + 20);
  });

  it('kick height shortens the sides and deepens the bottom rail', () => {
    const m = expectConsistent(t, { ...base, kickHeight: 150 });
    expect(part(m, 'cab-side-l').size.length).toBe(570);
    expect(part(m, 'cab-rail-bottom').size.width).toBe(200);
  });

  it('back, shelf and top/bottom thickness', () => {
    const m = expectConsistent(t, { ...base, backThickness: 9, shelfThickness: 25, topBottomThickness: 22 });
    expect(part(m, 'cab-back').size.thickness).toBe(9);
    expect(part(m, 'cab-bottom').size.width).toBe(580 - 9);
    expect(part(m, 'cab-shelf-1').size.thickness).toBe(25);
    expect(part(m, 'cab-top').size.thickness).toBe(22);
  });

  it('door gap', () => {
    const m = expectConsistent(t, { ...base, doorGap: 3 });
    expect(part(m, 'cab-door-l').size.width).toBe((500 - 9) / 2);
  });

  it('0 shelves means none (not the default)', () => {
    const m = expectConsistent(t, { ...base, shelfCount: 0 });
    expect(m.parts.some((p) => p.group === 'shelves')).toBe(false);
  });

  it('clear errors', () => {
    expect(() => t.model({ ...base, doorGap: 10 }, {})).toThrow('Door Gap must be between 1 and 6 mm (got 10)');
    expect(() => t.model({ ...base, W: 250, stileWidth: 100 }, {})).toThrow(/less than 100 mm of opening/);
    expect(() => t.model({ ...base, shelfCount: 10, H: 400 }, {})).toThrow(/shelves of 18 mm don't fit/);
  });
});

describe('PlantationShutter advanced inputs', () => {
  const t = new PlantationShutter();
  const base = { W: 1200, H: 1500, frameDepth: 60, stileWidth: 50, railWidth: 75, panelThickness: 27, midRailHeight: 0 };
  const m0 = t.model(base, {});
  const louvres = (m: AssemblyModel) => m.parts.filter((p) => p.partSpecId === 'louvre');

  it('louvre overlap changes the pitch and so the louvre count', () => {
    const m = expectConsistent(t, { ...base, louvreOverlap: 20 });
    expect(louvres(m).length).toBeGreaterThan(louvres(m0).length);
  });

  it('louvre thickness override', () => {
    const m = expectConsistent(t, { ...base, louvreThickness: 14 });
    expect(louvres(m).every((p) => p.size.thickness === 14)).toBe(true);
    expect(louvres(m0).every((p) => p.size.thickness === 11)).toBe(true);
  });

  it('hinge and meeting gaps change the panel width', () => {
    const m = expectConsistent(t, { ...base, hingeGap: 5, meetingGap: 5 });
    // double: 2 hinge gaps + 1 meeting gap, shared by 2 panels
    expect(part(m, 'p1-rail-top').size.length).toBe(part(m0, 'p1-rail-top').size.length - 3);
  });

  it('tenon length', () => {
    const m = expectConsistent(t, { ...base, tenonLength: 40 });
    expect(cutLength(part(m, 'p1-rail-top'))).toBe(cutLength(part(m0, 'p1-rail-top')) + 10);
  });

  it('clear errors', () => {
    expect(() => t.model({ ...base, louvreThickness: 3 }, {})).toThrow(/at least 6 mm/);
    expect(() => t.model({ ...base, louvreThickness: 20, panelThickness: 20 }, {})).toThrow(/thinner than the panel/);
    expect(() => t.model({ ...base, tenonLength: 60 }, {})).toThrow(/can't be longer than the stile width/);
    expect(() => t.model({ ...base, W: 300 }, { layout: 'bi-fold' })).toThrow(/too narrow for a bi-fold layout/);
  });
});
