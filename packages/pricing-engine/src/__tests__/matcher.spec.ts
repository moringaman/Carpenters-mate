import { findNearestProduct } from '../matcher';
import { CutPart, TimberPrice, TimberCategory } from '@carpenters-mate/shared-types';

function makeProduct(overrides: Partial<TimberPrice> = {}): TimberPrice {
  return { id: 1, category: TimberCategory.REDWOOD, type: 'Redwood', size: '44x44', price: 3.21, priceUnit: 'per length', productUrl: '', quickCode: 'RW4444', isAvailable: true, createdAt: new Date(), updatedAt: new Date(), ...overrides };
}

function makePart(overrides: Partial<CutPart> = {}): CutPart {
  return { id: 'p1', name: 'Test', category: 'solid', qty: 2, length: 1200, width: 44, thickness: 44, ...overrides };
}

describe('findNearestProduct', () => {
  it('matches exact dimensions', () => {
    const r = findNearestProduct([makePart()], [makeProduct({ size: '44mm x 44mm', price: 5, quickCode: 'RW' })]);
    expect(r[0].sku).toBe('RW');
    expect(r[0].unitPrice).toBe(5);
  });
  it('totalPrice = unitPrice x qty', () => {
    const r = findNearestProduct([makePart({ qty: 3 })], [makeProduct({ price: 2 })]);
    expect(r[0].totalPrice).toBeCloseTo(6);
  });
  it('returns N/A when no products', () => {
    const r = findNearestProduct([makePart()], []);
    expect(r[0].sku).toBe('N/A');
  });
  it('prefers closer match', () => {
    const near = makeProduct({ id: 1, size: '50x50', price: 4, quickCode: 'N' });
    const far = makeProduct({ id: 2, size: '200x200', price: 8, quickCode: 'F' });
    expect(findNearestProduct([makePart({ width: 44, thickness: 44 })], [near, far])[0].sku).toBe('N');
  });
  it('handles multiple parts', () => {
    expect(findNearestProduct([makePart({ id: 'a' }), makePart({ id: 'b' })], [makeProduct()]).length).toBe(2);
  });
});
