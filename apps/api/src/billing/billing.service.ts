import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type Stripe from 'stripe';
import { IsNull, Repository } from 'typeorm';
import { appUrl } from '../auth/auth.service';
import { TokensService } from '../auth/tokens.service';
import { User } from '../auth/user.entity';
import { STRIPE } from './stripe.provider';
import { Subscription } from './subscription.entity';

export type Interval = 'month' | 'year';
export const TRIAL_DAYS = 14;

/** Statuses that keep Pro on. past_due keeps it while Stripe retries the card. */
export const ENTITLED = new Set(['trialing', 'active', 'past_due']);

const SUBSCRIPTION_EVENTS = new Set<string>([
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
]);

const idOf = (v: string | { id: string } | null | undefined) =>
  typeof v === 'string' ? v : (v?.id ?? null);
const date = (secs: number | null | undefined) =>
  secs ? new Date(secs * 1000) : null;

@Injectable()
export class BillingService {
  private readonly log = new Logger(BillingService.name);

  constructor(
    @Inject(STRIPE) private readonly stripeClient: Stripe | null,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Subscription)
    private readonly subs: Repository<Subscription>,
    private readonly tokens: TokensService,
  ) {}

  private get stripe(): Stripe {
    if (!this.stripeClient) {
      throw new ServiceUnavailableException('Payments are not configured');
    }
    return this.stripeClient;
  }

  private async user(id: string): Promise<User> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('Account not found');
    return user;
  }

  /** The user's best subscription: an entitled one first, then the latest. */
  async current(userId: string): Promise<Subscription | null> {
    const all = await this.subs.find({
      where: { userId },
      order: { updatedAt: 'DESC' },
    });
    return all.find((s) => ENTITLED.has(s.status)) ?? all[0] ?? null;
  }

  /** GET /me: the account, its plan, and a signed entitlement for offline use. */
  async me(userId: string) {
    const user = await this.user(userId);
    const sub = await this.current(userId);
    const pro = !!sub && ENTITLED.has(sub.status);
    const plan = pro ? 'pro' : 'free';
    const entitlement = this.tokens.signEntitlement({
      sub: user.id,
      plan,
      status: sub?.status ?? null,
      periodEnd: sub?.currentPeriodEnd
        ? Math.floor(sub.currentPeriodEnd.getTime() / 1000)
        : null,
    });
    return {
      user: { id: user.id, email: user.email },
      plan,
      subscription: sub && {
        status: sub.status,
        interval: sub.interval,
        currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
        trialEnd: sub.trialEnd?.toISOString() ?? null,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      },
      entitlement,
    };
  }

  /** A Stripe Checkout page for a monthly or yearly subscription. */
  async checkout(userId: string, interval: Interval): Promise<{ url: string }> {
    const price =
      interval === 'year'
        ? process.env.STRIPE_PRICE_YEARLY?.trim()
        : interval === 'month'
          ? process.env.STRIPE_PRICE_MONTHLY?.trim()
          : undefined;
    if (interval !== 'month' && interval !== 'year') {
      throw new BadRequestException('interval must be "month" or "year"');
    }
    if (!price) {
      throw new ServiceUnavailableException('Payments are not configured');
    }
    const stripe = this.stripe;
    const user = await this.user(userId);
    const existing = await this.subs.find({ where: { userId } });
    if (existing.some((s) => ENTITLED.has(s.status))) {
      throw new ConflictException(
        'You already have a subscription. Manage it from your account.',
      );
    }
    const customer = await this.ensureCustomer(user);
    // one free trial per account
    const trial = existing.length === 0 ? TRIAL_DAYS : undefined;
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer,
      client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      payment_method_collection: 'always',
      allow_promotion_codes: true,
      subscription_data: {
        metadata: { userId: user.id },
        ...(trial ? { trial_period_days: trial } : {}),
      },
      success_url: `${appUrl()}/account?checkout=success`,
      cancel_url: `${appUrl()}/pricing?checkout=cancelled`,
    });
    if (!session.url) throw new ServiceUnavailableException('Checkout failed');
    return { url: session.url };
  }

  /** Stripe's customer portal: change plan, update the card, cancel, invoices. */
  async portal(userId: string): Promise<{ url: string }> {
    const stripe = this.stripe;
    const user = await this.user(userId);
    if (!user.stripeCustomerId) {
      throw new NotFoundException('No billing account yet');
    }
    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${appUrl()}/account`,
    });
    return { url: session.url };
  }

  private async ensureCustomer(user: User): Promise<string> {
    if (user.stripeCustomerId) return user.stripeCustomerId;
    const customer = await this.stripe.customers.create({
      email: user.email,
      metadata: { userId: user.id },
    });
    await this.users.update(user.id, { stripeCustomerId: customer.id });
    return customer.id;
  }

  /** Check the signature and parse a webhook body (the raw bytes Stripe sent). */
  constructEvent(raw: Buffer | undefined, signature: string | undefined) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!secret) {
      throw new ServiceUnavailableException('Payments are not configured');
    }
    if (!raw || !signature) {
      throw new BadRequestException('Missing Stripe signature');
    }
    try {
      return this.stripe.webhooks.constructEvent(raw, signature, secret);
    } catch {
      throw new BadRequestException('Invalid Stripe signature');
    }
  }

  async handleEvent(event: Stripe.Event): Promise<void> {
    if (event.type === 'checkout.session.completed') {
      const s = event.data.object;
      const subId = idOf(s.subscription);
      if (s.mode !== 'subscription' || !subId) return;
      const customer = idOf(s.customer);
      const userId = s.client_reference_id;
      if (userId && customer) {
        await this.users.update(
          { id: userId, stripeCustomerId: IsNull() },
          { stripeCustomerId: customer },
        );
      }
      await this.sync(subId, userId ?? undefined);
      return;
    }
    if (SUBSCRIPTION_EVENTS.has(event.type)) {
      const sub = event.data.object as Stripe.Subscription;
      await this.sync(sub.id);
    }
  }

  /**
   * Store the subscription as Stripe has it now. Fetching it (rather than
   * trusting the event's copy) makes out-of-order or repeated events harmless.
   */
  async sync(subscriptionId: string, userIdHint?: string): Promise<void> {
    const sub = await this.stripe.subscriptions.retrieve(subscriptionId);
    const customer = idOf(sub.customer);
    let userId = sub.metadata?.userId || userIdHint;
    if (!userId) {
      const owner = await this.users.findOne({
        where: { stripeCustomerId: customer },
      });
      userId = owner?.id;
    }
    if (!userId) {
      this.log.warn(`No user for Stripe subscription ${sub.id}; skipped`);
      return;
    }
    const item = sub.items?.data?.[0];
    const row =
      (await this.subs.findOne({ where: { stripeSubscriptionId: sub.id } })) ??
      this.subs.create({ stripeSubscriptionId: sub.id });
    Object.assign(row, {
      userId,
      stripeCustomerId: customer,
      status: sub.status,
      priceId: item?.price?.id ?? null,
      interval: item?.price?.recurring?.interval ?? null,
      currentPeriodEnd: date(sub.current_period_end),
      trialEnd: date(sub.trial_end),
      cancelAtPeriodEnd: !!sub.cancel_at_period_end,
    });
    await this.subs.save(row);
  }
}
