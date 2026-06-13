import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Timber, TimberCategory } from '../timber/timber.entity';
import { ScrapedProduct } from './scraper.types';
import { ScraperOrchestrator } from './scraper.orchestrator';

const SCRAPE_URLS: { category: TimberCategory; url: string }[] = [
  {
    category: TimberCategory.MDF,
    url: 'https://www.savoytimber.com/sheets/sheet-materials/mdf.html',
  },
  {
    category: TimberCategory.PLYWOOD,
    url: 'https://www.savoytimber.com/sheets/sheet-materials/plywood.html',
  },
  {
    category: TimberCategory.REDWOOD,
    url: 'https://www.savoytimber.com/timber-and-sheets/planed-all-round-and-t-and-g/redwood.html',
  },
  {
    category: TimberCategory.WHITEWOOD,
    url: 'https://www.savoytimber.com/timber-and-sheets/planed-all-round-and-t-and-g/whitewood.html',
  },
];

@Injectable()
export class ScraperService {
  private readonly logger = new Logger(ScraperService.name);

  constructor(
    @InjectRepository(Timber)
    private readonly timberRepository: Repository<Timber>,
    private readonly orchestrator: ScraperOrchestrator,
  ) {}

  async scrapeAllPages(): Promise<void> {
    this.logger.log('Starting scrape run...');

    for (const { category, url } of SCRAPE_URLS) {
      try {
        const products = await this.orchestrator.scrape(url);
        await this.upsertProducts(category, products);
        this.logger.log(`Upserted ${products.length} products for ${category}`);
      } catch (error) {
        this.logger.error(`Failed to scrape ${category}: ${(error as Error).message}`);
      }
    }

    this.logger.log('Scrape run complete');
  }

  async upsertProducts(category: TimberCategory, products: ScrapedProduct[]): Promise<void> {
    const incomingCodes = new Set(products.filter((p) => p.quickCode).map((p) => p.quickCode));

    const existing = await this.timberRepository.find({ where: { category } });
    const toDeactivate = existing.filter(
      (e) => e.quickCode != null && !incomingCodes.has(e.quickCode),
    );

    if (toDeactivate.length > 0) {
      await this.timberRepository.save(toDeactivate.map((e) => ({ ...e, isAvailable: false })));
    }

    for (const product of products) {
      if (!product.quickCode) continue;

      const found = await this.timberRepository.findOne({
        where: { category, quickCode: product.quickCode },
      });

      if (found) {
        await this.timberRepository.save({
          ...found,
          type: product.type,
          size: product.size,
          price: product.price,
          priceUnit: product.priceUnit,
          productUrl: product.productUrl,
          isAvailable: true,
        });
      } else {
        await this.timberRepository.save(
          this.timberRepository.create({
            category,
            ...product,
            isAvailable: true,
          }),
        );
      }
    }
  }
}
