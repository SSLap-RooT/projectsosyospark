import { Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { API_ENV } from '../tokens.js';

interface PasswordResetEmail {
  email: string;
  resetUrl: string;
}

interface EmailVerificationEmail {
  email: string;
  verificationUrl: string;
}

interface PasswordChangeCodeEmail {
  email: string;
  code: string;
}

@Injectable()
export class PasswordResetMailer {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  async sendAdminCode(email: string, code: string): Promise<boolean> {
    const text =
      'Yönetim paneli doğrulama kodunuz ' +
      code +
      '. Kod 5 dakika geçerli ve tek kullanımlıktır. Kimseyle paylaşmayın. Bu isteği siz yapmadıysanız parolanızı değiştirin.';
    return this.send({
      email,
      subject: 'SosyoSpark yönetim paneli doğrulaması',
      text,
      html: '<p lang="tr">' + escapeHtml(text) + '</p>',
    });
  }

  async sendPasswordReset({ email, resetUrl }: PasswordResetEmail): Promise<boolean> {
    if (!this.env.RESEND_API_KEY) {
      return false;
    }

    const safeResetUrl = escapeHtml(resetUrl);
    const html = `<!doctype html>
<html lang="tr">
  <body style="margin:0;background:#f4f7fb;color:#172033;font-family:Arial,sans-serif">
    <div style="max-width:560px;margin:0 auto;padding:32px 20px">
      <div style="background:#ffffff;border:1px solid #dce5f2;border-radius:14px;padding:32px">
        <div style="font-size:22px;font-weight:700;color:#1769e0;margin-bottom:24px">SosyoSpark</div>
        <h1 style="font-size:22px;line-height:1.3;margin:0 0 16px">Şifre sıfırlama</h1>
        <p style="font-size:16px;line-height:1.6;margin:0 0 24px">Şifreni sıfırlamak için aşağıdaki butonu kullan.</p>
        <a href="${safeResetUrl}" style="display:inline-block;background:#1769e0;color:#ffffff;text-decoration:none;font-weight:700;border-radius:9px;padding:13px 20px">Şifremi Sıfırla</a>
        <p style="font-size:14px;line-height:1.6;color:#596579;margin:24px 0 0">Bu bağlantı 60 dakika geçerlidir. Bu isteği sen yapmadıysan bu e-postayı dikkate almayabilirsin.</p>
      </div>
    </div>
  </body>
</html>`;
    const text = [
      'SosyoSpark şifre sıfırlama',
      '',
      'Şifreni sıfırlamak için aşağıdaki bağlantıyı kullan.',
      resetUrl,
      '',
      'Bu bağlantı 60 dakika geçerlidir.',
      'Bu isteği sen yapmadıysan bu e-postayı dikkate almayabilirsin.',
    ].join('\n');

    return this.send({
      email,
      subject: 'SosyoSpark şifre sıfırlama',
      html,
      text,
    });
  }

  async sendEmailVerification({
    email,
    verificationUrl,
  }: EmailVerificationEmail): Promise<boolean> {
    const safeUrl = escapeHtml(verificationUrl);
    const html = `<!doctype html>
<html lang="tr">
  <body style="margin:0;background:#f4f7fb;color:#172033;font-family:Arial,sans-serif">
    <div style="max-width:560px;margin:0 auto;padding:32px 20px">
      <div style="background:#ffffff;border:1px solid #dce5f2;border-radius:14px;padding:32px">
        <div style="font-size:22px;font-weight:700;color:#1769e0;margin-bottom:24px">SosyoSpark</div>
        <h1 style="font-size:22px;line-height:1.3;margin:0 0 16px">E-posta adresini doğrula</h1>
        <p style="font-size:16px;line-height:1.6;margin:0 0 24px">SosyoSpark hesabını kullanmaya başlamak için e-posta adresini doğrula.</p>
        <a href="${safeUrl}" style="display:inline-block;background:#1769e0;color:#ffffff;text-decoration:none;font-weight:700;border-radius:9px;padding:13px 20px">E-postamı Doğrula</a>
        <p style="font-size:14px;line-height:1.6;color:#596579;margin:24px 0 0">Bu bağlantı 24 saat geçerlidir.</p>
      </div>
    </div>
  </body>
</html>`;
    const text = [
      'SosyoSpark e-posta adresini doğrula',
      '',
      'SosyoSpark hesabını kullanmaya başlamak için e-posta adresini doğrula.',
      verificationUrl,
      '',
      'Bu bağlantı 24 saat geçerlidir.',
    ].join('\n');
    return this.send({
      email,
      subject: 'SosyoSpark e-posta adresini doğrula',
      html,
      text,
    });
  }

  async sendPasswordChangeCode({ email, code }: PasswordChangeCodeEmail): Promise<boolean> {
    const safeCode = escapeHtml(code);
    const html = `<!doctype html>
<html lang="tr">
  <body style="margin:0;background:#f4f7fb;color:#172033;font-family:Arial,sans-serif">
    <div style="max-width:560px;margin:0 auto;padding:32px 20px">
      <div style="background:#ffffff;border:1px solid #dce5f2;border-radius:14px;padding:32px">
        <div style="font-size:22px;font-weight:700;color:#1769e0;margin-bottom:24px">SosyoSpark</div>
        <h1 style="font-size:22px;line-height:1.3;margin:0 0 16px">Şifre değişikliği onay kodu</h1>
        <p style="font-size:16px;line-height:1.6;margin:0 0 20px">Şifreni değiştirmek için aşağıdaki doğrulama kodunu kullan.</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#1769e0;margin:0 0 20px">${safeCode}</div>
        <p style="font-size:14px;line-height:1.6;color:#596579;margin:0 0 8px">Bu kod 10 dakika geçerlidir.</p>
        <p style="font-size:14px;line-height:1.6;color:#596579;margin:0">Kod talep etmediysen hesabının şifresini değiştirme ve bu e-postayı dikkate alma.</p>
      </div>
    </div>
  </body>
</html>`;
    const text = [
      'SosyoSpark şifre değişikliği onay kodu',
      '',
      'Şifreni değiştirmek için aşağıdaki doğrulama kodunu kullan.',
      code,
      '',
      'Bu kod 10 dakika geçerlidir.',
      'Kod talep etmediysen hesabının şifresini değiştirme ve bu e-postayı dikkate alma.',
    ].join('\n');
    return this.send({
      email,
      subject: 'SosyoSpark şifre değişikliği onay kodu',
      html,
      text,
    });
  }

  private async send(params: {
    email: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<boolean> {
    if (!this.env.RESEND_API_KEY) {
      return false;
    }
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `SosyoSpark <${this.env.RESEND_FROM_EMAIL}>`,
          to: [params.email],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
