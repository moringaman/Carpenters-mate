import { TimberPrice } from '@carpenters-mate/shared-types';
import { Supplier } from '../types';

export class SavoySupplier implements Supplier {
  readonly id = 'savoy';
  readonly name = 'Savoy Timber';
  async fetchPrices(category: string): Promise<TimberPrice[]> {
    try {
      const res = await fetch(`http://localhost:3000/api/timber?category=${category}`, { headers: { 'x-api-key': process.env.API_KEY || 'test-key' } });
      return res.ok ? ((await res.json()) as TimberPrice[]) : [];
    } catch { return []; }
  }
}
