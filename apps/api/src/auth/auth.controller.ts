import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';
import { TokensService } from './tokens.service';
import { requireEmail } from './validate';

@Controller('auth')
@Public()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokensService,
  ) {}

  /** POST {email, next?}: emails a sign-in link. Always 202, so it can't be used to probe for accounts. */
  @Post('magic-link')
  @HttpCode(202)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async magicLink(@Body() body: { email?: unknown; next?: unknown }) {
    const email = requireEmail(body?.email);
    await this.auth.requestLink(
      email,
      typeof body?.next === 'string' ? body.next : undefined,
    );
    return { ok: true };
  }

  /** POST {token}: the token from the link. Returns {sessionToken, user}. */
  @Post('verify')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  verify(@Body() body: { token?: unknown }) {
    return this.auth.verify(body?.token as string);
  }

  /** The public key for checking entitlement tokens offline (EdDSA, PEM). */
  @Get('entitlement-key')
  entitlementKey() {
    return { alg: 'EdDSA', publicKey: this.tokens.entitlementPublicKey() };
  }
}
