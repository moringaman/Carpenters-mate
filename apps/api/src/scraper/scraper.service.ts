import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Timber, TimberCategory } from '../timber/timber.entity';
import { ScrapedProduct } from './scraper.types';
import { ScraperOrchestrator } from './scraper.orchestrator';
import { parseListing, parseProductPage } from './savoy.parser';
import axios from 'axios';

export const SCRAPE_SOURCES: {
  category: TimberCategory;
  kind: 'solid' | 'sheet';
  url: string;
}[] = [
  {
    category: TimberCategory.MDF,
    kind: 'sheet',
    url: 'https://www.savoytimber.com/sheets/sheet-materials/mdf.html',
  },
  {
    category: TimberCategory.PLYWOOD,
    kind: 'sheet',
    url: 'https://www.savoytimber.com/sheets/sheet-materials/plywood.html',
  },
  {
    category: TimberCategory.REDWOOD,
    kind: 'solid',
    url: 'https://www.savoytimber.com/timber-and-sheets/planed-all-round-and-t-and-g/redwood.html',
  },
  {
    category: TimberCategory.WHITEWOOD,
    kind: 'solid',
    url: 'https://www.savoytimber.com/timber-and-sheets/planed-all-round-and-t-and-g/whitewood.html',
  },
];

/** Pause between page requests, to be polite to the supplier's site. */
const REQUEST_DELAY_MS = 1500;
const USER_AGENT = 'Mozilla/5.0 (compatible; CarpentersMate price check)';

export interface ScrapeSummary {
  category: string;
  products: number;
  items: number;
}

@Injectable()
export class ScraperService {
  private readonly logger = new Logger(ScraperService.name);

  constructor(
    @InjectRepository(Timber)
    private readonly timberRepository: Repository<Timber>,
    private readonly orchestrator: ScraperOrchestrator,
  ) {}

  private async fetchPage(url: string): Promise<string> {
    await new Promise((r) => setTimeout(r, REQUEST_DELAY_MS));
    const res = await axios.get<string>(url, {
      timeout: 30000,
      headers: { 'User-Agent': USER_AGENT },
    });
    return res.data;
  }

  /**
   * Fetch current prices: each category page, then every product page on it
   * (one request at a time, with a pause between). Only lengths and sheet
   * sizes with a parsed size are stored; old rows in a category that weren't
   * seen (including stub seed rows) are marked unavailable.
   */
  async scrapeAllPages(): Promise<ScrapeSummary[]> {
    this.logger.log('Starting scrape run...');
    const summary: ScrapeSummary[] = [];

    for (const { category, kind, url } of SCRAPE_SOURCES) {
      try {
        let listing = parseListing(await this.fetchPage(url));
        if (listing.length === 0) {
          this.logger.warn(`No products parsed from ${url}; trying Puppeteer`);
          listing = (await this.orchestrator.scrape(url)).map((p) => ({
            name: p.type,
            url: p.productUrl,
            quickCode: p.quickCode,
          }));
        }

        const items: ScrapedProduct[] = [];
        for (const product of listing) {
          try {
            const html = await this.fetchPage(product.url);
            items.push(
              ...parseProductPage(html, kind, product.url, product.name),
            );
          } catch (error) {
            this.logger.error(
              `Failed to fetch ${product.url}: ${(error as Error).message}`,
            );
          }
        }

        if (items.length === 0) {
          this.logger.warn(
            `No priced items for ${category}; keeping existing rows`,
          );
        } else {
          await this.upsertProducts(category, items, {
            source: 'savoy',
            fetchedAt: new Date(),
          });
        }
        this.logger.log(
          `${category}: ${listing.length} products, ${items.length} priced lengths/sheets`,
        );
        summary.push({
          category,
          products: listing.length,
          items: items.length,
        });
      } catch (error) {
        this.logger.error(
          `Failed to scrape ${category}: ${(error as Error).message}`,
        );
        summary.push({ category, products: 0, items: 0 });
      }
    }

    this.logger.log('Scrape run complete');
    return summary;
  }

  async upsertProducts(
    category: TimberCategory,
    products: ScrapedProduct[],
    meta: { source: string; fetchedAt: Date } = {
      source: 'savoy',
      fetchedAt: new Date(),
    },
  ): Promise<void> {
    const incomingCodes = new Set(
      products.filter((p) => p.quickCode).map((p) => p.quickCode),
    );

    const existing = await this.timberRepository.find({ where: { category } });
    const toDeactivate = existing.filter(
      (e) => e.quickCode != null && !incomingCodes.has(e.quickCode),
    );

    if (toDeactivate.length > 0) {
      await this.timberRepository.save(
        toDeactivate.map((e) => ({ ...e, isAvailable: false })),
      );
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
          kind: product.kind ?? null,
          thicknessMm: product.thicknessMm ?? null,
          widthMm: product.widthMm ?? null,
          lengthMm: product.lengthMm ?? null,
          source: meta.source,
          fetchedAt: meta.fetchedAt,
          isAvailable: true,
        });
      } else {
        await this.timberRepository.save(
          this.timberRepository.create({
            category,
            ...product,
            source: meta.source,
            fetchedAt: meta.fetchedAt,
            isAvailable: true,
          }),
        );
      }
    }
  }
}
