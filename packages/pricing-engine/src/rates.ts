import type { CutPart, StockItem } from '@carpenters-mate/shared-types';
import { round2 } from './packing';

/**
 * Estimated prices for things no supplier price list covers yet: hardwood
 * species (derived from the redwood PAR prices we do scrape) and glass.
 * The API serves these rates (GET /pricing/rates) so they can be tuned
 * without an app release; the app keeps this copy as its offline fallback.
 */

/** A species priced as a multiple of a base species' PAR price, same section and length. */
export interface SpeciesRate {
  species: string;
  label: string;
  /** Category whose prices are scaled, e.g. "redwood". */
  base: string;
  multiplier: number;
  note: string;
}

/** Glass or a sealed unit, made to size, priced by area with a minimum charge per pane. */
export interface GlazingRate {
  /** Glazing option value from the geometry engine, e.g. "dgu-24". */
  value: string;
  label: string;
  /** Build-up as written in the order spec, e.g. "4-16-4" ("4" for single glass). */
  buildUp: string;
  /** GBP inc. VAT per m² of pane or unit. */
  perM2: number;
  /** GBP inc. VAT: least charged for one pane or unit, however small. */
  minPerPane: number;
  /** GBP inc. VAT added per sealed unit with spacer (Georgian) bars inside it. */
  barsPerUnit?: number;
}

export interface PriceRates {
  species: SpeciesRate[];
  glazing: GlazingRate[];
  /** When these rates were last reviewed (ISO date). */
  reviewed: string;
  /** "api" when served by the API, "built-in" for the app's bundled copy. */
  source: 'api' | 'built-in';
}

/** `source` on stock and cost lines priced from these rates. */
export const ESTIMATE_SOURCE = 'estimate';

/**
 * Typical UK merchant prices for planed (PAR) joinery timber, late 2026, as a
 * multiple of redwood (Scots pine) in the same section. Hardwood is often
 * machined to order, so real quotes vary more than softwood prices.
 *   European oak, prime/QS kiln dried: ~£2,800-3,600/m³ planed vs redwood ~£900.
 *   Sapele: ~£2,100-2,600/m³ planed.
 *   Accoya (acetylated radiata pine): ~£3,400-4,200/m³ planed.
 */
export const SPECIES_RATES: SpeciesRate[] = [
  { species: 'oak', label: 'Oak', base: 'redwood', multiplier: 3.5, note: 'European oak, kiln dried, planed' },
  { species: 'sapele', label: 'Sapele', base: 'redwood', multiplier: 2.6, note: 'Sapele, kiln dried, planed' },
  { species: 'accoya', label: 'Accoya', base: 'redwood', multiplier: 4.2, note: 'Accoya, planed' },
];

/**
 * Typical UK prices for glass and sealed units made to measure, supply only,
 * inc. VAT, late 2026. Units are argon filled with a soft-coat low-E pane and
 * warm-edge spacer; slimline (heritage) units are krypton filled, so cost more
 * per m² than standard units. Small panes hit the minimum charge. Spacer
 * bars (Georgian bars inside a unit, behind astragals) add a fixed sum per unit.
 */
export const GLAZING_RATES: GlazingRate[] = [
  { value: 'single', label: 'Single 4 mm float', buildUp: '4', perM2: 40, minPerPane: 15 },
  { value: 'slim-14', label: 'Slimline 14 (4-6-4)', buildUp: '4-6-4', perM2: 190, minPerPane: 70, barsPerUnit: 20 },
  { value: 'slim-18', label: 'Slimline 18 (4-10-4)', buildUp: '4-10-4', perM2: 175, minPerPane: 65, barsPerUnit: 20 },
  { value: 'dgu-20', label: 'Double 20 (4-12-4)', buildUp: '4-12-4', perM2: 75, minPerPane: 35, barsPerUnit: 20 },
  { value: 'dgu-24', label: 'Double 24 (4-16-4)', buildUp: '4-16-4', perM2: 80, minPerPane: 35, barsPerUnit: 20 },
  { value: 'dgu-28', label: 'Double 28 (4-20-4)', buildUp: '4-20-4', perM2: 85, minPerPane: 38, barsPerUnit: 20 },
  { value: 'triple-36', label: 'Triple 36 (4-12-4-12-4)', buildUp: '4-12-4-12-4', perM2: 135, minPerPane: 60, barsPerUnit: 20 },
  { value: 'triple-44', label: 'Triple 44 (4-16-4-16-4)', buildUp: '4-16-4-16-4', perM2: 145, minPerPane: 65, barsPerUnit: 20 },
];

export const DEFAULT_PRICE_RATES: PriceRates = {
  species: SPECIES_RATES,
  glazing: GLAZING_RATES,
  reviewed: '2026-11-30',
  source: 'built-in',
};

export function speciesRate(species: string, rates: SpeciesRate[] = SPECIES_RATES): SpeciesRate | null {
  return rates.find((r) => r.species === species) ?? null;
}

/** "3.5 × redwood" */
export const estimateBasis = (rate: SpeciesRate) => `${rate.multiplier} × ${rate.base}`;

/**
 * Estimated stock for a species: every solid length of the base species, same
 * sizes, at base price × multiplier. Sheets are left out.
 */
export function estimateSpeciesStock(base: StockItem[], rate: SpeciesRate): StockItem[] {
  const baseName = new RegExp(rate.base, 'i');
  return base
    .filter((s) => s.kind === 'solid' && s.category === rate.base)
    .map((s): StockItem => ({
      ...s,
      id: `${rate.species}-${s.id}`,
      category: rate.species,
      name: baseName.test(s.name) ? s.name.replace(baseName, rate.label) : `${s.name} (${rate.label})`,
      price: round2(s.price * rate.multiplier),
      source: ESTIMATE_SOURCE,
      sourceUrl: null,
      estimateBasis: estimateBasis(rate),
    }));
}

/**
 * The rate for a glass cut-list line, from the build-up at the start of its
 * spec ("4-20-4 double-glazed sealed unit (28 mm)", "4 mm float glass").
 * Without a spec, plain glass up to 6 mm is taken as single glazing.
 */
export function glazingRateFor(part: Pick<CutPart, 'spec' | 'thickness'>, rates: GlazingRate[] = GLAZING_RATES): GlazingRate | null {
  const m = part.spec ? /^\s*(\d+(?:-\d+)*)\b/.exec(part.spec) : null;
  const buildUp = m ? m[1] : part.thickness <= 6 ? '4' : null;
  return rates.find((r) => r.buildUp === buildUp) ?? null;
}

/** True when a glass line's spec asks for spacer bars inside the unit. */
export const hasSpacerBars = (spec?: string) => !!spec && /spacer bars/i.test(spec);

/** Price of one pane or unit, length x width in mm, plus spacer bars if it has them. */
export function panePrice(lengthMm: number, widthMm: number, rate: GlazingRate, spacerBars = false): number {
  const glass = Math.max(rate.minPerPane, ((lengthMm * widthMm) / 1e6) * rate.perM2);
  return round2(glass + (spacerBars ? rate.barsPerUnit ?? 0 : 0));
}
