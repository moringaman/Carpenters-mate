import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { TimberService } from '../timber/timber.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly timberService: TimberService,
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  @SkipThrottle()
  async getHealth() {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'down',
      });
    }
    return { status: 'ok', database: 'up' };
  }

  @Get('scrape')
  @SkipThrottle()
  async getScrapeHealth() {
    return this.timberService.getScrapeHealth();
  }
}
