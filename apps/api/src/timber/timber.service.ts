import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Timber, TimberCategory } from './timber.entity';
import { ScraperService } from '../scraper/scraper.service';
import {
  ESTIMATE_SOURCE,
  SpeciesRate,
  estimateBasis,
  speciesRate,
} from '@carpenters-mate/pricing-engine';

/** A row priced from another species (e.g. oak from redwood); not stored. */
export type EstimatedTimber = Omit<
  Timber,
  'category' | 'productUrl' | 'quickCode'
> & {
  category: string;
  productUrl: string | null;
  quickCode: string | null;
  estimateBasis: string;
};

@Injectable()
export class TimberService {
  private readonly logger = new Logger(TimberService.name);

  constructor(
    @InjectRepository(Timber)
    private readonly timberRepository: Repository<Timber>,
    private readonly scraperService: ScraperService,
  ) {}

  /** Fetch current supplier prices (see ScraperService). */
  async scrapeAllPages() {
    return this.scraperService.scrapeAllPages();
  }

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async handleDailyScrape() {
    this.logger.log('Triggering scheduled daily timber scrape');
    await this.scrapeAllPages();
  }

  async findAll(
    category?: TimberCategory,
  ): Promise<(Timber | EstimatedTimber)[]> {
    if (category && speciesRate(category)) {
      return this.findByCategory(category);
    }
    if (category) {
      return this.timberRepository.find({ where: { category } });
    }
    return this.timberRepository.find();
  }

  /**
   * Available stock in a category, cheapest first. Species no supplier lists
   * (oak, sapele, accoya) are estimated from the base species' rows.
   */
  async findByCategory(
    category: TimberCategory | string,
  ): Promise<(Timber | EstimatedTimber)[]> {
    const rate = speciesRate(category);
    if (rate) return this.estimateSpecies(rate);
    return this.timberRepository.find({
      where: { category: category as TimberCategory, isAvailable: true },
      order: { price: 'ASC' },
    });
  }

  /** Every available row of the base species, priced at base × multiplier. */
  async estimateSpecies(rate: SpeciesRate): Promise<EstimatedTimber[]> {
    const base = await this.timberRepository.find({
      where: { category: rate.base as TimberCategory, isAvailable: true },
      order: { price: 'ASC' },
    });
    const baseName = new RegExp(rate.base, 'i');
    return base
      .filter((row) => row.kind !== 'sheet')
      .map((row): EstimatedTimber => ({
        ...row,
        category: rate.species,
        type: baseName.test(row.type)
          ? row.type.replace(baseName, rate.label)
          : `${row.type} (${rate.label})`,
        price: Math.round(row.price * rate.multiplier * 100) / 100,
        source: ESTIMATE_SOURCE,
        productUrl: null,
        quickCode: row.quickCode ? `${rate.species}-${row.quickCode}` : null,
        estimateBasis: estimateBasis(rate),
      }));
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
      .getRawMany<{ category: string }>();
    return result.map((r) => r.category);
  }

  async getScrapeHealth(): Promise<{
    status: 'ok' | 'stale' | 'error';
    lastScrape: string | null;
    categoryCounts: Record<string, number>;
    nextScheduled: string;
  }> {
    const latest = await this.getLatestScrapeDate();
    const categories = await this.getCategories();
    const categoryCounts: Record<string, number> = {};

    for (const cat of categories) {
      const count = await this.timberRepository.count({
        where: { category: cat as TimberCategory },
      });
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
