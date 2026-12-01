import { BadRequestException } from '@nestjs/common';

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

/** A trimmed, lower-cased email, or a 400. */
export function requireEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!EMAIL.test(email) || email.length > 254) {
    throw new BadRequestException('A valid email address is required');
  }
  return email;
}
