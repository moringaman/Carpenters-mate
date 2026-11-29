import type { JoinMethod, PartInstance } from '@carpenters-mate/shared-types';
import { placePart, rotate, worldBox } from '../assembly';
import { Cabinet } from '../templates/Cabinet';
import { buttJoin, dowelSize, featureAt, fixingCount, pickJoin, pocketScrewLength, throughScrewSize } from '../joinery';
import { BoxSashWindow } from '../templates/BoxSashWindow';
import { PlantationShutter } from '../templates/PlantationShutter';

const line = (cut: { id: string; length: number; qty: number }[], id: string) => cut.find((p) => p.id === id);

describe('join method changes the cut list', () => {
  const shutter = new PlantationShutter();
  const inputs = { W: 1200, H: 1500, frameDepth: 60, stileWidth: 50, railWidth: 75, panelThickness: 27, midRailHeight: 0, tenonLength: 35 };
  const rail = (join: JoinMethod) => line(shutter.build(inputs, { layout: 'double', joints: join }).cutList, 'rail-top')!.length;

  it('shutter rails carry a tenon at each end only for mortise and tenon', () => {
    const shoulder = rail('dowel');
    expect(rail('mortise-tenon')).toBe(shoulder + 2 * 35);
    expect(rail('pocket-screw')).toBe(shoulder);
    expect(rail('screw')).toBe(shoulder);
  });

  it('shutter fixings are listed as hardware with their size', () => {
    const cut = shutter.build(inputs, { layout: 'double', joints: 'dowel' }).cutList;
    const dowels = line(cut, 'dowel-8x40')!;
    // 2 panels × 2 rails × 2 ends × 2 dowels
    expect(dowels).toMatchObject({ qty: 16, length: 40, width: 8, category: 'hardware', name: 'Dowels 8 × 40 mm' });
    expect(line(shutter.build(inputs, { layout: 'double' }).cutList, 'dowel-8x40')).toBeUndefined();
  });

  it('box sash rails lose their tenons and the sashes get lighter', () => {
    const sash = new BoxSashWindow();
    const inp = { H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 };
    const mt = sash.build(inp, {});
    const dw = sash.build(inp, { joints: 'dowel' });
    expect(line(mt.cutList, 'sash-top-rail-t')!.length - line(dw.cutList, 'sash-top-rail-t')!.length).toBe(2 * 38);
    expect(line(dw.cutList, 'dowel-10x50')!.qty).toBe(8 * 2);
    expect(dw.weights!.topSashWeight).toBeLessThan(mt.weights!.topSashWeight);
    // sash stiles are the same either way
    expect(line(dw.cutList, 'sash-top-stile')).toEqual(line(mt.cutList, 'sash-top-stile'));
  });

  it('an unknown or disallowed join falls back to the default', () => {
    expect(pickJoin('pocket-screw', ['mortise-tenon', 'dowel', 'screw'], 'mortise-tenon')).toBe('mortise-tenon');
    expect(pickJoin(undefined, ['dowel'], 'dowel')).toBe('dowel');
  });
});

describe('fixing sizes', () => {
  it('dowels are about a third of the thickness and never deeper than the post allows', () => {
    expect(dowelSize(18, 50)).toEqual({ diameter: 6, length: 30 });
    expect(dowelSize(27, 50)).toEqual({ diameter: 8, length: 40 });
    expect(dowelSize(44, 44)).toEqual({ diameter: 10, length: 50 });
    expect(dowelSize(18, 12).length).toBeLessThanOrEqual(18);
  });
  it('pocket screws follow the jig chart, through screws reach 35 mm into the end grain', () => {
    expect([18, 27, 35, 44].map(pocketScrewLength)).toEqual([32, 38, 50, 63]);
    const s = throughScrewSize(27, 50);
    expect(s.length - (50 - s.counterbore)).toBeGreaterThanOrEqual(35);
  });
  it('wider joints get more fixings', () => {
    expect(fixingCount('pocket-screw', 44)).toBe(1);
    expect(fixingCount('dowel', 75)).toBe(2);
    expect(fixingCount('dowel', 574)).toBe(5);
  });
});

describe('buttJoin geometry', () => {
  const board = (id: string, length: number, width: number) => ({
    id, partSpecId: id, name: id, category: 'solid' as const, material: 'pine',
    size: { length, width, thickness: 20 }, features: [], group: 'g', explode: [0, 0, 0] as [number, number, number],
  });
  let rail: PartInstance, stile: PartInstance;
  beforeEach(() => {
    stile = placePart(board('stile', 600, 50), [0, 0, 0], 'YXZ');
    rail = placePart(board('rail', 300, 80), [50, 100, 0], 'XYZ');
  });

  it('dowels straddle the joint line, centred in the thickness', () => {
    const { joint, fixings } = buttJoin('dowel', { id: 'j', rail, post: stile, end: 'left', hidden: 1 });
    expect(joint.fixings).toEqual(fixings.map((f) => f.id));
    for (const d of fixings) {
      expect(d.position[0]).toBeCloseTo(50, 6);
      expect(d.position[2]).toBeCloseTo(10, 6);
      expect(d.position[1]).toBeGreaterThan(100);
      expect(d.position[1]).toBeLessThan(180);
    }
    expect(rail.features.every((f) => f.face === 'end-left')).toBe(true);
    // the stile's inner (right-hand) edge is its local -Y edge; holes sit at the rail's height along it
    expect(stile.features.every((f) => f.face === 'edge-bottom')).toBe(true);
    stile.features.forEach((f) => expect(f.offset! + f.dims.length / 2).toBeGreaterThan(100));
  });

  it('pocket holes go in the hidden face and screws lean into the post', () => {
    const { fixings } = buttJoin('pocket-screw', { id: 'j', rail, post: stile, end: 'left', hidden: 1 });
    expect(rail.features.every((f) => f.face === 'face' && f.note === 'Pocket hole')).toBe(true);
    for (const s of fixings) {
      expect(s.rotation[1]).not.toBe(0);
      expect(s.position[0]).toBeGreaterThan(50); // mostly in the rail
    }
  });

  it('featureAt finds the face from a world direction', () => {
    expect(featureAt(rail, 'hole', [350, 140, 10], [1, 0, 0], { length: 6, width: 6, depth: 10 }).face).toBe('end-right');
    expect(featureAt(rail, 'hole', [200, 140, 0], [0, 0, -1], { length: 6, width: 6, depth: 10 }).face).toBe('back');
  });
});

describe('every fixing in every template bridges its two parts', () => {
  const inside = (p: number[], b: { min: number[]; max: number[] }) => p.every((v, i) => v >= b.min[i] - 0.01 && v <= b.max[i] + 0.01);
  const models: [string, () => ReturnType<NonNullable<Cabinet['model']>>][] = [];
  for (const j of ['dowel', 'pocket-screw', 'screw']) {
    models.push([`shutter ${j}`, () => new PlantationShutter().model({ W: 1800, H: 1500, frameDepth: 60, stileWidth: 50, railWidth: 75, panelThickness: 27, midRailHeight: 800 }, { layout: 'bi-fold', joints: j })]);
    models.push([`cabinet carcass ${j}`, () => new Cabinet().model({ H: 720, W: 600, D: 580, timberThickness: 18, shelfCount: 2 }, { carcassJoints: j, frameJoints: j })]);
    if (j !== 'pocket-screw') models.push([`box sash ${j}`, () => new BoxSashWindow().model({ H: 1200, W: 900, timberThickness: 44, boxLiningThickness: 18 }, { joints: j })]);
  }
  it.each(models)('%s', (_n, make) => {
    const m = make();
    const byId = new Map(m.parts.map((p) => [p.id, p]));
    const withFixings = m.joints.filter((j) => j.fixings?.length);
    expect(withFixings.length).toBeGreaterThan(0);
    for (const j of withFixings) {
      const [rail, post] = j.parts.map((id) => worldBox(byId.get(id)!));
      for (const fid of j.fixings!) {
        const f = byId.get(fid)!;
        const axis = rotate([f.size.length / 2, 0, 0], f.rotation);
        const a = f.position.map((v, i) => v - axis[i]), b = f.position.map((v, i) => v + axis[i]);
        // one end in the rail, the other in the post
        const ok = (inside(a, rail) && inside(b, post)) || (inside(b, rail) && inside(a, post));
        if (!ok) throw new Error(`${fid}: ends ${a.map(Math.round)} / ${b.map(Math.round)} don't bridge ${j.parts.join(' → ')}`);
      }
    }
  });
});
