import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { TimberService } from '../timber/timber.service';

@Controller('health')
export class HealthController {
  constructor(private readonly timberService: TimberService) {}

  @Get('scrape')
  @SkipThrottle()
  async getScrapeHealth() {
    return this.timberService.getScrapeHealth();
  }
}
