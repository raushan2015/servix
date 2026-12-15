// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ServerEmailSettings } from '@servix/types';
import { EmailServer } from '../../../core/server-settings/email-server.js';

/** GET /settings/server/email — the mail server emails are sent through (never its password). */
@Injectable()
export class GetEmailServerQuery {
  constructor(private readonly email: EmailServer) {}

  run(): ServerEmailSettings {
    return this.email.view();
  }
}
