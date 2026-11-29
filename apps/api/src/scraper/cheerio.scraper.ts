import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { load } from 'cheerio';
import { ScrapedProduct } from './scraper.types';

@Injectable()
export class CheerioScraper {
  private readonly logger = new Logger(CheerioScraper.name);

  async scrape(url: string): Promise<ScrapedProduct[]> {
    const products: ScrapedProduct[] = [];

    try {
      const response = await axios.get<string>(url, { timeout: 30000 });
      const $ = load(response.data);

      $('.col-xs-3.has-rrp').each((_, el) => {
        const nameEl = $(el).find('.title a');
        const name = nameEl.text().trim();

        if (!name) return;

        const productUrl = nameEl.attr('href') || '';

        const priceEl = $(el).find('[data-price-amount]');
        const priceAmount = priceEl.attr('data-price-amount');
        const price = priceAmount ? parseFloat(priceAmount) : 0;

        if (price === 0) return;

        const priceUnit = '';

        let quickCode = $(el).find('.productid').text().trim();
        quickCode = quickCode.replace('Quick Code:', '').trim();

        const sizeMatch = name.match(/(\d+(?:\.\d+)?\s*mm)/i);
        const size = sizeMatch ? sizeMatch[1] : 'Standard';

        products.push({
          type: name,
          size,
          price,
          priceUnit,
          productUrl,
          quickCode,
        });
      });

      this.logger.log(
        `[CheerioScraper] Extracted ${products.length} products from ${url}`,
      );
    } catch (error) {
      this.logger.error(
        `[CheerioScraper] Error scraping ${url}: ${(error as Error).message}`,
      );
    }

    return products;
  }
}
