import { BoxSashWindow, Bookcase, Cabinet, KitchenBaseUnit, PanelDoor, PlantationShutter, partSettingOut, stepSettingOut } from '..';
import type { Template } from '../Template';

const templates: Template[] = [new BoxSashWindow(), new Bookcase(), new Cabinet(), new KitchenBaseUnit(), new PanelDoor(), new PlantationShutter()];

describe.each(templates.map((t) => [t.id, t] as const))('setting out (%s)', (_id, t) => {
  const m = t.model!({}, {});
  const ids = new Set(m.parts.map((p) => p.id));

  it('every step works, and its dimensions sit on real parts and measure something', () => {
    for (const step of m.steps) {
      const so = stepSettingOut(m, step);
      for (const d of so.dimensions) {
        expect(ids).toContain(d.partId);
        expect(Math.hypot(...d.to.map((v, i) => v - d.from[i]))).toBeGreaterThan(0.1);
        expect(d.label).toMatch(/^\d/);
      }
      for (const p of so.parts) expect(p.lines.length).toBeGreaterThan(0);
    }
  });

  it("draws each part's cut size and where its joints go before any extras", () => {
    for (const step of m.steps) {
      const so = stepSettingOut(m, step);
      for (const p of so.parts) {
        const own = so.dimensions.filter((d) => d.partId === p.partId);
        const len = m.parts.find((x) => x.id === p.partId)!.size.length;
        const inStep = step.dimensions.some((d) => Math.abs(Math.hypot(...d.to.map((v, i) => v - d.from[i])) - len) < 1.5);
        expect(own.some((d) => d.label.endsWith(' long')) || inStep).toBe(true);
        const wid = m.parts.find((x) => x.id === p.partId)!.size.width;
        const wideInStep = step.dimensions.some((d) => Math.abs(Math.hypot(...d.to.map((v, i) => v - d.from[i])) - wid) < 1.5);
        expect(own.some((d) => d.label.endsWith(' wide')) || wideInStep).toBe(true);
      }
      // the cut sizes come first
      const sizes = so.dimensions.filter((d) => / (long|wide)$/.test(d.label)).length;
      expect(so.dimensions.slice(0, sizes).every((d) => / (long|wide)$/.test(d.label))).toBe(true);
    }
  });

  it('gives a line for every joint or cut on the parts that have them', () => {
    const counted = m.steps.flatMap((s) => stepSettingOut(m, s).parts.map((p) => p.partId));
    expect(counted.length).toBeGreaterThan(0);
    for (const p of m.parts.filter((x) => x.category !== 'hardware' && x.category !== 'glass' && x.features.length)) {
      expect(partSettingOut(p).lines.length).toBeGreaterThan(0);
    }
    // no stray NaN or undefined in the text
    for (const p of m.parts) for (const l of partSettingOut(p).lines) expect(l).not.toMatch(/NaN|undefined/);
  });
});

describe('setting out values', () => {
  it('locates box sash mortises from the stile ends and gives tenon sizes', () => {
    const m = new BoxSashWindow().model({}, {});
    const stile = partSettingOut(m.parts.find((p) => p.id === 'ts-stile-l')!).lines;
    // meeting rail 56 wide: 42 mm tenon, so the mortise starts 7 mm in
    expect(stile.some((l) => l.startsWith('Mortise') && l.includes('42 long') && l.includes('7 from the bottom end'))).toBe(true);
    const drawn = partSettingOut(m.parts.find((p) => p.id === 'ts-stile-l')!).dimensions.map((d) => d.label);
    expect(drawn).toEqual(expect.arrayContaining(['7 to mortise', '42 mortise']));
    const rail = partSettingOut(m.parts.find((p) => p.id === 'ts-rail-top')!).lines;
    expect(rail.filter((l) => l.startsWith('Tenon') && l.includes('38 long')).length).toBe(2);
  });

  it('lists dowel holes in a cabinet side by row', () => {
    const m = new Cabinet().model!({}, {});
    const side = m.parts.find((p) => p.partSpecId === m.parts.find((x) => x.features.some((f) => f.note === 'Dowel hole'))!.partSpecId)!;
    expect(partSettingOut(side).lines.join(' ')).toMatch(/Dowel hole Ø\d+/);
  });

  it('measures dowel holes in a dowelled sash rail end from its edge', () => {
    const m = new BoxSashWindow().model({}, { joints: 'dowel' });
    const rail = partSettingOut(m.parts.find((p) => p.id === 'ts-rail-top')!).lines;
    expect(rail.some((l) => /Dowel hole .* in the left end/.test(l))).toBe(true);
  });
});
