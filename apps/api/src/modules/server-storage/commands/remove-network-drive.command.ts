// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { networkDriveSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/network-drives/remove — unmount a network drive and forget it, its password included. */
@Injectable()
export class RemoveNetworkDriveCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof networkDriveSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('storage.network-drive.remove', input.mountPoint, `Removed the network drive ${input.mountPoint}`, '/v1/storage/network-drives/remove', input, 120_000);
  }
}
