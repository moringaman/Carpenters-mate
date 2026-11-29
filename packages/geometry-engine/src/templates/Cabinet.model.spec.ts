import { AssemblyModel, Feature, PartInstance } from '@carpenters-mate/shared-types';
import { Cabinet } from './Cabinet';
import { cutListFromModel, cutLength, RECESS_FEATURES, worldBox } from '../assembly';

const TOL = 0.01; // mm

const configs: [string, Record<string, number>, Record<string, string>][] = [
  ['default double doors', { H: 720, W: 600, D: 580, timberThickness: 18, shelfCount: 2 }, {}],
  ['single door, 3 shelves', { H: 900, W: 450, D: 320, timberThickness: 15, shelfCount: 3 }, { doors: 'single' }],
  ['open, tall', { H: 2000, W: 1000, D: 600, timberThickness: 25, shelfCount: 5 }, { doors: 'none' }],
  ['pocket-screwed carcass, dowelled frame', { H: 720, W: 600, D: 580, timberThickness: 18, shelfCount: 2 }, { carcassJoints: 'pocket-screw', frameJoints: 'dowel' }],
  ['screwed carcass, mortise and tenon frame', { H: 900, W: 450, D: 320, timberThickness: 15, shelfCount: 1 }, { carcassJoints: 'screw', frameJoints: 'mortise-tenon' }],
  ['dowelled carcass, screwed frame, thin sides', { H: 720, W: 500, D: 300, timberThickness: 12, shelfCount: 0, topBottomThickness: 12 }, { frameJoints: 'screw', doors: 'single' }],
];

const featureVolume = (f: Feature) => f.dims.length * f.dims.width * f.dims.depth;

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

  it('parts only overlap where a fixing sits in holes drilled for it', () => {
    const clashes: string[] = [];
    for (let i = 0; i < m.parts.length; i++) {
      for (let j = i + 1; j < m.parts.length; j++) {
        const a = m.parts[i], b = m.parts[j];
        const v = overlapVolume(a, b);
        if (v === 0) continue;
        const ids = (x: { parts: string[]; fixings?: string[] }) => [...x.parts, ...(x.fixings ?? [])];
        const joined = m.joints.some((x) => ids(x).includes(a.id) && ids(x).includes(b.id));
        const fixing = a.category === 'hardware' || b.category === 'hardware';
        const recess = [...a.features, ...b.features].filter((f) => RECESS_FEATURES.has(f.type)).reduce((s, f) => s + featureVolume(f), 0);
        if (!fixing || !joined || v > recess + 0.5) clashes.push(`${a.id} × ${b.id}: ${Math.round(v)} mm³`);
      }
    }
    expect(clashes).toEqual([]);
  });

  it('carcass and face-frame corners use the chosen joins', () => {
    const carcass = selects.carcassJoints ?? 'dowel';
    const frame = selects.frameJoints ?? 'pocket-screw';
    expect(m.joints.filter((j) => /^j-(top|bottom)-[lr]$/.test(j.id)).every((j) => j.type === carcass && j.fixings!.length >= 2)).toBe(true);
    const ff = m.joints.filter((j) => /^j-ff-(top|bot)-[lr]$/.test(j.id));
    expect(ff).toHaveLength(4);
    expect(ff.every((j) => j.type === frame)).toBe(true);
    const rail = m.parts.find((p) => p.id === 'cab-rail-top')!;
    const tenons = rail.features.filter((f) => f.type === 'tenon');
    expect(tenons).toHaveLength(frame === 'mortise-tenon' ? 2 : 0);
    expect(cutLength(rail)).toBe(rail.size.length + tenons.reduce((s, f) => s + f.dims.length, 0));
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
      ['dowel-6x30', 20, 30, 6, 6],
      ['pocket-screw-32', 8, 32, 4, 4],
    ]);
  });

  it('a mortise-and-tenon face frame adds a tenon to each rail end; the rest of the cut list is unchanged', () => {
    const inputs = { H: 720, W: 600, D: 580, timberThickness: 18, shelfCount: 2 };
    const mt = new Cabinet().build(inputs, { frameJoints: 'mortise-tenon' }).cutList;
    const line = (id: string) => mt.find((p) => p.id === id)!;
    expect(line('cab-rail-top').length).toBe(500 + 2 * 30);
    expect(line('cab-rail-bottom').length).toBe(500 + 2 * 30);
    expect(mt.some((p) => p.id.startsWith('pocket-screw'))).toBe(false);
    expect(line('cab-side').length).toBe(620);
  });
});
