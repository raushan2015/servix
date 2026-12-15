// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { addNetworkDriveSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/network-drives/add — mount a share of another machine and keep it after a restart. */
@Injectable()
export class AddNetworkDriveCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof addNetworkDriveSchema>): Promise<{ mountPoint: string }> {
    return this.host.run<{ mountPoint: string }>('storage.network-drive.add', `${input.server}/${input.share}`, `Mounted the ${input.type === 'nfs' ? 'NFS' : 'SMB'} share ${input.share} of ${input.server}${input.mountPoint ? ` at ${input.mountPoint}` : ''}`, '/v1/storage/network-drives/add', input, 120_000);
  }
}
