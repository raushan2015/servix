// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FeedbackStatus } from '@servix/types';
import { FEEDBACK_MAX_ATTACHMENT_BYTES, FEEDBACK_MAX_FILES } from '@servix/validation';
import { EmailServer } from '../../../core/server-settings/email-server.js';

/** Where feedback is sent: Servix's support. */
export const FEEDBACK_TO = 'support@techshan.app';

/** GET /feedback — whether feedback can be sent from this server (it needs a mail server), and how big its attachments may be. */
@Injectable()
export class GetFeedbackStatusQuery {
  constructor(private readonly email: EmailServer) {}

  run(): FeedbackStatus {
    return { emailConfigured: this.email.configured(), to: FEEDBACK_TO, maxAttachmentBytes: FEEDBACK_MAX_ATTACHMENT_BYTES, maxFiles: FEEDBACK_MAX_FILES };
  }
}
