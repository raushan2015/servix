// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { dnsSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/dns — system-wide DNS servers, search domains and resolver options. */
@Injectable()
export class SetDnsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof dnsSettingsSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('network.dns', 'dns', `Set DNS servers: ${input.servers.join(', ') || '(automatic)'}`, '/v1/network/dns', input, 90_000);
  }
}
