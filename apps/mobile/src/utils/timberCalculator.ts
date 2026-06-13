import { CutPart, PartCategory, TimberCategory } from '../types';

export interface SheetRequirement {
  thickness: number;
  totalAreaMm2: number;
  totalAreaM2: number;
  parts: {
    name: string;
    length: number;
    width: number;
    qty: number;
    areaMm2: number;
  }[];
}

export interface SolidRequirement {
  thickness: number;
  width: number;
  totalLengthMm: number;
  totalLengthM: number;
  parts: {
    name: string;
    length: number;
    qty: number;
    linearMeters: number;
  }[];
}

export interface CostEstimate {
  sheetRequirements: SheetRequirement[];
  solidRequirements: SolidRequirement[];
  sheetTotalPrice: number;
  solidTotalPrice: number;
  totalPrice: number;
  currency: string;
  priceSource: 'api' | 'manual';
  notes: string[];
  sheetBreakdown: {
    thickness: number;
    sheetsNeeded: number;
    pricePerSheet: number;
    totalPrice: number;
    parts: {
      name: string;
      qty: number;
      areaM2: number;
      cost: number;
    }[];
  }[];
  solidBreakdown: {
    thickness: number;
    widthMm: number;
    totalMeters: number;
    pricePerMeter: number;
    totalPrice: number;
    parts: {
      name: string;
      qty: number;
      length: number;
      cost: number;
    }[];
  }[];
}

export type TimberMaterialCategory = 'mdf' | 'plywood' | 'redwood' | 'whitewood';

const categoryMapping: Record<string, TimberMaterialCategory> = {
  mdf: 'mdf',
  plywood: 'plywood',
  pine: 'redwood',
  redwood: 'redwood',
  whitewood: 'whitewood',
};

export function mapWoodSpeciesToTimberCategory(woodSpecies: string): TimberMaterialCategory {
  const category = categoryMapping[woodSpecies.toLowerCase()];
  return category || 'mdf';
}

export function getTimberCategoryLabel(category: TimberMaterialCategory): string {
  const labels: Record<TimberMaterialCategory, string> = {
    mdf: 'MDF',
    plywood: 'Plywood',
    redwood: 'Redwood (Softwood)',
    whitewood: 'Whitewood (White Pine)',
  };
  return labels[category] || category;
}

export function calculateTimberRequirements(cutList: CutPart[]): {
  sheets: SheetRequirement[];
  solids: SolidRequirement[];
} {
  const sheetParts = cutList.filter(part => part.category === 'sheet');
  const solidParts = cutList.filter(part => part.category === 'solid');

  const sheetGroups = new Map<number, CutPart[]>();
  sheetParts.forEach(part => {
    const existing = sheetGroups.get(part.thickness) || [];
    existing.push(part);
    sheetGroups.set(part.thickness, existing);
  });

  const sheets: SheetRequirement[] = [];
  sheetGroups.forEach((parts, thickness) => {
    const partsInfo = parts.map(part => ({
      name: part.name,
      length: part.length,
      width: part.width,
      qty: part.qty,
      areaMm2: (part.length * part.width) * part.qty,
    }));
    const totalAreaMm2 = partsInfo.reduce((sum, p) => sum + p.areaMm2, 0);
    sheets.push({
      thickness,
      totalAreaMm2,
      totalAreaM2: totalAreaMm2 / 1_000_000,
      parts: partsInfo,
    });
  });

  const solidGroups = new Map<string, CutPart[]>();
  solidParts.forEach(part => {
    const key = `${part.thickness}x${part.width}`;
    const existing = solidGroups.get(key) || [];
    existing.push(part);
    solidGroups.set(key, existing);
  });

  const solids: SolidRequirement[] = [];
  solidGroups.forEach((parts, key) => {
    const [thickness, width] = key.split('x').map(Number);
    const partsInfo = parts.map(part => ({
      name: part.name,
      length: part.length,
      qty: part.qty,
      linearMeters: (part.length * part.qty) / 1000,
    }));
    const totalLengthMm = partsInfo.reduce((sum, p) => sum + (p.length * p.qty), 0);
    solids.push({
      thickness,
      width,
      totalLengthMm,
      totalLengthM: totalLengthMm / 1000,
      parts: partsInfo,
    });
  });

  return { sheets, solids };
}

export function formatDimension(mm: number): string {
  if (mm >= 1000) {
    return `${(mm / 1000).toFixed(2)}m`;
  }
  return `${mm}mm`;
}

export function formatArea(mm2: number): string {
  const m2 = mm2 / 1_000_000;
  if (m2 >= 1) {
    return `${m2.toFixed(3)}m²`;
  }
  return `${(m2 * 10000).toFixed(1)}cm²`;
}

export function formatPrice(price: number): string {
  return `£${price.toFixed(2)}`;
}

const SHEET_AREA_M2 = (2440 * 1220) / 1_000_000;

export function calculateCostEstimate(
  cutList: CutPart[],
  sheetProducts: { size: string; price: number; type: string }[],
  solidProducts: { size: string; price: number; type: string }[]
): CostEstimate {
  const { sheets, solids } = calculateTimberRequirements(cutList);
  const notes: string[] = [];
  
  let sheetTotalPrice = 0;
  let solidTotalPrice = 0;

  const sheetBreakdown: CostEstimate['sheetBreakdown'] = [];
  sheets.forEach(req => {
    const thickness = req.thickness;
    
    const matchingProduct = sheetProducts.find(p => {
      const productThickness = parseInt(p.size.replace(/[^0-9]/g, ''), 10);
      if (!productThickness) return false;
      const diff = Math.abs(productThickness - thickness);
      return diff <= 10;
    });

    const partsWithCost = req.parts.map(part => {
      const partAreaM2 = part.areaMm2 / 1_000_000;
      let partCost = 0;
      if (matchingProduct && matchingProduct.price > 0) {
        partCost = partAreaM2 * (matchingProduct.price / SHEET_AREA_M2);
      }
      return {
        name: part.name,
        qty: part.qty,
        areaM2: partAreaM2,
        cost: Math.round(partCost * 100) / 100,
      };
    });

    let thicknessTotalPrice = 0;
    let sheetsNeeded = 0;
    
    if (matchingProduct && matchingProduct.price > 0) {
      sheetsNeeded = Math.ceil(req.totalAreaM2 / SHEET_AREA_M2);
      thicknessTotalPrice = sheetsNeeded * matchingProduct.price;
      sheetTotalPrice += thicknessTotalPrice;
      notes.push(`${thickness}mm: ${sheetsNeeded} sheet(s) @ £${matchingProduct.price.toFixed(2)} (matched ${matchingProduct.size})`);
    } else {
      notes.push(`No sheet price for ${thickness}mm`);
    }
    
    sheetBreakdown.push({
      thickness: req.thickness,
      sheetsNeeded,
      pricePerSheet: matchingProduct?.price || 0,
      totalPrice: Math.round(thicknessTotalPrice * 100) / 100,
      parts: partsWithCost,
    });
  });

  const solidBreakdown: CostEstimate['solidBreakdown'] = [];
  solids.forEach(req => {
    const matchingProduct = solidProducts.find(p => {
      return p.size.toLowerCase().includes(req.width.toString());
    });

    const partsWithCost = req.parts.map(part => {
      let partCost = 0;
      if (matchingProduct && matchingProduct.price > 0) {
        partCost = part.linearMeters * (matchingProduct.price / 3);
      }
      return {
        name: part.name,
        qty: part.qty,
        length: part.length,
        cost: Math.round(partCost * 100) / 100,
      };
    });

    let thicknessTotalPrice = 0;
    
    if (matchingProduct && matchingProduct.price > 0) {
      thicknessTotalPrice = req.totalLengthM * (matchingProduct.price / 3);
      solidTotalPrice += thicknessTotalPrice;
    }
    
    solidBreakdown.push({
      thickness: req.thickness,
      widthMm: req.width,
      totalMeters: req.totalLengthM,
      pricePerMeter: matchingProduct?.price ? matchingProduct.price / 3 : 0,
      totalPrice: Math.round(thicknessTotalPrice * 100) / 100,
      parts: partsWithCost,
    });
  });

  if (sheetProducts.length === 0 && solidProducts.length === 0) {
    notes.push('Using estimated prices - connect to timber API');
  }

  return {
    sheetRequirements: sheets,
    solidRequirements: solids,
    sheetTotalPrice: Math.round(sheetTotalPrice * 100) / 100,
    solidTotalPrice: Math.round(solidTotalPrice * 100) / 100,
    totalPrice: Math.round((sheetTotalPrice + solidTotalPrice) * 100) / 100,
    currency: '£',
    priceSource: sheetProducts.length > 0 || solidProducts.length > 0 ? 'api' : 'manual',
    notes,
    sheetBreakdown,
    solidBreakdown,
  };
}

export const defaultTimberPrices: Record<string, number> = {
  '6mm': 15.00,
  '9mm': 18.00,
  '12mm': 22.00,
  '18mm': 28.00,
  '25mm': 45.00,
  '32mm': 55.00,
};

export function getDefaultPrices(): Map<string, number> {
  const map = new Map<string, number>();
  Object.entries(defaultTimberPrices).forEach(([thickness, price]) => {
    map.set(thickness, price);
  });
  return map;
}
