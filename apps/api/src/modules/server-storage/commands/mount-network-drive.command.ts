// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { networkDriveSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/network-drives/mount — mount a saved network drive that is not mounted now. */
@Injectable()
export class MountNetworkDriveCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof networkDriveSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('storage.network-drive.mount', input.mountPoint, `Mounted the network drive ${input.mountPoint}`, '/v1/storage/network-drives/mount', input, 90_000);
  }
}
