import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Timber } from '../timber/timber.entity';
import { CheerioScraper } from './cheerio.scraper';
import { PuppeteerScraper } from './puppeteer.scraper';
import { ScraperOrchestrator } from './scraper.orchestrator';
import { ScraperService } from './scraper.service';

@Module({
  imports: [TypeOrmModule.forFeature([Timber])],
  providers: [
    CheerioScraper,
    PuppeteerScraper,
    ScraperOrchestrator,
    ScraperService,
  ],
  exports: [ScraperService, ScraperOrchestrator],
})
export class ScraperModule {}
