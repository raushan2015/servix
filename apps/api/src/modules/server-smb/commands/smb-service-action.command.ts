// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SmbService } from '@servix/types';
import type { smbServiceSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/service — start, stop or restart Samba. */
@Injectable()
export class SmbServiceActionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbServiceSchema>): Promise<SmbService> {
    return this.host.run<SmbService>('smb.service', input.action, `${input.action === 'stop' ? 'Stopped' : input.action === 'start' ? 'Started' : 'Restarted'} Samba`, '/v1/smb/service', input, 90_000);
  }
}
