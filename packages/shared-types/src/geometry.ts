import type { PartCategory } from "./materials";

export interface CutPart {
  id: string;
  name: string;
  category: PartCategory;
  qty: number;
  length: number;
  width: number;
  thickness: number;
  notes?: string;
  /** What to order, when size alone doesn't say it, e.g. a sealed unit build-up. */
  spec?: string;
}

export interface GlassResult {
  height: number;
  width: number;
  /** Overall thickness of the glass or sealed unit. */
  thickness: number;
  /** Order spec, e.g. "4-20-4 double-glazed sealed unit (28 mm)". */
  spec?: string;
  /** Panes per sash: one for each sash of a box sash. */
  panes?: number;
}

export interface WeightResult {
  topSashWeight: number;
  bottomSashWeight: number;
  totalWeight: number;
  counterweightPerSide: number;
}

export interface BuildResult {
  templateId: string;
  inputs: Record<string, number>;
  selects: Record<string, string>;
  defaults: Record<string, number>;
  cutList: CutPart[];
  /** Only templates with glazing (e.g. box sash) return glass. */
  glass?: GlassResult;
  /** Only templates with weighted sashes return weights. */
  weights?: WeightResult;
}
