import { Bookcase } from './Bookcase';
const inputs = { H: 1800, W: 900, D: 300, timberThickness: 25, skirtHeight: 150, platformHeight: 50, shelfCount: 4 };
describe('Bookcase', () => {
  let t: Bookcase;
  beforeEach(() => { t = new Bookcase(); });
  it('has id bookcase', () => expect(t.id).toBe('bookcase'));
  it('returns non-empty cutList', () => expect(t.build(inputs, {}).cutList.length).toBeGreaterThan(0));
  it('has side panels', () => {
    const sides = t.build(inputs, {}).cutList.filter(p => p.id === 'case-side-l');
    expect(sides.length).toBeGreaterThan(0);
  });
  it('has back panel with sheet category', () => {
    const back = t.build(inputs, {}).cutList.find(p => p.id === 'case-back');
    expect(back).toBeDefined();
    expect(back!.category).toBe('sheet');
  });
  it('all parts have positive dimensions', () => {
    for (const p of t.build(inputs, {}).cutList) {
      expect(p.length).toBeGreaterThan(0);
      expect(p.width).toBeGreaterThan(0);
      expect(p.thickness).toBeGreaterThan(0);
    }
  });
  it('throws on H=0', () => expect(() => t.build({ ...inputs, H: 0 }, {})).toThrow());
});
