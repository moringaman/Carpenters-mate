import { Platform } from 'react-native';
import type { StockItem } from '@carpenters-mate/shared-types';
import { DEFAULT_PRICE_RATES, PriceRates } from '@carpenters-mate/pricing-engine';

// Dev: the API on this machine (see apps/api/.env PORT). The Android emulator
// reaches the host through 10.0.2.2; iOS simulator and web use localhost.
// A physical device needs EXPO_PUBLIC_API_URL=http://<your-LAN-IP>:3003.
// EAS builds get EXPO_PUBLIC_API_URL (the Railway URL) from the EAS
// environment named in eas.json; a release build without it has no API.
const DEV_HOST = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
const DEV_API_URL = `http://${DEV_HOST}:3003`;

const API_ROOT = process.env.EXPO_PUBLIC_API_URL?.trim() || (__DEV__ ? DEV_API_URL : '');
const API_BASE_URL = `${API_ROOT.replace(/\/$/, '')}/timber`;
const PRICING_URL = `${API_ROOT.replace(/\/$/, '')}/pricing`;

// The API rejects requests without the x-api-key header (apps/api/.env API_KEY).
const API_KEY = process.env.EXPO_PUBLIC_API_KEY;

interface StockRow extends TimberProduct {
  kind: string | null;
  thicknessMm: number | null;
  widthMm: number | null;
  lengthMm: number | null;
  source?: string;
  fetchedAt?: string | null;
  estimateBasis?: string | null;
}

export interface TimberProduct {
  id: number;
  category: string;
  type: string;
  size: string;
  price: number;
  priceUnit: string;
  productUrl: string;
  quickCode: string;
}

export interface TimberQuote {
  products: TimberProduct[];
  totalArea: number;
  totalPrice: number;
  unit: string;
}

export interface CategoryInfo {
  name: string;
  products: TimberProduct[];
  pricePerMm2: number;
}

class TimberApiService {
  private cache: Map<string, { data: any; timestamp: number }> = new Map();
  private cacheTimeout = 5 * 60 * 1000;

  private async fetchWithCache<T>(url: string): Promise<T> {
    const cached = this.cache.get(url);
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return cached.data;
    }

    if (!API_ROOT) {
      throw new Error('No API URL in this build: set EXPO_PUBLIC_API_URL for the EAS environment and rebuild');
    }
    const response = await fetch(url, { headers: API_KEY ? { 'x-api-key': API_KEY } : undefined });
    if (!response.ok) {
      throw new Error(`Failed to fetch timber data: ${response.statusText}`);
    }
    
    const data = await response.json();
    this.cache.set(url, { data, timestamp: Date.now() });
    return data;
  }

  async getCategories(): Promise<string[]> {
    try {
      const result = await this.fetchWithCache<{ success: boolean; data: string[] }>(
        `${API_BASE_URL}/categories`
      );
      return result.data || [];
    } catch (error) {
      console.warn('Timber API unavailable, using offline mode');
      return [];
    }
  }

  async getTimberByCategory(category: string): Promise<TimberProduct[]> {
    try {
      const result = await this.fetchWithCache<{ success: boolean; data: TimberProduct[] }>(
        `${API_BASE_URL}/${category}`
      );
      return result.data || [];
    } catch (error) {
      console.warn('Timber API unavailable, using offline mode');
      return [];
    }
  }

  /**
   * Buyable stock (PAR lengths / sheets with sizes) for one material. Rows
   * without sizes (old "From" prices, sample seed data) are left out.
   * Throws when the API can't be reached, so the UI can say so.
   */
  async getStock(category: string): Promise<StockItem[]> {
    const result = await this.fetchWithCache<{ success: boolean; data: StockRow[] }>(`${API_BASE_URL}/${category}`);
    return (result.data || [])
      .filter((r) => r.kind && r.lengthMm && r.widthMm && r.thicknessMm)
      .map((r) => ({
        id: r.quickCode ?? String(r.id),
        category: r.category,
        kind: r.kind as StockItem['kind'],
        name: r.type,
        nominal: r.size,
        thicknessMm: Number(r.thicknessMm),
        widthMm: Number(r.widthMm),
        lengthMm: Number(r.lengthMm),
        price: Number(r.price),
        source: r.source ?? 'stub',
        sourceUrl: r.productUrl,
        fetchedAt: r.fetchedAt ?? null,
        ...(r.estimateBasis ? { estimateBasis: r.estimateBasis } : {}),
      }));
  }

  /**
   * Species multipliers and glass rates from the API. Falls back to the
   * app's built-in copy when the API can't be reached or predates them.
   */
  async getPriceRates(): Promise<PriceRates> {
    try {
      const result = await this.fetchWithCache<{ success: boolean; data: PriceRates }>(`${PRICING_URL}/rates`);
      const data = result.data;
      if (!data?.species || !data?.glazing) return DEFAULT_PRICE_RATES;
      return { ...data, source: 'api' };
    } catch {
      return DEFAULT_PRICE_RATES;
    }
  }

  async getAllTimber(): Promise<TimberProduct[]> {
    try {
      const result = await this.fetchWithCache<{ success: boolean; data: TimberProduct[] }>(
        `${API_BASE_URL}`
      );
      return result.data || [];
    } catch (error) {
      console.warn('Timber API unavailable, using offline mode');
      return [];
    }
  }

  async getLastUpdated(): Promise<string | null> {
    try {
      const result = await this.fetchWithCache<{ success: boolean; data: { lastUpdated: string } }>(
        `${API_BASE_URL}/last-updated`
      );
      return result.data?.lastUpdated || null;
    } catch (error) {
      return null;
    }
  }

  matchTimberToCut(
    cutThickness: number,
    cuts: { length: number; width: number; qty: number }[],
    availableTimber: TimberProduct[]
  ): TimberProduct | null {
    const thicknessMm = cutThickness;
    
    const matchingTimber = availableTimber.filter(t => {
      const timberSize = t.size.toLowerCase();
      const thicknessMatch = timberSize.includes(thicknessMm.toString());
      return thicknessMatch;
    });

    if (matchingTimber.length === 0) {
      const closest = availableTimber.reduce((prev, curr) => {
        const currThickness = parseFloat(curr.size) || 0;
        const prevThickness = parseFloat(prev.size) || 0;
        const target = thicknessMm;
        
        const currDiff = Math.abs(currThickness - target);
        const prevDiff = Math.abs(prevThickness - target);
        
        return currDiff < prevDiff ? curr : prev;
      }, availableTimber[0]);
      
      return closest || null;
    }

    return matchingTimber[0];
  }

  calculateAreaNeeded(cuts: { length: number; width: number; qty: number }[]): number {
    return cuts.reduce((total, cut) => {
      const areaPerPiece = (cut.length * cut.width) / 1_000_000;
      return total + (areaPerPiece * cut.qty);
    }, 0);
  }

  calculateQuote(
    timberCuts: { thickness: number; length: number; width: number; qty: number }[],
    category: string
  ): TimberQuote | null {
    const availableTimber = this.getTimberByCategorySync(category);
    
    if (!availableTimber || availableTimber.length === 0) {
      return null;
    }

    const totalArea = this.calculateAreaNeeded(
      timberCuts.map(c => ({ length: c.length, width: c.width, qty: c.qty }))
    );

    let totalPrice = 0;
    const products: TimberProduct[] = [];

    const thicknessGroups = new Map<number, typeof timberCuts>();
    
    timberCuts.forEach(cut => {
      const existing = thicknessGroups.get(cut.thickness) || [];
      existing.push(cut);
      thicknessGroups.set(cut.thickness, existing);
    });

    thicknessGroups.forEach((cuts, thickness) => {
      const matchedTimber = this.matchTimberToCut(thickness, cuts, availableTimber);
      
      if (matchedTimber) {
        const areaForThisThickness = this.calculateAreaNeeded(
          cuts.map(c => ({ length: c.length, width: c.width, qty: c.qty }))
        );
        
        const pricePerMm2 = matchedTimber.price / 1_000_000;
        const estimatedPrice = areaForThisThickness * pricePerMm2;
        
        totalPrice += estimatedPrice;
        products.push(matchedTimber);
      }
    });

    return {
      products: [...new Map(products.map(p => [p.id, p])).values()],
      totalArea,
      totalPrice: Math.round(totalPrice * 100) / 100,
      unit: '£',
    };
  }

  private getTimberByCategorySync(category: string): TimberProduct[] {
    const cached = this.cache.get(API_BASE_URL);
    if (cached?.data?.data) {
      return cached.data.data.filter((t: TimberProduct) => t.category === category);
    }
    return [];
  }
}

export const timberApi = new TimberApiService();
