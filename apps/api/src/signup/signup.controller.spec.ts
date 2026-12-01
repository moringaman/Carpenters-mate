import { BadRequestException } from '@nestjs/common';
import { EmailService } from '../email/email.service';
import { SignupController } from './signup.controller';

describe('SignupController', () => {
  const realFetch = global.fetch;
  let calls: {
    url: string;
    body: Record<string, unknown>;
    auth: string;
  }[];

  beforeEach(() => {
    calls = [];
    process.env.RESEND_API_KEY = 're_test';
    process.env.RESEND_AUDIENCE_ID = 'aud_1';
    process.env.EMAIL_FROM = "Carpenter's Mate <plans@example.test>";
    process.env.SITE_URL = 'https://site.test/';
    global.fetch = jest.fn((url: string, init: RequestInit) => {
      calls.push({
        url,
        body: JSON.parse(init.body as string) as Record<string, unknown>,
        auth: (init.headers as Record<string, string>).Authorization,
      });
      return Promise.resolve(new Response('{}', { status: 200 }));
    });
  });

  afterEach(() => {
    global.fetch = realFetch;
    for (const k of [
      'RESEND_API_KEY',
      'RESEND_AUDIENCE_ID',
      'EMAIL_FROM',
      'SITE_URL',
    ]) {
      delete process.env[k];
    }
  });

  const ctl = () => new SignupController(new EmailService());

  it('adds consenting contacts to the audience and emails the plan link', async () => {
    await expect(
      ctl().signup({
        email: 'A@B.co',
        plan: 'workbench',
        consent: true,
        source: 'x',
      }),
    ).resolves.toEqual({ ok: true });
    const contact = calls.find((c) =>
      c.url.includes('/audiences/aud_1/contacts'),
    );
    expect(contact?.body).toEqual({ email: 'a@b.co', unsubscribed: false });
    expect(contact?.auth).toBe('Bearer re_test');
    const mail = calls.find((c) => c.url.endsWith('/emails'));
    expect(mail?.body.to).toEqual(['a@b.co']);
    expect(mail?.body.text).toContain(
      'https://site.test/plans/workbench/print/?unlocked',
    );
  });

  it('never adds a contact without consent', async () => {
    await ctl().signup({ email: 'a@b.co', plan: 'workbench', consent: false });
    expect(calls.some((c) => c.url.includes('/contacts'))).toBe(false);
    expect(calls.some((c) => c.url.endsWith('/emails'))).toBe(true);
  });

  it('ignores odd plan slugs and still answers ok when Resend fails', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(new Response('nope', { status: 500 })),
    );
    await expect(
      ctl().signup({ email: 'a@b.co', plan: '../../x', consent: true }),
    ).resolves.toEqual({ ok: true });
  });

  it('rejects a bad email', async () => {
    await expect(ctl().signup({ email: 'nope' })).rejects.toThrow(
      BadRequestException,
    );
  });
});
