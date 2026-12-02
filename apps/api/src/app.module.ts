import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { HealthModule } from './health/health.module';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TimberModule } from './timber/timber.module';
import { PricingModule } from './pricing/pricing.module';
import { ApiKeyGuard } from './auth/api-key.guard';
import { typeOrmOptions } from './config/database';
import { AuthModule } from './auth/auth.module';
import { BillingModule } from './billing/billing.module';
import { EmailModule } from './email/email.module';
import { SignupModule } from './signup/signup.module';

@Module({
  imports: [
    HealthModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60000, limit: 100 }] }),
    TypeOrmModule.forRoot(typeOrmOptions()),
    TimberModule,
    PricingModule,
    EmailModule,
    AuthModule,
    BillingModule,
    SignupModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
})
export class AppModule {}
