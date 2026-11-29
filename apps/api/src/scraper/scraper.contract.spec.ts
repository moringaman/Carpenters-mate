import axios from 'axios';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CheerioScraper } from './cheerio.scraper';
import { PuppeteerScraper } from './puppeteer.scraper';
import { ScraperOrchestrator } from './scraper.orchestrator';
import { ScraperService } from './scraper.service';
import { Timber, TimberCategory } from '../timber/timber.entity';

jest.mock('axios');
jest.mock('puppeteer');

const FIXTURE_HTML = `<!DOCTYPE html>
<html><body>
  <div class="col-xs-3 has-rrp">
    <div class="title"><a href="/product/redwood-44x44">Redwood PAR 44mm x 44mm 2.4m</a></div>
    <span data-price-amount="3.21"></span>
    <span class="productid">Quick Code: RW4444</span>
  </div>
</body></html>`;

const MOCK_PRODUCT = {
  type: 'Redwood PAR 44mm x 44mm 2.4m',
  size: '44mm',
  price: 3.21,
  priceUnit: '',
  productUrl: '/product/redwood-44x44',
  quickCode: 'RW4444',
};

describe('CheerioScraper', () => {
  let scraper: CheerioScraper;

  beforeEach(() => {
    scraper = new CheerioScraper();
    jest.clearAllMocks();
  });

  it('extracts products with correct shape', async () => {
    jest.mocked(axios.get).mockResolvedValue({ data: FIXTURE_HTML });

    const products = await scraper.scrape('https://example.com/redwood');

    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({
      type: expect.stringContaining('Redwood'),
      size: expect.stringMatching(/\d+mm/),
      price: 3.21,
      productUrl: '/product/redwood-44x44',
      quickCode: 'RW4444',
    });
    expect(products[0].price).toBeGreaterThan(0);
  });

  it('returns empty array when no matching elements', async () => {
    jest
      .mocked(axios.get)
      .mockResolvedValue({ data: '<html><body></body></html>' });

    const products = await scraper.scrape('https://example.com/empty');

    expect(products).toEqual([]);
  });
});

describe('ScraperOrchestrator', () => {
  let cheerioScraper: CheerioScraper;
  let puppeteerScraper: PuppeteerScraper;
  let orchestrator: ScraperOrchestrator;

  beforeEach(() => {
    cheerioScraper = new CheerioScraper();
    puppeteerScraper = new PuppeteerScraper();
    orchestrator = new ScraperOrchestrator(cheerioScraper, puppeteerScraper);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('falls back to Puppeteer when Cheerio returns 0 products', async () => {
    jest.spyOn(cheerioScraper, 'scrape').mockResolvedValue([]);
    const puppeteerSpy = jest
      .spyOn(puppeteerScraper, 'scrape')
      .mockResolvedValue([MOCK_PRODUCT]);

    const result = await orchestrator.scrape('https://example.com/redwood');

    expect(puppeteerSpy).toHaveBeenCalledWith('https://example.com/redwood');
    expect(result).toEqual([MOCK_PRODUCT]);
  });

  it('uses Cheerio without calling Puppeteer when Cheerio returns products', async () => {
    jest.spyOn(cheerioScraper, 'scrape').mockResolvedValue([MOCK_PRODUCT]);
    const puppeteerSpy = jest
      .spyOn(puppeteerScraper, 'scrape')
      .mockResolvedValue([]);

    const result = await orchestrator.scrape('https://example.com/redwood');

    expect(puppeteerSpy).not.toHaveBeenCalled();
    expect(result).toEqual([MOCK_PRODUCT]);
  });
});

describe('ScraperService — upsert and availability', () => {
  let module: TestingModule;
  let service: ScraperService;
  let repository: Repository<Timber>;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [Timber],
          synchronize: true,
        }),
        TypeOrmModule.forFeature([Timber]),
      ],
      providers: [
        ScraperService,
        {
          provide: ScraperOrchestrator,
          useValue: { scrape: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<ScraperService>(ScraperService);
    repository = module.get<Repository<Timber>>(getRepositoryToken(Timber));
  });

  afterEach(async () => {
    await module.close();
  });

  it('upsert by quickCode updates price without duplicating', async () => {
    await repository.save(
      repository.create({
        category: TimberCategory.REDWOOD,
        type: 'Redwood PAR 44mm x 44mm 2.4m',
        size: '44mm',
        price: 1.0,
        priceUnit: '',
        productUrl: '/product/redwood-44x44',
        quickCode: 'RW4444',
        isAvailable: true,
      }),
    );

    await service.upsertProducts(TimberCategory.REDWOOD, [
      {
        type: 'Redwood PAR 44mm x 44mm 2.4m',
        size: '44mm',
        price: 2.5,
        priceUnit: '',
        productUrl: '/product/redwood-44x44',
        quickCode: 'RW4444',
      },
    ]);

    const all = await repository.find({
      where: { category: TimberCategory.REDWOOD },
    });
    expect(all).toHaveLength(1);
    expect(Number(all[0].price)).toBe(2.5);
  });

  it('sets isAvailable to false for products absent from latest scrape', async () => {
    await repository.save([
      repository.create({
        category: TimberCategory.REDWOOD,
        type: 'Redwood PAR 44mm x 44mm',
        size: '44mm',
        price: 3.21,
        priceUnit: '',
        productUrl: '/product/redwood-44x44',
        quickCode: 'RW4444',
        isAvailable: true,
      }),
      repository.create({
        category: TimberCategory.REDWOOD,
        type: 'Redwood PAR 50mm x 50mm',
        size: '50mm',
        price: 4.5,
        priceUnit: '',
        productUrl: '/product/redwood-50x50',
        quickCode: 'RW5050',
        isAvailable: true,
      }),
    ]);

    await service.upsertProducts(TimberCategory.REDWOOD, [
      {
        type: 'Redwood PAR 44mm x 44mm',
        size: '44mm',
        price: 3.21,
        priceUnit: '',
        productUrl: '/product/redwood-44x44',
        quickCode: 'RW4444',
      },
    ]);

    const all = await repository.find({
      where: { category: TimberCategory.REDWOOD },
      order: { quickCode: 'ASC' },
    });

    const rw4444 = all.find((p) => p.quickCode === 'RW4444');
    const rw5050 = all.find((p) => p.quickCode === 'RW5050');

    expect(Boolean(rw4444?.isAvailable)).toBe(true);
    expect(Boolean(rw5050?.isAvailable)).toBe(false);
  });
});
