// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { renderEmail } from '@servix/events';
import { currentContext } from '../../../core/context/request-context.js';
import { badRequest } from '../../../core/errors/problem.js';
import { JobQueue } from '../../../core/queue/queue.module.js';
import { EmailServer } from '../../../core/server-settings/email-server.js';
import { PanelAddress } from '../../../core/server-settings/panel-address.js';

/**
 * POST /settings/server/email/test — one email to the person asking, through the saved mail server, and
 * the mail server's own answer when it refuses. Sent by the worker, as every email is.
 */
@Injectable()
export class SendTestEmailCommand {
  constructor(
    private readonly email: EmailServer,
    private readonly address: PanelAddress,
    private readonly jobs: JobQueue,
  ) {}

  async execute(): Promise<{ sentTo: string }> {
    const to = currentContext().email;
    if (!to) throw badRequest('NO_EMAIL', 'Your account has no email address');
    if (!this.email.configured()) throw badRequest('EMAIL_NOT_SET', 'Save a mail server first');
    const url = this.address.url();
    const server = this.email.view();
    const mail = renderEmail({
      icon: 'mail',
      tone: 'success',
      label: 'Test email',
      title: 'Your mail server works',
      text: 'This is a test email from Servix. If you can read it, the mail server is set up correctly, and notifications reach people by email from now on.',
      rows: [
        { label: 'Mail server', value: `${server.host}:${server.port}` },
        { label: 'Sent to', value: to },
        { label: 'Result', value: 'Delivered', tone: 'success' },
      ],
      action: { label: 'Open Servix', url },
      footer: 'Servix · sent from Settings › Email & Notifications',
    });
    try {
      await this.jobs.run('email.send', { fresh: true, to, subject: 'Servix test email', ...mail }, 30_000);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      throw badRequest('EMAIL_NOT_SENT', /timed out/i.test(why) ? 'No answer within 30 seconds — the mail server did not respond, or Servix\'s background worker is not running' : `The mail server refused: ${why.slice(0, 300)}`);
    }
    return { sentTo: to };
  }
}
