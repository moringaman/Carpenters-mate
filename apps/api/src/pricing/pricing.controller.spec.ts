import { PricingController } from './pricing.controller';

describe('PricingController', () => {
  it('serves species multipliers and glazing rates', () => {
    const { data } = new PricingController().getRates();
    expect(data.source).toBe('api');
    expect(data.species.map((s) => s.species)).toEqual(
      expect.arrayContaining(['oak', 'sapele', 'accoya']),
    );
    expect(data.glazing.map((g) => g.value)).toEqual(
      expect.arrayContaining([
        'single',
        'slim-14',
        'slim-18',
        'dgu-20',
        'dgu-24',
        'dgu-28',
        'triple-36',
        'triple-44',
      ]),
    );
    for (const g of data.glazing) {
      expect(g.perM2).toBeGreaterThan(0);
      expect(g.minPerPane).toBeGreaterThan(0);
    }
  });
});
