// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { networkDriveSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/network-drives/unmount — unmount a network drive (it stays saved). */
@Injectable()
export class UnmountNetworkDriveCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof networkDriveSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('storage.network-drive.unmount', input.mountPoint, `Unmounted the network drive ${input.mountPoint}`, '/v1/storage/network-drives/unmount', input, 90_000);
  }
}
