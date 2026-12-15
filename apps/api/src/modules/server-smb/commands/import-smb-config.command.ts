// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { smbConfigSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/smb/config — replace smb.conf (validated, rolled back when rejected). */
@Injectable()
export class ImportSmbConfigCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smbConfigSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('smb.config.import', 'smb.conf', 'Imported a Samba configuration', '/v1/smb/config', input, 60_000);
  }
}
