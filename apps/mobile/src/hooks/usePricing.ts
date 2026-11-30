import { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CutPart, StockItem } from '@carpenters-mate/shared-types';
import { DEFAULT_PRICE_RATES, estimateCost, estimateSpeciesStock, CostEstimate, PriceRates } from '@carpenters-mate/pricing-engine';
import { timberApi } from '../services/TimberApiService';

/** Materials the API has supplier prices for (Savoy Timber). */
export const PRICED_CATEGORIES = ['mdf', 'plywood', 'redwood', 'whitewood'];

/** Last prices loaded, so the cost and shopping list still work offline. */
const CACHE_KEY = '@carpentersmate/price-cache-v1';

interface PriceCache {
  stock: StockItem[];
  rates: PriceRates;
  savedAt: string;
}

interface StockState {
  stock: StockItem[];
  rates: PriceRates;
  isLoading: boolean;
  error: string | null;
  /** Set when offline and using the prices saved at this time (ISO). */
  offlineSince: string | null;
}

/**
 * Species the API estimates (oak, sapele, accoya from redwood). An older API
 * that doesn't serve them yet returns nothing, so estimate them here from
 * the base species with the same rates.
 */
export function withSpeciesEstimates(stock: StockItem[], rates: PriceRates): StockItem[] {
  const extra = rates.species
    .filter((r) => !stock.some((s) => s.category === r.species))
    .flatMap((r) => estimateSpeciesStock(stock, r));
  return [...stock, ...extra];
}

async function loadPrices(): Promise<PriceCache> {
  const [rates, ...supplier] = await Promise.all([timberApi.getPriceRates(), ...PRICED_CATEGORIES.map((c) => timberApi.getStock(c))]);
  // estimates are a bonus: never fail the whole load over one
  const estimated = await Promise.all(rates.species.map((r) => timberApi.getStock(r.species).catch(() => [] as StockItem[])));
  return { stock: withSpeciesEstimates([...supplier, ...estimated].flat(), rates), rates, savedAt: new Date().toISOString() };
}

/** Prices loaded this app session, shared by every screen and tab that prices a cut list. */
const SHARED_MAX_AGE_MS = 10 * 60 * 1000;
let shared: { promise: Promise<PriceCache>; value?: PriceCache; at: number } | null = null;

function sharedPrices(force: boolean): Promise<PriceCache> {
  if (force || !shared || Date.now() - shared.at > SHARED_MAX_AGE_MS) {
    const entry: NonNullable<typeof shared> = { promise: loadPrices(), at: Date.now() };
    entry.promise.then((v) => { entry.value = v; }, () => { if (shared === entry) shared = null; });
    shared = entry;
  }
  return shared.promise;
}

/** Prices already loaded this session (fresh), so a new tab can show them at once. */
function loadedPrices(): PriceCache | undefined {
  return shared && Date.now() - shared.at <= SHARED_MAX_AGE_MS ? shared.value : undefined;
}

async function readCache(): Promise<PriceCache | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as PriceCache) : null;
  } catch {
    return null;
  }
}

/**
 * Loads buyable stock and estimate rates from the API (once per session,
 * shared between screens, refreshed after 10 minutes), then prices the
 * cut list for the chosen sheet and solid materials (recomputed locally when
 * they change). Offline, it uses the last prices loaded, or failing that the
 * built-in glass rates with no timber prices.
 */
export function usePricing(cutList: CutPart[], sheetMaterial: string, solidMaterial: string) {
  const [state, setState] = useState<StockState>(() => {
    const loaded = loadedPrices();
    return loaded
      ? { stock: loaded.stock, rates: loaded.rates, isLoading: false, error: null, offlineSince: null }
      : { stock: [], rates: DEFAULT_PRICE_RATES, isLoading: true, error: null, offlineSince: null };
  });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (reloadKey === 0 && loadedPrices()) return;
    setState((s) => ({ ...s, isLoading: true, error: null }));
    sharedPrices(reloadKey > 0)
      .then((prices) => {
        if (cancelled) return;
        setState({ stock: prices.stock, rates: prices.rates, isLoading: false, error: null, offlineSince: null });
        AsyncStorage.setItem(CACHE_KEY, JSON.stringify(prices)).catch(() => undefined);
      })
      .catch(async (err: unknown) => {
        const message = err instanceof Error ? err.message : 'Could not load prices';
        const cache = await readCache();
        if (cancelled) return;
        setState({
          stock: cache?.stock ?? [],
          rates: cache?.rates ?? DEFAULT_PRICE_RATES,
          isLoading: false,
          error: message,
          offlineSince: cache?.savedAt ?? null,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const estimate: CostEstimate | null = useMemo(
    () => (state.isLoading ? null : estimateCost(cutList, state.stock, { sheetMaterial, solidMaterial, glazingRates: state.rates.glazing })),
    [cutList, state.stock, state.rates, state.isLoading, sheetMaterial, solidMaterial],
  );

  return {
    estimate,
    isLoading: state.isLoading,
    error: state.error,
    offlineSince: state.offlineSince,
    rates: state.rates,
    reload: () => setReloadKey((k) => k + 1),
  };
}
