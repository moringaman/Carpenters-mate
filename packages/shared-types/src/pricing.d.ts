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
//# sourceMappingURL=pricing.d.ts.map