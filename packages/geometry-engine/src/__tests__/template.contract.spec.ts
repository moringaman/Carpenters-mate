import { Template } from '../Template';
import { BuildResult } from '@carpenters-mate/shared-types';

class MockTemplate implements Template {
  readonly id = 'mock';
  readonly name = 'Mock Template';
  readonly description = 'Test template';
  readonly inputs = [{ key: 'H', label: 'Height', unit: 'mm', default: 1200 }];
  readonly defaults = { stileWidth: 44 };

  build(inputs: Record<string, number>): BuildResult {
    if (inputs['H'] <= 0) throw new Error('H must be positive');
    return {
      templateId: this.id,
      inputs,
      selects: {},
      defaults: this.defaults,
      cutList: [{ id: 'p1', name: 'Part 1', category: 'solid', qty: 2, length: inputs['H'], width: 44, thickness: 44 }],
      glass: { height: 200, width: 150, thickness: 4 },
      weights: { topSashWeight: 5, bottomSashWeight: 5, totalWeight: 10, counterweightPerSide: 5 },
    };
  }
}

describe('Template contract', () => {
  let template: Template;
  beforeEach(() => { template = new MockTemplate(); });

  it('build() returns BuildResult with non-empty cutList', () => {
    const result = template.build({ H: 1200 }, {});
    expect(result.cutList.length).toBeGreaterThan(0);
  });

  it('build() returns glass with positive dimensions', () => {
    const result = template.build({ H: 1200 }, {});
    expect(result.glass!.height).toBeGreaterThan(0);
    expect(result.glass!.width).toBeGreaterThan(0);
  });

  it('build() returns weights with positive totalWeight', () => {
    const result = template.build({ H: 1200 }, {});
    expect(result.weights!.totalWeight).toBeGreaterThan(0);
  });

  it('build() throws on negative H input', () => {
    expect(() => template.build({ H: -100 }, {})).toThrow();
  });
});
