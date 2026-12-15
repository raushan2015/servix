// Author: RAUSHAN KUMAR CHAUDHARY
import { openSecret, storedSecretKey, type PrismaClient, type StoredEmailSettings } from '@servix/database';
import { emailImages, type EmailJob } from '@servix/events';
import nodemailer, { type Transporter } from 'nodemailer';
import type { Logger } from 'pino';
import type { Env } from '../env.js';

interface Mailer {
  transport: Transporter;
  from: string;
}
/** The mail server in use, and what it was made from (to notice a change). */
let made: { stamp: string; mailer: Mailer | null } | undefined;
let checkedAt = 0;

/**
 * The mail server entered in the panel (Settings › Email & Notifications, table server_setting), else none.
 * Looked up at most every 10 seconds, so a change in the panel is in force without a restart; the test email
 * looks at once.
 */
async function mailer(prisma: PrismaClient, env: Env, fresh = false): Promise<Mailer | null> {
  if (made && !fresh && Date.now() - checkedAt < 10_000) return made.mailer;
  const row = await prisma.serverSetting.findUnique({ where: { key: 'email' } });
  checkedAt = Date.now();
  const s = row?.value as StoredEmailSettings | undefined;
  const stamp = s?.host ? `panel:${row!.updatedAt.toISOString()}` : 'none';
  if (made?.stamp === stamp) return made.mailer;
  made?.mailer?.transport.close();
  if (s?.host) {
    let pass = '';
    if (s.password && env.BETTER_AUTH_SECRET) {
      try {
        pass = openSecret(storedSecretKey(env.BETTER_AUTH_SECRET), s.password);
      } catch {
        // The install's secret changed since the password was saved: it has to be entered again.
      }
    }
    const transport = nodemailer.createTransport({
      host: s.host,
      port: s.port,
      secure: s.security === 'tls',
      requireTLS: s.security === 'starttls',
      ignoreTLS: s.security === 'none',
      ...(s.username && { auth: { user: s.username, pass } }),
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 20_000,
    });
    const address = s.fromAddress || (s.username.includes('@') ? s.username : `no-reply@${s.host.replace(/^(smtp|mail)\./, '')}`);
    made = { stamp, mailer: { transport, from: s.fromName ? `"${s.fromName}" <${address}>` : address } };
  } else {
    made = { stamp, mailer: null };
  }
  return made.mailer;
}

/** Whether emails leave this server at all (else they are only written to the log). */
export const emailConfigured = async (prisma: PrismaClient, env: Env) => !!(await mailer(prisma, env));

export async function sendEmail(prisma: PrismaClient, env: Env, job: EmailJob, log: Logger) {
  const m = await mailer(prisma, env, job.fresh);
  if (!m) {
    log.info({ to: job.to, subject: job.subject }, 'no mail server set — email logged, not sent');
    return;
  }
  // The logo and the icon the email shows travel inside it: a mail program cannot fetch them from this server.
  const attachments = emailImages(job.html).map((i) => ({ cid: i.cid, filename: i.filename, content: i.content, encoding: 'base64', contentType: 'image/png', contentDisposition: 'inline' as const }));
  const files = job.attachmentBatch ? await prisma.emailAttachment.findMany({ where: { batch: job.attachmentBatch }, orderBy: { id: 'asc' } }) : [];
  const info = await m.transport.sendMail({
    from: m.from,
    to: job.to,
    replyTo: job.replyTo,
    subject: job.subject,
    text: job.text,
    html: job.html,
    attachments: [...attachments, ...files.map((f) => ({ filename: f.filename, contentType: f.contentType, content: Buffer.from(f.content) }))],
  });
  log.info({ to: job.to, messageId: info.messageId }, 'email sent');
}
