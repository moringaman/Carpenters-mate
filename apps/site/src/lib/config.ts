/**
 * Placeholders for things that are decided outside the code: store links,
 * checkout and the email list. Set them with PUBLIC_* environment variables
 * (see .env.example); empty values show "Coming soon" instead of a broken link.
 */
const env = import.meta.env;

export const BRAND = {
  name: "Carpenter's Mate",
  tagline: 'Joinery build plans, to your size',
};

export const LINKS = {
  playStore: env.PUBLIC_PLAY_STORE_URL || '',
  appStore: env.PUBLIC_APP_STORE_URL || '',
  checkoutPlan: env.PUBLIC_CHECKOUT_PLAN_URL || '',
  checkoutPro: env.PUBLIC_CHECKOUT_PRO_URL || '',
  signupEndpoint: env.PUBLIC_SIGNUP_ENDPOINT || '',
};

/**
 * Prices shown on the site. PLACEHOLDERS: confirm before launch.
 * Web checkout avoids the 15-30% app store cut, so these are web prices.
 */
export const PRICING = {
  currency: '£',
  plan: { price: '4.99', label: 'Custom plan', per: 'per plan' },
  pro: { price: '9.99', label: 'Pro', per: 'per month' },
};
