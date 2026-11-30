import type { TemplateSelect } from '@carpenters-mate/shared-types';

/**
 * Glass a sash (or any glazed frame) can take: single glass, or a sealed
 * unit made of panes and spacer bars. UK build-ups are written pane-cavity-pane,
 * e.g. 4-20-4 is two 4 mm panes with a 20 mm spacer (28 mm overall).
 */
export interface GlazingSpec {
  value: string;
  label: string;
  /** Pane and cavity thicknesses, outside to inside, e.g. [4, 20, 4]. */
  buildUp: number[];
  /** How the glass is held: front putty, or a pinned timber glazing bead. */
  retention: 'putty' | 'bead';
  /**
   * Least rebate depth (how far the glass edge sits inside the timber, the sight
   * line). Sealed units need more so the spacer bar and edge seal are hidden.
   */
  minRebateDepth: number;
  /** Glazing bead or front putty thickness in front of the glass, mm. */
  frontCover: number;
  /** Total clearance (both edges together) the glass is cut under the rebate size. */
  minClearance: number;
}

/** Sealant or glazing tape behind a sealed unit, mm. */
export const BACK_BEDDING = 3;
/** Least timber left behind a sealed-unit rebate, mm. */
export const MIN_BACK_UPSTAND = 15;
/** UK finished thicknesses for sash stock, mm. */
export const SASH_STOCK = [44, 50, 57, 63, 68, 75, 80];

export const GLAZING: GlazingSpec[] = [
  { value: 'single', label: 'Single 4 mm', buildUp: [4], retention: 'putty', minRebateDepth: 0, frontCover: 6, minClearance: 0 },
  { value: 'slim-14', label: 'Slimline 14 (4-6-4)', buildUp: [4, 6, 4], retention: 'putty', minRebateDepth: 14, frontCover: 8, minClearance: 6 },
  { value: 'slim-18', label: 'Slimline 18 (4-10-4)', buildUp: [4, 10, 4], retention: 'putty', minRebateDepth: 14, frontCover: 8, minClearance: 6 },
  { value: 'dgu-20', label: 'Double 20 (4-12-4)', buildUp: [4, 12, 4], retention: 'bead', minRebateDepth: 16, frontCover: 12, minClearance: 6 },
  { value: 'dgu-24', label: 'Double 24 (4-16-4)', buildUp: [4, 16, 4], retention: 'bead', minRebateDepth: 16, frontCover: 12, minClearance: 6 },
  { value: 'dgu-28', label: 'Double 28 (4-20-4)', buildUp: [4, 20, 4], retention: 'bead', minRebateDepth: 16, frontCover: 12, minClearance: 6 },
  { value: 'triple-36', label: 'Triple 36 (4-12-4-12-4)', buildUp: [4, 12, 4, 12, 4], retention: 'bead', minRebateDepth: 18, frontCover: 12, minClearance: 6 },
  { value: 'triple-44', label: 'Triple 44 (4-16-4-16-4)', buildUp: [4, 16, 4, 16, 4], retention: 'bead', minRebateDepth: 18, frontCover: 12, minClearance: 6 },
];

export const DEFAULT_GLAZING = 'single';

export function glazingSpec(value?: string): GlazingSpec {
  return GLAZING.find((g) => g.value === value) ?? GLAZING.find((g) => g.value === DEFAULT_GLAZING)!;
}

/** True for a sealed unit (double or triple glazing). */
export const isSealedUnit = (g: GlazingSpec) => g.buildUp.length > 1;

/** Overall thickness of the glass or unit, mm. */
export const unitThickness = (g: GlazingSpec) => g.buildUp.reduce((s, n) => s + n, 0);

/** Thickness of glass alone (no cavities), for weight, mm. */
export const glassOnlyThickness = (g: GlazingSpec) => g.buildUp.filter((_, i) => i % 2 === 0).reduce((s, n) => s + n, 0);

/** Order spec, e.g. "4-20-4 sealed unit (28 mm)" or "4 mm float glass". */
export function glazingDescription(g: GlazingSpec): string {
  if (!isSealedUnit(g)) return `${g.buildUp[0]} mm float glass`;
  const kind = g.buildUp.length > 3 ? 'triple-glazed' : 'double-glazed';
  return `${g.buildUp.join('-')} ${kind} sealed unit (${unitThickness(g)} mm)`;
}

/**
 * Width of the glazing rebate across the member's thickness for a sealed unit:
 * front cover (bead or putty) + unit + back bedding. Single glass keeps the
 * traditional third-of-the-thickness rebate.
 */
export function sealedRebateWidth(g: GlazingSpec): number {
  return g.frontCover + unitThickness(g) + BACK_BEDDING;
}

/** Thinnest standard sash stock that leaves enough timber behind the rebate. */
export function minSashThickness(g: GlazingSpec): number {
  if (!isSealedUnit(g)) return 0;
  const need = sealedRebateWidth(g) + MIN_BACK_UPSTAND;
  return SASH_STOCK.find((s) => s >= need) ?? need;
}

export function glazingSelect(key = 'glazing', label = 'Glazing'): TemplateSelect {
  return { key, label, options: GLAZING.map(({ value, label }) => ({ value, label })), default: DEFAULT_GLAZING };
}

/** Panes across (cols) and down (rows) one sash; `marginal` adds narrow margin panes round a large centre. */
export interface SashGrid {
  cols: number;
  rows: number;
  marginal?: boolean;
}

export interface BarPattern {
  value: string;
  label: string;
  top: SashGrid;
  bottom: SashGrid;
}

const g = (cols: number, rows: number): SashGrid => ({ cols, rows });

/** Period glazing-bar patterns, written top sash over bottom sash. */
export const BAR_PATTERNS: BarPattern[] = [
  { value: '1-1', label: '1 over 1', top: g(1, 1), bottom: g(1, 1) },
  { value: '2-2', label: '2 over 2 (Victorian)', top: g(2, 1), bottom: g(2, 1) },
  { value: '4-4', label: '4 over 4', top: g(2, 2), bottom: g(2, 2) },
  { value: '6-6', label: '6 over 6 (Georgian)', top: g(3, 2), bottom: g(3, 2) },
  { value: '8-8', label: '8 over 8', top: g(4, 2), bottom: g(4, 2) },
  { value: '6-1', label: '6 over 1', top: g(3, 2), bottom: g(1, 1) },
  { value: '6-2', label: '6 over 2 (Edwardian)', top: g(3, 2), bottom: g(2, 1) },
  { value: 'marginal', label: 'Marginal (Regency)', top: { cols: 3, rows: 3, marginal: true }, bottom: { cols: 3, rows: 3, marginal: true } },
];

export const DEFAULT_BAR_PATTERN = '1-1';

export function barPattern(value?: string): BarPattern {
  return BAR_PATTERNS.find((p) => p.value === value) ?? BAR_PATTERNS.find((p) => p.value === DEFAULT_BAR_PATTERN)!;
}

export function barPatternSelect(key = 'pattern', label = 'Glazing Bars'): TemplateSelect {
  return { key, label, options: BAR_PATTERNS.map(({ value, label }) => ({ value, label })), default: DEFAULT_BAR_PATTERN };
}

/**
 * How bars are made for a glazing choice. Single glass and putty-fronted slimline
 * units are truly divided: rebated bars with a pane or small unit in each opening.
 * Beaded double and triple units are too thick for that, so the sash takes one
 * unit with spacer bars inside it, and timber astragal bars bonded to both faces.
 */
export const barConstruction = (gs: GlazingSpec): 'divided' | 'astragal' => (gs.retention === 'bead' ? 'astragal' : 'divided');

/** Narrowest true-divided bar that still covers a slimline unit's edge seal (12 mm each side + 6 mm fillet). */
export const minBarWidth = (gs: GlazingSpec): number => (isSealedUnit(gs) && barConstruction(gs) === 'divided' ? 30 : 0);

/** Fillet left between the two glazing rebates of a divided bar, mm. */
export const BAR_FILLET = 6;

/**
 * Sight sizes of the openings along one direction: `span` split into `n`
 * openings by `n - 1` bars of `bar` width. Marginal layouts keep the outer
 * two as narrow margins of `margin`.
 */
export function cellSizes(span: number, n: number, bar: number, margin?: number): number[] {
  if (n === 1) return [span];
  if (margin !== undefined && n === 3) return [margin, span - 2 * margin - 2 * bar, margin];
  const c = (span - (n - 1) * bar) / n;
  return Array.from({ length: n }, () => c);
}
