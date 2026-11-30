import type { AssemblyModel, BuildStep } from '@carpenters-mate/shared-types';
import { Bookcase, BoxSashWindow, Cabinet, KitchenBaseUnit, PanelDoor, PlantationShutter } from '../index';
import type { Template } from '../Template';
import { GLOSSARY, termsIn } from '../guidance';

const TEMPLATES: Template[] = [new Cabinet(), new Bookcase(), new BoxSashWindow(), new PlantationShutter(), new PanelDoor(), new KitchenBaseUnit()];

const defaults = (t: Template) => Object.fromEntries(t.inputs.map((i) => [i.key, i.default]));

/** One model per option of every select (the other selects at their defaults). */
function variants(t: Template): { label: string; model: AssemblyModel; selects: Record<string, string> }[] {
  const base = Object.fromEntries((t.selects ?? []).map((s) => [s.key, s.default]));
  const out = [{ label: 'defaults', selects: base }];
  for (const s of t.selects ?? []) for (const o of s.options) if (o.value !== s.default) out.push({ label: `${s.key}=${o.value}`, selects: { ...base, [s.key]: o.value } });
  return out.map((v) => ({ ...v, model: t.model!(defaults(t), v.selects) }));
}

const allText = (s: BuildStep) => {
  const g = s.guide!;
  return [g.why, ...g.how, ...(g.markingOut ?? []), ...(g.checks ?? []), ...(g.safety ?? []), ...(g.mistakes ?? [])];
};

describe.each(TEMPLATES.map((t) => [t.id, t] as const))('beginner guidance: %s', (_id, t) => {
  const vs = variants(t);

  it('gives every step a why and a how in every variant', () => {
    for (const { label, model } of vs) {
      for (const s of model.steps) {
        expect({ label, step: s.title, why: !!s.guide?.why, how: (s.guide?.how.length ?? 0) > 0 }).toEqual({ label, step: s.title, why: true, how: true });
      }
    }
  });

  it('has no unfilled numbers or empty items', () => {
    for (const { label, model } of vs) {
      for (const s of model.steps) {
        for (const line of allText(s)) {
          expect({ label, step: s.title, line, bad: /undefined|NaN|null|\$\{/.test(line) || line.trim() === '' }).toEqual({ label, step: s.title, line, bad: false });
        }
      }
    }
  });

  it('has a before-you-start list', () => {
    expect(vs[0].model.beforeYouStart?.length).toBeGreaterThan(5);
  });

  it('explains the trade words it uses, from the glossary only', () => {
    const names = new Set(GLOSSARY.map((g) => g.term));
    for (const { model } of vs) {
      for (const s of model.steps) for (const term of s.terms ?? []) expect(names.has(term.term)).toBe(true);
    }
    expect(vs[0].model.steps.some((s) => (s.terms ?? []).length > 0)).toBe(true);
  });

  it('follows the chosen joint method', () => {
    const joinSelects = (t.selects ?? []).filter((s) => s.options.some((o) => ['mortise-tenon', 'dowel', 'pocket-screw', 'screw'].includes(o.value)));
    for (const js of joinSelects) {
      for (const o of js.options) {
        const base = Object.fromEntries((t.selects ?? []).map((s) => [s.key, s.default]));
        const m = t.model!(defaults(t), { ...base, [js.key]: o.value });
        const text = m.steps.flatMap((s) => allText(s)).join(' ').toLowerCase();
        const expected = { 'mortise-tenon': /mortise/, dowel: /dowel/, 'pocket-screw': /pocket-hole jig/, screw: /pilot/ }[o.value]!;
        expect({ select: js.key, method: o.value, ok: expected.test(text) }).toEqual({ select: js.key, method: o.value, ok: true });
      }
    }
  });
});

describe('glossary', () => {
  it('only shows window and shutter words on those designs', () => {
    expect(termsIn('fit the sealed units and head', 'kitchen-base').map((x) => x.term)).not.toContain('Sealed unit');
    expect(termsIn('fit the sealed units and head', 'box-sash').map((x) => x.term)).toEqual(expect.arrayContaining(['Sealed unit', 'Head']));
    expect(termsIn('fit the shelf pins', 'cabinet').map((x) => x.term)).toEqual(['Shelf pin']);
  });

  it('lists terms in the order they appear', () => {
    expect(termsIn('Cut the tenon, then chop the mortise').map((x) => x.term)).toEqual(['Tenon', 'Mortise']);
  });
});

describe('guidance follows the design', () => {
  it('box sash: glazing steps change with the glazing', () => {
    const t = new BoxSashWindow();
    const glaze = (glazing: string, pattern = '1-1') => t.model(defaults(t), { glazing, pattern }).steps.find((s) => s.title === 'Glaze the sashes')!.guide!;
    expect(glaze('single').how.join(' ')).toMatch(/putty/);
    expect(glaze('dgu-24').how.join(' ')).toMatch(/setting blocks/);
    expect(glaze('dgu-24').how.join(' ')).toMatch(/glazing beads/);
    expect(glaze('dgu-24').mistakes!.join(' ')).toMatch(/linseed/);
    expect(glaze('dgu-24', '6-6').how.join(' ')).toMatch(/astragal/);
  });

  it('panel door: through tenons are wedged', () => {
    const t = new PanelDoor();
    const m = t.model(defaults(t), { joints: 'mortise-tenon' });
    const text = m.steps.flatMap((s) => allText(s)).join(' ');
    expect(text).toMatch(/wedges/);
    expect(text).toMatch(/from both (sides|edges)/);
  });

  it('kitchen: steps for drawers only appear on drawer units', () => {
    const t = new KitchenBaseUnit();
    const door = t.model(defaults(t), { unitType: 'door' });
    const drawers = t.model(defaults(t), { unitType: 'drawers' });
    expect(door.steps.some((s) => /runner/i.test(s.guide!.how.join(' ')))).toBe(false);
    expect(drawers.steps.some((s) => /runner/i.test(s.guide!.how.join(' ')))).toBe(true);
  });
});
