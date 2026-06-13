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
export interface BuildResult {
    templateId: string;
    inputs: Record<string, number>;
    selects: Record<string, string>;
    defaults: Record<string, number>;
    cutList: CutPart[];
    glass: GlassResult;
    weights: WeightResult;
}
//# sourceMappingURL=geometry.d.ts.map