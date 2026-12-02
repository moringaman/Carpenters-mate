import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { IsNull, LessThan, Repository } from 'typeorm';
import { EmailService } from '../email/email.service';
import { magicLinkEmail } from '../email/templates';
import { MagicLink } from './magic-link.entity';
import { TokensService } from './tokens.service';
import { User } from './user.entity';

export const MAGIC_LINK_MINUTES = 15;

const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/** Where sign-in links land: the web app, which hands the token to POST /auth/verify. */
export function appUrl(): string {
  return (process.env.APP_URL?.trim() || 'http://localhost:4321').replace(
    /\/+$/,
    '',
  );
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(MagicLink) private readonly links: Repository<MagicLink>,
    private readonly email: EmailService,
    private readonly tokens: TokensService,
  ) {}

  /** Email a one-time sign-in link. Says nothing about whether the account exists. */
  async requestLink(email: string, next?: string): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    await this.links.delete({ expiresAt: LessThan(new Date()) });
    await this.links.save(
      this.links.create({
        tokenHash: hash(token),
        email,
        expiresAt: new Date(Date.now() + MAGIC_LINK_MINUTES * 60_000),
      }),
    );
    const url = new URL(`${appUrl()}/auth/verify`);
    url.searchParams.set('token', token);
    if (next && /^\/[\w\-/.?=&%]*$/.test(next) && !next.startsWith('//')) {
      url.searchParams.set('next', next);
    }
    await this.email.send({
      to: email,
      ...magicLinkEmail(url.toString(), MAGIC_LINK_MINUTES),
    });
  }

  /** Swap a sign-in link's token for a session, creating the user on first sign-in. */
  async verify(token: string) {
    const invalid = () =>
      new BadRequestException(
        'This sign-in link is invalid or has expired. Ask for a new one.',
      );
    if (!token || typeof token !== 'string') throw invalid();
    const link = await this.links.findOne({
      where: { tokenHash: hash(token), usedAt: IsNull() },
    });
    if (!link || link.expiresAt.getTime() < Date.now()) throw invalid();
    // claim it atomically so two taps on the same link make one session
    const claimed = await this.links.update(
      { id: link.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (!claimed.affected) throw invalid();

    let user = await this.users.findOne({ where: { email: link.email } });
    if (!user) {
      user = this.users.create({ email: link.email, stripeCustomerId: null });
    }
    user.lastSignInAt = new Date();
    user = await this.users.save(user);
    return {
      sessionToken: this.tokens.signSession(user),
      user: { id: user.id, email: user.email },
    };
  }
}
