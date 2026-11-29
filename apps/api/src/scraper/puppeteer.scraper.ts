import { Injectable, Logger } from '@nestjs/common';
import puppeteer from 'puppeteer';
import { ScrapedProduct } from './scraper.types';

@Injectable()
export class PuppeteerScraper {
  private readonly logger = new Logger(PuppeteerScraper.name);

  async scrape(url: string): Promise<ScrapedProduct[]> {
    const products: ScrapedProduct[] = [];

    try {
      const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      const page = await browser.newPage();
      await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });

      const data = await page.evaluate(() => {
        const items: ScrapedProduct[] = [];
        const elements = document.querySelectorAll('.col-xs-3.has-rrp');

        elements.forEach((el) => {
          const nameEl = el.querySelector<HTMLAnchorElement>('.title a');
          const name = nameEl?.textContent?.trim() || '';

          if (!name) return;

          const productUrl = nameEl?.href || '';

          const priceEl = el.querySelector('[data-price-amount]');
          const priceAmount = priceEl?.getAttribute('data-price-amount');
          const price = priceAmount ? parseFloat(priceAmount) : 0;

          if (price === 0) return;

          const priceUnit = '';

          const quickCodeEl = el.querySelector('.productid');
          let quickCode = quickCodeEl?.textContent?.trim() || '';
          quickCode = quickCode.replace('Quick Code:', '').trim();

          const sizeMatch = name.match(/(\d+(?:\.\d+)?\s*mm)/i);
          const size = sizeMatch ? sizeMatch[1] : 'Standard';

          items.push({
            type: name,
            size,
            price,
            priceUnit,
            productUrl,
            quickCode,
          });
        });

        return items;
      });

      products.push(...data);
      await browser.close();

      this.logger.log(
        `[PuppeteerScraper] Extracted ${products.length} products from ${url}`,
      );
    } catch (error) {
      this.logger.error(
        `[PuppeteerScraper] Error scraping ${url}: ${(error as Error).message}`,
      );
    }

    return products;
  }
}
