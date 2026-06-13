

// Use localhost for iOS simulator, 10.0.2.2 for Android emulator, or your IP for physical device
const API_BASE_URL = __DEV__ 
  ? 'http://localhost:3000/timber' 
  : 'http://192.168.0.122:3000/timber';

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

    const response = await fetch(url);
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
