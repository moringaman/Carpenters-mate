import type { AssemblyModel, Feature, PartInstance } from '@carpenters-mate/shared-types';
import { RECESS_FEATURES, worldBox } from '../assembly';

const TOL = 0.01; // mm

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

/**
 * Checks every 3D model must pass, whatever the design: unique ids, parts
 * inside the overall box, no clashes except where one part sits in a recess
 * cut for it, and build steps that add every part and make every joint once.
 * `sitsIn` lists joint types where a non-hardware part may sit in a recess
 * (e.g. a panel in its groove).
 */
export function checkModel(m: AssemblyModel, opts: { sitsIn?: string[] } = {}) {
  const ids = m.parts.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);

  const { width, height, depth } = m.overall;
  for (const p of m.parts) {
    const { min, max } = worldBox(p);
    expect({ id: p.id, ok: min.every((v) => v >= -TOL) && max[0] <= width + TOL && max[1] <= height + TOL && max[2] <= depth + TOL }).toEqual({ id: p.id, ok: true });
  }

  const clashes: string[] = [];
  for (let i = 0; i < m.parts.length; i++) {
    for (let j = i + 1; j < m.parts.length; j++) {
      const a = m.parts[i], b = m.parts[j];
      const v = overlapVolume(a, b);
      if (v === 0) continue;
      const ids = (x: { parts: string[]; fixings?: string[] }) => [...x.parts, ...(x.fixings ?? [])];
      const joints = m.joints.filter((x) => ids(x).includes(a.id) && ids(x).includes(b.id));
      const allowed = a.category === 'hardware' || b.category === 'hardware' || joints.some((x) => opts.sitsIn?.includes(x.type));
      const recess = [...a.features, ...b.features].filter((f) => RECESS_FEATURES.has(f.type)).reduce((s, f) => s + featureVolume(f), 0);
      if (!allowed || !joints.length || v > recess + 0.5) clashes.push(`${a.id} × ${b.id}: ${Math.round(v)} mm³`);
    }
  }
  expect(clashes).toEqual([]);

  // steps
  m.steps.forEach((s, i) => expect(s.n).toBe(i + 1));
  expect(m.steps.length).toBeGreaterThanOrEqual(6);
  expect(m.steps.length).toBeLessThanOrEqual(10);
  const added = m.steps.flatMap((s) => s.adds);
  expect([...added].sort()).toEqual([...ids].sort());
  const made = m.steps.flatMap((s) => s.joints);
  expect([...made].sort()).toEqual(m.joints.map((j) => j.id).sort());
  const addedAt = new Map<string, number>();
  m.steps.forEach((s) => s.adds.forEach((id) => addedAt.set(id, s.n)));
  for (const s of m.steps) {
    for (const jid of s.joints) {
      const j = m.joints.find((x) => x.id === jid)!;
      j.parts.forEach((pid) => expect({ joint: jid, part: pid, ok: (addedAt.get(pid) ?? Infinity) <= s.n }).toEqual({ joint: jid, part: pid, ok: true }));
    }
  }
}
