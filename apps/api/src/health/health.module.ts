import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { TimberModule } from '../timber/timber.module';

@Module({
  imports: [TimberModule],
  controllers: [HealthController],
})
export class HealthModule {}
