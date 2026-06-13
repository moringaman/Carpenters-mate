import { useState, useEffect, useCallback } from 'react';
import { timberApi, TimberProduct } from '../services/TimberApiService';
import { BuildResult } from '@carpenters-mate/shared-types';

interface PricingState {
  data: TimberProduct[] | null;
  isLoading: boolean;
  error: string | null;
}

export function usePricing(buildResult: BuildResult | null) {
  const [state, setState] = useState<PricingState>({ data: null, isLoading: false, error: null });

  const fetchPricing = useCallback(async () => {
    if (!buildResult) return;
    setState({ data: null, isLoading: true, error: null });
    try {
      const categories = [...new Set(buildResult.cutList.map(p => p.category))];
      const results = await Promise.all(
        categories
          .filter(c => c !== 'glass' && c !== 'hardware')
          .map(c => timberApi.getTimberByCategory(c))
      );
      setState({ data: results.flat(), isLoading: false, error: null });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load pricing';
      setState({ data: null, isLoading: false, error: message });
    }
  }, [buildResult]);

  useEffect(() => {
    fetchPricing();
  }, [fetchPricing]);

  return { ...state, refetch: fetchPricing };
}
