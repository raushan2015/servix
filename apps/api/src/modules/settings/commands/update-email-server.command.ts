// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ServerEmailSettings } from '@servix/types';
import type { ServerEmailInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { EmailServer } from '../../../core/server-settings/email-server.js';

/** PUT /settings/server/email — the mail server; an empty host turns sending off. The worker picks it up by itself. */
@Injectable()
export class UpdateEmailServerCommand {
  constructor(
    private readonly email: EmailServer,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: ServerEmailInput): Promise<ServerEmailSettings> {
    const saved = await this.email.save(input);
    this.bus.emit('settings.updated', { orgId: currentOrgId(), actor: currentActor(), section: 'email', changes: input.host ? ['mail server'] : ['mail server removed'] });
    return saved;
  }
}
