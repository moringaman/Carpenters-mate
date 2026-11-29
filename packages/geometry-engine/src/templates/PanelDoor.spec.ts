import { AssemblyModel, CutPart } from '@carpenters-mate/shared-types';
import { PanelDoor } from './PanelDoor';
import { cutLength, cutListFromModel } from '../assembly';
import { InputError } from '../inputs';
import { checkModel } from '../__tests__/modelChecks';

const inputs = { H: 1981, W: 762, D: 35 };

const configs: [string, Record<string, number>, Record<string, string>][] = [
  ['default 4 panels, mortise and tenon', inputs, {}],
  ['1 panel, dowelled', inputs, { panels: '1', joints: 'dowel' }],
  ['2 panels, screwed', { H: 2040, W: 826, D: 44 }, { panels: '2', joints: 'screw' }],
  ['6 panels, stub tenons', { ...inputs, tenonLength: 60 }, { panels: '6' }],
  ['6 panels, dowelled, oak', { H: 2100, W: 900, D: 44 }, { panels: '6', joints: 'dowel', species: 'oak' }],
  ['4 panels, screwed, narrow', { H: 1500, W: 500, D: 30, stileWidth: 70, muntinWidth: 60 }, { panels: '4', joints: 'screw' }],
];

describe.each(configs)('PanelDoor.model (%s)', (_label, inp, selects) => {
  const t = new PanelDoor();
  let m: AssemblyModel;
  beforeAll(() => { m = t.model(inp, selects); });

  it('passes the shared model checks (panels may sit in their grooves)', () => checkModel(m, { sitsIn: ['groove'] }));

  it('has the chosen number of panels, each grooved in on four sides', () => {
    const panels = m.parts.filter((p) => p.group === 'panels');
    expect(panels).toHaveLength(Number(selects.panels ?? '4'));
    for (const p of panels) expect(m.joints.filter((j) => j.type === 'groove' && j.parts[0] === p.id)).toHaveLength(4);
  });

  it('rail corners use the chosen join', () => {
    const join = selects.joints ?? 'mortise-tenon';
    const corners = m.joints.filter((j) => /^j-door-rail-.*-[lr]$/.test(j.id));
    expect(corners.length).toBe(2 * m.parts.filter((p) => p.id.startsWith('door-rail-')).length);
    expect(corners.every((j) => j.type === join)).toBe(true);
    const tenons = m.parts.flatMap((p) => p.features).filter((f) => f.type === 'tenon');
    if (join !== 'mortise-tenon') expect(tenons).toEqual([]);
  });

  it('cutListFromModel matches build().cutList', () => {
    expect(cutListFromModel(m)).toEqual(t.build(inp, selects).cutList);
  });
});

describe('PanelDoor cut list', () => {
  const t = new PanelDoor();
  const line = (cut: CutPart[], id: string) => cut.find((p) => p.id === id)!;

  it('default 4-panel door', () => {
    const rows = t.build(inputs, {}).cutList.map((p) => [p.id, p.qty, p.length, p.width, p.thickness]);
    // rails: 572 shoulders + 2 × 95 through tenons; muntins: shoulders + 2 × 40 stub tenons;
    // panels go 10 mm into each groove (12 deep, 2 clearance)
    expect(rows).toEqual([
      ['door-stile', 2, 1981, 95, 35],
      ['door-rail-bottom', 1, 762, 195, 35],
      ['door-rail-lock', 1, 762, 195, 35],
      ['door-rail-top', 1, 762, 95, 35],
      ['door-muntin-1', 1, 788, 95, 35],
      ['door-muntin-2', 1, 868, 95, 35],
      ['door-panel-1', 2, 728, 258.5, 12],
      ['door-panel-2', 2, 808, 258.5, 12],
    ]);
  });

  it('through tenons by default; a tenon length makes them stopped; butt joins cut rails to the shoulder', () => {
    const rail = (inp: Record<string, number>, sel: Record<string, string>) => line(t.build(inp, sel).cutList, 'door-rail-top').length;
    expect(rail(inputs, {})).toBe(572 + 2 * 95);
    expect(rail({ ...inputs, tenonLength: 70 }, {})).toBe(572 + 2 * 70);
    expect(rail(inputs, { joints: 'dowel' })).toBe(572);
    expect(rail(inputs, { joints: 'screw' })).toBe(572);
  });

  it('dowelled doors list the dowels, muntins included', () => {
    const cut = t.build(inputs, { joints: 'dowel' }).cutList;
    const dowels = cut.filter((p) => p.category === 'hardware');
    expect(dowels.length).toBeGreaterThan(0);
    // 3 rails × 2 ends + 2 muntins × 2 ends, at least 2 dowels each
    expect(dowels.reduce((s, p) => s + p.qty, 0)).toBeGreaterThanOrEqual(2 * (6 + 4));
  });

  it('the panels option sets the layout; an old numeric panelCount still works', () => {
    const count = (sel: Record<string, string>, inp: Record<string, number> = inputs) =>
      t.model(inp, sel).parts.filter((p) => p.group === 'panels').length;
    expect(count({ panels: '1' })).toBe(1);
    expect(count({ panels: '2' })).toBe(2);
    expect(count({ panels: '6' })).toBe(6);
    expect(count({}, { ...inputs, panelCount: 2 })).toBe(2);
  });

  it('the stile mortises line up with the rail tenons', () => {
    const m = t.model(inputs, {});
    const stile = m.parts.find((p) => p.id === 'door-stile-l')!;
    const mortises = stile.features.filter((f) => f.type === 'mortise');
    expect(mortises).toHaveLength(3);
    // bottom rail 0..195: tenon 146 wide, centred
    expect(mortises[0]).toMatchObject({ dims: { length: 146, width: 12, depth: 95 }, offset: 24.5 });
    const rail = m.parts.find((p) => p.id === 'door-rail-bottom')!;
    expect(cutLength(rail)).toBe(572 + 190);
  });

  it('clear errors for impossible sizes', () => {
    const err = (inp: Record<string, number>, sel: Record<string, string> = {}) => {
      try { t.model({ ...inputs, ...inp }, sel); } catch (e) { return (e as InputError).key; }
      return null;
    };
    expect(err({ tenonLength: 120 })).toBe('tenonLength');
    expect(err({ panelThickness: 25 })).toBe('panelThickness');
    expect(err({ lockRailHeight: 1500, H: 1600 })).toBe('lockRailHeight');
    expect(err({ panelClearance: 6, grooveDepth: 8 })).toBe('panelClearance');
    expect(err({ W: 400, stileWidth: 150 })).toBe('stileWidth');
    expect(err({ H: 0 })).toBe('H');
  });
});
