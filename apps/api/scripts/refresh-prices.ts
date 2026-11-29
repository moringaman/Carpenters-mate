/**
 * Fetch current timber and sheet prices from the supplier into the database
 * in DATABASE_URL. Run with `pnpm prices:refresh` from the repo root.
 *
 * One pass, one request at a time with a pause between, so it takes a minute
 * or two. The API also runs this every night at 1am.
 */
import '../src/load-env';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { ScraperService } from '../src/scraper/scraper.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'warn', 'error'] });
  try {
    const summary = await app.get(ScraperService).scrapeAllPages();
    console.log('\nPrices refreshed:');
    for (const s of summary) console.log(`  ${s.category.padEnd(10)} ${s.products} products, ${s.items} lengths/sheets`);
    if (summary.every((s) => s.items === 0)) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  Logger.error(err);
  process.exit(1);
});
