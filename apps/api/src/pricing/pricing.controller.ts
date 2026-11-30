import { Controller, Get } from '@nestjs/common';
import { DEFAULT_PRICE_RATES } from '@carpenters-mate/pricing-engine';

/**
 * Estimated rates for what no supplier price list covers yet: hardwood
 * species as a multiple of redwood, and glass per m² with a minimum per
 * pane. The app prices from these, and keeps its own copy for offline use.
 */
@Controller('pricing')
export class PricingController {
  @Get('rates')
  getRates() {
    return {
      success: true,
      data: { ...DEFAULT_PRICE_RATES, source: 'api' as const },
    };
  }
}
