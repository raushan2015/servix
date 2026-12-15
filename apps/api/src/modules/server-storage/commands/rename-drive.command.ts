// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { driveAliasSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/alias — friendly name for a drive (kept by the host agent). */
@Injectable()
export class RenameDriveCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof driveAliasSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('storage.alias', input.name, input.alias ? `Named drive ${input.name} "${input.alias}"` : `Cleared the name of drive ${input.name}`, '/v1/storage/alias', input, 30_000);
  }
}
