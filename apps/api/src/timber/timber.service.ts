import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Timber, TimberCategory } from './timber.entity';
import { ScraperService } from '../scraper/scraper.service';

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

  async findAll(category?: TimberCategory): Promise<Timber[]> {
    if (category) {
      return this.timberRepository.find({ where: { category } });
    }
    return this.timberRepository.find();
  }

  async findByCategory(category: TimberCategory): Promise<Timber[]> {
    return this.timberRepository.find({
      where: { category, isAvailable: true },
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
