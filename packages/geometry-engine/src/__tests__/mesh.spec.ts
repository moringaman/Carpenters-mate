import { boardMesh, notchFor } from '../mesh';
import { BoxSashWindow } from '../templates/BoxSashWindow';
import { PanelDoor } from '../templates/PanelDoor';
import { Bookcase } from '../templates/Bookcase';
import { KitchenBaseUnit } from '../templates/KitchenBaseUnit';
import { Cabinet } from '../templates/Cabinet';
import { PlantationShutter } from '../templates/PlantationShutter';
import type { PartInstance } from '@carpenters-mate/shared-types';

/** Signed volume of a closed triangle mesh (divergence theorem). */
function volume(pos: number[]): number {
  let v = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9);
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}

/** Every triangle edge must be shared by exactly one other triangle, in the opposite direction. */
function closed(pos: number[]): boolean {
  const key = (i: number) => pos.slice(i * 3, i * 3 + 3).map((n) => n.toFixed(4)).join(',');
  const edges = new Map<string, number>();
  for (let t = 0; t < pos.length / 9; t++) {
    for (let e = 0; e < 3; e++) {
      const a = key(t * 3 + e), b = key(t * 3 + ((e + 1) % 3));
      edges.set(`${a}|${b}`, (edges.get(`${a}|${b}`) ?? 0) + 1);
    }
  }
  for (const [k, n] of edges) {
    const [a, b] = k.split('|');
    if (n !== 1 || edges.get(`${b}|${a}`) !== 1) return false;
  }
  return true;
}

const board = (features: PartInstance['features']) => ({ size: { length: 800, width: 44, thickness: 44 }, features });

describe('boardMesh', () => {
  it('returns null for a plain board', () => {
    expect(boardMesh(board([]))).toBeNull();
    expect(boardMesh(board([{ type: 'mortise', face: 'edge-top', dims: { length: 40, width: 12, depth: 40 } }]))).toBeNull();
  });

  it('cuts a stopped rebate out of the outside corner of an edge', () => {
    const f = { type: 'rebate' as const, face: 'edge-top' as const, dims: { length: 600, width: 17, depth: 12 }, offset: 100 };
    const n = notchFor(board([f]), f)!;
    expect(n.x).toEqual([-300, 300]);
    expect(n.y).toEqual([10, 22]);
    expect(n.z).toEqual([-22, -5]);
    const m = boardMesh(board([f]))!;
    expect(m.cut).toEqual([0]);
    expect(closed(m.positions)).toBe(true);
    expect(volume(m.positions)).toBeCloseTo(800 * 44 * 44 - 600 * 17 * 12, 3);
  });

  it('cuts grooves and housings where `across` puts them', () => {
    const m = boardMesh(board([
      { type: 'groove', face: 'edge-bottom', dims: { length: 800, width: 10, depth: 8 }, offset: 0, across: 5 },
      { type: 'housing', face: 'face', dims: { length: 18, width: 44, depth: 6 }, offset: 391 },
    ]))!;
    expect(closed(m.positions)).toBe(true);
    // the groove spans z 0..10 and the housing z 16..22, so they do not overlap
    expect(volume(m.positions)).toBeCloseTo(800 * 44 * 44 - 800 * 10 * 8 - 18 * 44 * 6, 3);
  });

  it('leaves a cut that would sever the board as a marker', () => {
    expect(boardMesh(board([{ type: 'housing', face: 'face', dims: { length: 20, width: 44, depth: 44 } }]))).toBeNull();
  });

  it('makes a closed mesh for every cut part of every design', () => {
    const models = [
      new BoxSashWindow().model({}, { glazing: 'single', pattern: '6-6' }),
      new BoxSashWindow().model({}, { glazing: 'dgu-24', pattern: '2-2' }),
      new PanelDoor().model({}, { panels: '4' }),
      new Bookcase().model({}, {}),
      new KitchenBaseUnit().model({}, {}),
      new Cabinet().model({}, {}),
      new PlantationShutter().model({}, {}),
    ];
    let cutParts = 0;
    for (const model of models) {
      for (const p of model.parts) {
        const m = boardMesh(p);
        if (!m) continue;
        cutParts++;
        expect(closed(m.positions)).toBe(true);
        const v = volume(m.positions);
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(p.size.length * p.size.width * p.size.thickness + 1e-6);
      }
    }
    expect(cutParts).toBeGreaterThan(20);
  });
});
