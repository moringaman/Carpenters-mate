import { AssemblyModel, Feature, PartInstance } from '@carpenters-mate/shared-types';
import { BoxSashWindow } from './BoxSashWindow';
import { cutListFromModel, RECESS_FEATURES, worldBox } from '../assembly';

const TOL = 0.5; // mm³ / mm

const configs: [string, Record<string, number>, Record<string, string>][] = [
  ['default', { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 }, {}],
  ['oak, large', { H: 1800, W: 1200, timberThickness: 57, boxLiningThickness: 21 }, { species: 'oak' }],
  ['small', { H: 900, W: 600, timberThickness: 44, boxLiningThickness: 18 }, { species: 'accoya' }],
  ['dowelled sashes', { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 }, { joints: 'dowel' }],
  ['screwed sashes, oak', { H: 1800, W: 1200, timberThickness: 57, boxLiningThickness: 21 }, { species: 'oak', joints: 'screw' }],
  ['24 mm double glazed', { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 }, { glazing: 'dgu-24' }],
  ['28 mm double glazed, oak, large', { H: 1800, W: 1200, timberThickness: 57, boxLiningThickness: 21 }, { species: 'oak', glazing: 'dgu-28' }],
  ['slimline, screwed', { H: 900, W: 600, timberThickness: 44, boxLiningThickness: 18 }, { glazing: 'slim-14', joints: 'screw' }],
  ['triple glazed, dowelled', { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 }, { glazing: 'triple-44', joints: 'dowel' }],
  ['Georgian 6 over 6', { H: 1800, W: 1120, timberThickness: 44, boxLiningThickness: 18 }, { pattern: '6-6' }],
  ['Edwardian 6 over 2, screwed', { H: 1800, W: 1120, timberThickness: 44, boxLiningThickness: 18 }, { pattern: '6-2', joints: 'screw' }],
  ['marginal, slimline, dowelled', { H: 1800, W: 1120, timberThickness: 44, boxLiningThickness: 18 }, { pattern: 'marginal', glazing: 'slim-14', joints: 'dowel' }],
  ['6 over 6, 24 mm units (astragal bars)', { H: 1800, W: 1120, timberThickness: 44, boxLiningThickness: 18 }, { pattern: '6-6', glazing: 'dgu-24' }],
  ['8 over 8, triple, oak', { H: 2000, W: 1200, timberThickness: 57, boxLiningThickness: 21 }, { pattern: '8-8', glazing: 'triple-36', species: 'oak' }],
];

function overlapVolume(a: PartInstance, b: PartInstance): number {
  const A = worldBox(a), B = worldBox(b);
  let v = 1;
  for (let i = 0; i < 3; i++) {
    const d = Math.min(A.max[i], B.max[i]) - Math.max(A.min[i], B.min[i]);
    if (d <= 0.01) return 0;
    v *= d;
  }
  return v;
}

const featureVolume = (f: Feature) => f.dims.length * f.dims.width * f.dims.depth;

describe.each(configs)('BoxSashWindow.model (%s)', (_label, inputs, selects) => {
  const t = new BoxSashWindow();
  let m: AssemblyModel;
  beforeAll(() => { m = t.model(inputs, selects); });

  it('part ids are unique', () => {
    const ids = m.parts.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every part lies within the overall bounding box', () => {
    const { width, height, depth } = m.overall;
    for (const p of m.parts) {
      const { min, max } = worldBox(p);
      expect(min.every((v) => v >= -0.01)).toBe(true);
      expect(max[0]).toBeLessThanOrEqual(width + 0.01);
      expect(max[1]).toBeLessThanOrEqual(height + 0.01);
      expect(max[2]).toBeLessThanOrEqual(depth + 0.01);
    }
  });

  it('parts only overlap where they are joined into a recess big enough to hold them', () => {
    const problems: string[] = [];
    for (let i = 0; i < m.parts.length; i++) {
      for (let k = i + 1; k < m.parts.length; k++) {
        const a = m.parts[i], b = m.parts[k];
        const v = overlapVolume(a, b);
        if (v === 0) continue;
        const joined = m.joints.some((j) => [...j.parts, ...(j.fixings ?? [])].includes(a.id) && [...j.parts, ...(j.fixings ?? [])].includes(b.id));
        const recess = [...a.features, ...b.features]
          .filter((f) => RECESS_FEATURES.has(f.type))
          .reduce((s, f) => s + featureVolume(f), 0);
        if (!joined || v > recess + TOL) problems.push(`${a.id} × ${b.id}: ${Math.round(v)} mm³ (joined=${joined}, recess=${Math.round(recess)})`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('cutListFromModel matches build().cutList', () => {
    expect(cutListFromModel(m)).toEqual(t.build(inputs, selects).cutList);
  });

  it('every step adds real parts, and every part is added exactly once', () => {
    const ids = new Set(m.parts.map((p) => p.id));
    const added = m.steps.flatMap((s) => s.adds);
    added.forEach((id) => expect(ids.has(id)).toBe(true));
    expect([...added].sort()).toEqual([...ids].sort());
  });

  it('has 10-14 numbered steps and every joint is made exactly once', () => {
    expect(m.steps.length).toBeGreaterThanOrEqual(10);
    expect(m.steps.length).toBeLessThanOrEqual(14);
    m.steps.forEach((s, i) => expect(s.n).toBe(i + 1));
    expect([...m.steps.flatMap((s) => s.joints)].sort()).toEqual(m.joints.map((j) => j.id).sort());
  });

  it('joints connect real parts that are already added', () => {
    const addedAt = new Map<string, number>();
    m.steps.forEach((s) => s.adds.forEach((id) => addedAt.set(id, s.n)));
    for (const s of m.steps) {
      for (const jid of s.joints) {
        const j = m.joints.find((x) => x.id === jid)!;
        j.parts.forEach((pid) => expect(addedAt.get(pid)).toBeLessThanOrEqual(s.n));
      }
    }
  });

  it('sash corners use the chosen join', () => {
    const join = selects.joints ?? 'mortise-tenon';
    const corners = m.joints.filter((j) => j.type === join && /^(ts|bs)-rail/.test(j.parts[0]));
    expect(corners).toHaveLength(8);
    if (join === 'mortise-tenon') return;
    for (const j of corners) {
      expect(j.fixings!.length).toBeGreaterThanOrEqual(2);
      j.fixings!.forEach((id) => expect(m.parts.find((p) => p.id === id)!.category).toBe('hardware'));
    }
    // butt joints: no tenons or mortises anywhere
    const sashParts = m.parts.filter((p) => p.id.startsWith('ts-') || p.id.startsWith('bs-'));
    expect(sashParts.flatMap((p) => p.features).filter((f) => f.type === 'tenon' || f.type === 'mortise')).toEqual([]);
  });

  it('mortise and tenon corners have tenons on the rails and mortises in the stiles', () => {
    // sash corners only: glazing bars are stub-tenoned whatever the corner joint
    const mt = m.joints.filter((j) => j.type === 'mortise-tenon' && /^(ts|bs)-rail/.test(j.parts[0]));
    if ((selects.joints ?? 'mortise-tenon') !== 'mortise-tenon') return expect(mt).toHaveLength(0);
    expect(mt).toHaveLength(8);
    for (const j of mt) {
      const [rail, stile] = j.parts.map((id) => m.parts.find((p) => p.id === id)!);
      expect(rail.features.some((f) => f.type === 'tenon')).toBe(true);
      expect(stile.features.some((f) => f.type === 'mortise')).toBe(true);
    }
  });

  it('top sash stiles have horns; the cill is weathered', () => {
    expect(m.parts.find((p) => p.id === 'ts-stile-l')!.features.some((f) => f.type === 'horn')).toBe(true);
    expect(m.parts.find((p) => p.id === 'cill')!.features.some((f) => f.type === 'bevel')).toBe(true);
  });

  it('meeting rails share one height band when both sashes are closed', () => {
    const a = worldBox(m.parts.find((p) => p.id === 'ts-rail-meet')!);
    const b = worldBox(m.parts.find((p) => p.id === 'bs-rail-meet')!);
    expect(a.min[1]).toBeCloseTo(b.min[1], 6);
    expect(a.max[1]).toBeCloseTo(b.max[1], 6);
  });

  it('each pair of weights balances its sash', () => {
    const r = t.build(inputs, selects);
    const kg = (id: string) => {
      const p = m.parts.find((x) => x.id === id)!;
      return (p.size.length * p.size.width * p.size.thickness * 7200) / 1e9;
    };
    expect(kg('wt-top-l') + kg('wt-top-r')).toBeCloseTo(r.weights!.topSashWeight, 0);
    expect(kg('wt-bot-l') + kg('wt-bot-r')).toBeCloseTo(r.weights!.bottomSashWeight, 0);
  });
});
