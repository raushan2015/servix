// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { hostnameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/system/hostname — rename the server (hostname, /etc/hosts, Unraid ident.cfg). */
@Injectable()
export class SetHostnameCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof hostnameSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('system.hostname', input.hostname, `Renamed the server to ${input.hostname}`, '/v1/system/hostname', input, 60_000);
  }
}
