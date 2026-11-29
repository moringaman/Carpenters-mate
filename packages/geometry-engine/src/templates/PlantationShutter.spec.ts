import { AssemblyModel, Feature, PartInstance } from '@carpenters-mate/shared-types';
import { PlantationShutter } from './PlantationShutter';
import { cutListFromModel, RECESS_FEATURES, worldBox } from '../assembly';

const base = { W: 1200, H: 1500, frameDepth: 60, stileWidth: 50, railWidth: 75, panelThickness: 27, midRailHeight: 0 };
const configs: [string, Record<string, number>, Record<string, string>][] = [
  ['single, L-frame, front tilt', { ...base, W: 700 }, { layout: 'single' }],
  ['double, Z-frame, hidden tilt, mid rail', { ...base, midRailHeight: 800 }, { layout: 'double', frame: 'Z-frame', tilt: 'hidden' }],
  ['bi-fold, no frame, 63 louvres', { ...base, W: 1800 }, { layout: 'bi-fold', frame: 'none', louvre: '63' }],
  ['bi-fold, L-frame, 114 louvres, mid rail', { ...base, W: 2000, H: 1800, midRailHeight: 900 }, { layout: 'bi-fold', louvre: '114', species: 'oak' }],
  ['double, dowelled panels', base, { layout: 'double', joints: 'dowel' }],
  ['bi-fold, pocket-screwed panels, mid rail', { ...base, W: 1800, midRailHeight: 800 }, { layout: 'bi-fold', joints: 'pocket-screw' }],
  ['single, screwed and plugged panels', { ...base, W: 700 }, { layout: 'single', joints: 'screw', frame: 'none' }],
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
const t = new PlantationShutter();

describe.each(configs)('PlantationShutter.model (%s)', (_label, inputs, selects) => {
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
        const recess = [...a.features, ...b.features].filter((f) => RECESS_FEATURES.has(f.type)).reduce((s, f) => s + featureVolume(f), 0);
        if (!joined || v > recess + 0.5) problems.push(`${a.id} × ${b.id}: ${Math.round(v)} mm³`);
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

  it('has 10-14 numbered steps and every joint is made exactly once, after its parts are added', () => {
    expect(m.steps.length).toBeGreaterThanOrEqual(10);
    expect(m.steps.length).toBeLessThanOrEqual(14);
    m.steps.forEach((s, i) => expect(s.n).toBe(i + 1));
    expect([...m.steps.flatMap((s) => s.joints)].sort()).toEqual(m.joints.map((j) => j.id).sort());
    const addedAt = new Map<string, number>();
    m.steps.forEach((s) => s.adds.forEach((id) => addedAt.set(id, s.n)));
    for (const s of m.steps) for (const jid of s.joints) {
      m.joints.find((x) => x.id === jid)!.parts.forEach((pid) => expect(addedAt.get(pid)).toBeLessThanOrEqual(s.n));
    }
  });

  it('has the right number of panels, each with corners made by the chosen join', () => {
    const panels = { single: 1, double: 2, 'bi-fold': 4 }[selects.layout as 'single' | 'double' | 'bi-fold'];
    expect(m.parts.filter((p) => p.partSpecId === 'stile')).toHaveLength(panels * 2);
    const railsPerPanel = inputs.midRailHeight ? 3 : 2;
    const join = selects.joints ?? 'mortise-tenon';
    const corners = m.joints.filter((j) => j.type === join && j.parts[0].includes('-rail-'));
    expect(corners).toHaveLength(panels * railsPerPanel * 2);
    if (join !== 'mortise-tenon') {
      corners.forEach((j) => expect(j.fixings!.length).toBeGreaterThanOrEqual(1));
      expect(m.parts.flatMap((p) => p.features).filter((f) => f.type === 'tenon' || f.type === 'mortise')).toEqual([]);
    }
  });

  it('louvres close fully inside each section and every louvre has two pins in drilled holes', () => {
    const louvres = m.parts.filter((p) => p.partSpecId === 'louvre');
    const pins = m.parts.filter((p) => p.partSpecId === 'louvre-pin');
    expect(pins).toHaveLength(louvres.length * 2);
    expect(louvres.every((l) => l.tilt)).toBe(true);
    const stile = m.parts.find((p) => p.id === 'p1-stile-l')!;
    const perPanel = louvres.length / m.parts.filter((p) => p.partSpecId === 'stile').length * 2;
    expect(stile.features.filter((f) => f.note === 'Louvre pin hole')).toHaveLength(perPanel);
    // closed (vertical) louvres must stay clear of the rails: centre ± half the louvre width
    const rails = m.parts.filter((p) => p.partSpecId.startsWith('rail-') && p.id.startsWith('p1-')).map(worldBox);
    for (const l of louvres.filter((x) => x.id.startsWith('p1-'))) {
      const yc = l.position[1], half = l.size.width / 2;
      for (const r of rails) expect(yc + half <= r.min[1] + 0.01 || yc - half >= r.max[1] - 0.01).toBe(true);
    }
  });

  it('hinges hang every panel: on the frame or recess at the sides, and between bi-fold pairs', () => {
    const hinges = m.parts.filter((p) => p.partSpecId === 'hinge');
    const lines = { single: 1, double: 2, 'bi-fold': 4 }[selects.layout as 'single' | 'double' | 'bi-fold'];
    expect(hinges.length % lines).toBe(0);
    expect(hinges.length / lines).toBeGreaterThanOrEqual(2);
    if (selects.layout === 'bi-fold') {
      expect(m.joints.some((j) => j.parts.includes('p2-stile-l') && j.id.startsWith('j-hinge-fold-left'))).toBe(true);
    }
  });
});

describe('PlantationShutter sizes', () => {
  it('derives panel widths from the recess, frame and gaps', () => {
    const m = t.model(base, { layout: 'double' });
    const stile = (id: string) => worldBox(m.parts.find((p) => p.id === id)!);
    const panelW = stile('p1-stile-r').max[0] - stile('p1-stile-l').min[0];
    // 1200 recess - 2×20 L-frame - (3 + 3 + 3) gaps, over 2 panels
    expect(panelW).toBeCloseTo((1200 - 40 - 9) / 2, 6);
  });

  it('louvre length is the panel opening less the pin clearance', () => {
    const m = t.model(base, { layout: 'double' });
    const louvre = m.parts.find((p) => p.partSpecId === 'louvre')!;
    expect(louvre.size.length).toBeCloseTo((1200 - 40 - 9) / 2 - 100 - 3, 6);
  });

  it('louvre count follows the pitch (louvre width less overlap)', () => {
    const m = t.model(base, { layout: 'single', louvre: '89' });
    const n = m.parts.filter((p) => p.partSpecId === 'louvre').length;
    const section = 1500 - 40 - 6 - 2 * 75;
    expect(n).toBe(Math.floor((section - 89) / 78) + 1);
  });

  it('rejects a mid rail that leaves no room for louvres', () => {
    expect(() => t.model({ ...base, midRailHeight: 150 }, {})).toThrow(/midRailHeight/);
  });

  it('warns on louvres too long to stay straight', () => {
    const m = t.model({ ...base, W: 1100 }, { layout: 'single' });
    expect(m.parts.find((p) => p.partSpecId === 'louvre')!.notes).toMatch(/sag/);
  });
});
