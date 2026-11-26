import { AssemblyModel, PartInstance } from '@carpenters-mate/shared-types';
import { Cabinet } from './Cabinet';
import { cutListFromModel, worldBox } from '../assembly';

const TOL = 0.01; // mm

const configs: [string, Record<string, number>, Record<string, string>][] = [
  ['default double doors', { H: 720, W: 600, D: 580, timberThickness: 18, shelfCount: 2 }, {}],
  ['single door, 3 shelves', { H: 900, W: 450, D: 320, timberThickness: 15, shelfCount: 3 }, { doors: 'single' }],
  ['open, tall', { H: 2000, W: 1000, D: 600, timberThickness: 25, shelfCount: 5 }, { doors: 'none' }],
];

function overlapVolume(a: PartInstance, b: PartInstance): number {
  const A = worldBox(a), B = worldBox(b);
  let v = 1;
  for (let i = 0; i < 3; i++) {
    const d = Math.min(A.max[i], B.max[i]) - Math.max(A.min[i], B.min[i]);
    if (d <= TOL) return 0;
    v *= d;
  }
  return v;
}

describe.each(configs)('Cabinet.model (%s)', (_label, inputs, selects) => {
  const t = new Cabinet();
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
      expect(min.every((v) => v >= -TOL)).toBe(true);
      expect(max[0]).toBeLessThanOrEqual(width + TOL);
      expect(max[1]).toBeLessThanOrEqual(height + TOL);
      expect(max[2]).toBeLessThanOrEqual(depth + TOL);
    }
  });

  it('no two parts overlap in volume', () => {
    const clashes: string[] = [];
    for (let i = 0; i < m.parts.length; i++) {
      for (let j = i + 1; j < m.parts.length; j++) {
        if (overlapVolume(m.parts[i], m.parts[j]) > 0) clashes.push(`${m.parts[i].id} × ${m.parts[j].id}`);
      }
    }
    expect(clashes).toEqual([]);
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

  it('steps are numbered 1..n, reference real joints, and every joint is made once', () => {
    m.steps.forEach((s, i) => expect(s.n).toBe(i + 1));
    expect(m.steps.length).toBeGreaterThanOrEqual(6);
    expect(m.steps.length).toBeLessThanOrEqual(10);
    const jointIds = m.joints.map((j) => j.id);
    const made = m.steps.flatMap((s) => s.joints);
    expect([...made].sort()).toEqual([...jointIds].sort());
  });

  it('joints connect real parts that are added no later than the step that joins them', () => {
    const addedAt = new Map<string, number>();
    m.steps.forEach((s) => s.adds.forEach((id) => addedAt.set(id, s.n)));
    for (const s of m.steps) {
      for (const jid of s.joints) {
        const j = m.joints.find((x) => x.id === jid)!;
        j.parts.forEach((pid) => expect(addedAt.get(pid)).toBeLessThanOrEqual(s.n));
      }
    }
  });
});

describe('Cabinet default cut list (derived from the model)', () => {
  // Pinned so any change to the geometry shows up in review.
  it('has the expected lines', () => {
    const cut = new Cabinet().build({ H: 720, W: 600, D: 580, timberThickness: 18, shelfCount: 2 }, {}).cutList;
    const rows = cut.map((p) => [p.id, p.qty, p.length, p.width, p.thickness]);
    expect(rows).toEqual([
      ['cab-side', 2, 620, 580, 18],
      ['cab-bottom', 1, 564, 574, 18],
      ['cab-top', 1, 564, 574, 18],
      ['cab-back', 1, 620, 564, 6],
      ['cab-shelf-1', 1, 562, 574, 18],
      ['cab-shelf-2', 1, 562, 574, 18],
      ['cab-stile', 2, 720, 50, 18],
      ['cab-rail-top', 1, 500, 50, 18],
      ['cab-rail-bottom', 1, 500, 150, 18],
      ['cab-door-l', 1, 516, 247, 18],
      ['cab-door-r', 1, 516, 247, 18],
    ]);
  });
});
