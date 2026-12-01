import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';
import { UserGuard } from '../auth/user.guard';
import { BillingService, Interval } from './billing.service';

@Controller()
@Public()
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  /** The signed-in account, its plan and a signed entitlement token. */
  @Get('me')
  @UseGuards(UserGuard)
  me(@CurrentUser() user: RequestUser) {
    return this.billing.me(user.id);
  }

  /** POST {interval: 'month'|'year'} → {url} of a Stripe Checkout page. */
  @Post('billing/checkout')
  @HttpCode(200)
  @UseGuards(UserGuard)
  checkout(
    @CurrentUser() user: RequestUser,
    @Body() body: { interval?: Interval },
  ) {
    return this.billing.checkout(user.id, body?.interval);
  }

  /** → {url} of Stripe's customer portal. */
  @Post('billing/portal')
  @HttpCode(200)
  @UseGuards(UserGuard)
  portal(@CurrentUser() user: RequestUser) {
    return this.billing.portal(user.id);
  }

  /** Stripe calls this; the signature, not an API key, proves it. */
  @Post('billing/webhook')
  @HttpCode(200)
  @SkipThrottle()
  async webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ) {
    const event = this.billing.constructEvent(req.rawBody, signature);
    await this.billing.handleEvent(event);
    return { received: true };
  }
}
