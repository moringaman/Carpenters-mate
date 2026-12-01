import { Injectable, Logger } from '@nestjs/common';

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

const RESEND = 'https://api.resend.com';

/**
 * Resend over its REST API. Without RESEND_API_KEY (local dev, tests) emails
 * are logged instead of sent, so sign-in links still work from the console.
 */
@Injectable()
export class EmailService {
  private readonly log = new Logger(EmailService.name);

  private get key() {
    return process.env.RESEND_API_KEY?.trim();
  }

  get configured(): boolean {
    return !!this.key && !!process.env.EMAIL_FROM?.trim();
  }

  async send(mail: OutgoingEmail): Promise<void> {
    if (!this.configured) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Email is not configured (RESEND_API_KEY, EMAIL_FROM)');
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
