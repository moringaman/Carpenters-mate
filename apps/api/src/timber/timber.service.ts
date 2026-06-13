import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import puppeteer, { Browser, Page } from 'puppeteer';
import { Timber, TimberCategory } from './timber.entity';

interface ScrapedProduct {
  type: string;
  size: string;
  price: number;
  priceUnit: string;
  productUrl: string;
  quickCode: string;
}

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
  ) {}

  async scrapeAllPages(): Promise<void> {
    this.logger.log('Starting daily timber scrape...');
    
    for (const { category, url } of SCRAPE_URLS) {
      try {
        this.logger.log(`Scraping ${category} from ${url}`);
        const products = await this.scrapePage(url);
        await this.saveTimberProducts(category, products);
        this.logger.log(`Scraped ${products.length} products for ${category}`);
      } catch (error) {
        this.logger.error(`Failed to scrape ${category}: ${error.message}`);
      }
    }

    this.logger.log('Daily timber scrape completed');
  }

  private async scrapePage(url: string): Promise<ScrapedProduct[]> {
    const products: ScrapedProduct[] = [];

    try {
      const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      const page = await browser.newPage();
      await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });

      const data = await page.evaluate(() => {
        const items: any[] = [];
        const elements = document.querySelectorAll('.col-xs-3.has-rrp');
        
        elements.forEach((el) => {
          const nameEl = el.querySelector('.title a') as HTMLAnchorElement | null;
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
          
          items.push({ type: name, size, price, priceUnit, productUrl, quickCode });
        });
        
        return items;
      });

      products.push(...data);
      await browser.close();
      
      this.logger.log(`Extracted ${products.length} products`);
    } catch (error) {
      this.logger.error(`Error scraping page ${url}: ${error.message}`);
    }

    return products;
  }

  private async saveTimberProducts(category: TimberCategory, products: ScrapedProduct[]): Promise<void> {
    await this.timberRepository.delete({ category });

    const timberEntities = products.map((product) => {
      const entity = new Timber();
      entity.category = category;
      entity.type = product.type;
      entity.size = product.size;
      entity.price = product.price;
      entity.priceUnit = product.priceUnit;
      entity.productUrl = product.productUrl;
      entity.quickCode = product.quickCode;
      entity.isAvailable = true;
      return entity;
    });

    await this.timberRepository.save(timberEntities);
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
      order: { updatedAt: 'DESC' },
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
}
