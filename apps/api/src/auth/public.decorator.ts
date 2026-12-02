import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/** Skip the API key check: for sign-in, the website's email form and Stripe's webhook. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
