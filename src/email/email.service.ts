import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly resend: Resend;
  private readonly from: string;

  constructor() {
    this.resend = new Resend(process.env.RESEND_API_KEY);
    this.from = process.env.RESEND_FROM || 'onboarding@resend.dev';
  }

  async send(to: string, subject: string, html: string) {
    if (!process.env.RESEND_API_KEY) {
      this.logger.warn(
        `RESEND_API_KEY not set — skipping email to ${to} [${subject}]`,
      );
      return null;
    }

    const { data, error } = await this.resend.emails.send({
      from: this.from,
      to,
      subject,
      html,
    });

    if (error) {
      this.logger.error(`Resend error: ${JSON.stringify(error)}`);
      throw error;
    }

    return data;
  }
}
