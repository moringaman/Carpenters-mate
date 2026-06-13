import { Cabinet } from './Cabinet';
const inputs = { H: 720, W: 600, D: 580, timberThickness: 18, shelfCount: 2 };
describe('Cabinet', () => {
  let t: Cabinet;
  beforeEach(() => { t = new Cabinet(); });
  it('has id cabinet', () => expect(t.id).toBe('cabinet'));
  it('returns non-empty cutList', () => expect(t.build(inputs, {}).cutList.length).toBeGreaterThan(0));
  it('has back panel with sheet category', () => {
    const back = t.build(inputs, {}).cutList.find(p => p.id === 'cab-back');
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
