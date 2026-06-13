import { BuildResult, TimberPrice } from '@carpenters-mate/shared-types';

export interface Supplier {
  id: string;
  name: string;
  fetchPrices(category: string): Promise<TimberPrice[]>;
}

export interface PricedPart {
  cutPartId: string;
  cutPartName: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  supplier: string;
  lastVerified: Date | null;
}

export interface PricedBuildResult extends BuildResult {
  pricedParts: PricedPart[];
  totalCost: number;
  currency: 'GBP';
}
