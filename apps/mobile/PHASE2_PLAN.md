# Phase 2: Timber Pricing API

## Overview
Add real-time timber pricing from Savoy Timber to calculate estimated project costs.

## Data Source
- **Website**: https://www.savoytimber.com
- **Target Pages**: 
  - Redwood (PAR): `/timber-and-sheets/planed-all-round-and-t-and-g/redwood.html`
  - Oak: (to be added)
  - Other species: (to be added)

## Scraping Strategy

### 1. Scraper Function
- **Stack**: Node.js with `cheerio` or `puppeteer`
- **Schedule**: Weekly cron job (Railway/Fly.io)
- **Output**: JSON prices cached to Supabase

### 2. Data Structure
```typescript
interface TimberPrice {
  id: string;
  species: 'pine' | 'oak' | 'sapele' | 'accoya';
  dimensions: {
    width: number;  // mm
    thickness: number;  // mm
  };
  pricePerPiece: number;  // GBP
  sourceUrl: string;
  scrapedAt: Date;
}
```

### 3. API Endpoint
- **Route**: `/api/timber-prices`
- **Query params**: `species`, `dimensions`
- **Response**: Nearest matching product + price

## Implementation Steps

### Step 1: Scraper
- [ ] Create `scrapers/savoy-timber.js`
- [ ] Test scraping on Redwood page
- [ ] Add error handling for rate limits

### Step 2: Supabase Setup
- [ ] Create `timber_prices` table
- [ ] Add index on (species, width, thickness)
- [ ] Set up cron to update weekly

### Step 3: API
- [ ] Create Vercel Edge Function
- [ ] Implement dimension matching (find nearest)
- [ ] Add caching layer

### Step 4: App Integration
- [ ] Add pricing to ResultScreen
- [ ] Show "estimated cost" per part
- [ ] Show total project cost

## Pricing Calculation
```
For each cut list part:
1. Find nearest Savoy product by dimensions
2. Calculate: price × quantity
3. Sum all parts = total estimate
```

## Notes
- Prices are estimates - confirm with local timber yard
- Savoy delivery may be limited to certain areas
- Add "Price Match" disclaimer

## Example Data (Savoy Redwood)
| Dimensions | Price |
|-----------|-------|
| 38mm × 38mm | £3.21 |
| 50mm × 38mm | £4.22 |
| 75mm × 50mm | £6.59 |
| 100mm × 50mm | £8.78 |
| 150mm × 50mm | £13.65 |
| 225mm × 50mm | £21.88 |
