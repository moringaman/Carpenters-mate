import { Body, Controller, HttpCode, Logger, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/public.decorator';
import { requireEmail } from '../auth/validate';
import { EmailService } from '../email/email.service';
import { planEmail } from '../email/templates';

export interface SignupBody {
  email?: unknown;
  plan?: unknown;
  consent?: unknown;
  source?: unknown;
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/;
const title = (slug: string) =>
  slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * The website's email form. Emails the free plan's link when there is one,
 * and adds the address to the Resend audience only with marketing consent.
 * The Resend key stays here, never in the browser.
 */
@Controller('signup')
@Public()
export class SignupController {
  private readonly log = new Logger(SignupController.name);

  constructor(private readonly email: EmailService) {}

  @Post()
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async signup(@Body() body: SignupBody) {
    const email = requireEmail(body?.email);
    const plan =
      typeof body?.plan === 'string' && SLUG.test(body.plan)
        ? body.plan
        : undefined;
    const consent = body?.consent === true;
    const site = process.env.SITE_URL?.trim().replace(/\/+$/, '');

    const jobs: Promise<unknown>[] = [];
    if (consent) jobs.push(this.email.addContact(email));
    if (plan && site) {
      const link = `${site}/plans/${plan}/print/?unlocked`;
      jobs.push(
        this.email.send({ to: email, ...planEmail(title(plan), link) }),
      );
    }
    // the plan already opens in the browser, so a mail hiccup shouldn't fail the form
    for (const r of await Promise.allSettled(jobs)) {
      if (r.status === 'rejected') this.log.error(String(r.reason));
    }
    return { ok: true };
  }
}
