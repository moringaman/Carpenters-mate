export interface ScrapedProduct {
  type: string;
  size: string;
  price: number;
  priceUnit: string;
  productUrl: string;
  quickCode: string;
  /** Set for priced stock items parsed from a product page. */
  kind?: 'solid' | 'sheet';
  thicknessMm?: number;
  widthMm?: number;
  lengthMm?: number;
}
