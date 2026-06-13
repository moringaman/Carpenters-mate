import { CutPart, TimberPrice } from '@carpenters-mate/shared-types';
import { PricedPart } from './types';

function mapCategory(cat: string): string {
  const m: Record<string, string> = { solid: 'redwood', sheet: 'mdf', glass: 'mdf', hardware: 'mdf' };
  return m[cat] || cat;
}

export function findNearestProduct(parts: CutPart[], products: TimberPrice[]): PricedPart[] {
  return parts.map(part => {
    const sameCat = products.filter(p => p.category === mapCategory(part.category));
    if (!sameCat.length) return { cutPartId: part.id, cutPartName: part.name, sku: 'N/A', unitPrice: 0, quantity: part.qty, totalPrice: 0, supplier: '', lastVerified: null };
    const scored = sameCat.map(p => {
      const sp = p.size.split('x').map(s => parseFloat(s));
      return { product: p, distance: Math.sqrt((part.width - (sp[0] || 0)) ** 2 + (part.thickness - (sp[1] || part.thickness)) ** 2) };
    }).sort((a, b) => a.distance - b.distance);
    const best = scored[0];
    return { cutPartId: part.id, cutPartName: part.name, sku: best.product.quickCode || 'N/A', unitPrice: best.product.price, quantity: part.qty, totalPrice: best.product.price * part.qty, supplier: 'Savoy Timber', lastVerified: best.product.updatedAt ? new Date(best.product.updatedAt) : null };
  });
}
