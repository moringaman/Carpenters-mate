import { Injectable, Logger } from '@nestjs/common';
import { CheerioScraper } from './cheerio.scraper';
import { PuppeteerScraper } from './puppeteer.scraper';
import { ScrapedProduct } from './scraper.types';

@Injectable()
export class ScraperOrchestrator {
  private readonly logger = new Logger(ScraperOrchestrator.name);

  constructor(
    private readonly cheerioScraper: CheerioScraper,
    private readonly puppeteerScraper: PuppeteerScraper,
  ) {}

  async scrape(url: string): Promise<ScrapedProduct[]> {
    this.logger.log(`Scraping ${url} with Cheerio...`);
    const cheerioResult = await this.cheerioScraper.scrape(url);

    if (cheerioResult.length === 0) {
      this.logger.warn(
        'Cheerio returned 0 products, falling back to Puppeteer',
      );
      const puppeteerResult = await this.puppeteerScraper.scrape(url);
      this.logger.log(
        `Scraper used: Puppeteer — ${puppeteerResult.length} products`,
      );
      return puppeteerResult;
    }

    this.logger.log(`Scraper used: Cheerio — ${cheerioResult.length} products`);
    return cheerioResult;
  }
}
