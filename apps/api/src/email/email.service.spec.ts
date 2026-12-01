import { EmailService, SENDER_ORG } from './email.service';
import { magicLinkEmail } from './templates';

describe('EmailService via microservice-email', () => {
  const realFetch = global.fetch;
  let calls: { url: string; init: RequestInit }[];

  beforeEach(() => {
    calls = [];
    process.env.EMAIL_SERVICE_URL = 'https://mail.test/';
    process.env.EMAIL_SERVICE_API_KEY = 'svc_key';
    process.env.RESEND_API_KEY = 're_direct';
    global.fetch = jest.fn((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(new Response('{"queued":true}', { status: 201 }));
    });
  });

  afterEach(() => {
    global.fetch = realFetch;
    for (const k of [
      'EMAIL_SERVICE_URL',
      'EMAIL_SERVICE_API_KEY',
      'RESEND_API_KEY',
      'EMAIL_FROM',
    ]) {
      delete process.env[k];
    }
  });

  it('sends sign-in links as account_verification, with our HTML as the fallback', async () => {
    await new EmailService().send({
      to: 'a@b.co',
      ...magicLinkEmail('https://app.test/auth/verify?token=t', 15),
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://mail.test/api/v1/send-email');
    expect((calls[0].init.headers as Record<string, string>)['x-api-key']).toBe(
      'svc_key',
    );
    const body = JSON.parse(calls[0].init.body as string) as Record<
      string,
      any
    >;
    expect(body).toMatchObject({
      email_type: 'account_verification',
      sender_org: SENDER_ORG,
      to_address: 'a@b.co',
      message_sent: false,
      message_body: {
        verification_link: 'https://app.test/auth/verify?token=t',
        expiry_minutes: 15,
      },
    });
    expect((body.message_body as { html_body: string }).html_body).toContain(
      'Sign in',
    );
    expect(body.from_address).toBeUndefined();
  });

  it('passes EMAIL_FROM through when set, and reports failures', async () => {
    process.env.EMAIL_FROM = 'CM <hi@cm.test>';
    global.fetch = jest.fn((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(new Response('bad', { status: 400 }));
    });
    await expect(
      new EmailService().send({
        to: 'a@b.co',
        subject: 's',
        html: '<p/>',
        text: 't',
      }),
    ).rejects.toThrow('Email service failed: 400');
    const body = JSON.parse(calls[0].init.body as string) as Record<
      string,
      any
    >;
    expect(body.from_address).toBe('CM <hi@cm.test>');
    expect(body.email_type).toBe('generic');
  });
});
