import type { TimberCategory } from "./materials";

export interface TimberPrice {
  id: number;
  category: TimberCategory;
  type: string;
  size: string;
  price: number;
  priceUnit: string | null;
  productUrl: string | null;
  quickCode: string | null;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** How a supplier sells a stock item. */
export type StockKind = "solid" | "sheet";

/**
 * One thing you can buy: a PAR length of a given section, or a sheet of a
 * given size and thickness. Sizes are finished (actual) sizes in mm.
 */
export interface StockItem {
  /** Supplier's id for this exact item (e.g. one length of one section). */
  id: string;
  /** Material: redwood, whitewood, mdf, plywood, ... */
  category: string;
  kind: StockKind;
  name: string;
  /** Size as the supplier names it, e.g. "75x50" (solid) or "18mm" (sheet). */
  nominal: string;
  thicknessMm: number;
  widthMm: number;
  lengthMm: number;
  /** Price in GBP for one piece / sheet, as listed (inc. VAT). */
  price: number;
  /** "savoy" for scraped prices, "stub" for sample seed data, "estimate" for a price derived from another species. */
  source: string;
  /** How an estimated price was worked out, e.g. "3.5 × redwood". Only on source "estimate". */
  estimateBasis?: string | null;
  sourceUrl?: string | null;
  /** ISO timestamp of when the price was fetched. */
  fetchedAt?: string | null;
}
