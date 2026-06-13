import { BuildResult } from '@carpenters-mate/shared-types';
import { PricedBuildResult, Supplier } from './types';
import { findNearestProduct } from './matcher';

export class PricingEngine {
  constructor(private suppliers: Supplier[]) {}
  async price(buildResult: BuildResult): Promise<PricedBuildResult> {
    const products = (await Promise.all(this.suppliers.map(s => s.fetchPrices('redwood')))).flat();
    const pricedParts = findNearestProduct(buildResult.cutList, products);
    return { ...buildResult, pricedParts, totalCost: pricedParts.reduce((s, p) => s + p.totalPrice, 0), currency: 'GBP' };
  }
}
