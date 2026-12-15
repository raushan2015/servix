// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { domainSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/system/domain — domain name (FQDN in /etc/hosts). */
@Injectable()
export class SetDomainCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof domainSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('system.domain', input.domain || '(none)', input.domain ? `Set the domain to ${input.domain}` : 'Removed the domain name', '/v1/system/domain', input, 60_000);
  }
}
