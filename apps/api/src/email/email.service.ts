import { Injectable, Logger } from '@nestjs/common';

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /**
   * For microservice-email: the template type to use (e.g.
   * 'account_verification') and the fields it reads. Without a
   * carpenters-mate template for the type, the service falls back to its
   * generic template, which renders `html` as it is.
   */
  template?: { type: string; fields: Record<string, unknown> };
}

/** The tenant (templates folder) in microservice-email. */
export const SENDER_ORG = 'carpenters-mate';

const RESEND = 'https://api.resend.com';

/**
 * Sends through, in order of preference:
 *  1. microservice-email (EMAIL_SERVICE_URL + EMAIL_SERVICE_API_KEY), Leon's
 *     shared template service, which sends with Resend;
 *  2. Resend's REST API directly (RESEND_API_KEY + EMAIL_FROM);
 *  3. nothing: in development the email is logged, so sign-in links still
 *     work from the console.
 * Marketing contacts always go straight to Resend (the service has no
 * audience API).
 */
@Injectable()
export class EmailService {
  private readonly log = new Logger(EmailService.name);

  private get key() {
    return process.env.RESEND_API_KEY?.trim();
  }

  private get service() {
    const url = process.env.EMAIL_SERVICE_URL?.trim().replace(/\/+$/, '');
    const key = process.env.EMAIL_SERVICE_API_KEY?.trim();
    return url && key ? { url, key } : null;
  }

  get configured(): boolean {
    return !!this.service || (!!this.key && !!process.env.EMAIL_FROM?.trim());
  }

  async send(mail: OutgoingEmail): Promise<void> {
    const service = this.service;
    if (service) {
      const res = await fetch(`${service.url}/api/v1/send-email`, {
        method: 'POST',
        headers: {
          'x-api-key': service.key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email_type: mail.template?.type ?? 'generic',
          sender_org: SENDER_ORG,
          to_address: mail.to,
          // empty → the tenant's config.json, then the service's MAIL_FROM
          ...(process.env.EMAIL_FROM?.trim()
            ? { from_address: process.env.EMAIL_FROM.trim() }
            : {}),
          message_subject: mail.subject,
          message_sent: false,
          message_text: mail.text,
          message_body: { ...mail.template?.fields, html_body: mail.html },
        }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw new Error(`Email service failed: ${res.status} ${detail}`);
      }
      return;
    }
    if (!this.configured) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          'Email is not configured (EMAIL_SERVICE_URL + EMAIL_SERVICE_API_KEY, or RESEND_API_KEY + EMAIL_FROM)',
        );
      }
      this.log.log(`[dev email] to ${mail.to}: ${mail.subject}\n${mail.text}`);
      return;
    }
    await this.post('/emails', {
      from: process.env.EMAIL_FROM,
      to: [mail.to],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
  }

  /** Add (or re-subscribe) a contact in the marketing audience. */
  async addContact(email: string): Promise<boolean> {
    const audience = process.env.RESEND_AUDIENCE_ID?.trim();
    if (!this.key || !audience) {
      this.log.log(`[dev email] would add ${email} to the audience`);
      return false;
    }
    await this.post(`/audiences/${encodeURIComponent(audience)}/contacts`, {
      email,
      unsubscribed: false,
    });
    return true;
  }

  private async post(path: string, body: unknown): Promise<void> {
    const res = await fetch(RESEND + path, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Resend ${path} failed: ${res.status} ${detail}`);
    }
  }
}
