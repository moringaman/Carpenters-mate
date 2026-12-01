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
  /** Total panes or units to order. */
  panes?: number;
  /** Every pane size, when there is more than one (glazing bars). height/width/qty as in the cut list. */
  sizes?: { name: string; qty: number; height: number; width: number }[];
  /** Glass is cut this much smaller than its opening, in total each way (mm). */
  clearance?: number;
  /** The glazing rebate: `depth` into the edge of the frame members, `width` across the sash thickness (mm). */
  rebate?: { depth: number; width: number };
  /** Rebate-to-rebate size of each opening the glass sits in (height × width, mm), one line per pane size. */
  openings?: { name: string; qty: number; height: number; width: number }[];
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
