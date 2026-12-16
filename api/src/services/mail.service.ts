import nodemailer, { type Transporter } from 'nodemailer';

export interface MailConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
  fromName: string;
}

export function getMailConfig(): MailConfig | null {
  if (!process.env.SMTP_HOST) return null;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  return {
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    user: process.env.SMTP_USER || undefined,
    pass: process.env.SMTP_PASS || undefined,
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'noreply@hub.budd.my.id',
    fromName: process.env.MAIL_FROM_NAME || 'Hub App',
  };
}

let cached: Transporter | null | undefined;

export function getTransporter(): Transporter | null {
  const cfg = getMailConfig();
  if (!cfg) return null;
  if (!cached) {
    cached = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    });
  }
  return cached;
}

export function isConfigured(): boolean {
  return Boolean(getMailConfig());
}

export interface ResetMailOptions {
  to: string;
  resetUrl: string;
  expiresAt: Date;
}

export async function sendPasswordResetEmail({ to, resetUrl, expiresAt }: ResetMailOptions): Promise<void> {
  const transporter = getTransporter();
  if (!transporter) throw new Error('SMTP is not configured');
  const cfg = getMailConfig()!;
  const hours = Math.max(1, Math.round((expiresAt.getTime() - Date.now()) / 3_600_000));
  const from = cfg.from.includes('<') ? cfg.from : `${cfg.fromName} <${cfg.from}>`;
  const info = await transporter.sendMail({
    from,
    to,
    subject: 'Reset password Hub App',
    text: `Kami menerima permintaan untuk mereset password akun Anda.\n\nBuka tautan ini dalam ${hours} jam:\n${resetUrl}\n\nKalau Anda tidak meminta ini, abaikan email tersebut. Password Anda tetap sama.`,
    html: `<p>Kami menerima permintaan untuk mereset password akun Anda.</p><p><a href="${resetUrl}">Reset password</a></p><p>Tautan berlaku sekitar ${hours} jam.</p><p>Kalau Anda tidak meminta ini, abaikan email tersebut &mdash; password Anda tetap sama.</p>`,
  });
  console.log('[mail] reset email sent', { to, messageId: info.messageId, accepted: info.accepted?.length ?? 0, response: info.response });
}
