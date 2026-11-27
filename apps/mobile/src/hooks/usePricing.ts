import { useEffect, useMemo, useState } from 'react';
import type { CutPart, StockItem } from '@carpenters-mate/shared-types';
import { estimateCost, CostEstimate } from '@carpenters-mate/pricing-engine';
import { timberApi } from '../services/TimberApiService';

/** Materials the API has prices for (Savoy Timber). */
export const PRICED_CATEGORIES = ['mdf', 'plywood', 'redwood', 'whitewood'];

interface StockState {
  stock: StockItem[];
  isLoading: boolean;
  error: string | null;
}

/**
 * Loads buyable stock from the API once, then prices the cut list for the
 * chosen sheet and solid materials (recomputed locally when they change).
 */
export function usePricing(cutList: CutPart[], sheetMaterial: string, solidMaterial: string) {
  const [state, setState] = useState<StockState>({ stock: [], isLoading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, isLoading: true, error: null }));
    Promise.all(PRICED_CATEGORIES.map((c) => timberApi.getStock(c)))
      .then((lists) => !cancelled && setState({ stock: lists.flat(), isLoading: false, error: null }))
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Could not load prices';
        setState({ stock: [], isLoading: false, error: message });
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const estimate: CostEstimate | null = useMemo(
    () => (state.isLoading ? null : estimateCost(cutList, state.stock, { sheetMaterial, solidMaterial })),
    [cutList, state.stock, state.isLoading, sheetMaterial, solidMaterial],
  );

  return { estimate, isLoading: state.isLoading, error: state.error, reload: () => setReloadKey((k) => k + 1) };
}
