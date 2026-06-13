export type PartCategory = "sheet" | "solid" | "glass" | "hardware";
export type SheetMaterial = "mdf" | "plywood";
export type SolidMaterial = "redwood" | "whitewood";
export type TimberCategory = SheetMaterial | SolidMaterial;

export type WoodSpecies = "pine" | "oak" | "sapele" | "accoya";

export const woodSpeciesOptions: { value: WoodSpecies; label: string; density: number }[] = [
  { value: "pine", label: "Pine", density: 510 },
  { value: "oak", label: "Oak", density: 750 },
  { value: "sapele", label: "Sapele", density: 640 },
  { value: "accoya", label: "Accoya", density: 350 },
];

export interface TemplateInput {
  key: string;
  label: string;
  unit: string;
  default: number;
}

export interface TemplateSelect {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  default: string;
}

export interface CutPart {
  id: string;
  name: string;
  category: PartCategory;
  qty: number;
  length: number;
  width: number;
  thickness: number;
  notes?: string;
}

export interface GlassResult {
  height: number;
  width: number;
  thickness: number;
}

export interface WeightResult {
  topSashWeight: number;
  bottomSashWeight: number;
  totalWeight: number;
  counterweightPerSide: number;
}

export interface BaseTemplate {
  id: string;
  name: string;
  description: string;
  inputs: TemplateInput[];
  selects?: TemplateSelect[];
  defaults: Record<string, number>;
}

export interface BuildResult {
  templateId: string;
  inputs: Record<string, number>;
  selects: Record<string, string>;
  defaults: Record<string, number>;
  cutList: CutPart[];
  glass: GlassResult;
  weights: WeightResult;
}
