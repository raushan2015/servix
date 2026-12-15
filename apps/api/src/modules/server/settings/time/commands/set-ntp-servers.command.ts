// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ntpServersSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/time/servers — NTP servers (checked = used). */
@Injectable()
export class SetNtpServersCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof ntpServersSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('time.servers', 'ntp', `Set NTP servers: ${input.servers.filter((s) => s.enabled).map((s) => s.address).join(', ') || '(none)'}`, '/v1/time/servers', input, 60_000);
  }
}
