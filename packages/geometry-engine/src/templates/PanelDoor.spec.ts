import { PanelDoor } from './PanelDoor';
const inputs = { H: 1981, W: 762, D: 35, panelCount: 4 };
describe('PanelDoor', () => {
  let t: PanelDoor;
  beforeEach(() => { t = new PanelDoor(); });
  it('has id panel-door', () => expect(t.id).toBe('panel-door'));
  it('returns non-empty cutList', () => expect(t.build(inputs, {}).cutList.length).toBeGreaterThan(0));
  it('has stiles', () => {
    const stiles = t.build(inputs, {}).cutList.find(p => p.id === 'door-stile-l');
    expect(stiles).toBeDefined();
    expect(stiles!.qty).toBe(2);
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
