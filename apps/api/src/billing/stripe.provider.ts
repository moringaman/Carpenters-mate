import Stripe from 'stripe';

export const STRIPE = Symbol('STRIPE');

/** The Stripe client, or null until STRIPE_SECRET_KEY is set. */
export const stripeProvider = {
  provide: STRIPE,
  useFactory: (): Stripe | null => {
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    return key ? new Stripe(key) : null;
  },
};
