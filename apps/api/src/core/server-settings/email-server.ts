// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StoredEmailSettings } from '@servix/database';
import type { ServerEmailSettings } from '@servix/types';
import type { ServerEmailInput } from '@servix/validation';
import { hintOf, ServerSettings } from './server-settings.js';

/** The key the worker reads too (apps/worker/src/jobs/send-email.ts). */
const KEY = 'email';

/**
 * The mail server emails are sent through. Configured exclusively under Settings › Email & Notifications
 * (password sealed in server_setting); when unset, emails are only written to the log.
 */
@Injectable()
export class EmailServer {
  constructor(private readonly settings: ServerSettings) {}

  private stored(): StoredEmailSettings | undefined {
    const s = this.settings.get<StoredEmailSettings>(KEY);
    return s?.host ? s : undefined;
  }

  /** Emails really leave this server. */
  configured(): boolean {
    return !!this.stored();
  }

  view(): ServerEmailSettings {
    const s = this.stored();
    if (s) return { host: s.host, port: s.port, security: s.security, username: s.username, passwordHint: hintOf(this.settings.open(s.password)), fromName: s.fromName, fromAddress: s.fromAddress, source: 'panel' };
    return { host: '', port: 587, security: 'starttls', username: '', passwordHint: null, fromName: '', fromAddress: '', source: 'none' };
  }

  async save(input: ServerEmailInput): Promise<ServerEmailSettings> {
    if (!input.host) {
      await this.settings.set(KEY, null);
      return this.view();
    }
    const before = this.stored();
    const password = input.password === undefined ? (before?.password ?? '') : input.password ? this.settings.seal(input.password) : '';
    await this.settings.set(KEY, { host: input.host, port: input.port, security: input.security, username: input.username, password, fromName: input.fromName, fromAddress: input.fromAddress } satisfies StoredEmailSettings);
    return this.view();
  }
}
