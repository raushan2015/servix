// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { renderEmail, type NoticeTone } from '@servix/events';
import type { FeedbackSent } from '@servix/types';
import { FEEDBACK_MAX_ATTACHMENT_BYTES, type FeedbackInput } from '@servix/validation';
import { APP_VERSION } from '../../../core/app-version.js';
import { currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { badRequest, problem } from '../../../core/errors/problem.js';
import { JobQueue } from '../../../core/queue/queue.module.js';
import { EmailServer } from '../../../core/server-settings/email-server.js';
import { FEEDBACK_TO } from '../queries/get-feedback-status.query.js';

/** One uploaded attachment, as the upload middleware hands it over (kept in memory). */
export interface FeedbackFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const KIND: Record<FeedbackInput['kind'], { label: string; tone: NoticeTone }> = {
  problem: { label: 'Problem report', tone: 'danger' },
  feature: { label: 'Feature request', tone: 'info' },
  question: { label: 'Question', tone: 'info' },
  other: { label: 'Feedback', tone: 'info' },
};

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
/** The browser sends a file name as UTF-8; the upload middleware reads it as Latin-1. */
const fileName = (raw: string) => (Buffer.from(raw, 'latin1').toString('utf8').replace(/[\\/\r\n\0]/g, '_').trim() || 'attachment').slice(0, 200);

/**
 * POST /feedback — one email to Servix's support through this server's own mail server, with the files
 * attached and the person's address as the one to answer to. The files wait in the database for the
 * worker (they are too big for the job queue) and are removed again whatever happens.
 */
@Injectable()
export class SendFeedbackCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailServer,
    private readonly jobs: JobQueue,
  ) {}

  async execute(input: FeedbackInput, files: FeedbackFile[]): Promise<FeedbackSent> {
    const ctx = currentContext();
    if (!ctx.email) throw badRequest('NO_EMAIL', 'Your account has no email address');
    const total = files.reduce((sum, f) => sum + f.size, 0);
    if (total > FEEDBACK_MAX_ATTACHMENT_BYTES) throw problem(HttpStatus.PAYLOAD_TOO_LARGE, 'TOO_LARGE', `The attachments are ${size(total)} together; up to ${size(FEEDBACK_MAX_ATTACHMENT_BYTES)} can be sent.`);
    if (!this.email.configured()) throw badRequest('EMAIL_NOT_SET', 'Feedback is sent by email, and this server has no mail server yet. Set one up under Settings › Email & Notifications.');

    const org = ctx.organizationId ? await this.prisma.organization.findUnique({ where: { id: ctx.organizationId }, select: { name: true } }) : null;
    const kind = KIND[input.kind];
    const mail = renderEmail({
      icon: 'mail',
      tone: kind.tone,
      label: kind.label,
      title: input.subject,
      text: input.message,
      rows: [
        { label: 'From', value: ctx.userName ?? ctx.email },
        { label: 'Email', value: ctx.email },
        ...(org ? [{ label: 'Workspace', value: org.name }] : []),
        { label: 'Version', value: APP_VERSION },
        ...(files.length ? [{ label: 'Attachments', value: `${files.length} (${size(total)})` }] : []),
      ],
      footer: 'Sent from Servix › Feedback · answer this email to reach the person who wrote it',
    });

    const batch = randomUUID();
    try {
      // What an earlier send left behind when the server stopped in the middle of it.
      await this.prisma.emailAttachment.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 3_600_000) } } });
      for (const f of files) await this.prisma.emailAttachment.create({ data: { batch, filename: fileName(f.originalname), contentType: f.mimetype || 'application/octet-stream', content: new Uint8Array(f.buffer) } });
      await this.jobs.run('email.send', { fresh: true, to: FEEDBACK_TO, replyTo: ctx.userName ? `"${ctx.userName.replace(/["\\\r\n]/g, '')}" <${ctx.email}>` : ctx.email, subject: `[${kind.label}] ${input.subject}`, ...mail, ...(files.length && { attachmentBatch: batch }) }, 120_000);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      throw badRequest('EMAIL_NOT_SENT', /timed out/i.test(why) ? 'No answer within two minutes — the mail server did not respond, or Servix\'s background worker is not running' : `The mail server refused: ${why.slice(0, 300)}`);
    } finally {
      await this.prisma.emailAttachment.deleteMany({ where: { batch } }).catch(() => undefined);
    }
    return { sentTo: FEEDBACK_TO };
  }
}
