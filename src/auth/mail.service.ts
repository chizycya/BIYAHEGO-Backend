
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  async sendVerificationEmail(
    email: string,
    token: string,
  ): Promise<void> {
    const apiKey = process.env.BREVO_API_KEY;
    const senderEmail = process.env.BREVO_SENDER_EMAIL;
    const senderName =
      process.env.BREVO_SENDER_NAME || 'BIYAHEGO';
    const backendUrl = process.env.BACKEND_URL;

    if (!apiKey || !senderEmail || !backendUrl) {
      throw new ServiceUnavailableException(
        'Email service is not configured.',
      );
    }

    const verificationUrl = new URL(
      '/api/auth/verify-email',
      backendUrl,
    );

    verificationUrl.searchParams.set('token', token);

    const htmlContent = `
      <div style="font-family:Arial,sans-serif;
                  max-width:600px;margin:auto;
                  border:1px solid #ddd;
                  border-radius:12px;overflow:hidden;">

        <div style="background:#12283e;color:white;
                    padding:25px;text-align:center;">
          <h1>BIYAHEGO</h1>
          <p>Butuan City Transport Hub</p>
        </div>

        <div style="padding:30px;color:#333;">
          <h2>Verify your email address</h2>

          <p>Welcome to BIYAHEGO!</p>

          <p>Thank you for creating an account.
          Please verify your email address to activate
          your account and start booking trips.</p>

          <div style="text-align:center;margin:30px 0;">
            <a href="${verificationUrl.toString()}"
               style="background:#0c7c69;color:white;
                      padding:14px 25px;
                      text-decoration:none;
                      border-radius:8px;
                      display:inline-block;">
              Verify Email Address
            </a>
          </div>

          <p>This verification link expires after
          24 hours.</p>

          <p>If you did not create this account,
          you may safely ignore this email.</p>

          <hr style="border:0;border-top:1px solid #ddd;">

          <p style="font-size:12px;color:#777;">
            BIYAHEGO | Smart Route Booking
          </p>
        </div>
      </div>
    `;

    try {
      const response = await fetch(
        'https://api.brevo.com/v3/smtp/email',
        {
          method: 'POST',
          headers: {
            'api-key': apiKey,
            'Content-Type': 'application/json',
            accept: 'application/json',
          },
          body: JSON.stringify({
            sender: {
              name: senderName,
              email: senderEmail,
            },
            to: [{ email }],
            subject: 'Verify your BIYAHEGO account',
            htmlContent,
          }),
          signal: AbortSignal.timeout(15000),
        },
      );

      if (!response.ok) {
        this.logger.error(
          `Brevo email request failed: ${response.status}`,
        );

        throw new Error('Email delivery request failed');
      }

      this.logger.log(
        'Verification email accepted by Brevo',
      );
    } catch {
      throw new ServiceUnavailableException(
        'Unable to send verification email. Please try again later.',
      );
    }
  }
}
