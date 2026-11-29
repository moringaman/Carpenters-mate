import './src/load-env';
import { DataSource } from 'typeorm';
import { Timber, TimberCategory } from './src/timber/timber.entity';
import { databaseSsl } from './src/config/database';

// Seeds the database in DATABASE_URL (see apps/api/.env) with a SAMPLE price
// list (source 'stub': listing "From" prices with no sizes, so the app can't
// cost with them). Run `pnpm prices:refresh` for real supplier prices; that
// marks these rows unavailable. Safe to re-run:
// products already present (same quickCode) are left alone.
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set (copy apps/api/.env.example to apps/api/.env)');
  process.exit(1);
}

const dataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  ssl: databaseSsl(),
  entities: [Timber],
  synchronize: true,
});

const stubbedData: { category: TimberCategory; type: string; size: string; price: number; quickCode: string }[] = [
  { category: TimberCategory.MDF, type: '6mm MDF Board', size: '6mm', price: 2.06, quickCode: '28897' },
  { category: TimberCategory.MDF, type: '9mm MDF Board', size: '9mm', price: 2.66, quickCode: '28898' },
  { category: TimberCategory.MDF, type: '12mm MDF Board', size: '12mm', price: 3.37, quickCode: '28899' },
  { category: TimberCategory.MDF, type: '18mm MDF Board', size: '18mm', price: 4.49, quickCode: '28900' },
  { category: TimberCategory.MDF, type: '25mm MDF Board', size: '25mm', price: 7.59, quickCode: '28901' },
  { category: TimberCategory.MDF, type: 'American White Oak Veneered MDF Sheets', size: '18mm', price: 70.47, quickCode: '28922' },
  { category: TimberCategory.MDF, type: 'MDF Shaker Wall Panelling Kit 1200mm x 90mm x 6mm', size: '6mm', price: 16.25, quickCode: '21259' },

  { category: TimberCategory.PLYWOOD, type: '4mm Hardwood Plywood Sheets', size: '4mm', price: 1.77, quickCode: '28890' },
  { category: TimberCategory.PLYWOOD, type: '6mm Hardwood Plywood Sheets', size: '6mm', price: 2.18, quickCode: '28891' },
  { category: TimberCategory.PLYWOOD, type: '9mm Hardwood Plywood Sheets', size: '9mm', price: 3.02, quickCode: '28892' },
  { category: TimberCategory.PLYWOOD, type: '12mm Hardwood Plywood Sheets', size: '12mm', price: 3.92, quickCode: '28893' },
  { category: TimberCategory.PLYWOOD, type: '15mm Hardwood Plywood Sheets', size: '15mm', price: 5.03, quickCode: '28894' },
  { category: TimberCategory.PLYWOOD, type: '18mm Hardwood Plywood Sheets', size: '18mm', price: 5.66, quickCode: '28895' },
  { category: TimberCategory.PLYWOOD, type: '25mm Hardwood Plywood Sheets', size: '25mm', price: 8.18, quickCode: '28896' },

  { category: TimberCategory.REDWOOD, type: '38mm x 38mm PAR Redwood', size: '38x38mm', price: 3.21, quickCode: '27140' },
  { category: TimberCategory.REDWOOD, type: '50mm x 16mm PAR Redwood', size: '50x16mm', price: 2.33, quickCode: '27145' },
  { category: TimberCategory.REDWOOD, type: '25mm x 25mm PAR Redwood', size: '25x25mm', price: 2.18, quickCode: '3760' },
  { category: TimberCategory.REDWOOD, type: '50mm x 38mm PAR Redwood', size: '50x38mm', price: 4.22, quickCode: '3798' },
  { category: TimberCategory.REDWOOD, type: '75mm x 50mm PAR Redwood', size: '75x50mm', price: 6.59, quickCode: '3841' },
  { category: TimberCategory.REDWOOD, type: '75mm x 75mm PAR Redwood', size: '75x75mm', price: 11.18, quickCode: '3877' },
  { category: TimberCategory.REDWOOD, type: '150mm x 25mm PAR Redwood', size: '150x25mm', price: 7.22, quickCode: '3977' },
  { category: TimberCategory.REDWOOD, type: '100mm x 38mm PAR Redwood', size: '100x38mm', price: 7.23, quickCode: '3905' },
  { category: TimberCategory.REDWOOD, type: '150mm x 38mm PAR Redwood', size: '150x38mm', price: 11.09, quickCode: '13311' },
  { category: TimberCategory.REDWOOD, type: '100mm x 50mm PAR Redwood', size: '100x50mm', price: 8.78, quickCode: '3921' },
  { category: TimberCategory.REDWOOD, type: '150mm x 50mm PAR Redwood', size: '150x50mm', price: 13.65, quickCode: '3986' },
  { category: TimberCategory.REDWOOD, type: '225mm x 50mm PAR Redwood', size: '225x50mm', price: 21.88, quickCode: '4037' },
  { category: TimberCategory.REDWOOD, type: 'Redwood Timber Cladding 10 pack (94mm x 9mm)', size: '94x9mm', price: 31.70, quickCode: '21408' },
  { category: TimberCategory.REDWOOD, type: '100mm x 75mm PAR Redwood', size: '100x75mm', price: 14.90, quickCode: '3932' },
  { category: TimberCategory.REDWOOD, type: '100mm x 100mm PAR Redwood', size: '100x100mm', price: 24.26, quickCode: '3941' },

  { category: TimberCategory.WHITEWOOD, type: 'CLS Timber 90mm x 38mm', size: '90x38mm', price: 5.10, quickCode: '23069' },
  { category: TimberCategory.WHITEWOOD, type: '70mm x 43mm SCANT Whitewood', size: '70x43mm', price: 3.99, quickCode: '6405' },
  { category: TimberCategory.WHITEWOOD, type: 'CLS Timber 63mm x 38mm', size: '63x38mm', price: 3.57, quickCode: '13614' },
  { category: TimberCategory.WHITEWOOD, type: '50mm x 25mm PAR Whitewood', size: '50x25mm', price: 2.34, quickCode: '3781' },
  { category: TimberCategory.WHITEWOOD, type: '75mm x 25mm PAR Whitewood', size: '75x25mm', price: 3.07, quickCode: '3835' },
  { category: TimberCategory.WHITEWOOD, type: '100mm x 25mm PAR Whitewood', size: '100x25mm', price: 4.10, quickCode: '3850' },
  { category: TimberCategory.WHITEWOOD, type: '125mm x 25mm PAR Whitewood', size: '125x25mm', price: 5.12, quickCode: '3950' },
  { category: TimberCategory.WHITEWOOD, type: '150mm x 25mm PAR Whitewood', size: '150x25mm', price: 6.14, quickCode: '3975' },
  { category: TimberCategory.WHITEWOOD, type: '175mm x 25mm PAR Whitewood', size: '175x25mm', price: 7.17, quickCode: '4004' },
  { category: TimberCategory.WHITEWOOD, type: '200mm x 25mm PAR Whitewood', size: '200x25mm', price: 8.19, quickCode: '4015' },
  { category: TimberCategory.WHITEWOOD, type: '225mm x 25mm PAR Whitewood', size: '225x25mm', price: 9.21, quickCode: '4026' },
  { category: TimberCategory.WHITEWOOD, type: '275mm x 25mm PAR Whitewood', size: '275x25mm', price: 19.39, quickCode: '3925' },
  { category: TimberCategory.WHITEWOOD, type: '275mm x 37mm PAR Whitewood', size: '275x37mm', price: 24.92, quickCode: '3904' },
  { category: TimberCategory.WHITEWOOD, type: '50mm x 50mm PAR Whitewood', size: '50x50mm', price: 5.02, quickCode: '13305' },
];

async function seed() {
  await dataSource.initialize();
  console.log('Database connected');

  const timberRepo = dataSource.getRepository(Timber);

  let added = 0;
  for (const item of stubbedData) {
    if (await timberRepo.existsBy({ quickCode: item.quickCode })) continue;
    const timber = new Timber();
    timber.category = item.category;
    timber.type = item.type;
    timber.size = item.size;
    timber.price = item.price;
    timber.priceUnit = 'From';
    timber.quickCode = item.quickCode;
    timber.productUrl = '';
    timber.isAvailable = true;
    timber.source = 'stub';
    await timberRepo.save(timber);
    added++;
  }

  console.log(`Seeded ${added} timber products (${stubbedData.length - added} already present)`);
  await dataSource.destroy();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
