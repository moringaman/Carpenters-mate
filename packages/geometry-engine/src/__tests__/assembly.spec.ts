import { PartInstance } from '@carpenters-mate/shared-types';
import { Orientation, placePart, worldBox } from '../assembly';

const board = (): Omit<PartInstance, 'position' | 'rotation'> => ({
  id: 'p', partSpecId: 'p', name: 'p', category: 'sheet', material: 'plywood',
  size: { length: 300, width: 200, thickness: 18 }, features: [], group: 'g', explode: [0, 0, 0],
});

describe('placePart / worldBox', () => {
  const cases: [Orientation, [number, number, number]][] = [
    ['XYZ', [300, 200, 18]],
    ['YXZ', [200, 300, 18]],
    ['XZY', [300, 18, 200]],
    ['ZYX', [18, 200, 300]],
    ['YZX', [18, 300, 200]],
    ['ZXY', [200, 18, 300]],
  ];
  it.each(cases)('orientation %s puts L/W/T on the named world axes', (o, extent) => {
    const p = placePart(board(), [10, 20, 30], o);
    const { min, max } = worldBox(p);
    [0, 1, 2].forEach((i) => {
      expect(min[i]).toBeCloseTo([10, 20, 30][i], 6);
      expect(max[i] - min[i]).toBeCloseTo(extent[i], 6);
    });
  });
});
