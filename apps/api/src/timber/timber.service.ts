import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectEntityManager } from '@nestjs/typeorm';
import { Repository, Like, EntityManager } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Timber, TimberCategory } from './timber.entity';
import { ScraperOrchestrator } from '../scraper/scraper.orchestrator';
import { ScrapedProduct } from '../scraper/scraper.types';

const SCRAPE_URLS: { category: TimberCategory; url: string }[] = [
  { category: TimberCategory.MDF, url: 'https://www.savoytimber.com/sheets/sheet-materials/mdf.html' },
  { category: TimberCategory.PLYWOOD, url: 'https://www.savoytimber.com/sheets/sheet-materials/plywood.html' },
  { category: TimberCategory.REDWOOD, url: 'https://www.savoytimber.com/timber-and-sheets/planed-all-round-and-t-and-g/redwood.html' },
  { category: TimberCategory.WHITEWOOD, url: 'https://www.savoytimber.com/timber-and-sheets/planed-all-round-and-t-and-g/whitewood.html' },
];

@Injectable()
export class TimberService {
  private readonly logger = new Logger(TimberService.name);

  constructor(
    @InjectRepository(Timber)
    private readonly timberRepository: Repository<Timber>,
    @InjectEntityManager()
    private readonly entityManager: EntityManager,
    private readonly scraperOrchestrator: ScraperOrchestrator,
  ) {}

  async scrapeAllPages(): Promise<void> {
    this.logger.log('Starting daily timber scrape...');

    for (const { category, url } of SCRAPE_URLS) {
      try {
        this.logger.log(`Scraping ${category} from ${url}`);
        const products = await this.scraperOrchestrator.scrape(url);
        await this.saveTimberProducts(category, products);
        this.logger.log(`Saved ${products.length} products for ${category}`);
      } catch (error) {
        this.logger.error(`Failed to scrape ${category}: ${error.message}`);
      }
    }

    this.logger.log('Daily timber scrape completed');
  }

  private async saveTimberProducts(category: TimberCategory, products: ScrapedProduct[]): Promise<void> {
    await this.entityManager.transaction(async (manager) => {
      const existing = await manager.find(Timber, { where: { category } });
      const existingMap = new Map(existing.map(e => [e.quickCode, e]));
      const seenCodes = new Set<string>();

      for (const product of products) {
        seenCodes.add(product.quickCode);
        const entity = existingMap.get(product.quickCode) ?? manager.create(Timber);
        Object.assign(entity, { ...product, category, isAvailable: true });
        await manager.save(Timber, entity);
      }

      for (const [code, entity] of existingMap) {
        if (!seenCodes.has(code)) {
          await manager.save(Timber, { ...entity, isAvailable: false });
        }
      }
    });
  }

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async handleDailyScrape() {
    this.logger.log('Triggering scheduled daily timber scrape');
    await this.scrapeAllPages();
  }

  async findAll(category?: TimberCategory): Promise<Timber[]> {
    if (category) {
      return this.timberRepository.find({ where: { category } });
    }
    return this.timberRepository.find();
  }

  async findByCategory(category: TimberCategory): Promise<Timber[]> {
    return this.timberRepository.find({
      where: { category },
      order: { price: 'ASC' },
    });
  }

  async findByType(category: TimberCategory, type: string): Promise<Timber[]> {
    return this.timberRepository.find({
      where: {
        category,
        type: Like(`%${type}%`),
      },
    });
  }

  async findBySize(category: TimberCategory, size: string): Promise<Timber[]> {
    return this.timberRepository.find({
      where: {
        category,
        size: Like(`%${size}%`),
      },
    });
  }

  async findOne(id: number): Promise<Timber | null> {
    return this.timberRepository.findOne({ where: { id } });
  }

  async getLatestScrapeDate(): Promise<Date | null> {
    const latest = await this.timberRepository.findOne({
      where: {},
      order: { updatedAt: 'DESC' as const },
    });
    return latest?.updatedAt || null;
  }

  async getCategories(): Promise<string[]> {
    const result = await this.timberRepository
      .createQueryBuilder('timber')
      .select('DISTINCT timber.category', 'category')
      .getRawMany();
    return result.map((r) => r.category);
  }

  async getScrapeHealth(): Promise<{ status: 'ok' | 'stale' | 'error'; lastScrape: string | null; categoryCounts: Record<string, number>; nextScheduled: string }> {
    const latest = await this.getLatestScrapeDate();
    const categories = await this.getCategories();
    const categoryCounts: Record<string, number> = {};

    for (const cat of categories) {
      const count = await this.timberRepository.count({ where: { category: cat as any } });
      categoryCounts[cat] = count;
    }

    const now = new Date();
    const nextScrape = new Date(now);
    nextScrape.setHours(1, 0, 0, 0);
    if (nextScrape <= now) {
      nextScrape.setDate(nextScrape.getDate() + 1);
    }

    let status: 'ok' | 'stale' | 'error' = 'error';
    if (latest) {
      const hoursSince = (now.getTime() - latest.getTime()) / 3600000;
      status = hoursSince <= 25 ? 'ok' : 'stale';
    }

    return {
      status,
      lastScrape: latest?.toISOString() || null,
      categoryCounts,
      nextScheduled: nextScrape.toISOString(),
    };
  }
}
