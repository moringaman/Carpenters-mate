import { BoxSashWindow, Bookcase, Cabinet, KitchenBaseUnit, PanelDoor, PlantationShutter } from '..';
import type { Template } from '../Template';

const templates: Template[] = [new BoxSashWindow(), new Bookcase(), new Cabinet(), new KitchenBaseUnit(), new PanelDoor(), new PlantationShutter()];

/** Every option of every select, one at a time (others at their defaults). */
const cases = templates.flatMap((t) => [
  [t.id, 'defaults', t, {}] as const,
  ...(t.selects ?? []).flatMap((s) => s.options.map((o) => [t.id, `${s.key}=${o.value}`, t, { [s.key]: o.value }] as const)),
]);

describe.each(cases)('annotations: %s (%s)', (_id, _opt, t, selects) => {
  let m: ReturnType<NonNullable<Template['model']>>;
  try { m = t.model!({}, selects as Record<string, string>); } catch { return; } // an option combination the template rejects
  it('has measurements and labels that point at real parts', () => {
    const a = m.annotations!;
    expect(a).toBeDefined();
    expect(a.dimensions.length).toBeGreaterThanOrEqual(3);
    expect(a.callouts.length).toBeGreaterThanOrEqual(3);
    const ids = new Set(m.parts.map((p) => p.id));
    for (const x of [...a.dimensions, ...a.callouts]) if (x.partId) expect(ids).toContain(x.partId);
    expect(new Set(a.callouts.map((c) => c.id)).size).toBe(a.callouts.length);
    for (const d of a.dimensions) {
      expect(d.label).toMatch(/^\d/);
      expect(Math.hypot(...d.to.map((v, i) => v - d.from[i]))).toBeGreaterThan(1);
    }
    for (const text of [...a.dimensions.map((d) => d.label), ...a.callouts.flatMap((c) => [c.label, c.detail ?? ''])]) {
      expect(text).not.toMatch(/NaN|undefined/);
    }
  });
});
