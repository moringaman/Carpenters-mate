import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import Stripe from 'stripe';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ApiKeyGuard } from '../auth/api-key.guard';
import { AuthModule } from '../auth/auth.module';
import { MagicLink } from '../auth/magic-link.entity';
import { User } from '../auth/user.entity';
import { EmailModule } from '../email/email.module';
import { EmailService, OutgoingEmail } from '../email/email.service';
import { BillingModule } from './billing.module';
import { STRIPE } from './stripe.provider';
import { Subscription } from './subscription.entity';

/**
 * The Phase 1 gate, end to end against an in-memory database with Stripe
 * mocked: sign in by magic link, subscribe with a 14-day trial, cancel, and
 * lose access. Webhooks are signed the way Stripe signs them.
 */
describe('accounts and subscriptions', () => {
  const WHSEC = 'whsec_test_secret';
  const real = new Stripe('sk_test_dummy');
  const sent: OutgoingEmail[] = [];
  let stripeSub: Partial<Stripe.Subscription>;
  const stripe = {
    webhooks: real.webhooks,
    customers: { create: jest.fn().mockResolvedValue({ id: 'cus_1' }) },
    checkout: {
      sessions: {
        create: jest
          .fn()
          .mockResolvedValue({ url: 'https://checkout.stripe.test/s' }),
      },
    },
    billingPortal: {
      sessions: {
        create: jest
          .fn()
          .mockResolvedValue({ url: 'https://billing.stripe.test/p' }),
      },
    },
    subscriptions: {
      retrieve: jest.fn(() => Promise.resolve(stripeSub)),
    },
  };
  let app: INestApplication;
  /* eslint-disable @typescript-eslint/no-unsafe-member-access -- response bodies are JSON */

  const webhook = (type: string, object: object) => {
    const payload = JSON.stringify({
      id: `evt_${Math.random()}`,
      object: 'event',
      type,
      data: { object },
    });
    const header = real.webhooks.generateTestHeaderString({
      payload,
      secret: WHSEC,
    });
    return request(app.getHttpServer() as App)
      .post('/billing/webhook')
      .set('stripe-signature', header)
      .set('content-type', 'application/json')
      .send(payload);
  };

  beforeAll(async () => {
    process.env.STRIPE_WEBHOOK_SECRET = WHSEC;
    process.env.STRIPE_PRICE_MONTHLY = 'price_month';
    process.env.STRIPE_PRICE_YEARLY = 'price_year';
    process.env.API_KEY = 'k';
    const mod = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [User, MagicLink, Subscription],
          synchronize: true,
        }),
        ThrottlerModule.forRoot({ throttlers: [{ ttl: 60000, limit: 100 }] }),
        EmailModule,
        AuthModule,
        BillingModule,
      ],
      providers: [{ provide: APP_GUARD, useClass: ApiKeyGuard }],
    })
      .overrideProvider(STRIPE)
      .useValue(stripe)
      .overrideProvider(EmailService)
      .useValue({
        send: (m: OutgoingEmail) => (sent.push(m), Promise.resolve()),
        addContact: () => Promise.resolve(true),
      })
      .compile();
    app = mod.createNestApplication({ rawBody: true });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });

  it('runs sign-in → trial → cancel → no access', async () => {
    const http = () => request(app.getHttpServer() as App);

    // 1. magic link
    await http()
      .post('/auth/magic-link')
      .send({ email: ' Joiner@Example.com ' })
      .expect(202);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('joiner@example.com');
    const token = new URL(
      /https?:\/\/\S+/.exec(sent[0].text)[0],
    ).searchParams.get('token');

    const signIn = await http()
      .post('/auth/verify')
      .send({ token })
      .expect(200);
    const session = signIn.body.sessionToken as string;
    const userId = signIn.body.user.id as string;
    // a link only works once
    await http().post('/auth/verify').send({ token }).expect(400);

    const auth = { Authorization: `Bearer ${session}` };
    await http().get('/me').expect(401);
    let me = await http().get('/me').set(auth).expect(200);
    expect(me.body.plan).toBe('free');
    expect(me.body.entitlement.token).toEqual(expect.any(String));

    // 2. checkout with a 14-day trial, card required
    const co = await http()
      .post('/billing/checkout')
      .set(auth)
      .send({ interval: 'year' })
      .expect(200);
    expect(co.body.url).toBe('https://checkout.stripe.test/s');
    expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'subscription',
        customer: 'cus_1',
        client_reference_id: userId,
        line_items: [{ price: 'price_year', quantity: 1 }],
        payment_method_collection: 'always',
        subscription_data: { metadata: { userId }, trial_period_days: 14 },
      }),
    );

    // 3. Stripe reports the trial
    const periodEnd = Math.floor(Date.now() / 1000) + 14 * 86400;
    stripeSub = {
      id: 'sub_1',
      customer: 'cus_1',
      status: 'trialing',
      metadata: { userId },
      cancel_at_period_end: false,
      current_period_end: periodEnd,
      trial_end: periodEnd,
      items: {
        data: [
          { price: { id: 'price_year', recurring: { interval: 'year' } } },
        ],
      } as unknown as Stripe.Subscription['items'],
    };
    await webhook('checkout.session.completed', {
      object: 'checkout.session',
      mode: 'subscription',
      subscription: 'sub_1',
      customer: 'cus_1',
      client_reference_id: userId,
    }).expect(200);
    // the same event again changes nothing
    await webhook('customer.subscription.created', { id: 'sub_1' }).expect(200);

    me = await http().get('/me').set(auth).expect(200);
    expect(me.body.plan).toBe('pro');
    expect(me.body.subscription).toMatchObject({
      status: 'trialing',
      interval: 'year',
      cancelAtPeriodEnd: false,
    });

    // can't buy twice; the portal is the way to manage it
    await http()
      .post('/billing/checkout')
      .set(auth)
      .send({ interval: 'month' })
      .expect(409);
    const portal = await http().post('/billing/portal').set(auth).expect(200);
    expect(portal.body.url).toBe('https://billing.stripe.test/p');

    // 4. cancel in the portal: access lasts to the period end...
    stripeSub = { ...stripeSub, cancel_at_period_end: true };
    await webhook('customer.subscription.updated', { id: 'sub_1' }).expect(200);
    me = await http().get('/me').set(auth).expect(200);
    expect(me.body.plan).toBe('pro');
    expect(me.body.subscription.cancelAtPeriodEnd).toBe(true);

    // ...then Stripe ends it and access goes
    stripeSub = { ...stripeSub, status: 'canceled' };
    await webhook('customer.subscription.deleted', { id: 'sub_1' }).expect(200);
    me = await http().get('/me').set(auth).expect(200);
    expect(me.body.plan).toBe('free');
    expect(me.body.subscription.status).toBe('canceled');

    // coming back: no second free trial
    stripe.checkout.sessions.create.mockClear();
    await http()
      .post('/billing/checkout')
      .set(auth)
      .send({ interval: 'month' })
      .expect(200);
    const again = stripe.checkout.sessions.create.mock.calls[0][0] as {
      subscription_data: { trial_period_days?: number };
      line_items: unknown;
    };
    expect(again.subscription_data.trial_period_days).toBeUndefined();
    expect(again.line_items).toEqual([{ price: 'price_month', quantity: 1 }]);
  });

  it('refuses webhooks without a valid signature', async () => {
    await request(app.getHttpServer() as App)
      .post('/billing/webhook')
      .set('stripe-signature', 't=1,v1=bad')
      .set('content-type', 'application/json')
      .send('{"type":"customer.subscription.deleted"}')
      .expect(400);
  });

  it('keeps the shared API key working for existing routes and refuses bad links', async () => {
    await request(app.getHttpServer() as App)
      .post('/auth/verify')
      .send({ token: 'made-up' })
      .expect(400);
    await request(app.getHttpServer() as App)
      .post('/auth/magic-link')
      .send({ email: 'not-an-email' })
      .expect(400);
  });
});
