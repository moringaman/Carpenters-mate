import { load } from 'cheerio';
import { ScrapedProduct } from './scraper.types';

/**
 * Parsers for Savoy Timber pages. Category pages only show a "From £x" price
 * (the smallest piece), so real prices come from each product page, which
 * lists every length (PAR) or sheet size with its own price.
 */

export interface ListingItem {
  name: string;
  url: string;
  quickCode: string;
}

export function parseListing(html: string): ListingItem[] {
  const $ = load(html);
  const items: ListingItem[] = [];
  $('.col-xs-3.has-rrp').each((_, el) => {
    const link = $(el).find('.title a');
    const name = link.text().replace(/\s+/g, ' ').trim();
    const url = link.attr('href') || '';
    const quickCode = $(el)
      .find('.productid')
      .text()
      .replace('Quick Code:', '')
      .trim();
    if (name && url) items.push({ name, url, quickCode });
  });
  return items;
}

/** "75mm x 50mm (3inch x 2inch) PAR ..." -> { width: 75, thickness: 50 } */
export function parseNominalSection(
  title: string,
): { width: number; thickness: number } | null {
  const m = title.match(
    /(\d+(?:\.\d+)?)\s*(?:mm)?\s*x\s*(\d+(?:\.\d+)?)\s*mm/i,
  );
  if (!m) return null;
  const a = parseFloat(m[1]);
  const b = parseFloat(m[2]);
  return { width: Math.max(a, b), thickness: Math.min(a, b) };
}

/** "Finished size of 69mm x 44mm (approx)" -> { width: 69, thickness: 44 } */
export function parseFinishedSize(
  text: string,
): { width: number; thickness: number } | null {
  const m = text.match(
    /finished size[^0-9]{0,20}(\d+(?:\.\d+)?)\s*mm\s*x\s*(\d+(?:\.\d+)?)\s*mm/i,
  );
  if (!m) return null;
  const a = parseFloat(m[1]);
  const b = parseFloat(m[2]);
  return { width: Math.max(a, b), thickness: Math.min(a, b) };
}

/** Typical loss when sawn timber is planed all round, used when a page gives no finished size. */
const PLANING_LOSS_MM = 6;

/**
 * Parse a product page's grouped list of lengths / sheet sizes.
 * Solid: only PAR products; each row "2100mm 3 x 2 PAR Redwood" becomes a
 * length. Sheet: each row "MDF Board - 2440 x 1220 x 18mm" becomes a sheet.
 */
export function parseProductPage(
  html: string,
  kind: 'solid' | 'sheet',
  pageUrl: string,
  title: string,
): ScrapedProduct[] {
  const $ = load(html);
  const rows: { name: string; price: number; id: string }[] = [];
  $('.groupedlist li').each((_, el) => {
    const name = $(el)
      .find('.product-item-name')
      .first()
      .text()
      .replace(/\s+/g, ' ')
      .trim();
    const priceEl = $(el).find('[data-price-amount]').first();
    const price = parseFloat(priceEl.attr('data-price-amount') || '');
    const id =
      $(el).find('[data-product-id]').first().attr('data-product-id') || '';
    if (name && price > 0 && id) rows.push({ name, price, id });
  });

  const products: ScrapedProduct[] = [];

  if (kind === 'solid') {
    if (!/\bPAR\b|planed all ?round/i.test(title)) return [];
    const nominal = parseNominalSection(title);
    if (!nominal) return [];
    const description = $('.product.attribute.overview')
      .text()
      .replace(/\s+/g, ' ');
    const finished = parseFinishedSize(description) ?? {
      width: nominal.width - PLANING_LOSS_MM,
      thickness: nominal.thickness - PLANING_LOSS_MM,
    };
    for (const row of rows) {
      const len = row.name.match(/^(\d{3,5})\s*mm/i);
      if (!len) continue;
      products.push({
        type: row.name,
        size: `${nominal.width}x${nominal.thickness}`,
        price: row.price,
        priceUnit: 'per length',
        productUrl: pageUrl,
        quickCode: `savoy-${row.id}`,
        kind: 'solid',
        widthMm: finished.width,
        thicknessMm: finished.thickness,
        lengthMm: parseInt(len[1], 10),
      });
    }
  } else {
    for (const row of rows) {
      const m = row.name.match(
        /(\d{3,4})\s*x\s*(\d{3,4})\s*x\s*(\d+(?:\.\d+)?)\s*mm/i,
      );
      if (!m) continue;
      const [a, b, t] = [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])];
      products.push({
        type: row.name,
        size: `${t}mm`,
        price: row.price,
        priceUnit: 'per sheet',
        productUrl: pageUrl,
        quickCode: `savoy-${row.id}`,
        kind: 'sheet',
        lengthMm: Math.max(a, b),
        widthMm: Math.min(a, b),
        thicknessMm: t,
      });
    }
  }
  return products;
}
